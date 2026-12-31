//! Self-checks, run with `STUDIO_CHECK=sheet` or one of the `server` ones, which `tools/sync-check.sh` uses. The steps
//! are in `check.js`, which works the page as a person would. Results go to the terminal, then the app quits.

use objc2_app_kit::{NSEvent, NSEventModifierFlags, NSEventType, NSWindow};
use objc2_core_foundation::CGPoint;
use objc2_foundation::NSString;
use serde::Serialize;
use std::time::Duration;
use tauri::{Manager, WebviewWindow};

fn which() -> Option<String> {
    std::env::var("STUDIO_CHECK").ok()
}

pub fn on() -> bool {
    which().is_some()
}

/// This check starts without the work an earlier one left.
pub fn anew() -> bool {
    which().is_some_and(|w| w == "sheet" || w == "export" || w == "bought" || w == "paint" || w == "scans" || w == "server" || w == "photos")
}

pub fn start(window: WebviewWindow) {
    let Some(which) = which() else { return };
    if which == "server" {
        crate::server::clear_after_check(window.app_handle());
    }
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(3));
        let code = include_str!("check.js").replace("WHICH", &which);
        // the page's own check of the paint tools, tried here in the web view the app really uses
        let paint = include_str!("../../../tools/paint-check.js")
            .trim_end()
            .trim_end_matches("out");
        let code = code.replace("/* PAINT */", &format!("{paint}\nreturn out;"));
        window.eval(code).unwrap();
        std::thread::sleep(Duration::from_secs(150));
        println!("{which}: finished in time: NO");
        std::process::exit(1);
    });
}

/// What the page cannot see for itself.
#[derive(Serialize)]
pub struct Facts {
    signed_in: bool,
    listed: bool,
    copies: bool,
    /// Picture files kept on this computer.
    kept: usize,
}

/// A line for the terminal, or something only the app can do: `click x y`, `drag x y x y`, `key z`, `key Z`, `ruin`, `done`.
#[tauri::command(async)]
pub fn checked(window: WebviewWindow, line: String) -> Option<Facts> {
    if !on() {
        return None;
    }
    let words: Vec<&str> = line.split(' ').collect();
    let n: Vec<f64> = words[1..].iter().filter_map(|w| w.parse().ok()).collect();
    match (words[0], n.as_slice()) {
        ("done", _) => std::process::exit(0),
        ("click", &[x, y]) => drag(&window, [x, y], [x, y]),
        ("drag", &[x, y, to_x, to_y]) => drag(&window, [x, y], [to_x, to_y]),
        ("forget", _) => {
            if let Ok(h) = crate::home(window.app_handle()) {
                let _ = std::fs::remove_dir_all(h.0.join("pictures"));
            }
        }
        #[cfg(feature = "debug-purchase")]
        ("bought", _) => crate::debug::set(window.app_handle(), words[1] == "yes"),
        ("spoil", _) => crate::shelf::spoil_for_check(window.app_handle()),
        ("ruin", _) => crate::shelf::ruin_for_check(window.app_handle()),
        (w @ ("wreck" | "heal"), _) => crate::shelf::wreck_for_check(window.app_handle(), w == "heal"),
        ("cave", _) => crate::shelf::save_for_check(window.app_handle(), words[1]),
        ("pen", &[pressure, x, y]) => pen(&window, pressure, x, y),
        ("key", _) => key(&window, words[1].to_string()),
        ("", _) => {}
        _ => println!("{line}"),
    }
    let folder = std::env::var("STUDIO_SERVER")
        .ok()
        .and_then(|base| crate::server::kept_in(window.app_handle(), &base).ok());
    let has = |name: &str| folder.as_ref().is_some_and(|f| f.join(name).exists());
    let files = |f: std::path::PathBuf| std::fs::read_dir(f).map_or(0, Iterator::count);
    Some(Facts {
        signed_in: crate::server::signed_in(),
        listed: has("list.json"),
        copies: has(""),
        kept: folder.as_ref().map_or(0, |f| files(f.join("stairstep-test.photos"))),
    })
}

fn on_main(window: &WebviewWindow, f: impl FnOnce(&NSWindow) + Send + 'static) {
    let w = window.clone();
    let _ = window.run_on_main_thread(move || {
        if let Ok(p) = w.ns_window() {
            // SAFETY: Tauri hands over its live window, and this is the main thread.
            f(unsafe { &*p.cast::<NSWindow>() });
        }
    });
    std::thread::sleep(Duration::from_millis(60));
}

fn drag(window: &WebviewWindow, from: [f64; 2], to: [f64; 2]) {
    let step = |i: f64| [0, 1].map(|k| from[k] + (to[k] - from[k]) * i / 4.0);
    let mut steps = vec![(NSEventType::MouseMoved, from), (NSEventType::LeftMouseDown, from)];
    if from != to {
        steps.extend((1..=4).map(|i| (NSEventType::LeftMouseDragged, step(f64::from(i)))));
    }
    steps.push((NSEventType::LeftMouseUp, to));
    let _ = window.set_focus(); // a window behind others ignores the first press
    std::thread::sleep(Duration::from_millis(200));
    for (kind, [x, y]) in steps {
        on_main(window, move |w| {
            let h = w.contentView().unwrap().frame().size.height; // the page goes up under the window's buttons
            let e = NSEvent::mouseEventWithType_location_modifierFlags_timestamp_windowNumber_context_eventNumber_clickCount_pressure(
                kind, CGPoint::new(x, h - y), NSEventModifierFlags::empty(), 0.0, w.windowNumber(), None, 0, 1, 1.0,
            );
            w.sendEvent(&e.unwrap());
        });
    }
}

/// A move of a tablet's pen, put in line with the app's other events as the system would.
fn pen(window: &WebviewWindow, pressure: f64, x: f64, y: f64) {
    use objc2_core_graphics::{CGEvent, CGEventField, CGEventType, CGMouseButton};
    on_main(window, move |_| {
        let e = CGEvent::new_mouse_event(None, CGEventType::LeftMouseDragged, CGPoint::ZERO, CGMouseButton::Left);
        CGEvent::set_integer_value_field(e.as_deref(), CGEventField::MouseEventSubtype, 1);
        CGEvent::set_double_value_field(e.as_deref(), CGEventField::MouseEventPressure, pressure);
        CGEvent::set_double_value_field(e.as_deref(), CGEventField::TabletEventTiltX, x);
        CGEvent::set_double_value_field(e.as_deref(), CGEventField::TabletEventTiltY, y);
        if let Some(e) = e.and_then(|e| NSEvent::eventWithCGEvent(&e)) {
            objc2_app_kit::NSApplication::sharedApplication(objc2::MainThreadMarker::new().unwrap())
                .postEvent_atStart(&e, false);
        }
    });
}

/// Command with a letter; a capital adds Shift. Goes through the whole app, so the menu has its say.
fn key(window: &WebviewWindow, letter: String) {
    on_main(window, move |w| {
        let shift = letter.chars().all(char::is_uppercase);
        let mut flags = NSEventModifierFlags::Command;
        if shift {
            flags |= NSEventModifierFlags::Shift;
        }
        let s = NSString::from_str(&letter);
        let code = if letter.eq_ignore_ascii_case("z") { 6 } else { 0 };
        for kind in [NSEventType::KeyDown, NSEventType::KeyUp] {
            let e = NSEvent::keyEventWithType_location_modifierFlags_timestamp_windowNumber_context_characters_charactersIgnoringModifiers_isARepeat_keyCode(
                kind, CGPoint::new(0.0, 0.0), flags, 0.0, w.windowNumber(), None, &s, &s, false, code,
            );
            objc2_app_kit::NSApplication::sharedApplication(objc2::MainThreadMarker::new().unwrap())
                .sendEvent(&e.unwrap());
        }
    });
}
