//! A Debug menu for trying the app as someone who has bought it and as someone who has not. Only in builds made with
//! the feature `debug-purchase`; a store build has none of this.

use std::fs;
use std::path::PathBuf;
use tauri::menu::{CheckMenuItem, MenuEvent, Submenu};
use tauri::{AppHandle, Emitter};

const ID: &str = "purchased";

fn note(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(crate::home(app)?.0.join("debug-purchased"))
}

/// Kept from one start to the next, as a real purchase would be.
pub fn bought(app: &AppHandle) -> bool {
    note(app).is_ok_and(|p| p.exists())
}

fn item(app: &AppHandle) -> Option<CheckMenuItem<tauri::Wry>> {
    let menus = app.menu()?.items().ok()?;
    let found = menus.iter().find_map(|m| m.as_submenu()?.get(ID));
    found?.as_check_menuitem().cloned()
}

pub fn set(app: &AppHandle, on: bool) {
    let kept = note(app).and_then(|p| {
        let done = if on { fs::write(&p, "") } else { fs::remove_file(&p) };
        match done {
            Err(e) if on || p.exists() => Err(e.to_string()),
            _ => Ok(()),
        }
    });
    if let Err(e) = kept {
        eprintln!("Purchased is not remembered: {e}");
    }
    if let Some(i) = item(app) {
        let _ = i.set_checked(on);
    }
    let _ = app.emit("bought", on);
}

/// True when the event was this menu's own.
pub fn chosen(app: &AppHandle, event: &MenuEvent) -> bool {
    if event.id().as_ref() != ID {
        return false;
    }
    set(app, !bought(app));
    true
}

pub fn start(app: &AppHandle) -> tauri::Result<()> {
    let i = CheckMenuItem::with_id(app, ID, "Purchased", true, bought(app), None::<&str>)?;
    if let Some(menu) = app.menu() {
        menu.append(&Submenu::with_items(app, "Debug", true, &[&i])?)?;
    }
    Ok(())
}
