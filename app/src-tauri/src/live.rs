//! Working copies only: redraws the open cave whenever the drawing code is saved.

use std::time::Duration;
use tauri::{AppHandle, Emitter};

const CODE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../crates/studio-ink/src/ink.wgsl");

pub fn start(app: AppHandle) {
    std::thread::spawn(move || {
        let mut last = std::fs::read_to_string(CODE).unwrap_or_default();
        loop {
            std::thread::sleep(Duration::from_millis(300));
            let Ok(now) = std::fs::read_to_string(CODE) else {
                continue;
            };
            if now == last || now.is_empty() {
                continue;
            }
            last.clone_from(&now);
            let _ = app.emit("ink", now);
        }
    });
}
