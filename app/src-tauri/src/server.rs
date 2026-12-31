//! Caves from the CaveCAD server, for its members.

use crate::Open;
use crate::photos;
use crate::scene::{Scene, Source};
use serde::Serialize;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use studio_sync::{Copy, Error, Listed, Me, Server, SignIn};
use tauri::{AppHandle, Emitter, Manager};

/// Which server. None hides everything about CaveCAD: the live server does not know CaveStudio's sign-in yet. Once it
/// does, this answers with its address. Until then a trial can name a private server on this computer.
fn base() -> Option<String> {
    let base = std::env::var("STUDIO_SERVER").ok()?;
    base.strip_prefix("http://localhost:")?.parse::<u16>().ok()?;
    Some(base)
}

/// The sign-in, kept in the Mac's Keychain, one per server.
mod keychain {
    use security_framework::passwords as p;
    const SERVICE: &str = "app.cavestudio.desktop";

    pub fn get(base: &str) -> Option<String> {
        String::from_utf8(p::get_generic_password(SERVICE, base).ok()?).ok()
    }
    pub fn set(base: &str, token: &str) -> Result<(), String> {
        p::set_generic_password(SERVICE, base, token.as_bytes()).map_err(|e| e.to_string())
    }
    pub fn clear(base: &str) {
        let _ = p::delete_generic_password(SERVICE, base); // already gone is fine
    }
}

pub fn signed_in() -> bool {
    base().is_some_and(|b| keychain::get(&b).is_some())
}

pub fn signed_in_server() -> Option<Server> {
    let base = base()?;
    Some(Server::new(&base, &keychain::get(&base)?))
}

/// Takes away what a check that was cut short left behind: its sign-in and its copies. Only ever for a private test
/// server, whose edits are numbered from the start each time.
pub fn clear_after_check(app: &AppHandle) {
    let Some(base) = base().filter(|b| crate::check::on() && b.starts_with("http://localhost:")) else {
        return;
    };
    keychain::clear(&base);
    if let Ok(dir) = kept_in(app, &base) {
        let _ = std::fs::remove_dir_all(dir); // none is fine
    }
}

/// Where copies of this server's caves are.
pub fn kept_in(app: &AppHandle, base: &str) -> Result<PathBuf, String> {
    let name: String = base
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect();
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("server").join(name))
}

fn folder(app: &AppHandle, base: &str) -> Result<PathBuf, String> {
    let dir = kept_in(app, base)?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

#[derive(Serialize, Default)]
pub struct Account {
    signed_in: bool,
    /// Empty when all is well, or `offline`, `refused`, `ended`.
    state: &'static str,
    /// What went wrong, if anything.
    note: String,
    me: Option<Me>,
    caves: Vec<Listed>,
}

/// Null when there is no server to talk about. When the server cannot answer, the list is the last one it gave, whose
/// saved copies still open.
#[tauri::command(async)]
pub fn server_caves(app: AppHandle) -> Result<Option<Account>, String> {
    let Some(base) = base() else { return Ok(None) };
    let Some(token) = keychain::get(&base) else {
        return Ok(Some(Account::default()));
    };
    let dir = kept_in(&app, &base)?;
    // signed out, or in as someone else, while the server was answering: that answer counts no more
    let still = || keychain::get(&base).as_ref() == Some(&token);
    let server = Server::new(&base, &token);
    let list = server.list();
    let me = list.as_ref().ok().and_then(|_| server.me().ok());
    if !still() {
        return Ok(Some(Account::default()));
    }
    let mut a = Account {
        signed_in: true,
        ..Default::default()
    };
    match list {
        Ok(caves) => {
            let _ = folder(&app, &base);
            let _ = std::fs::write(dir.join("list.json"), serde_json::to_vec(&caves).unwrap_or_default());
            if let Some(me) = &me {
                let _ = std::fs::write(dir.join("me.json"), serde_json::to_vec(me).unwrap_or_default());
            }
            a.caves = caves;
        }
        Err(e) => {
            a.state = match e {
                Error::SignedOut => "ended",
                Error::NotMember => "refused",
                _ => "offline",
            };
            if e == Error::SignedOut {
                keychain::clear(&base);
                a.signed_in = false;
            }
            if e != Error::NotMember {
                a.caves = kept(&dir.join("list.json")).unwrap_or_default();
            }
            a.note = e.to_string();
        }
    }
    a.me = me.or_else(|| kept(&dir.join("me.json")));
    Ok(Some(a))
}

fn kept<T: serde::de::DeserializeOwned>(path: &std::path::Path) -> Option<T> {
    serde_json::from_slice(&std::fs::read(path).ok()?).ok()
}

/// The sign-in the browser is busy with.
static WAITING: Mutex<Option<SignIn>> = Mutex::new(None);

#[tauri::command]
pub fn sign_in() {
    let Some(base) = base() else { return };
    let (waiting, page) = SignIn::begin(&format!("{base}/signin"));
    *WAITING.lock().unwrap() = Some(waiting);
    if crate::check::on() {
        println!("sign in at {page}"); // the test plays the browser
    } else if let Some(url) = objc2_foundation::NSURL::URLWithString(&objc2_foundation::NSString::from_str(&page)) {
        objc2_app_kit::NSWorkspace::sharedWorkspace().openURL(&url);
    }
}

/// A link opened this app. Only the answer to a sign-in started here is used; anyone can make such a link.
pub fn link(app: &AppHandle, link: &str) {
    let (waiting, code) = {
        let mut w = WAITING.lock().unwrap();
        let Some(code) = w.as_ref().and_then(|s| s.code(link)) else {
            return;
        };
        (w.take(), code)
    };
    let (Some(waiting), Some(base), app) = (waiting, base(), app.clone()) else {
        return;
    };
    std::thread::spawn(move || {
        let done = waiting.finish(&base, &code).map_err(|e| match e {
            Error::SignedOut => "Sign-in did not finish. Please try again.".into(),
            e => e.to_string(),
        });
        let _ = match done.and_then(|token| keychain::set(&base, &token)) {
            Ok(()) => app.emit("account", ()),
            Err(e) => app.emit("server", e),
        };
    });
}

/// Also removes the copies of server caves from this computer. The open sheet stays.
#[tauri::command(async)]
pub fn sign_out(app: AppHandle) -> Result<(), String> {
    let Some(base) = base() else { return Ok(()) };
    app.state::<Open>().follow(None);
    if let Some(token) = keychain::get(&base) {
        keychain::clear(&base);
        let _ = Server::new(&base, &token).sign_out(); // offline: the server ends it by itself within 30 days
    }
    std::fs::remove_dir_all(folder(&app, &base)?).map_err(|e| e.to_string())
}

/// Tells the page of the copy on this computer at once if there is one, then keeps it current until another cave opens.
pub fn follow(app: &AppHandle, id: &str, name: &str) -> Result<(), String> {
    // it becomes a file name
    if id.is_empty() || !id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_') {
        return Err("bad cave id".into());
    }
    let base = base().ok_or("no server")?;
    let path = folder(app, &base)?.join(format!("{id}.json"));
    let stop = Arc::new(AtomicBool::new(false));
    app.state::<Open>().follow(Some(stop.clone()));
    let mut copy = Copy::load(&path).unwrap_or_else(|_| Copy::new(id));
    let (app, id, name) = (app.clone(), id.to_string(), name.to_string());
    std::thread::spawn(move || {
        let say = |what: &str| {
            if !stop.load(Ordering::Relaxed) {
                let _ = app.emit("server", what);
            }
        };
        let arrived = |c: &Copy| {
            // signed out or another cave opened meanwhile: leave nothing behind
            if stop.load(Ordering::Relaxed) {
                return;
            }
            let cave = studio_cave::from_document(&c.doc);
            photos::arrived(&app, &id, path.with_extension("photos"), cave.photos.clone(), None);
            let source = Source {
                server: Some(id.clone()),
                name: name.clone(),
                ..Default::default()
            };
            let _ = app.emit("survey", Scene::new(cave, &name, source));
        };
        if path.exists() {
            arrived(&copy);
        }
        let result = match keychain::get(&base) {
            Some(token) => {
                let changed = |c: &Copy| {
                    if stop.load(Ordering::Relaxed) {
                        return;
                    }
                    if let Err(e) = c.save(&path) {
                        eprintln!("copy not saved: {e}");
                    }
                    arrived(c);
                };
                let online = |on| say(if on { "" } else { "offline" });
                copy.follow(&Server::new(&base, &token), &stop, changed, online)
            }
            None => Err(Error::SignedOut),
        };
        if let Err(e) = result {
            say(&e.to_string());
        }
    });
    Ok(())
}
