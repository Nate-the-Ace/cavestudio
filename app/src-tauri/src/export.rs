//! Exported files. The page says what is on them, piece by piece; each is put together out of sight and copied to where
//! the person chose only once it is whole, so a failed or stopped export never leaves half a file, or harms the one that
//! was there.

use crate::{check, files_mac, fonts_mac};
use objc2::MainThreadMarker;
use std::fs;
use std::io::BufWriter;
use std::path::PathBuf;
use std::sync::Mutex;
use studio_export::{Colors, File, Kind, Page, Place, Shape};
use tauri::ipc::{InvokeBody, Request};

struct Job {
    kind: Kind,
    gray: bool,
    print: bool,
    to: Vec<PathBuf>,
    /// The file in hand, and where it is put together.
    now: Option<(usize, File<BufWriter<fs::File>>, PathBuf)>,
    done: Vec<PathBuf>,
}

impl Drop for Job {
    fn drop(&mut self) {
        if let Some((_, _, p)) = self.now.take() {
            let _ = fs::remove_file(p);
        }
    }
}

static JOB: Mutex<Option<Job>> = Mutex::new(None);
/// The files of the last finished export, to show.
static LAST: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());

fn with<T>(f: impl FnOnce(&mut Job) -> Result<T, String>) -> Result<T, String> {
    let mut job = JOB.lock().map_err(|e| e.to_string())?;
    f(job.as_mut().ok_or("no export under way")?)
}

fn file<T>(f: impl FnOnce(&mut File<BufWriter<fs::File>>) -> std::io::Result<T>) -> Result<T, String> {
    with(|j| f(&mut j.now.as_mut().ok_or("no file open")?.1).map_err(|e| e.to_string()))
}

fn ending(kind: Kind) -> &'static str {
    match kind {
        Kind::Pdf => "pdf",
        Kind::Png => "png",
        Kind::Jpeg => "jpg",
        Kind::Tiff => "tif",
        Kind::Svg => "svg",
    }
}

/// A name any computer can hold.
fn plain(name: &str) -> String {
    let s: String = name
        .chars()
        .map(|c| {
            if c.is_control() || r#"/\:*?"<>|"#.contains(c) {
                '-'
            } else {
                c
            }
        })
        .take(120)
        .collect();
    let s = s.trim().trim_matches('.').trim();
    if s.is_empty() { "Sheet".into() } else { s.into() }
}

/// `name` in `dir`, or with a number after it when that is taken.
fn free(dir: &std::path::Path, name: &str, end: &str, taken: &[PathBuf]) -> PathBuf {
    (1..)
        .map(|n| {
            dir.join(if n == 1 {
                format!("{name}.{end}")
            } else {
                format!("{name} {n}.{end}")
            })
        })
        .find(|p| !p.exists() && !taken.contains(p))
        .expect("there is always a next number")
}

/// Asks where the files go. False when cancelled.
#[tauri::command]
pub fn out_begin(kind: Kind, gray: bool, print: bool, names: Vec<String>) -> Result<bool, String> {
    let end = ending(kind);
    let names: Vec<String> = names.iter().map(|n| plain(n)).collect();
    let mut to = Vec::new();
    if check::on() {
        let dir = std::env::temp_dir().join("export-check");
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        to.extend(names.iter().map(|n| dir.join(format!("{n}.{end}"))));
    } else {
        let mtm = MainThreadMarker::new().ok_or("not on the main thread")?;
        match names.as_slice() {
            [] => return Err("nothing to export".into()),
            [one] => match files_mac::ask_export(mtm, one, end) {
                Some(p) => to.push(p),
                None => return Ok(false),
            },
            _ => {
                let Some(dir) = files_mac::ask_export_folder(mtm) else {
                    return Ok(false);
                };
                for n in &names {
                    let p = free(&dir, n, end, &to);
                    to.push(p);
                }
            }
        }
    }
    *JOB.lock().map_err(|e| e.to_string())? = Some(Job {
        kind,
        gray,
        print,
        to,
        now: None,
        done: Vec::new(),
    });
    Ok(true)
}

#[tauri::command(async)]
pub fn out_file(at: usize) -> Result<(), String> {
    with(|j| {
        if at >= j.to.len() || j.now.is_some() {
            return Err("no such file".into());
        }
        let colors = match (j.gray, j.print) {
            (true, _) => Colors::Gray,
            (_, true) => Colors::Print(Box::new(fonts_mac::inks())),
            _ => Colors::Screen,
        };
        let temp = std::env::temp_dir().join(format!("export-{}-{at}", std::process::id()));
        let out = fs::File::create(&temp).map_err(|e| e.to_string())?;
        let f = File::new(
            BufWriter::with_capacity(1 << 20, out),
            j.kind,
            colors,
            Box::new(fonts_mac::MacLetters),
        )
        .map_err(|e| e.to_string())?;
        j.now = Some((at, f, temp));
        Ok(())
    })
}

#[tauri::command(async)]
pub fn out_page(page: Page) -> Result<(), String> {
    file(|f| f.page(page))
}

/// A painted piece: its dots as they are, and where it goes beside them.
#[tauri::command(async)]
pub fn out_piece(request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(dots) = request.body() else {
        return Err("no picture".into());
    };
    let place = request
        .headers()
        .get("place")
        .and_then(|v| v.to_str().ok())
        .ok_or("no place for it")?;
    let place: Place = serde_json::from_str(place).map_err(|e| e.to_string())?;
    file(|f| f.piece(&place, dots))
}

#[tauri::command(async)]
pub fn out_shapes(shapes: Vec<Shape>) -> Result<(), String> {
    file(|f| f.shapes(&shapes))
}

#[tauri::command(async)]
pub fn out_markup(text: String) -> Result<(), String> {
    file(|f| f.markup(&text))
}

/// Finishes the file in hand and puts it where it belongs. True once it was the last.
#[tauri::command(async)]
pub fn out_close() -> Result<bool, String> {
    let mut held = JOB.lock().map_err(|e| e.to_string())?;
    let j = held.as_mut().ok_or("no export under way")?;
    let (at, f, temp) = j.now.take().ok_or("no file open")?;
    let to = j.to[at].clone();
    let whole = f.finish().map(drop).and_then(|()| {
        let was = to.exists();
        fs::copy(&temp, &to).map(drop).inspect_err(|_| {
            if !was {
                let _ = fs::remove_file(&to);
            }
        })
    });
    let _ = fs::remove_file(temp);
    whole.map_err(|e| e.to_string())?;
    j.done.push(to);
    if j.done.len() < j.to.len() {
        return Ok(false);
    }
    *LAST.lock().map_err(|e| e.to_string())? = std::mem::take(&mut j.done);
    *held = None;
    Ok(true)
}

/// Stops. Files already finished stay.
#[tauri::command(async)]
pub fn out_drop() {
    if let Ok(mut j) = JOB.lock() {
        *j = None;
    }
}

/// Shows the last export in the Finder.
#[tauri::command]
pub fn out_show() {
    if let Ok(l) = LAST.lock()
        && let Some(p) = l.first()
    {
        files_mac::show(p);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_any_computer_can_hold() {
        assert_eq!(plain("Big Pit: A/B?"), "Big Pit- A-B-");
        assert_eq!(plain(" .. "), "Sheet");
        let dir = std::env::temp_dir();
        let one = free(&dir, "no such sheet", "pdf", &[]);
        assert_eq!(
            free(&dir, "no such sheet", "pdf", &[one]),
            dir.join("no such sheet 2.pdf")
        );
    }

    /// Writes real files from what the export screen sent to a listener in a browser, for looking at them without the app:
    /// `EXPORT_LOG=<folder> cargo test -p <app> replay -- --ignored`.
    #[test]
    #[ignore = "needs a recorded export"]
    fn replay() {
        let dir = PathBuf::from(std::env::var("EXPORT_LOG").expect("EXPORT_LOG"));
        let steps = fs::read_to_string(dir.join("steps.jsonl")).expect("steps");
        let (mut kind, mut gray, mut print, mut names) = (Kind::Pdf, false, false, Vec::<String>::new());
        let mut now: Option<File<BufWriter<fs::File>>> = None;
        for line in steps.lines() {
            let s: serde_json::Value = serde_json::from_str(line).expect("a step");
            let (n, v) = (s["n"].as_str().expect("its name"), &s["v"]);
            let f = now.as_mut();
            match n {
                "begin" => {
                    kind = serde_json::from_value(v["kind"].clone()).expect("a kind");
                    (gray, print) = (v["gray"] == true, v["print"] == true);
                    names = serde_json::from_value(v["names"].clone()).expect("names");
                }
                "file" => {
                    let name = plain(&names[v["at"].as_u64().expect("which") as usize]);
                    let out = fs::File::create(dir.join(format!("{name}.{}", ending(kind)))).expect("a file");
                    let colors = match (gray, print) {
                        (true, _) => Colors::Gray,
                        (_, true) => Colors::Print(Box::new(fonts_mac::inks())),
                        _ => Colors::Screen,
                    };
                    now = Some(
                        File::new(BufWriter::new(out), kind, colors, Box::new(fonts_mac::MacLetters)).expect("begun"),
                    );
                }
                "page" => f
                    .expect("open")
                    .page(serde_json::from_value(v.clone()).expect("a page"))
                    .expect("page"),
                "piece" => {
                    let dots = fs::read(dir.join(s["dots"].as_str().expect("dots"))).expect("dots");
                    let place: Place = serde_json::from_value(v.clone()).expect("a place");
                    f.expect("open").piece(&place, &dots).expect("piece");
                }
                "shapes" => {
                    let shapes: Vec<Shape> = serde_json::from_value(v.clone()).expect("shapes");
                    f.expect("open").shapes(&shapes).expect("shapes");
                }
                "markup" => f.expect("open").markup(v.as_str().expect("markup")).expect("markup"),
                "close" => drop(now.take().expect("open").finish().expect("whole")),
                _ => {}
            }
        }
    }
}
