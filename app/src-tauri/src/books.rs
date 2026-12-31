//! Sheets on the disk. The open ones are a live log, so each step is safe as soon as it is made. A saved file is that log
//! with its history, and a copy of it is kept with the app's own data to repair the file from.

use std::fs;
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};
use studio_book::pictures::{self, Pictures};
use studio_book::{Book, id_of, is_book};

/// The log of the open sheets, once there is one.
static WORK: Mutex<Option<Book>> = Mutex::new(None);

/// How many days' older copies of a file are kept.
const OLDER: usize = 7;
const DAY: i64 = 86_400_000;

fn text(e: std::io::Error) -> String {
    e.to_string()
}

fn work() -> MutexGuard<'static, Option<Book>> {
    // what a failed step left is replaced by the next one
    WORK.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
}

fn now() -> Option<i64> {
    Some(SystemTime::now().duration_since(UNIX_EPOCH).ok()?.as_millis() as i64)
}

/// Puts all of it in place of what is there, or nothing.
pub fn put(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let mut part = path.as_os_str().to_owned();
    part.push(".part");
    let part = PathBuf::from(part);
    fs::File::create(&part)
        .and_then(|mut f| f.write_all(bytes).and_then(|()| f.sync_all()))
        .and_then(|()| fs::rename(&part, path))
        .map_err(text)
}

/// A sheets file without its photos, which may be large. All of it when its end does not say where they begin.
pub fn read_log(path: &Path) -> std::io::Result<Vec<u8>> {
    let mut f = fs::File::open(path)?;
    let len = f.metadata()?.len();
    let mut end = vec![];
    f.seek(SeekFrom::Start(len.saturating_sub(pictures::TAIL)))?;
    f.read_to_end(&mut end)?;
    let log = pictures::begins(&end).filter(|at| *at <= len).unwrap_or(len);
    let mut out = vec![];
    f.seek(SeekFrom::Start(0))?;
    f.take(log).read_to_end(&mut out)?;
    Ok(out)
}

/// Where this app keeps its logs.
pub struct Home(pub PathBuf);

impl Home {
    fn live(&self) -> PathBuf {
        self.0.join("work.cavestudio")
    }

    fn copies(&self) -> PathBuf {
        self.0.join("copies")
    }

    /// The copy of a book. The name comes from a file, so only letters and digits of it count.
    fn copy(&self, id: &str) -> PathBuf {
        let id: String = id.chars().filter(char::is_ascii_alphanumeric).take(64).collect();
        self.copies().join(id)
    }

    /// Reads a sheets file, with the kept copies to help when it is damaged. `name` finds the copy of a file of which
    /// nothing is left.
    fn open(&self, bytes: &[u8], name: &str) -> Result<(Book, Option<studio_cave::Damage>), String> {
        let bytes = pictures::log(bytes);
        if let Ok((b, None)) = Book::read(bytes, &[], None) {
            return Ok((b, None));
        }
        Book::read(bytes, &self.others(), self.twin(name).as_deref())
    }

    /// Where a photo that was ever placed is kept. They are never removed: a step of some file may need one.
    fn picture_at(&self, sha: &str) -> Option<PathBuf> {
        pictures::is_name(sha).then(|| self.0.join("pictures").join(sha))
    }

    /// A placed photo at print size, if it is whole.
    pub fn picture(&self, sha: &str) -> Option<Vec<u8>> {
        pictures::of(&fs::read(self.picture_at(sha)?).ok()?).remove(sha)
    }

    /// Keeps a placed photo. One that is there and whole is left alone.
    pub fn keep_picture(&self, sha: &str, jpeg: Vec<u8>) -> Result<(), String> {
        let Some(path) = self.picture_at(sha).filter(|_| self.picture(sha).is_none()) else {
            return Ok(());
        };
        fs::create_dir_all(self.0.join("pictures")).map_err(text)?;
        put(
            &path,
            &pictures::with(vec![], &Pictures::from([(sha.to_string(), jpeg)])),
        )
    }

    /// The small picture of a kept photo. None if the photo itself is no longer whole, so that this shows.
    pub fn small(&self, sha: &str, make: impl FnOnce(&[u8]) -> Option<Vec<u8>>) -> Option<Vec<u8>> {
        let path = self.0.join("small").join(pictures::is_name(sha).then_some(sha)?);
        let photo = self.picture(sha)?;
        if let Ok(b) = fs::read(&path) {
            return Some(b);
        }
        let b = make(&photo)?;
        let kept = fs::create_dir_all(self.0.join("small")).map_err(text);
        if let Err(e) = kept.and_then(|()| put(&path, &b)) {
            eprintln!("small photo not kept: {e}");
        }
        Some(b)
    }

    /// Takes over the photos a file brings, so they can be drawn.
    pub fn take_pictures(&self, file: &[u8]) {
        for (sha, p) in pictures::of(file) {
            if let Err(e) = self.keep_picture(&sha, p) {
                eprintln!("photo not kept: {e}");
            }
        }
    }

    /// Photos of the open work that are not kept yet.
    pub fn missing(&self) -> Vec<String> {
        let all = work().as_ref().map(Book::photos).unwrap_or_default();
        let there = |s: &String| self.picture_at(s).is_some_and(|p| p.is_file()); // after every step, so only a look
        all.into_iter().filter(|s| !there(s)).collect()
    }

    /// The file for a book: its log and every photo it ever had.
    /// `there` is the file as it was, for a photo that is no longer whole here.
    fn file(&self, book: &Book, there: Option<&[u8]>) -> Result<Vec<u8>, String> {
        let log = book.bytes()?;
        let photos = book.photos();
        let find = |s: &String| Some((s.clone(), self.picture(s)?));
        let mut all: Pictures = photos.iter().filter_map(find).collect();
        if all.len() < photos.len() {
            for (sha, p) in there.map(pictures::of).unwrap_or_default() {
                if photos.contains(&sha) && !all.contains_key(&sha) {
                    self.keep_picture(&sha, p.clone())?;
                    all.insert(sha, p);
                }
            }
        }
        let len = log.len();
        let file = pictures::with(log, &all);
        if pictures::log(&file).len() != len || !pictures::names(&file).iter().eq(all.keys()) {
            return Err("The photos could not be put in the file, so the old one was left as it is.".into());
        }
        Ok(file)
    }

    /// The newest copy of every file, and the open work.
    fn others(&self) -> Vec<Vec<u8>> {
        let files = fs::read_dir(self.copies())
            .into_iter()
            .flatten()
            .flatten()
            .map(|f| f.path());
        let mut others: Vec<Vec<u8>> = files
            .filter(|p| p.extension().is_none())
            .filter_map(|p| fs::read(p).ok())
            .collect();
        others.extend(fs::read(self.live()).ok());
        others
    }

    /// The book a file of this name held when it was last written here.
    fn id_by_name(&self, name: &str) -> Option<String> {
        let names = fs::read(self.copies().join("names.json")).ok()?;
        let names: serde_json::Value = serde_json::from_slice(&names).ok()?;
        Some(names.get(name)?.as_str()?.to_string())
    }

    fn twin(&self, name: &str) -> Option<Vec<u8>> {
        fs::read(self.copy(&self.id_by_name(name)?)).ok()
    }

    /// The newest copy that is still whole, of a file of which nothing can be read. `id` is its book, where known.
    pub fn older(&self, name: &str, id: Option<&str>) -> Option<Vec<u8>> {
        let id = self.id_by_name(name).or(id.map(String::from))?;
        let newest = fs::read(self.copy(&id)).ok();
        let days = self.days(&id).into_iter().rev().filter_map(|p| fs::read(p).ok());
        let whole = |b: Vec<u8>| match Book::read(&b, &[], None) {
            Ok((book, None)) => self.file(&book, None).ok(),
            _ => None,
        };
        newest.into_iter().chain(days).find_map(whole)
    }

    /// The copies of a book from earlier days, oldest first.
    fn days(&self, id: &str) -> Vec<PathBuf> {
        let base = self.copy(id);
        let day = |p: &Path| p.extension()?.to_str()?.parse::<i64>().ok();
        let all = fs::read_dir(self.copies()).into_iter().flatten().flatten();
        let mut all: Vec<_> = all
            .map(|f| f.path())
            .filter(|p| p.file_stem() == base.file_name())
            .filter_map(|p| Some((day(&p)?, p)))
            .collect();
        all.sort();
        all.into_iter().map(|(_, p)| p).collect()
    }

    /// A damaged file with what it has lost filled in from a copy the person gives. Of a file with nothing left, the
    /// copy takes the place.
    pub fn mended(&self, bytes: &[u8], name: &str, backup: &[u8]) -> Result<Vec<u8>, String> {
        self.take_pictures(bytes);
        self.take_pictures(backup);
        let (copy, _) = Book::read(pictures::log(backup), &[], None)?;
        let Ok((_, damage)) = self.open(bytes, name) else {
            return self.file(&copy, Some(bytes));
        };
        let lost = damage.map_or(0, |d| d.lost);
        let mut others = self.others();
        others.push(copy.bytes()?);
        let (book, damage) = Book::read(pictures::log(bytes), &others, self.twin(name).as_deref())?;
        if damage.map_or(0, |d| d.lost) >= lost {
            return Err("What is missing is not in that copy.".into());
        }
        self.file(&book, Some(bytes))
    }

    /// What the page gets. It hears about damage in `damage`.
    pub fn read(&self, bytes: &[u8], name: &str) -> Result<String, String> {
        if !is_book(bytes) {
            return String::from_utf8(bytes.to_vec()).map_err(|_| "It is damaged.".into()); // from before there were logs
        }
        let (b, damage) = self.open(bytes, name)?;
        let Some(d) = damage else { return Ok(b.text()) };
        let mut p: serde_json::Value = serde_json::from_str(&b.text()).map_err(|e| e.to_string())?;
        p["damage"] = serde_json::json!(d);
        Ok(p.to_string())
    }

    /// True for a file that has lost something for good, or all of it.
    pub fn short(&self, bytes: &[u8], name: &str) -> bool {
        if serde_json::from_slice::<serde_json::Value>(bytes).is_ok() {
            return false; // from before there were logs
        }
        self.open(bytes, name)
            .map_or(true, |(_, d)| d.is_some_and(|d| d.lost > 0))
    }

    /// The new file for `sheets`: the history of the file that is `there` and of the open work, and then what differs.
    /// Fails before anything is written when it would not read back the same.
    pub fn next(&self, there: Option<&[u8]>, name: &str, sheets: &str) -> Result<Vec<u8>, String> {
        let id = id_of(sheets);
        let mut book = Book::new(id.clone())?;
        if let Some((old, _)) = there.filter(|b| is_book(b)).and_then(|b| self.open(b, name).ok())
            && (id.is_none() || id.as_deref() == Some(old.id()))
        {
            book = old;
        }
        if let Some(w) = work().as_ref().filter(|w| w.id() == book.id()) {
            book.join(w)?;
        }
        book.update(sheets, now())?;
        self.file(&book, there)
    }

    /// Keeps a copy of a file that was just written. Missing one is no reason to say that saving failed.
    pub fn remember(&self, bytes: &[u8], name: &str) {
        let bytes = pictures::log(bytes); // the photos are kept once for all copies
        let Ok((b, None)) = Book::read(bytes, &[], None) else {
            return;
        };
        let list = self.copies().join("names.json");
        let names = fs::read(&list).ok().and_then(|t| serde_json::from_slice(&t).ok());
        let mut names: serde_json::Map<String, serde_json::Value> = names.unwrap_or_default();
        names.insert(name.to_string(), b.id().into());
        let _ = fs::create_dir_all(self.copies())
            .map_err(text)
            .and_then(|()| put(&self.copy(b.id()), bytes))
            .and_then(|()| {
                let day = self.copy(b.id()).with_extension((now().unwrap_or(0) / DAY).to_string());
                put(&day, bytes)?;
                let days = self.days(b.id());
                let old = &days[..days.len().saturating_sub(OLDER)];
                old.iter().try_for_each(|p| fs::remove_file(p).map_err(text))
            })
            .and_then(|()| put(&list, &serde_json::to_vec(&names).unwrap_or_default()));
    }

    /// Records the open sheets as they are now. `from` gives the file they came from, wanted when a book is new here.
    pub fn keep(&self, sheets: &str, from: impl FnOnce() -> Option<Vec<u8>>) -> Result<(), String> {
        let id = id_of(sheets).ok_or("the sheets have no name")?;
        let mut open = work();
        if open.as_ref().is_none_or(|w| w.id() != id) {
            *open = None;
            let path = self.live();
            let mut book = Book::resume(&path).filter(|b| b.id() == id);
            if book.is_none() {
                // the last work stays beside it until the next change of sheets
                let _ = fs::rename(&path, self.0.join("work before.cavestudio"));
                let _ = fs::remove_file(self.0.join("work.cavestudio-journal"));
                let old = from().filter(|b| is_book(b)).and_then(|b| self.open(&b, "").ok());
                let start = old.map(|o| o.0).filter(|b| b.id() == id);
                book = Some(start.map_or_else(|| Book::new(Some(id)), Ok)?.live(&path)?);
            }
            *open = book;
        }
        let Some(w) = open.as_mut() else { return Ok(()) };
        let done = w.update(sheets, now());
        if done.is_err() {
            *open = None; // start again from the disk next time
        }
        done.map(|_| ())
    }

    /// The steps of the open sheets, oldest first.
    pub fn steps() -> Vec<studio_book::Told> {
        work().as_ref().map(Book::steps).unwrap_or_default()
    }

    /// The open sheets as they were after a step.
    pub fn then(to: u64) -> Option<String> {
        Some(work().as_ref()?.at(to))
    }

    /// The sheets that were open last time.
    pub fn last(&self) -> Option<String> {
        self.read(&fs::read(self.live()).ok()?, "").ok()
    }

    /// Forgets the open sheets, for a check.
    pub fn clear(&self) {
        *work() = None;
        let _ = fs::remove_dir_all(&self.0);
        let _ = fs::create_dir_all(&self.0);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sheets(id: &str, name: &str) -> String {
        format!(
            r#"{{"cavestudio":1,"book":"{id}","scene":{{"name":"A","legs":[],"stations":[],"photos":[]}},"sheets":[{{"id":1,"n":"{name}","doc":{{"layers":[{{"items":[{{"id":2,"t":"text","s":"{name}"}}]}}]}}}}]}}"#
        )
    }

    /// One test, because the open work is one for the whole app.
    #[test]
    fn a_life_of_a_file() {
        let dir = std::env::temp_dir().join(format!("cavestudio-books-{}", std::process::id()));
        let home = Home(dir.clone());
        home.clear();
        for n in ["one", "two", "three"] {
            home.keep(&sheets("b1", n), || None).unwrap();
        }
        assert!(home.last().unwrap().contains("three"));
        let told = Home::steps();
        assert_eq!(told.len(), 3);
        assert!(Home::then(told[1].to).unwrap().contains("two"));
        let file = home.next(None, "A.cavestudio", &sheets("b1", "three")).unwrap();
        home.remember(&file, "A.cavestudio");
        let steps = |b: &[u8]| Book::read(b, &[], None).unwrap().0.moments().len();
        assert_eq!(steps(&file), 3, "saving keeps the history");

        // other sheets, then these again from their file: the history goes on
        home.keep(&sheets("b2", "other"), || None).unwrap();
        home.keep(&sheets("b1", "four"), || Some(file.clone())).unwrap();
        let file = home.next(Some(&file), "A.cavestudio", &sheets("b1", "four")).unwrap();
        assert_eq!(steps(&file), 4);
        home.remember(&file, "A.cavestudio");
        home.keep(&sheets("b2", "other"), || None).unwrap();

        // wiped out completely, and only its name is left to go by
        let back = home.read(&vec![0; file.len()], "A.cavestudio").unwrap();
        assert!(back.contains("four") && back.contains(r#""lost":0"#));
        assert!(home.read(&vec![0; file.len()], "B.cavestudio").is_err());
        assert!(
            home.short(&vec![0; file.len()], "B.cavestudio"),
            "set aside before anything is written over it"
        );
        // its newest copy is bad too: an older day's stands in, also when only the book is known
        let copy = home.copy("b1");
        let days = |n: usize| assert_eq!(home.days("b1").len(), n);
        days(1);
        for d in 1..=9 {
            fs::copy(&copy, copy.with_extension(d.to_string())).unwrap();
        }
        home.remember(&file, "A.cavestudio");
        days(OLDER);
        fs::write(&copy, b"junk").unwrap();
        assert!(home.read(&vec![0; file.len()], "A.cavestudio").is_err());
        assert_eq!(steps(&home.older("A.cavestudio", None).unwrap()), 4);
        assert_eq!(steps(&home.older("moved", Some("b1")).unwrap()), 4);
        assert!(home.older("moved", None).is_none());
        // a backup the person has
        assert_eq!(steps(&home.mended(&[0; 99], "moved", &file).unwrap()), 4);
        assert!(home.mended(&[0; 99], "moved", b"junk").is_err());
        home.remember(&file, "A.cavestudio");
        // a third gone: what is missing comes from the copy
        let mut bad = file.clone();
        bad[file.len() / 4..file.len() * 2 / 3].fill(0);
        let back = home.read(&bad, "renamed.cavestudio").unwrap();
        // (so small a file may have mended itself, and then there is nothing to tell)
        assert!(back.contains("four") && (!back.contains("damage") || back.contains(r#""lost":0"#)));
        // saving over it keeps the history too
        assert_eq!(steps(&home.next(Some(&bad), "", &sheets("b1", "four")).unwrap()), 4);
        // a damaged log of the open work
        fs::write(home.live(), &bad).unwrap();
        assert!(home.last().unwrap().contains("four"));
        assert!(home.read(b"{\"old\":1}", "").unwrap().contains("old"));
        // a long history with a piece gone and no copy here: a backup fills it in, another file's does not
        home.clear();
        for n in 0..400 {
            home.keep(&sheets("b3", &format!("step {n} {}", n * 7919)), || None)
                .unwrap();
        }
        let whole = home.next(None, "L", &sheets("b3", "end")).unwrap();
        home.clear();
        let mut bad = whole.clone();
        bad[whole.len() / 3..whole.len() * 2 / 3].fill(0);
        assert!(home.short(&bad, "L"));
        assert!(home.mended(&bad, "L", &file).is_err());
        let back = home.mended(&bad, "L", &whole).unwrap();
        assert!(!home.short(&back, "L"));
        assert_eq!(steps(&back), steps(&whole));
        // a photo is in the file for good, also once it is off the sheet, and comes along to another computer
        home.clear();
        let sha = "ab".repeat(32);
        let shot = |more: &str| sheets("b4", "x").replace(r#"{"id":2,"#, &format!(r#"{more}{{"id":2,"#));
        let with = shot(&format!(r#"{{"id":3,"t":"photo","sha":"{sha}"}},"#));
        home.keep(&with, || None).unwrap();
        assert_eq!(home.missing(), std::slice::from_ref(&sha));
        home.keep_picture(&sha, vec![5; 9000]).unwrap();
        assert!(home.missing().is_empty());
        home.keep(&shot(""), || None).unwrap();
        let file = home.next(None, "P", &shot("")).unwrap();
        home.clear();
        assert!(home.picture(&sha).is_none());
        home.take_pictures(&file);
        assert_eq!(home.picture(&sha).unwrap(), vec![5; 9000]);
        home.keep(&shot(""), || Some(file.clone())).unwrap();
        assert!(Home::then(Home::steps()[0].to).unwrap().contains(&sha));
        // the kept one goes bad: the file has it still
        fs::write(home.picture_at(&sha).unwrap(), b"junk").unwrap();
        let next = home.next(Some(&file), "P", &sheets("b4", "y")).unwrap();
        assert_eq!(pictures::of(&next).len(), 1);
        // the file's own copy goes bad: the kept one fills it in
        let mut bad = file.clone();
        let hit = pictures::log(&file).len() + 500;
        bad[hit] ^= 1;
        assert!(pictures::of(&bad).is_empty() && home.read(&bad, "P").unwrap().contains("b4"));
        assert_eq!(pictures::of(&home.next(Some(&bad), "P", &shot("")).unwrap()).len(), 1);
        home.remember(&next, "P");
        fs::write(dir.join("P"), &next).unwrap();
        assert_eq!(read_log(&dir.join("P")).unwrap(), pictures::log(&next));
        fs::write(dir.join("P"), b"{}").unwrap();
        assert_eq!(read_log(&dir.join("P")).unwrap(), b"{}");
        assert_eq!(pictures::of(&home.older("P", None).unwrap()).len(), 1);
        *work() = None;
        fs::remove_dir_all(dir).unwrap();
    }
}
