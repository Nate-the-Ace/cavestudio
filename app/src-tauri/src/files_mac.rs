//! The Mac's own Open and Save windows. In the App Store sandbox these are what grant access to a file, and a
//! bookmark is what keeps it after a restart.

use objc2::MainThreadMarker;
use objc2::rc::Retained;
use objc2_app_kit::{
    NSAlert, NSAlertFirstButtonReturn, NSAlertThirdButtonReturn, NSModalResponseOK, NSOpenPanel, NSSavePanel,
    NSWorkspace,
};
use objc2_foundation::{
    NSArray, NSData, NSString, NSURL, NSURLBookmarkCreationOptions, NSURLBookmarkResolutionOptions,
};
use serde::Serialize;
use std::path::PathBuf;

/// How CaveStudio's own files end.
const PROJECT: &str = "cavestudio";

/// Asks for a cave or a project. None if cancelled.
#[allow(deprecated)] // naming a file ending needs no declared file type
pub fn ask_open(mtm: MainThreadMarker) -> Option<Retained<NSURL>> {
    let panel = NSOpenPanel::openPanel(mtm);
    panel.setAllowedFileTypes(Some(&NSArray::from_retained_slice(
        &["cavecad", PROJECT].map(NSString::from_str),
    )));
    (panel.runModal() == NSModalResponseOK).then(|| panel.URL())?
}

/// Asks for another copy of a sheets file. None if cancelled.
#[allow(deprecated)]
pub fn ask_sheets(mtm: MainThreadMarker) -> Option<Retained<NSURL>> {
    let panel = NSOpenPanel::openPanel(mtm);
    panel.setAllowedFileTypes(Some(&NSArray::from_retained_slice(&[NSString::from_str(PROJECT)])));
    panel.setPrompt(Some(&NSString::from_str("Use")));
    (panel.runModal() == NSModalResponseOK).then(|| panel.URL())?
}

/// Shows a file in the Finder.
pub fn show(p: &std::path::Path) {
    let url = NSURL::fileURLWithPath(&NSString::from_str(&p.to_string_lossy()));
    NSWorkspace::sharedWorkspace().activateFileViewerSelectingURLs(&NSArray::from_retained_slice(&[url]));
}

#[allow(deprecated)]
pub fn ask_save(mtm: MainThreadMarker, name: &str) -> Option<Retained<NSURL>> {
    let panel = NSSavePanel::savePanel(mtm);
    panel.setAllowedFileTypes(Some(&NSArray::from_retained_slice(&[NSString::from_str(PROJECT)])));
    panel.setNameFieldStringValue(&NSString::from_str(name));
    (panel.runModal() == NSModalResponseOK).then(|| panel.URL())?
}

/// Asks where an exported file goes, with the ending it has.
#[allow(deprecated)]
pub fn ask_export(mtm: MainThreadMarker, name: &str, end: &str) -> Option<PathBuf> {
    let panel = NSSavePanel::savePanel(mtm);
    panel.setAllowedFileTypes(Some(&NSArray::from_retained_slice(&[NSString::from_str(end)])));
    panel.setNameFieldStringValue(&NSString::from_str(name));
    panel.setPrompt(Some(&NSString::from_str("Export")));
    (panel.runModal() == NSModalResponseOK).then(|| path(&*panel.URL()?))?
}

/// Asks for the folder several exported files go in.
pub fn ask_export_folder(mtm: MainThreadMarker) -> Option<PathBuf> {
    let panel = NSOpenPanel::openPanel(mtm);
    panel.setCanChooseFiles(false);
    panel.setCanChooseDirectories(true);
    panel.setCanCreateDirectories(true);
    panel.setPrompt(Some(&NSString::from_str("Export here")));
    (panel.runModal() == NSModalResponseOK).then(|| path(&*panel.URL()?))?
}

pub fn is_project(url: &NSURL) -> bool {
    path(url).is_some_and(|p| p.extension().is_some_and(|e| e.eq_ignore_ascii_case(PROJECT)))
}

fn path(url: &NSURL) -> Option<PathBuf> {
    url.path().map(|p| PathBuf::from(p.to_string()))
}

/// Asks for a folder that is there already.
pub fn ask_folder(mtm: MainThreadMarker) -> Option<Retained<NSURL>> {
    let panel = NSOpenPanel::openPanel(mtm);
    panel.setCanChooseFiles(false);
    panel.setCanChooseDirectories(true);
    panel.setPrompt(Some(&NSString::from_str("Choose")));
    (panel.runModal() == NSModalResponseOK).then(|| panel.URL())?
}

/// Asks where a new folder goes, and makes it. One that is there already is used as it is.
pub fn ask_new_folder(mtm: MainThreadMarker, name: &str) -> Result<Option<Retained<NSURL>>, String> {
    let panel = NSSavePanel::savePanel(mtm);
    panel.setNameFieldStringValue(&NSString::from_str(name));
    panel.setNameFieldLabel(Some(&NSString::from_str("Sheets folder:")));
    panel.setPrompt(Some(&NSString::from_str("Create")));
    if panel.runModal() != NSModalResponseOK {
        return Ok(None);
    }
    let Some(url) = panel.URL() else { return Ok(None) };
    let p = path(&url).ok_or("that is not a folder")?;
    allowed(&url, || std::fs::create_dir_all(&p))?;
    Ok(Some(url))
}

/// Does `f` in a folder while the sandbox lets it be used. None when the folder is not there.
pub fn within<T>(url: &NSURL, f: impl FnOnce(&std::path::Path) -> T) -> Option<T> {
    let p = path(url)?;
    // SAFETY: paired with the stop below.
    let opened = unsafe { url.startAccessingSecurityScopedResource() };
    let done = p.is_dir().then(|| f(&p));
    if opened {
        unsafe { url.stopAccessingSecurityScopedResource() };
    }
    done
}

/// The file's bytes and its name without the ending.
pub fn read(url: &NSURL) -> Result<(Vec<u8>, String), String> {
    let p = path(url).ok_or("that is not a file")?;
    let bytes = allowed(url, || std::fs::read(&p))?;
    Ok((bytes, p.file_stem().unwrap_or_default().to_string_lossy().into_owned()))
}

/// When a file was last saved, in milliseconds. None if it is not there.
pub fn changed(url: &NSURL) -> Option<u64> {
    let p = path(url)?;
    let t = allowed(url, || std::fs::metadata(&p)?.modified()).ok()?;
    Some(t.duration_since(std::time::UNIX_EPOCH).ok()?.as_millis() as u64)
}

pub fn write(url: &NSURL, bytes: &[u8]) -> Result<(), String> {
    // the old file stays until all of the new one is on the disk
    let data = NSData::with_bytes(bytes);
    allowed(url, || {
        data.writeToURL_options_error(url, objc2_foundation::NSDataWritingOptions::Atomic)
            .map_err(|e| std::io::Error::other(e.localizedDescription().to_string()))
    })
}

/// Does `f` while the sandbox lets this file be used.
fn allowed<T>(url: &NSURL, f: impl FnOnce() -> std::io::Result<T>) -> Result<T, String> {
    // SAFETY: paired with the stop below.
    let opened = unsafe { url.startAccessingSecurityScopedResource() };
    let done = f().map_err(|e| e.to_string());
    if opened {
        unsafe { url.stopAccessingSecurityScopedResource() };
    }
    done
}

/// A project's or a cave's file, as it can be found again later: also after a restart, or once moved.
#[derive(Serialize)]
pub struct Saved {
    pub mark: String,
    pub name: String,
}

impl Saved {
    pub fn new(url: &NSURL, only_read: bool) -> Result<Self, String> {
        let mut options = NSURLBookmarkCreationOptions::WithSecurityScope;
        if only_read {
            options |= NSURLBookmarkCreationOptions::SecurityScopeAllowOnlyReadAccess;
        }
        let mark = url
            .bookmarkDataWithOptions_includingResourceValuesForKeys_relativeToURL_error(options, None, None)
            .map_err(|e| e.localizedDescription().to_string())?;
        Ok(Self {
            mark: mark.to_vec().iter().map(|b| format!("{b:02x}")).collect(),
            name: path(url)
                .and_then(|p| Some(p.file_stem()?.to_string_lossy().into_owned()))
                .unwrap_or_default(),
        })
    }
}

/// The file behind a [`Saved::mark`], if it is still there.
pub fn find(mark: &str) -> Option<Retained<NSURL>> {
    let digits = mark.as_bytes().as_chunks::<2>().0;
    let byte = |d: &[u8; 2]| u8::from_str_radix(std::str::from_utf8(d).ok()?, 16).ok();
    let mark = NSData::with_bytes(&digits.iter().map(byte).collect::<Option<Vec<u8>>>()?);
    // SAFETY: a null flag means we do not ask whether the bookmark is stale.
    unsafe {
        NSURL::URLByResolvingBookmarkData_options_relativeToURL_bookmarkDataIsStale_error(
            &mark,
            NSURLBookmarkResolutionOptions::WithSecurityScope,
            None,
            std::ptr::null_mut(),
        )
    }
    .ok()
}

/// "save", "drop" or "cancel".
pub fn ask_unsaved(mtm: MainThreadMarker, name: &str) -> &'static str {
    let a = NSAlert::new(mtm);
    a.setMessageText(&NSString::from_str(&format!("Save the changes to {name}?")));
    for button in ["Save", "Cancel", "Don’t Save"] {
        a.addButtonWithTitle(&NSString::from_str(button));
    }
    match a.runModal() {
        r if r == NSAlertFirstButtonReturn => "save",
        r if r == NSAlertThirdButtonReturn => "drop",
        _ => "cancel",
    }
}

pub fn tell(mtm: MainThreadMarker, title: &str, detail: &str) {
    let a = NSAlert::new(mtm);
    a.setMessageText(&NSString::from_str(title));
    a.setInformativeText(&NSString::from_str(detail));
    a.runModal();
}
