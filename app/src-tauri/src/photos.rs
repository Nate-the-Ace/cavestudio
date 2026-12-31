//! Station photos of the open server cave. Each is fetched the first time it is seen, then kept on this computer.

use crate::{Open, server};
use objc2_core_foundation::{CFBoolean, CFData, CFDictionary, CFMutableData, CFNumber, CFString, CFType};
use objc2_image_io::*;
use std::path::PathBuf;
use std::sync::{Condvar, Mutex};
use studio_book::pictures::name_of;
use studio_cave::Photo;
use tauri::http::{Request, Response};
use tauri::{AppHandle, Manager, UriSchemeContext, UriSchemeResponder, Wry};

/// Longest side of the small picture, in pixels.
const SMALL: i32 = 480;
/// And of the one for the sheet: sharp to about 13 inches at 300 dots an inch.
const LARGE: i32 = 4096;

/// The open server cave's photos.
pub struct Shown {
    cave: String,
    folder: PathBuf,
    list: Vec<Photo>,
    /// Where a cave from the caves folder is; its pictures are beside it, and are only read.
    beside: Option<String>,
}

/// The cave's survey arrived or changed. Pictures no longer in the cave are removed from this computer.
pub fn arrived(app: &AppHandle, cave: &str, folder: PathBuf, list: Vec<Photo>, beside: Option<String>) {
    if let Err(e) = std::fs::create_dir_all(&folder) {
        eprintln!("photos not kept: {e}");
    }
    for f in std::fs::read_dir(&folder).into_iter().flatten().flatten() {
        let name = f.file_name().to_string_lossy().into_owned();
        if !list.iter().any(|p| !p.sha.is_empty() && name.starts_with(&p.sha)) {
            let _ = std::fs::remove_file(f.path());
        }
    }
    let shown = Shown {
        cave: cave.into(),
        folder,
        list,
        beside,
    };
    *app.state::<Open>().photos.lock().unwrap() = Some(shown);
}

/// Answers the page's `cavephoto://localhost/<sha>` with a small JPEG, and `cavephoto://localhost/large/<sha>` with one
/// for the sheet.
pub fn serve(ctx: UriSchemeContext<'_, Wry>, request: Request<Vec<u8>>, answer: UriSchemeResponder) {
    let app = ctx.app_handle().clone();
    std::thread::spawn(move || {
        let sha = request.uri().path().trim_matches('/').to_string();
        let r = Response::builder().header("Access-Control-Allow-Origin", "tauri://localhost"); // the page's
        let r = match turn(|| match sha.strip_prefix("large/") {
            Some(sha) => large(&app, sha),
            None => small(&app, &sha),
        }) {
            Ok(jpeg) => r.header("Content-Type", "image/jpeg").body(jpeg),
            Err(_) => r.status(404).body(Vec::new()),
        };
        answer.respond(r.expect("a plain answer"));
    });
}

/// The picture for the sheet. One that was ever placed is kept with the sheets, whatever becomes of it in the cave.
fn large(app: &AppHandle, sha: &str) -> Result<Vec<u8>, String> {
    if let Some(p) = crate::home(app)?.picture(sha) {
        return Ok(p);
    }
    shrink(&whole(app, sha)?.0, LARGE).ok_or("not a picture".into())
}

/// Copies the photos of the open sheets that are not kept with them yet.
pub fn place(app: &AppHandle, missing: Vec<String>) {
    for sha in missing {
        let kept = turn(|| large(app, &sha)).and_then(|p| crate::home(app)?.keep_picture(&sha, p));
        if let Err(e) = kept {
            eprintln!("photo not kept with the sheets: {e}");
        }
    }
}

/// Takes in a picture the person added, as it was read, and gives the name it is kept by.
#[tauri::command(async)]
pub fn add_photo(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("no picture".into());
    };
    let sha = name_of(bytes);
    let home = crate::home(&app)?;
    if home.picture(&sha).is_none() {
        let jpeg = turn(|| shrink(bytes, LARGE)).ok_or("not a picture")?;
        home.keep_picture(&sha, jpeg)?;
    }
    Ok(sha)
}

/// At most four pictures at once: a decoded photo is large.
fn turn<T>(f: impl FnOnce() -> T) -> T {
    static BUSY: Mutex<usize> = Mutex::new(0);
    static DONE: Condvar = Condvar::new();
    *DONE.wait_while(BUSY.lock().unwrap(), |n| *n >= 4).unwrap() += 1;
    let r = f();
    *BUSY.lock().unwrap() -= 1;
    DONE.notify_one();
    r
}

/// The picture as it was taken, from this computer or else the server, and the folder it is kept in.
fn whole(app: &AppHandle, sha: &str) -> Result<(Vec<u8>, PathBuf), String> {
    let find = || {
        let open = app.state::<Open>();
        let open = open.photos.lock().unwrap();
        let s = open
            .as_ref()
            .filter(|s| !sha.is_empty() && s.list.iter().any(|p| p.sha == sha));
        s.map(|s| {
            let path = s.list.iter().find(|p| p.sha == sha).map(|p| p.path.clone());
            (s.cave.clone(), s.folder.clone(), s.beside.clone().zip(path))
        })
        .ok_or("not in the open cave")
    };
    let (cave, folder, beside) = find()?;
    if let Some((cave, path)) = beside {
        let b = crate::shelf::cave_photo(app, &cave, &path).ok_or("not beside the cave")?;
        // it would be kept under a name that is not its own
        return (name_of(&b) == sha)
            .then_some((b, folder))
            .ok_or("changed since".into());
    }
    let whole = folder.join(sha);
    let bytes = match std::fs::read(&whole) {
        Ok(b) => b,
        Err(_) => {
            let b = server::signed_in_server()
                .ok_or("signed out")?
                .photo(&cave, sha)
                .map_err(|e| e.to_string())?;
            find()?; // taken out of the cave, or another opened, while it came
            keep(&whole, &b);
            b
        }
    };
    Ok((bytes, folder))
}

fn small(app: &AppHandle, sha: &str) -> Result<Vec<u8>, String> {
    let kept = app.state::<Open>().photos.lock().unwrap().as_ref().and_then(|s| {
        let ours = !sha.is_empty() && s.list.iter().any(|p| p.sha == sha);
        ours.then(|| s.folder.join(format!("{sha}.small")))
    });
    if let Some(b) = kept.and_then(|k| std::fs::read(k).ok()) {
        return Ok(b);
    }
    let (bytes, folder) = match whole(app, sha) {
        Ok(w) => w,
        // no longer in the cave, but on a sheet
        Err(e) => {
            let home = crate::home(app)?;
            return home.small(sha, |p| shrink(p, SMALL)).ok_or(e);
        }
    };
    let jpeg = shrink(&bytes, SMALL).ok_or("not a picture")?;
    keep(&folder.join(format!("{sha}.small")), &jpeg);
    Ok(jpeg)
}

/// Whole or not at all. Failing only means fetching it again.
fn keep(path: &std::path::Path, bytes: &[u8]) {
    let part = path.with_extension(format!("part{:?}", std::thread::current().id()));
    if let Err(e) = std::fs::write(&part, bytes).and_then(|()| std::fs::rename(&part, path)) {
        eprintln!("photo not kept: {e}");
    }
}

/// The Mac's own reader: knows HEIC, turns the picture the right way up, and leaves out where it was taken.
fn shrink(bytes: &[u8], longest: i32) -> Option<Vec<u8>> {
    let size = CFNumber::new_i32(longest);
    let yes = CFBoolean::new(true);
    // SAFETY: the keys are ImageIO's own constants, each given the type it is documented to take, and every object
    // outlives the calls it is passed to.
    unsafe {
        let options = CFDictionary::<CFString, CFType>::from_slices(
            &[
                kCGImageSourceCreateThumbnailFromImageAlways,
                kCGImageSourceCreateThumbnailWithTransform,
                kCGImageSourceThumbnailMaxPixelSize,
            ],
            &[yes.as_ref(), yes.as_ref(), size.as_ref()],
        );
        let source = CGImageSource::with_data(&CFData::from_bytes(bytes), None)?;
        let image = source.thumbnail_at_index(0, Some(options.as_opaque()))?;
        let out = CFMutableData::new(None, 0)?;
        let file = CGImageDestination::with_data(&out, &CFString::from_static_str("public.jpeg"), 1, None)?;
        file.add_image(&image, None);
        file.finalize().then(|| out.to_vec())
    }
}

#[test]
fn a_sideways_phone_photo_comes_out_upright_and_junk_is_refused() {
    // the size is in a JPEG's frame header
    let size = |jpeg: &[u8]| {
        let at = jpeg
            .windows(2)
            .position(|w| w[0] == 0xff && (0xc0..=0xc2).contains(&w[1]))
            .unwrap();
        let side = |i: usize| u16::from_be_bytes([jpeg[at + i], jpeg[at + i + 1]]);
        (side(7), side(5))
    };
    // a plain 40 by 20 bitmap
    let mut bmp = b"BM".to_vec();
    for n in [54 + 40 * 20 * 3, 0, 54, 40, 40, 20, 1 | 24 << 16, 0, 0, 0, 0, 0, 0u32] {
        bmp.extend(n.to_le_bytes());
    }
    bmp.extend([90; 40 * 20 * 3]);
    let flat = shrink(&bmp, SMALL).unwrap();
    assert_eq!(size(&flat), (40, 20));
    // the same as a phone held upright writes it: lying down, with a note to turn it
    let mut phone = flat[..2].to_vec();
    phone.extend(b"\xff\xe1\x00\x22Exif\0\0II*\0\x08\0\0\0\x01\0\x12\x01\x03\0\x01\0\0\0\x06\0\0\0\0\0\0\0");
    phone.extend(&flat[2..]);
    assert_eq!(size(&shrink(&phone, LARGE).unwrap()), (20, 40));
    let icon = include_bytes!("../icons/icon.png"); // 1024 across
    let tray = size(&shrink(icon, SMALL).unwrap());
    assert!(i32::from(tray.0) <= SMALL && i32::from(tray.1) <= SMALL);
    assert_eq!(size(&shrink(icon, LARGE).unwrap()), (1024, 1024)); // never made larger than it was taken
    assert!(shrink(b"not a picture", LARGE).is_none());
    assert!(shrink(&[], LARGE).is_none());
}
