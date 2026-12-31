//! What is on the shelf: the caves in CaveCAD's folder, only ever read, and the sheets in CaveStudio's own. The person
//! chooses each folder once; a bookmark opens it from then on.

use crate::books::{Home, put, read_log};
use crate::scene::{Scene, Source};
use crate::{files_mac, photos};
use objc2::MainThreadMarker;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use std::time::UNIX_EPOCH;
use tauri::{AppHandle, Manager};

const CAVE: &str = "cavecad";
const SHEETS: &str = "cavestudio";
/// Lines enough for a small picture of a cave.
const PICTURE: usize = 500;

/// A cave at a glance, in feet.
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct Facts {
    length: f64,
    depth: f64,
    /// East and north at both ends.
    lines: Vec<[f32; 4]>,
    /// Changes when the survey does, or a line drawn on it.
    sign: String,
    /// Who edited it.
    #[serde(default)]
    people: Vec<String>,
}

/// As much of a drawn line as tells whether it changed.
#[derive(Deserialize)]
struct Line {
    id: String,
    points: Vec<[f32; 3]>,
}

fn facts<'a>(legs: &[[f32; 8]], lines: impl Iterator<Item = (&'a str, &'a [[f32; 3]])>) -> Facts {
    let (mut low, mut high) = (f32::MAX, f32::MIN);
    let mut length = 0.0;
    let mut sign = 0xcbf2_9ce4_8422_2325_u64;
    let mut add = |v: u64| sign = (sign ^ v).wrapping_mul(0x0100_0000_01b3);
    // the page writes -0 as 0
    let number = |v: f32| u64::from((v + 0.0).to_bits());
    for l in legs {
        length += (0..3).map(|i| f64::from(l[i + 4] - l[i]).powi(2)).sum::<f64>().sqrt();
        low = low.min(l[2]).min(l[6]);
        high = high.max(l[2]).max(l[6]);
        for v in l {
            add(number(*v));
        }
    }
    for (id, points) in lines {
        id.bytes().for_each(|b| add(b.into()));
        points.as_flattened().iter().for_each(|v| add(number(*v)));
    }
    let skip = legs.len().div_ceil(PICTURE).max(1);
    Facts {
        length,
        depth: if legs.is_empty() { 0.0 } else { f64::from(high - low) },
        lines: legs.iter().step_by(skip).map(|l| [l[0], l[1], l[4], l[5]]).collect(),
        sign: format!("{sign:016x}"),
        people: vec![],
    }
}

#[derive(Serialize)]
pub struct Found {
    /// Where it is in the caves folder.
    path: String,
    name: String,
    /// None until it has been read since it last changed.
    facts: Option<Facts>,
}

#[derive(Serialize)]
pub struct File {
    /// Where it is in the sheets folder.
    file: String,
    changed: u64,
    name: String,
    source: Source,
    facts: Facts,
    sheets: Vec<Sheet>,
    groups: Vec<String>,
    /// How much was read and is gone, of a damaged one.
    #[serde(skip_serializing_if = "Option::is_none")]
    damage: Option<Damage>,
    /// Nothing in it could be read.
    bad: bool,
    /// A copy of an unreadable one is kept here.
    back: bool,
    /// What an unreadable one looked like.
    picture: String,
}

#[derive(Clone, Copy, Serialize, Deserialize)]
struct Damage {
    kept: usize,
    lost: usize,
}

/// What the shelf remembers of a file, for when it cannot be read.
#[derive(Default, Serialize, Deserialize)]
struct Seen {
    changed: u64,
    name: String,
    source: Source,
    picture: String,
    book: Option<String>,
}

type AllSeen = BTreeMap<String, Seen>;

#[derive(Serialize, Deserialize)]
pub struct Sheet {
    id: u64,
    #[serde(default)]
    n: String,
    #[serde(default)]
    common: bool,
    #[serde(default)]
    group: String,
    #[serde(default)]
    star: bool,
    #[serde(default)]
    at: f64,
    #[serde(default)]
    tile: String,
}

/// The parts of a sheets file the shelf needs.
#[derive(Deserialize)]
struct Kept {
    scene: KeptScene,
    sheets: Vec<Sheet>,
    #[serde(default)]
    groups: Vec<String>,
    #[serde(default)]
    tiles: BTreeMap<u64, String>,
    #[serde(default)]
    damage: Option<Damage>,
    #[serde(default)]
    book: Option<String>,
}

#[derive(Deserialize)]
struct KeptScene {
    #[serde(default)]
    name: String,
    #[serde(default)]
    source: Source,
    legs: Vec<[f32; 8]>,
    #[serde(default)]
    lines: Vec<Line>,
}

/// A place inside a chosen folder; nothing the page sends can lead out of it.
fn inside(root: &Path, at: &str, ending: &str) -> Result<PathBuf, String> {
    let p = Path::new(at);
    let plain = p.components().all(|c| matches!(c, Component::Normal(_)));
    if at.is_empty() || !plain || p.extension().is_none_or(|e| e != ending) {
        return Err("that is not on the shelf".into());
    }
    Ok(root.join(p))
}

fn named(p: &Path) -> String {
    p.file_name().unwrap_or_default().to_string_lossy().into_owned()
}

/// Everything in a folder that is not hidden, by name.
fn listed(dir: &Path) -> Vec<PathBuf> {
    let all = fs::read_dir(dir).into_iter().flatten().flatten().map(|e| e.path());
    let mut out: Vec<_> = all.filter(|p| !named(p).starts_with('.')).collect();
    out.sort_by_key(|p| named(p).to_lowercase());
    out
}

fn ends(p: &Path, ending: &str) -> bool {
    p.is_file() && p.extension().is_some_and(|e| e == ending)
}

fn when(p: &Path) -> u64 {
    let m = fs::metadata(p).and_then(|m| m.modified()).ok();
    m.and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_millis() as u64)
}

/// One cave in each folder, one level down, as CaveCAD keeps them, and any cave files lying loose.
fn caves(root: &Path) -> Vec<(String, String)> {
    let mut out = vec![];
    for p in listed(root) {
        if ends(&p, CAVE) {
            let name = p.file_stem().unwrap_or_default().to_string_lossy().into_owned();
            out.push((named(&p), name));
        } else if p.is_dir() {
            let name = named(&p);
            let files: Vec<_> = listed(&p).into_iter().filter(|f| ends(f, CAVE)).collect();
            let own = files.iter().find(|f| f.file_stem().is_some_and(|s| *s == *name));
            if let Some(f) = own.or(files.first()) {
                out.push((format!("{name}/{}", named(f)), name));
            }
        }
    }
    out
}

/// A file of which nothing can be read, by what is remembered of it, or else by its name.
fn unreadable(p: &Path, home: &Home, seen: Option<&Seen>) -> File {
    let stem = p.file_stem().unwrap_or_default().to_string_lossy();
    let numbered = stem.rsplit_once(' ').filter(|(_, n)| n.parse::<u32>().is_ok());
    File {
        file: named(p),
        changed: when(p),
        name: seen.map_or(numbered.map_or(&*stem, |(n, _)| n).into(), |s| s.name.clone()),
        source: seen.map(|s| s.source.clone()).unwrap_or_default(),
        facts: Facts::default(),
        sheets: vec![],
        groups: vec![],
        damage: None,
        bad: true,
        back: home.older(&named(p), seen.and_then(|s| s.book.as_deref())).is_some(),
        picture: seen.map(|s| s.picture.clone()).unwrap_or_default(),
    }
}

fn sheets(root: &Path, home: &Home, seen: &mut AllSeen) -> Vec<File> {
    let mut read = |p: &Path| {
        let bytes = read_log(p).ok()?;
        let kept = home.read(&bytes, &named(p));
        let kept = kept.and_then(|t| serde_json::from_str::<Kept>(&t).map_err(|e| e.to_string()));
        let Ok(k) = kept else {
            return Some(unreadable(p, home, seen.get(&named(p))));
        };
        let mut tiles = k.tiles;
        let mut sheets = k.sheets;
        for s in &mut sheets {
            s.tile = tiles.remove(&s.id).unwrap_or_default();
        }
        let changed = when(p);
        if seen.get(&named(p)).is_none_or(|s| s.changed != changed) {
            let last = sheets.iter().filter(|s| !s.common).max_by(|a, b| a.at.total_cmp(&b.at));
            let s = Seen {
                changed,
                name: k.scene.name.clone(),
                source: k.scene.source.clone(),
                picture: last.map(|s| s.tile.clone()).unwrap_or_default(),
                book: k.book,
            };
            seen.insert(named(p), s);
        }
        Some(File {
            file: named(p),
            changed,
            name: k.scene.name,
            source: k.scene.source,
            facts: facts(&k.scene.legs, k.scene.lines.iter().map(|l| (&*l.id, &*l.points))),
            sheets,
            groups: k.groups,
            damage: k.damage.filter(|d| d.lost > 0),
            bad: false,
            back: false,
            picture: String::new(),
        })
    };
    let files: Vec<_> = listed(root).into_iter().filter(|p| ends(p, SHEETS)).collect();
    let out = files.iter().filter_map(|p| read(p)).collect();
    let there: HashSet<_> = files.iter().map(|p| named(p)).collect();
    seen.retain(|n, _| there.contains(n));
    out
}

/// Keeps a damaged file before another takes its place: whatever was in it may still be worth something to someone.
fn set_aside(root: &Path, path: &Path, old: &[u8]) -> Result<(), String> {
    let aside = root.join("Damaged");
    fs::create_dir_all(&aside).map_err(|e| e.to_string())?;
    let mut names = (1..).map(|i| match i {
        1 => named(path),
        i => format!(
            "{} {i}.{SHEETS}",
            path.file_stem().unwrap_or_default().to_string_lossy()
        ),
    });
    let free = names.find(|n| fs::read(aside.join(n)).map_or(true, |b| b == old));
    put(&aside.join(free.ok_or("no free name")?), old)
}

/// Repairs a file from the copy the person gives, or else from the newest one kept here.
fn mend(root: &Path, home: &Home, file: &str, book: Option<&str>, backup: Option<&[u8]>) -> Result<(), String> {
    let path = inside(root, file, SHEETS)?;
    let old = fs::read(&path).map_err(|e| e.to_string())?;
    let new = match backup {
        Some(b) => home.mended(&old, file, b)?,
        None => home.older(file, book).ok_or("No copy of it is kept.")?,
    };
    set_aside(root, &path, &old)?;
    put(&path, &new)?;
    home.remember(&new, file);
    Ok(())
}

/// Writes all of it or nothing, so a full disk never costs the sheets already there.
fn write(root: &Path, home: &Home, file: Option<&str>, name: &str, text: &str) -> Result<String, String> {
    let file = if let Some(f) = file {
        f.to_string()
    } else {
        let bad = |c: char| c.is_control() || "/\\:*?\"<>|".contains(c);
        let clean = name.replace(bad, " ");
        let clean = clean.trim().trim_start_matches('.');
        let clean = if clean.is_empty() { "Cave" } else { clean };
        let mut try_names = (1..).map(|i| match i {
            1 => format!("{clean}.{SHEETS}"),
            i => format!("{clean} {i}.{SHEETS}"),
        });
        try_names.find(|n| !root.join(n).exists()).ok_or("no free name")?
    };
    let path = inside(root, &file, SHEETS)?;
    let there = fs::read(&path).ok();
    let bytes = home.next(there.as_deref(), &file, text)?;
    if let Some(old) = there.filter(|b| home.short(b, &file)) {
        set_aside(root, &path, &old)?;
    }
    put(&path, &bytes)?;
    home.remember(&bytes, &file);
    Ok(file)
}

/// The two folders, as bookmarks.
#[derive(Default, Serialize, Deserialize)]
struct Places {
    caves: Option<String>,
    sheets: Option<String>,
}

fn data(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(name))
}

fn places(app: &AppHandle) -> Places {
    let read = |p: PathBuf| serde_json::from_slice(&fs::read(p).ok()?).ok();
    data(app, "places.json").ok().and_then(read).unwrap_or_default()
}

/// Does `f` in one of the folders. None when it was never chosen or is not there now.
fn at<T>(app: &AppHandle, which: &str, f: impl FnOnce(&Path) -> T) -> Option<T> {
    if crate::check::on() {
        return Some(f(&data(app, &format!("check-{which}")).ok()?));
    }
    let p = places(app);
    let mark = if which == "caves" { p.caves } else { p.sheets };
    files_mac::within(&*files_mac::find(&mark?)?, f)
}

/// Fresh folders with one cave, for a check; never the person's own.
pub fn for_check(app: &AppHandle, sample: &[u8]) -> Result<(), String> {
    for which in ["caves", "sheets"] {
        let dir = data(app, &format!("check-{which}"))?;
        let _ = fs::remove_dir_all(&dir); // none is fine
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    }
    let cave = data(app, "check-caves")?.join("Home Cave");
    fs::create_dir_all(&cave)
        .and_then(|()| fs::write(cave.join("Home Cave.cavecad"), sample))
        .map_err(|e| e.to_string())?;
    // a cave with a photo beside it, made by the check
    let hex = |s: &str| -> Option<Vec<u8>> {
        let two = s.as_bytes().as_chunks::<2>().0.iter();
        two.map(|d| u8::from_str_radix(std::str::from_utf8(d).ok()?, 16).ok())
            .collect()
    };
    let given = std::env::var("STUDIO_PHOTO_CAVE").unwrap_or_default();
    if let [name, photo, bytes] = given.split(' ').collect::<Vec<_>>()[..] {
        let cave = data(app, "check-caves")?.join("Photo Cave");
        fs::create_dir_all(cave.join("images"))
            .and_then(|()| fs::write(cave.join("Photo Cave.cavecad"), hex(bytes).unwrap_or_default()))
            .and_then(|()| fs::write(cave.join(name), hex(photo).unwrap_or_default()))
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Hurts photos of a check, in the sheets files and where they are kept.
pub fn spoil_for_check(app: &AppHandle) {
    let kept = crate::home(app).map(|h| listed(&h.0.join("pictures")));
    let files = data(app, "check-sheets").map(|d| listed(&d));
    for p in kept.unwrap_or_default().iter().chain(&files.unwrap_or_default()) {
        if let Ok(mut b) = fs::read(p) {
            let from = studio_book::pictures::log(&b).len();
            // one byte in each photo or so; the first few stay whole
            for at in (from + 30_000_000 * usize::from(b.len() > 40_000_000) + 100_000..b.len()).step_by(1_000_000) {
                b[at] ^= 0xff;
            }
            let _ = fs::write(p, b);
        }
    }
}

/// Wipes most of every sheets file of a check.
pub fn ruin_for_check(app: &AppHandle) {
    for p in data(app, "check-sheets").map(|d| listed(&d)).unwrap_or_default() {
        if let Ok(mut b) = fs::read(&p) {
            let len = b.len();
            b[len / 10..len * 9 / 10].fill(0);
            let _ = fs::write(&p, b);
        }
    }
}

/// Saves the cave of a check as CaveCAD would: another survey, only the first half of it, or as it was.
pub fn save_for_check(app: &AppHandle, what: &str) {
    let one = include_bytes!("../../../crates/studio-cave/tests/caves/StairstepCave.cavecad");
    let two = include_bytes!("../../../crates/studio-cave/tests/caves/PitfallCave.cavecad");
    let bytes = match what {
        "half" => &two[..two.len() / 2],
        "new" => &two[..],
        _ => &one[..],
    };
    if let Ok(d) = data(app, "check-caves") {
        let _ = fs::write(d.join("Home Cave/Home Cave.cavecad"), bytes);
    }
}

/// Leaves nothing of the sheets files of a check, nor of their newest copies. With `back`, puts the files as they were.
pub fn wreck_for_check(app: &AppHandle, back: bool) {
    let copies = crate::home(app)
        .map(|h| listed(&h.0.join("copies")))
        .unwrap_or_default();
    let sheets = data(app, "check-sheets").map(|d| listed(&d)).unwrap_or_default();
    for p in sheets.iter().filter(|p| ends(p, SHEETS)) {
        let was = p.with_extension("was");
        let _ = if back { fs::copy(was, p) } else { fs::copy(p, was) };
    }
    let newest = copies.into_iter().filter(|p| p.extension().is_none());
    for p in sheets
        .into_iter()
        .filter(|p| ends(p, SHEETS))
        .chain(newest)
        .filter(|_| !back)
    {
        let _ = fs::write(&p, [0; 5000]);
    }
}

fn all_seen(app: &AppHandle) -> AllSeen {
    let read = |p: PathBuf| serde_json::from_slice(&fs::read(p).ok()?).ok();
    data(app, "seen.json").ok().and_then(read).unwrap_or_default()
}

/// Repairs a sheets file, from a copy the person picks or from the newest one kept here. False when cancelled.
#[tauri::command]
pub fn mend_sheets(app: AppHandle, file: String, pick: bool) -> Result<bool, String> {
    let backup = if pick {
        let mtm = MainThreadMarker::new().ok_or("not on the main thread")?;
        let Some(url) = files_mac::ask_sheets(mtm) else {
            return Ok(false);
        };
        Some(files_mac::read(&url)?.0)
    } else {
        None
    };
    let home = crate::home(&app)?;
    let seen = all_seen(&app);
    let book = seen.get(&file).and_then(|s| s.book.as_deref());
    at(&app, "sheets", |root| mend(root, &home, &file, book, backup.as_deref()))
        .ok_or("The sheets folder is not there.")??;
    Ok(true)
}

/// Shows a sheets file in its folder.
#[tauri::command]
pub fn show_sheets(app: AppHandle, file: String) -> Result<(), String> {
    at(&app, "sheets", |root| {
        files_mac::show(&inside(root, &file, SHEETS)?);
        Ok(())
    })
    .ok_or("The sheets folder is not there.")?
}

#[derive(Serialize)]
pub struct Shelf {
    /// The folders' names, once chosen.
    caves_in: Option<String>,
    sheets_in: Option<String>,
    caves: Vec<Found>,
    files: Vec<File>,
}

/// What was read from each cave file, and when that file last changed.
type Known = BTreeMap<String, (u64, Facts)>;

fn known(app: &AppHandle) -> Known {
    let read = |p: PathBuf| serde_json::from_slice(&fs::read(p).ok()?).ok();
    data(app, "shelf-2.json").ok().and_then(read).unwrap_or_default()
}

fn key(root: &Path, path: &str) -> String {
    root.join(path).to_string_lossy().into_owned()
}

#[tauri::command(async)]
pub fn shelf(app: AppHandle) -> Shelf {
    let known = known(&app);
    let found = at(&app, "caves", |root| {
        let one = |(path, name): (String, String)| Found {
            facts: known
                .get(&key(root, &path))
                .filter(|(t, _)| *t == when(&root.join(&path)))
                .map(|(_, f)| f.clone()),
            path,
            name,
        };
        (named(root), caves(root).into_iter().map(one).collect())
    });
    let home = crate::home(&app);
    let kept = at(&app, "sheets", |root| {
        let mut seen = all_seen(&app);
        let stamps = |s: &AllSeen| s.iter().map(|(n, s)| (n.clone(), s.changed)).collect::<Vec<_>>();
        let before = stamps(&seen);
        let files = home.map_or_else(|_| vec![], |h| sheets(root, &h, &mut seen));
        if stamps(&seen) != before
            && let (Ok(p), Ok(t)) = (data(&app, "seen.json"), serde_json::to_vec(&seen))
        {
            let _ = put(&p, &t); // only a picture less, should the file ever break
        }
        (named(root), files)
    });
    let (caves_in, caves) = found.unzip();
    let (sheets_in, files) = kept.unzip();
    Shelf {
        caves_in,
        sheets_in,
        caves: caves.unwrap_or_default(),
        files: files.unwrap_or_default(),
    }
}

/// Reads one cave for its length, depth, outline and people, and remembers them.
#[tauri::command(async)]
pub fn shelf_cave(app: AppHandle, path: String) -> Result<Facts, String> {
    static ONE: Mutex<()> = Mutex::new(());
    let _one = ONE.lock().unwrap();
    let (key, time, bytes) = at(&app, "caves", |root| {
        let p = inside(root, &path, CAVE)?;
        let bytes = fs::read(&p).map_err(|e| e.to_string())?;
        Ok::<_, String>((key(root, &path), when(&p), bytes))
    })
    .ok_or("the caves folder is not there")??;
    let cave = studio_cave::read(&bytes)?;
    let legs: Vec<[f32; 8]> = cave.legs.iter().map(|l| bytemuck::cast(*l)).collect();
    let mut f = facts(&legs, cave.lines.iter().map(|l| (&*l.id, &*l.points)));
    f.people = studio_cave::editors(&bytes).unwrap_or_default();
    let mut all = known(&app);
    all.insert(key, (time, f.clone()));
    let text = serde_json::to_vec(&all).map_err(|e| e.to_string())?;
    let _ = fs::write(data(&app, "shelf-2.json")?, text); // only saves reading it again
    Ok(f)
}

/// A cave from the caves folder, ready to draw.
pub fn read_cave(app: &AppHandle, path: &str, name: &str) -> Result<Scene, String> {
    let bytes = at(app, "caves", |root| {
        fs::read(inside(root, path, CAVE)?).map_err(|e| e.to_string())
    })
    .ok_or("The caves folder is not there.")??;
    let source = Source {
        folder: Some(path.to_string()),
        name: name.to_string(),
        ..Default::default()
    };
    let mut cave = studio_cave::read(&bytes)?;
    let there = |root: &Path, p: &str| picture_beside(root, path, p).is_some_and(|p| p.is_file());
    let mut list = std::mem::take(&mut cave.photos);
    at(app, "caves", |root| {
        list.retain(|p| !p.sha.is_empty() && there(root, &p.path));
    });
    cave.photos.clone_from(&list);
    photos::arrived(app, "", data(app, "beside")?, list, Some(path.into()));
    Ok(Scene::new(cave, name, source))
}

/// When a cave in the folder was last saved. None while it is not there.
pub fn changed(app: &AppHandle, path: &str) -> Option<u64> {
    let t = at(app, "caves", |root| inside(root, path, CAVE).map_or(0, |p| when(&p)))?;
    (t > 0).then_some(t)
}

/// A cave as it is now, to see what changed. The open cave's photos stay as they are.
#[tauri::command(async)]
pub fn peek_cave(app: AppHandle, source: Source) -> Result<Scene, String> {
    let path = source.folder.clone().ok_or("not in the caves folder")?;
    let bytes = at(&app, "caves", |root| {
        fs::read(inside(root, &path, CAVE)?).map_err(|e| e.to_string())
    })
    .ok_or("The caves folder is not there.")??;
    let mut cave = studio_cave::read(&bytes)?;
    at(&app, "caves", |root| {
        cave.photos
            .retain(|p| !p.sha.is_empty() && picture_beside(root, &path, &p.path).is_some_and(|p| p.is_file()));
    });
    let name = source.name.clone();
    Ok(Scene::new(cave, &name, source))
}

/// CaveCAD keeps a cave's photos in `images` beside it.
fn picture_beside(root: &Path, cave: &str, photo: &str) -> Option<PathBuf> {
    beside(root, cave, "images", photo.strip_prefix("images/").unwrap_or(photo))
}

fn beside(root: &Path, cave: &str, folder: &str, file: &str) -> Option<PathBuf> {
    let p = Path::new(file);
    let plain = !file.is_empty() && p.components().all(|c| matches!(c, Component::Normal(_)));
    plain.then_some(inside(root, cave, CAVE).ok()?.parent()?.join(folder).join(p))
}

/// A scanned notebook page as it is on the disk: in `scans` beside the cave, or in the cave's own package.
#[tauri::command(async)]
pub fn scan_page(app: AppHandle, source: Source, page: String) -> Result<tauri::ipc::Response, String> {
    let short = page.strip_prefix("scans/").unwrap_or(&page);
    let found = if let Some(cave) = &source.folder {
        at(&app, "caves", |root| {
            let on_disk = |p| fs::read(beside(root, cave, "scans", p)?).ok();
            let packed = || studio_cave::page(&fs::read(inside(root, cave, CAVE).ok()?).ok()?, &page);
            on_disk(short).or_else(|| on_disk(&page)).or_else(packed)
        })
        .flatten()
    } else {
        let url = source.file.as_deref().and_then(crate::files_mac::find);
        url.and_then(|u| studio_cave::page(&crate::files_mac::read(&u).ok()?.0, &page))
    };
    found.map(tauri::ipc::Response::new).ok_or("not with the cave".into())
}

pub fn cave_photo(app: &AppHandle, cave: &str, photo: &str) -> Option<Vec<u8>> {
    at(app, "caves", |root| fs::read(picture_beside(root, cave, photo)?).ok())?
}

#[tauri::command(async)]
pub fn open_cave(app: AppHandle, path: String, name: String) -> Result<Scene, String> {
    read_cave(&app, &path, &name)
}

#[tauri::command(async)]
pub fn read_sheets(app: AppHandle, file: String) -> Result<String, String> {
    at(&app, "sheets", |root| {
        let bytes = fs::read(inside(root, &file, SHEETS)?).map_err(|e| e.to_string())?;
        let home = crate::home(&app)?;
        home.take_pictures(&bytes);
        home.read(&bytes, &file)
    })
    .ok_or("The sheets folder is not there.")?
}

/// The bytes of a sheets file, while it is there.
pub fn sheets_file(app: &AppHandle, file: &str) -> Option<Vec<u8>> {
    at(app, "sheets", |root| fs::read(inside(root, file, SHEETS).ok()?).ok())?
}

/// Gives back where it was written, or null while there is no folder for it. Without `file` it makes a new one.
#[tauri::command(async)]
pub fn write_sheets(
    app: AppHandle,
    file: Option<String>,
    name: String,
    text: String,
) -> Result<Option<String>, String> {
    let home = crate::home(&app)?;
    at(&app, "sheets", |root| write(root, &home, file.as_deref(), &name, &text)).transpose()
}

/// Asks for the caves folder, or for where to make the sheets folder. False when cancelled.
#[tauri::command]
pub fn choose_folder(app: AppHandle, which: String) -> Result<bool, String> {
    let mtm = MainThreadMarker::new().ok_or("not on the main thread")?;
    let mut p = places(&app);
    if which == "caves" {
        let Some(url) = files_mac::ask_folder(mtm) else {
            return Ok(false);
        };
        p.caves = Some(files_mac::Saved::new(&url, true)?.mark);
    } else {
        let Some(url) = files_mac::ask_new_folder(mtm, "CaveStudio")? else {
            return Ok(false);
        };
        p.sheets = Some(files_mac::Saved::new(&url, false)?.mark);
    }
    let text = serde_json::to_vec(&p).map_err(|e| e.to_string())?;
    fs::write(data(&app, "places.json")?, text).map_err(|e| e.to_string())?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Dir(PathBuf);
    impl Dir {
        fn new(name: &str) -> Self {
            let d = std::env::temp_dir().join(format!("cavestudio-{name}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&d);
            fs::create_dir_all(&d).unwrap();
            Self(d)
        }
    }
    impl Drop for Dir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn finds_caves_as_cavecad_keeps_them() {
        let d = Dir::new("caves");
        for p in [
            "Big Cave/Big Cave.cavecad",
            "Big Cave/An older one.cavecad",
            "Big Cave/backup/Big Cave.cavecad",
            "Renamed/Old name.cavecad",
            "Loose.cavecad",
            ".hidden/x.cavecad",
            "Notes/read me.txt",
        ] {
            let p = d.0.join(p);
            fs::create_dir_all(p.parent().unwrap()).unwrap();
            fs::write(p, "x").unwrap();
        }
        fs::create_dir_all(d.0.join("Big Cave/.cavecad")).unwrap(); // CaveCAD's own cache folder
        let found = caves(&d.0);
        let want = [
            ("Big Cave/Big Cave.cavecad", "Big Cave"),
            ("Loose.cavecad", "Loose"),
            ("Renamed/Old name.cavecad", "Renamed"),
        ];
        assert_eq!(found, want.map(|(a, b)| (a.to_string(), b.to_string())));
    }

    #[test]
    fn keeps_and_lists_sheets() {
        let d = Dir::new("sheets");
        let home = Dir::new("sheets-home");
        let home = Home(home.0.clone());
        let text = r#"{"cavestudio":1,"scene":{"name":"A/B","source":{"folder":"A/A.cavecad"},"legs":[[0,0,0,3,3,4,0,3]],"photos":[]},
            "sheets":[{"id":1,"n":"Shared","common":true,"doc":{}},{"id":2,"n":"Plan","group":"Convention","star":true,"at":5,"doc":{}}],
            "tiles":{"2":"data:x"},"groups":["Convention"]}"#;
        let first = write(&d.0, &home, None, "A/B", text).unwrap();
        assert_eq!(first, "A B.cavestudio");
        assert_eq!(write(&d.0, &home, None, "A/B", text).unwrap(), "A B 2.cavestudio");
        assert_eq!(write(&d.0, &home, Some(&first), "", text).unwrap(), first);
        fs::write(d.0.join("broken.cavestudio"), "{").unwrap();
        let mut seen = AllSeen::new();
        let all = sheets(&d.0, &home, &mut seen);
        assert_eq!(all.len(), 3);
        assert!(all[2].bad && !all[2].back && all[2].name == "broken");
        assert_eq!(seen.len(), 2);
        // one that can no longer be read keeps its cave and picture, and is set aside when a backup takes its place
        let good = fs::read(d.0.join(&first)).unwrap();
        let wreck = || {
            fs::write(d.0.join("A B 2.cavestudio"), [0; 5000]).unwrap();
            fs::write(home.0.join("copies/names.json"), "{}").unwrap(); // or the copy would stand in unasked
        };
        wreck();
        let hurt = &sheets(&d.0, &home, &mut seen)[0];
        assert!(hurt.bad && hurt.name == "A/B" && hurt.picture == "data:x");
        assert!(mend(&d.0, &home, "A B 2.cavestudio", None, None).is_err());
        for n in 1..=2 {
            mend(&d.0, &home, "A B 2.cavestudio", None, Some(&good)).unwrap();
            assert!(!sheets(&d.0, &home, &mut seen)[0].bad);
            assert_eq!(listed(&d.0.join("Damaged")).len(), 1, "round {n}");
            wreck();
        }
        assert_eq!((all[0].facts.length, all[0].sheets[1].tile.as_str()), (5.0, "data:x"));
        assert_eq!(all[0].source.folder.as_deref(), Some("A/A.cavecad"));
        assert_eq!(all[0].sheets[1].group, "Convention");
    }

    #[test]
    fn photos_are_found_beside_their_cave_and_nowhere_else() {
        let find = |photo| picture_beside(Path::new("/c"), "Big/Big.cavecad", photo);
        let scan = |p| beside(Path::new("/c"), "Big/Big.cavecad", "scans", p);
        assert_eq!(scan("t/1.jpg").unwrap(), Path::new("/c/Big/scans/t/1.jpg"));
        assert!(scan("../Big.cavecad").is_none());
        for ok in ["images/a.jpg", "a.jpg"] {
            assert_eq!(find(ok).unwrap(), Path::new("/c/Big/images/a.jpg"));
        }
        assert!(
            ["", "../a.jpg", "images/../../x", "/etc/passwd"]
                .map(find)
                .iter()
                .all(Option::is_none)
        );
    }

    #[test]
    fn nothing_leads_out_of_the_folder() {
        let root = Path::new("/r");
        for p in [
            "../a.cavestudio",
            "/etc/a.cavestudio",
            "a/../../b.cavestudio",
            "",
            "a.txt",
        ] {
            assert!(inside(root, p, SHEETS).is_err(), "{p}");
        }
        assert!(inside(root, "a/b.cavestudio", SHEETS).is_ok());
    }

    #[test]
    fn a_real_cave_at_a_glance() {
        let bytes = include_bytes!("../../../crates/studio-cave/tests/caves/StairstepCave.cavecad");
        let cave = studio_cave::read(bytes).unwrap();
        let mut legs: Vec<[f32; 8]> = cave.legs.iter().map(|l| bytemuck::cast(*l)).collect();
        let f = facts(&legs, [].into_iter());
        assert!(f.length > 1000.0 && f.depth > 50.0 && f.lines.len() == legs.len());
        // the same after a trip through a sheets file, and different once the survey changes
        let back: Vec<[f32; 8]> = serde_json::from_str(&serde_json::to_string(&legs).unwrap()).unwrap();
        assert_eq!(facts(&back, [].into_iter()), f);
        let line = [[1.0, 2.0, 0.0]];
        assert_ne!(facts(&back, [("a", &line[..])].into_iter()).sign, f.sign);
        let zero = [[1.0, 2.0, -0.0]];
        assert_eq!(
            facts(&back, [("a", &line[..])].into_iter()),
            facts(&back, [("a", &zero[..])].into_iter())
        );
        legs[3][4] += 1.0;
        assert_ne!(facts(&legs, [].into_iter()).sign, f.sign);
        studio_cave::editors(bytes).unwrap();
    }
}
