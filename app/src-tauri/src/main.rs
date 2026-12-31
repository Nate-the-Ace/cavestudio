#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod books;
mod check;
#[cfg(all(feature = "debug-purchase", target_os = "macos"))]
mod debug;
mod export;
mod files_mac;
mod fonts_mac;
#[cfg(debug_assertions)]
mod live;
mod pen_mac;
mod photos;
mod scene;
mod server;
mod shelf;

use objc2::MainThreadMarker;
use scene::{Scene, Source};
use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Manager};

/// What goes on behind the open sheets. The page holds the project itself.
#[derive(Default)]
struct Open {
    photos: Mutex<Option<photos::Shown>>,
    /// Stops keeping the open server cave current.
    stop: Mutex<Option<Arc<AtomicBool>>>,
}

impl Open {
    /// Another cave is opening: `stop` is its own flag if it is a server cave.
    fn follow(&self, stop: Option<Arc<AtomicBool>>) {
        if let Some(old) = std::mem::replace(&mut *self.stop.lock().unwrap(), stop) {
            old.store(true, Ordering::Relaxed);
        }
        *self.photos.lock().unwrap() = None;
    }
}

/// Where the work so far is kept between runs. Checks have their own, so they never touch real sheets.
fn home(app: &AppHandle) -> Result<books::Home, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let dir = dir.join(if check::on() { "check-books" } else { "books" });
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(books::Home(dir))
}

#[derive(Serialize)]
struct Begin {
    /// The work from last time.
    project: Option<String>,
    /// Something to draw when there is none.
    scene: Option<Scene>,
    /// Checks go straight to a sheet.
    shelf: bool,
    /// Whether the app has been bought: no mark, and clean files.
    bought: bool,
}

/// The App Store's record goes here.
#[cfg(not(all(feature = "debug-purchase", target_os = "macos")))]
fn bought(_: &AppHandle) -> bool {
    false
}
#[cfg(all(feature = "debug-purchase", target_os = "macos"))]
use debug::bought;

#[tauri::command]
fn begin(app: AppHandle) -> Result<Begin, String> {
    let home = home(&app)?;
    if check::anew() {
        home.clear();
    }
    let project = home.last();
    let scene = if check::on() {
        let sample = include_bytes!("../../../crates/studio-cave/tests/caves/StairstepCave.cavecad");
        if check::anew() {
            shelf::for_check(&app, sample)?;
        }
        Some(Scene::read(sample, "Stairstep Cave", Source::default())?)
    } else {
        None
    };
    Ok(Begin {
        project,
        scene,
        shelf: !check::on(),
        bought: bought(&app),
    })
}

/// The drawing code, the same that prints.
#[tauri::command]
fn ink() -> &'static str {
    studio_ink::CODE
}

#[derive(Serialize)]
struct Opened {
    scene: Option<Scene>,
    project: Option<String>,
    file: Option<files_mac::Saved>,
}

/// The page asks for these from a click, so they run on the main thread, as the Mac's windows need.
#[tauri::command]
fn open_file(app: AppHandle) -> Result<Option<Opened>, String> {
    let mtm = MainThreadMarker::new().ok_or("not on the main thread")?;
    let Some(url) = files_mac::ask_open(mtm) else {
        return Ok(None);
    };
    let (bytes, name) = files_mac::read(&url)?;
    let opened = if files_mac::is_project(&url) {
        Opened {
            scene: None,
            project: Some(home(&app).and_then(|h| {
                h.take_pictures(&bytes);
                h.read(&bytes, &name)
            })?),
            file: Some(files_mac::Saved::new(&url, false)?),
        }
    } else {
        let source = Source {
            file: Some(files_mac::Saved::new(&url, true)?.mark),
            ..Default::default()
        };
        Opened {
            scene: Some(Scene::read(&bytes, &name, source)?),
            project: None,
            file: None,
        }
    };
    app.state::<Open>().follow(None);
    Ok(Some(opened))
}

/// Looks for a newer survey where the open cave came from, and tells the page what is there now.
#[tauri::command(async)]
fn follow(app: AppHandle, source: Source) -> Result<(), String> {
    if let Some(id) = &source.server {
        return server::follow(&app, id, &source.name);
    }
    let stop = Arc::new(AtomicBool::new(false));
    app.state::<Open>().follow(Some(stop.clone()));
    if source.folder.is_none() && source.file.is_none() {
        return Ok(());
    }
    let had = changed(&app, &source);
    // the folder may be on a drive that is not plugged in, the file on another computer; the project has its own copy
    if let Ok(scene) = read_again(&app, &source) {
        let _ = app.emit("survey", scene);
    }
    std::thread::spawn(move || watch(&app, &source, &stop, had));
    Ok(())
}

/// When a cave on this computer was last saved. None while it is not there.
fn changed(app: &AppHandle, source: &Source) -> Option<u64> {
    match &source.folder {
        Some(path) => shelf::changed(app, path),
        None => files_mac::changed(&*files_mac::find(source.file.as_deref()?)?),
    }
}

fn read_again(app: &AppHandle, source: &Source) -> Result<Scene, String> {
    if let Some(path) = &source.folder {
        return shelf::read_cave(app, path, &source.name);
    }
    let url = source.file.as_deref().and_then(files_mac::find).ok_or("not there")?;
    let (bytes, name) = files_mac::read(&url)?;
    Scene::read(&bytes, &name, source.clone())
}

/// Tells the page each time CaveCAD saves the open cave, until another one opens.
fn watch(app: &AppHandle, source: &Source, stop: &AtomicBool, mut had: Option<u64>) {
    let (mut last, mut tries) = (had, 0);
    loop {
        // looking for a drive that is gone can be slow, so that is done less often
        for _ in 0..if last.is_some() { 6 } else { 60 } {
            std::thread::sleep(std::time::Duration::from_millis(500));
            if stop.load(Ordering::Relaxed) {
                return;
            }
        }
        let now = changed(app, source);
        // the same twice: it is not being written just now
        let settled = now == last;
        last = now;
        if now.is_none() || now == had || !settled {
            continue;
        }
        match read_again(app, source) {
            Ok(scene) if !stop.load(Ordering::Relaxed) => {
                let _ = app.emit("survey", scene);
            }
            Ok(_) => return,
            Err(_) if tries < 5 => {
                tries += 1;
                continue;
            }
            Err(e) => eprintln!("cave not read: {e}"),
        }
        (had, tries) = (now, 0);
    }
}

/// Saves to `file` if the project has one, else asks where. Null when cancelled.
#[tauri::command]
fn save(app: AppHandle, text: String, name: String, file: Option<String>) -> Option<files_mac::Saved> {
    let mtm = MainThreadMarker::new()?;
    let url = match file.as_deref().and_then(files_mac::find) {
        Some(url) => url,
        None => files_mac::ask_save(mtm, &name)?,
    };
    let done = home(&app).and_then(|home| {
        let there = files_mac::read(&url).ok(); // none yet
        let name = there.as_ref().map_or("", |t| &t.1);
        let bytes = home.next(there.as_ref().map(|t| &t.0[..]), name, &text)?;
        files_mac::write(&url, &bytes)?;
        let saved = files_mac::Saved::new(&url, false)?;
        home.remember(&bytes, &saved.name);
        Ok(saved)
    });
    match done {
        Ok(saved) => Some(saved),
        Err(e) => {
            files_mac::tell(mtm, "The sheets could not be saved", &e);
            None
        }
    }
}

#[tauri::command(async)]
fn keep(app: AppHandle, text: String) -> Result<(), String> {
    /// Where the page has them from.
    #[derive(serde::Deserialize)]
    struct From {
        file: Option<Place>,
    }
    #[derive(serde::Deserialize)]
    struct Place {
        at: Option<String>,
        mark: Option<String>,
    }
    let home = home(&app)?;
    home.keep(&text, || {
        let file = serde_json::from_str::<From>(&text).ok()?.file?;
        match file.at {
            Some(at) => shelf::sheets_file(&app, &at),
            None => Some(files_mac::read(&*files_mac::find(&file.mark?)?).ok()?.0),
        }
    })?;
    photos::place(&app, home.missing());
    Ok(())
}

#[tauri::command(async)]
fn steps() -> Vec<studio_book::Told> {
    books::Home::steps()
}

#[tauri::command(async)]
fn then(to: u64) -> Option<String> {
    books::Home::then(to)
}

#[tauri::command]
fn unsaved(name: String) -> &'static str {
    if check::on() {
        return "drop";
    }
    MainThreadMarker::new().map_or("cancel", |mtm| files_mac::ask_unsaved(mtm, &name))
}

#[tauri::command]
fn tell(title: String, detail: String) {
    if check::on() {
        println!("told: {title}: {detail}");
    } else if let Some(mtm) = MainThreadMarker::new() {
        files_mac::tell(mtm, &title, &detail);
    }
}

/// The page answers to the ids of the items made here.
fn menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let item = |id: &str, name: &str, key: &str| MenuItem::with_id(app, id, name, true, Some(key));
    let line = || PredefinedMenuItem::separator(app);
    Menu::with_items(
        app,
        &[
            &Submenu::with_items(
                app,
                "CaveStudio",
                true,
                &[
                    &PredefinedMenuItem::about(app, None, None)?,
                    &line()?,
                    &PredefinedMenuItem::hide(app, None)?,
                    &PredefinedMenuItem::hide_others(app, None)?,
                    &PredefinedMenuItem::show_all(app, None)?,
                    &line()?,
                    &PredefinedMenuItem::quit(app, None)?,
                ],
            )?,
            &Submenu::with_items(
                app,
                "File",
                true,
                &[
                    &item("new", "New Sheet", "Cmd+N")?,
                    &item("open", "Open…", "Cmd+O")?,
                    &item("shelf", "Shelf", "Cmd+Shift+O")?,
                    &line()?,
                    &item("save", "Save", "Cmd+S")?,
                    &item("save-as", "Save As…", "Cmd+Shift+S")?,
                    &line()?,
                    &item("export", "Export…", "Cmd+Shift+E")?,
                ],
            )?,
            &Submenu::with_items(
                app,
                "Edit",
                true,
                &[
                    &item("undo", "Undo", "Cmd+Z")?,
                    &item("redo", "Redo", "Cmd+Shift+Z")?,
                    &line()?,
                    &PredefinedMenuItem::cut(app, None)?,
                    &PredefinedMenuItem::copy(app, None)?,
                    &PredefinedMenuItem::paste(app, None)?,
                    &PredefinedMenuItem::select_all(app, None)?,
                ],
            )?,
            &Submenu::with_items(
                app,
                "Window",
                true,
                &[
                    &PredefinedMenuItem::minimize(app, None)?,
                    &PredefinedMenuItem::fullscreen(app, None)?,
                ],
            )?,
        ],
    )
}

fn main() {
    let app = tauri::Builder::default();
    // elsewhere a menu would be one more row over the window's own bar; the page answers its shortcuts there
    #[cfg(target_os = "macos")]
    let app = app.menu(menu);
    app.manage(Open::default())
        .on_menu_event(|app, event| {
            #[cfg(all(feature = "debug-purchase", target_os = "macos"))]
            if debug::chosen(app, &event) {
                return;
            }
            let _ = app.emit("menu", event.id().as_ref());
        })
        .on_window_event(|window, event| {
            // full screen has no buttons to leave room for
            if let tauri::WindowEvent::Resized(_) = event {
                let _ = window.emit("full", window.is_fullscreen().unwrap_or(false));
                let _ = window.emit("max", window.is_maximized().unwrap_or(false));
            }
        })
        .register_asynchronous_uri_scheme_protocol("cavephoto", photos::serve)
        .setup(|app| {
            pen_mac::start(app.handle().clone());
            #[cfg(all(feature = "debug-purchase", target_os = "macos"))]
            debug::start(app.handle())?;
            check::start(app.get_webview_window("main").ok_or("no window")?);
            #[cfg(debug_assertions)]
            live::start(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            begin,
            ink,
            open_file,
            follow,
            save,
            keep,
            steps,
            then,
            unsaved,
            tell,
            check::checked,
            export::out_begin,
            export::out_file,
            export::out_page,
            export::out_piece,
            export::out_shapes,
            export::out_markup,
            export::out_close,
            export::out_drop,
            export::out_show,
            photos::add_photo,
            server::server_caves,
            server::sign_in,
            server::sign_out,
            shelf::shelf,
            shelf::shelf_cave,
            shelf::open_cave,
            shelf::peek_cave,
            shelf::scan_page,
            shelf::read_sheets,
            shelf::write_sheets,
            shelf::mend_sheets,
            shelf::show_sheets,
            shelf::choose_folder
        ])
        .build(tauri::generate_context!())
        .expect("CaveStudio could not start")
        .run(|app, event| {
            if let tauri::RunEvent::Opened { urls } = event {
                urls.iter().for_each(|u| server::link(app, u.as_str()));
            }
        });
}
