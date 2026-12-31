//! Runs against a private copy of the CaveCAD server on this computer, with made-up caves and people. Use
//! `tools/sync-check.sh`, which makes the copy. Never point it at the live server: it only knows localhost.

use cave_doc::{Action, ActorId, Document, Field, Value};
use cave_id::Id;
use sha2::Digest;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use studio_sync::{Copy, Error, Server, SignIn};

const SEED: &str = r#"
import { openDb, setSetting } from './src/db.ts';
import { resolve } from './src/members.ts';
import { createSession } from './src/sessions.ts';
import { createStudioSession } from './src/studio.ts';
const db = openDb(process.env.DB_PATH), now = Date.now(), out = [];
for (const name of ['Owner', 'Guest', 'Stranger']) {
  const who = { email: name.toLowerCase() + '@example.test', name, provider: 'email', subject: 'test' };
  const r = resolve(db, who, { adminEmail: 'owner@example.test', now });
  setSetting(db, 'signups', 'open');
  out.push(createSession(db, who, 'desktop', now), r.member.id, createStudioSession(db, who, now));
}
console.log(out.join(' '));
"#;

struct Private {
    child: Option<Child>,
    source: PathBuf,
    dir: PathBuf,
    port: u16,
    mode: &'static str,
}

impl Private {
    fn new(name: &str, port: u16, mode: &'static str) -> (Self, Vec<String>) {
        let source = PathBuf::from(std::env::var("CAVECAD_SERVER").expect("run tools/sync-check.sh"));
        let dir = source.join("test-data").join(name);
        std::fs::create_dir_all(&dir).unwrap();
        let key = "const k=(await crypto.subtle.generateKey('Ed25519',true,['sign','verify'])).privateKey;\
                   console.log(JSON.stringify(await crypto.subtle.exportKey('jwk',k)))";
        let mut s = Self {
            child: None,
            source,
            dir,
            port,
            mode,
        };
        let jwk = s.node(&["--input-type=module", "-e", key]).output().unwrap().stdout;
        std::fs::write(s.dir.join("key.json"), jwk).unwrap();
        let seeded = s.node(&["--input-type=module", "-e", SEED]).output().unwrap();
        assert!(seeded.status.success(), "{}", String::from_utf8_lossy(&seeded.stderr));
        let people = String::from_utf8(seeded.stdout)
            .unwrap()
            .split_whitespace()
            .map(String::from)
            .collect();
        s.start();
        (s, people)
    }

    fn node(&self, args: &[&str]) -> Command {
        let mut c = Command::new("node");
        c.args(args)
            .current_dir(&self.source)
            .env("ENV_FILE", self.dir.join("none"))
            .env("DB_PATH", self.dir.join("db.sqlite"))
            .env("PASS_KEY_FILE", self.dir.join("key.json"))
            .env("CODE_SECRET", "a-made-up-secret-for-a-private-test-server")
            .env("ADMIN_EMAIL", "owner@example.test")
            .env("PUBLIC_URL", self.url())
            .env("HOST", "127.0.0.1")
            .env("PORT", self.port.to_string())
            .env("STREAM_MODE", self.mode)
            .env("MAILER_URL", format!("http://localhost:{}", self.port + 100))
            .env("MAILER_KEY", "none");
        c
    }

    fn url(&self) -> String {
        format!("http://localhost:{}", self.port)
    }

    fn start(&mut self) {
        let c = self
            .node(&["src/main.ts"])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .unwrap();
        self.child = Some(c);
        until("the server to start", || {
            ureq::get(format!("{}/healthz", self.url())).call().is_ok()
        });
    }

    fn stop(&mut self) {
        if let Some(mut c) = self.child.take() {
            c.kill().unwrap();
            c.wait().unwrap();
        }
    }
}

impl Drop for Private {
    fn drop(&mut self) {
        self.stop();
    }
}

fn until(what: &str, mut ok: impl FnMut() -> bool) -> Duration {
    let start = Instant::now();
    while !ok() {
        assert!(start.elapsed() < Duration::from_secs(15), "waited too long for {what}");
        std::thread::sleep(Duration::from_millis(10));
    }
    start.elapsed()
}

/// Plays CaveCAD: the only thing here that writes to a cave.
struct CaveCad {
    url: String,
    token: String,
    device: String,
    doc: Document,
    /// Where the guest sits, to take them off again.
    seat: String,
}

const CAVE: &str = "stairstep-test";

impl CaveCad {
    fn send(&self, method: &str, path: &str, body: serde_json::Value) -> serde_json::Value {
        let req = ureq::http::Request::builder()
            .method(method)
            .uri(format!("{}{path}", self.url))
            .header("Authorization", format!("Bearer {}", self.token))
            .header("X-Cave-Device", &self.device)
            .header("Content-Type", "application/json")
            .body(body.to_string())
            .unwrap();
        let mut text = String::new();
        ureq::run(req)
            .unwrap()
            .into_body()
            .into_reader()
            .read_to_string(&mut text)
            .unwrap();
        serde_json::from_str(&text).unwrap()
    }

    /// Puts Stairstep on the server, shared with the guest to look at.
    fn new(url: String, people: &[String]) -> Self {
        let mut c = Self {
            url,
            token: people[0].clone(),
            device: String::new(),
            doc: Document::new(ActorId(7)),
            seat: String::new(),
        };
        let d = c.send(
            "POST",
            "/api/devices",
            serde_json::json!({ "publicKey": "A".repeat(43) }),
        );
        c.device = d["device"]["id"].as_str().unwrap().into();
        let p = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../studio-cave/tests/caves/StairstepCave.cavecad"
        );
        for op in studio_cave::document(&std::fs::read(p).unwrap()).unwrap().0.snapshot() {
            c.doc.apply(&op).unwrap();
        }
        c.send(
            "POST",
            "/api/caves",
            serde_json::json!({ "id": CAVE, "storage": "open" }),
        );
        let ops = serde_json::to_string(&c.doc.snapshot()).unwrap();
        let body = serde_json::json!({ "upTo": 0, "ops": ops }).to_string();
        c.send(
            "PUT",
            &format!("/api/caves/{CAVE}/snapshot"),
            serde_json::json!({ "upTo": 0, "version": 0, "locked": body }),
        );
        let label = serde_json::json!({ "name": "Stairstep Cave", "summary": {} }).to_string();
        c.send(
            "PUT",
            &format!("/api/caves/{CAVE}/label"),
            serde_json::json!({ "version": 0, "locked": label }),
        );
        let room = c.send(
            "POST",
            &format!("/api/caves/{CAVE}/rooms"),
            serde_json::json!({ "name": "Friends" }),
        );
        let path = format!(
            "/api/caves/{CAVE}/rooms/{}/guests/{}",
            room["id"].as_str().unwrap(),
            people[4]
        );
        c.send("PUT", &path, serde_json::json!({ "seat": "watcher" }));
        c.seat = path;
        c
    }

    fn post(&self, ops: &str) {
        let body = serde_json::json!({ "c": "0123456789abcdef", "ops": ops }).to_string();
        self.send(
            "POST",
            &format!("/api/caves/{CAVE}/entries"),
            serde_json::json!({ "version": 0, "locked": body }),
        );
    }

    fn act(&mut self, actions: Vec<Action>) {
        self.doc.edit(actions).unwrap();
        let ops = serde_json::to_string(&self.doc.take_outbox()).unwrap();
        self.post(&ops);
    }

    /// Ties a photo to a station, as the phone does, and uploads it unless told not to. Gives its SHA-256.
    fn photo(&mut self, name: &str, ext: &str, bytes: &[u8], upload: bool) -> String {
        let sha: String = sha2::Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect();
        let id = Id::from_name(name);
        let new = cave_photo::NewPhoto {
            ext: ext.into(),
            sha: sha.clone(),
            size: bytes.len() as u64,
            station: self.doc.ids_of(cave_doc::Kind::Station).first().copied(),
            label: String::new(),
            trip: None,
            caption: name.into(),
            heading: Some(140.0),
            tilt: None,
            taken_at: String::new(),
            seconds: None,
        };
        self.act(cave_photo::add(&self.doc, id, &new).unwrap());
        if upload {
            let path = cave_photo::path_of(id, ext);
            ureq::put(format!("{}/api/caves/{CAVE}/scans?path={path}", self.url))
                .header("Authorization", format!("Bearer {}", self.token))
                .header("Content-Type", "application/octet-stream")
                .send(bytes)
                .unwrap();
        }
        sha
    }

    /// Changes one shot's length, as a person would in CaveCAD.
    fn edit(&mut self, shot: Id, metres: f64) {
        let set = Action::Set {
            id: shot,
            field: Field::ShotDistance,
            value: Value::Number(Some(metres)),
        };
        self.act(vec![set]);
    }
}

fn a_shot(doc: &Document) -> Id {
    let ops = doc.snapshot();
    ops.iter()
        .find_map(|o| match o.action {
            Action::Set {
                id,
                field: Field::ShotDistance,
                ..
            } => Some(id),
            _ => None,
        })
        .unwrap()
}

fn same(a: &Document, b: &Document) -> bool {
    serde_json::to_string(&a.snapshot()).unwrap() == serde_json::to_string(&b.snapshot()).unwrap()
}

struct Following {
    stop: Arc<AtomicBool>,
    thread: Option<std::thread::JoinHandle<Result<(), Error>>>,
    seen: Arc<Mutex<(u64, usize)>>,
}

impl Following {
    fn new(server: Server, mut copy: Copy, path: PathBuf) -> Self {
        let (stop, seen) = (Arc::new(AtomicBool::new(false)), Arc::new(Mutex::new((copy.last(), 0))));
        let (s, n) = (stop.clone(), seen.clone());
        let thread = std::thread::spawn(move || {
            let changed = |c: &Copy| {
                c.save(&path).unwrap();
                let mut n = n.lock().unwrap();
                *n = (c.last(), n.1 + 1);
            };
            copy.follow(&server, &s, changed, |_| {})
        });
        Self {
            stop,
            thread: Some(thread),
            seen,
        }
    }

    fn at(&self) -> u64 {
        self.seen.lock().unwrap().0
    }

    fn end(mut self) -> Result<(), Error> {
        self.stop.store(true, Ordering::Relaxed);
        self.thread.take().unwrap().join().unwrap()
    }
}

/// Signs the owner in as they would in a browser, reading the emailed code from a pretend mail service. Gives back
/// the link that opens CaveStudio.
fn browser(private: &Private, page: &str) -> String {
    use std::io::Write;
    let query = url::Url::parse(page).unwrap();
    assert!(
        ureq::get(page)
            .call()
            .unwrap()
            .into_body()
            .read_to_string()
            .unwrap()
            .contains("go back to CaveStudio")
    );
    let mail = std::net::TcpListener::bind(("localhost", private.port + 100)).unwrap();
    let post = |path: &str, body: serde_json::Value| {
        let req = ureq::post(format!("{}{path}", private.url())).header("Content-Type", "application/json");
        let text = req
            .send(body.to_string())
            .unwrap()
            .into_body()
            .read_to_string()
            .unwrap();
        serde_json::from_str::<serde_json::Value>(&text).unwrap()
    };
    post("/signin/code", serde_json::json!({ "email": "owner@example.test" }));
    let (mut s, _) = mail.accept().unwrap();
    let (mut got, mut b) = (String::new(), [0; 4096]);
    while !got.contains("\"code\":\"") || !got.ends_with('}') {
        let n = s.read(&mut b).unwrap();
        assert!(n > 0, "{got}");
        got += std::str::from_utf8(&b[..n]).unwrap();
    }
    s.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 11\r\nConnection: close\r\n\r\n{\"ok\":true}").unwrap();
    let code = &got.split("\"code\":\"").nth(1).unwrap()[..6];
    let get = |k: &str| query.query_pairs().find(|(n, _)| n == k).unwrap().1.into_owned();
    let ask = serde_json::json!({ "email": "owner@example.test", "code": code, "desktop": get("desktop"), "challenge": get("challenge"), "state": get("state") });
    post("/signin/verify", ask)["next"].as_str().unwrap().into()
}

#[test]
#[ignore = "needs a private server: tools/sync-check.sh"]
fn signing_in_and_out() {
    let (private, _) = Private::new("signin", 8914, "poll");
    let (s, page) = SignIn::begin(&format!("{}/signin", private.url()));
    let code = s.code(&browser(&private, &page)).unwrap();
    // someone else who saw the link cannot use it, and spoils nothing by trying
    let (thief, _) = SignIn::begin("x");
    assert_eq!(thief.finish(&private.url(), &code), Err(Error::SignedOut));
    let token = s.finish(&private.url(), &code).unwrap();
    let server = || Server::new(&private.url(), &token);
    assert_eq!(server().list(), Ok(vec![]));
    server().sign_out().unwrap();
    assert_eq!(server().list(), Err(Error::SignedOut));
    // nobody there
    assert!(matches!(
        Server::new("http://localhost:8999", &token).list(),
        Err(Error::Offline(_))
    ));
}

#[test]
#[ignore = "needs a private server: tools/sync-check.sh"]
fn photos() {
    let (private, people) = Private::new("photos", 8915, "poll");
    let mut cad = CaveCad::new(private.url(), &people);
    let there = cad.photo("Formations", "jpg", b"a picture, as far as the server cares", true);
    let not_yet = cad.photo("Still on the phone", "heic", b"another", false);
    let join = |n: usize| Server::new(&private.url(), &people[n * 3 + 2]);
    assert_eq!(
        join(1).photo(CAVE, &there).unwrap(),
        b"a picture, as far as the server cares"
    );
    assert_eq!(join(1).photo(CAVE, &not_yet), Err(Error::NoAccess));
    assert_eq!(
        join(2).photo(CAVE, &there),
        Err(Error::NoAccess),
        "not shared with them"
    );
    assert!(matches!(join(1).photo(CAVE, "../entries"), Err(Error::Damaged(_))));
    // the server's file goes bad: not shown as the cave's photo
    std::fs::write(private.dir.join("scans").join(&there), b"something else").unwrap();
    assert!(matches!(join(1).photo(CAVE, &there), Err(Error::Damaged(_))));
    let studio_cave::Cave { legs, photos: list, .. } = studio_cave::from_document(&cad.doc);
    assert_eq!((list.len(), list.iter().all(|p| !p.station.is_empty())), (2, true));
    // each lies exactly on the end of a passage, and carries what the phone recorded
    let on_a_leg = |p: &studio_cave::Photo| p.at.is_some_and(|at| legs.iter().any(|l| l.a == at || l.b == at));
    assert!(list.iter().all(on_a_leg));
    assert!(list.iter().all(|p| p.heading.is_some()));
}

fn whole_story(name: &str, port: u16, mode: &'static str) {
    let (mut private, people) = Private::new(name, port, mode);
    let mut cad = CaveCad::new(private.url(), &people);
    let shot = a_shot(&cad.doc);
    let path = private.dir.join("copy.json");
    let url = private.url();
    let join = |n: usize| Server::new(&url, &people[n * 3 + 2]);

    // the list, as its owner, as a guest, and as someone it is not shared with
    let mine = join(0).list().unwrap();
    assert_eq!(
        (mine.len(), mine[0].name.as_str(), mine[0].shared, mine[0].readable),
        (1, "Stairstep Cave", false, true)
    );
    let me = join(0).me().unwrap();
    assert_eq!((me.name.as_str(), me.email.as_str()), ("Owner", "owner@example.test"));
    let theirs = join(1).list().unwrap();
    assert_eq!(
        (theirs.len(), theirs[0].owner.as_str(), theirs[0].shared),
        (1, "Owner", true)
    );
    assert!(join(2).list().unwrap().is_empty());
    let stop = AtomicBool::new(false);
    assert_eq!(
        Copy::new(CAVE).follow(&join(2), &stop, |_| {}, |_| {}),
        Err(Error::NoAccess)
    );
    assert_eq!(
        Server::new(&private.url(), "wrong").list().err(),
        Some(Error::SignedOut)
    );

    // download: the same passages as the file
    let f = Following::new(join(1), Copy::new(CAVE), path.clone());
    until("the download", || f.seen.lock().unwrap().1 > 0);
    assert_eq!(
        studio_cave::from_document(&Copy::load(&path).unwrap().doc).legs.len(),
        108
    );

    // live edits
    std::thread::sleep(Duration::from_millis(300));
    let mut slowest = Duration::ZERO;
    for n in 1..=5 {
        cad.edit(shot, 10.0 + n as f64);
        slowest = slowest.max(until("an edit", || f.at() == n));
    }
    println!("{name}: slowest edit arrived in {:.2} s", slowest.as_secs_f64());
    assert!(slowest < Duration::from_secs(if mode == "poll" { 5 } else { 2 }));
    assert!(same(&Copy::load(&path).unwrap().doc, &cad.doc));

    // the server goes away and comes back; edits made meanwhile, before this copy notices, all arrive
    private.stop();
    std::thread::sleep(Duration::from_millis(700));
    private.start();
    for n in 6..=30 {
        cad.edit(shot, 10.0 + n as f64);
    }
    until("the missed edits", || f.at() == 30);
    assert!(same(&Copy::load(&path).unwrap().doc, &cad.doc));
    f.end().unwrap();

    // closed, edited elsewhere, opened again from the saved copy
    cad.edit(shot, 77.0);
    let f = Following::new(join(1), Copy::load(&path).unwrap(), path.clone());
    until("the edit made while closed", || f.at() == 31);
    assert!(same(&Copy::load(&path).unwrap().doc, &cad.doc));

    // CaveStudio's own sign-in, used by hand to try to change the cave as its owner: the server refuses
    let sly = ureq::post(format!("{}/api/caves/{CAVE}/entries", private.url()))
        .header("Authorization", format!("Bearer {}", people[2]))
        .header("X-Cave-Device", &cad.device)
        .header("Content-Type", "application/json")
        .send(serde_json::json!({ "version": 0, "locked": "{}" }).to_string());
    assert!(matches!(sly, Err(ureq::Error::StatusCode(403))));

    // taken off the cave while it is open: told so, and the saved copy stays
    cad.send("DELETE", &cad.seat, serde_json::json!({}));
    until("the removal", || f.thread.as_ref().unwrap().is_finished());
    assert_eq!(f.end(), Err(Error::NoAccess));
    assert!(same(&Copy::load(&path).unwrap().doc, &cad.doc));
    cad.send("PUT", &cad.seat, serde_json::json!({ "seat": "watcher" }));
    let f = Following::new(join(1), Copy::load(&path).unwrap(), path.clone());

    // an edit from a newer CaveCAD: refused, and the last good copy still opens
    let newer = serde_json::to_string(&cad.doc.snapshot()[..1])
        .unwrap()
        .replace("\"kind\":\"", "\"kind\":\"Future");
    assert!(newer.contains("Future"), "{newer}");
    cad.post(&newer);
    until("the refusal", || f.thread.as_ref().unwrap().is_finished());
    assert!(matches!(f.end(), Err(Error::UpdateNeeded(_))));
    let kept = Copy::load(&path).unwrap();
    assert_eq!(kept.last(), 31);
    assert!(same(&kept.doc, &cad.doc));
}

#[test]
#[ignore = "needs a private server: tools/sync-check.sh"]
fn with_a_server_that_holds_the_line() {
    whole_story("stream", 8911, "stream");
}

#[test]
#[ignore = "needs a private server: tools/sync-check.sh"]
fn with_a_server_that_is_polled_like_the_live_one() {
    whole_story("poll", 8912, "poll");
}

/// The app itself, given by `STUDIO_APP`, using its own page.
#[test]
#[ignore = "needs a private server and a built app: tools/sync-check.sh"]
fn in_the_app() {
    use std::io::BufRead;
    let app = std::env::var("STUDIO_APP").expect("run tools/sync-check.sh");
    let (mut private, people) = Private::new("app", 8913, "stream");
    let mut cad = CaveCad::new(private.url(), &people);
    let shot = a_shot(&cad.doc);
    // what an iPhone writes, a PNG, and one the phone has not sent yet
    let icon = concat!(env!("CARGO_MANIFEST_DIR"), "/../../app/src-tauri/icons/icon.png");
    let heic = private.dir.join("made-up.heic");
    let made = Command::new("sips")
        .args(["-s", "format", "heic", icon, "--out"])
        .arg(&heic)
        .output()
        .unwrap();
    assert!(made.status.success());
    cad.photo("Made-up HEIC", "heic", &std::fs::read(&heic).unwrap(), true);
    cad.photo("Made-up PNG", "png", &std::fs::read(icon).unwrap(), true);
    cad.photo("Still on the phone", "jpg", b"later", false);
    let mut run = |private: &Private, check: &str| {
        let mut child = Command::new(&app)
            .env("STUDIO_SERVER", private.url())
            .env("STUDIO_CHECK", check)
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        let mut said = String::new();
        for line in std::io::BufReader::new(child.stdout.take().unwrap()).lines() {
            let line = line.unwrap();
            if let Some(page) = line.strip_prefix("sign in at ") {
                // as the browser does: the Mac finds the app that owns the link
                let link = browser(private, page);
                let bundle = Path::new(&app).ancestors().nth(3).unwrap();
                assert!(
                    Command::new("open")
                        .arg("-a")
                        .arg(bundle)
                        .arg(link)
                        .status()
                        .unwrap()
                        .success()
                );
                continue;
            }
            println!("{line}");
            if line.contains("ready for an edit") {
                cad.edit(shot, 60.0);
            }
            if line.contains("ready for a removal") {
                let gone = cave_photo::remove(&cad.doc, &[Id::from_name("Made-up PNG")]).unwrap();
                cad.act(gone);
            }
            if line.contains("ready to lose the placed one") {
                let gone = cave_photo::remove(&cad.doc, &[Id::from_name("Made-up HEIC")]).unwrap();
                cad.act(gone);
            }
            if line.contains("ready for its return") {
                cad.photo("Made-up PNG again", "png", &std::fs::read(icon).unwrap(), true);
            }
            said += &line;
        }
        child.wait().unwrap();
        assert!(!said.contains(": NO"), "{said}");
        said.matches(": yes").count()
    };
    assert_eq!(run(&private, "server"), 16);
    private.stop();
    assert_eq!(run(&private, "server-offline"), 3);
    private.start();
    assert_eq!(run(&private, "server-again"), 4);
    let left = "import { openDb } from './src/db.ts'; const r = openDb(process.env.DB_PATH).prepare(\
        \"SELECT COUNT(*) AS n FROM studio_sessions WHERE revoked_at IS NOT NULL\").get(); console.log(r.n)";
    let out = private.node(&["--input-type=module", "-e", left]).output().unwrap();
    assert_eq!(
        String::from_utf8_lossy(&out.stdout).trim(),
        "1",
        "signed out on the server too"
    );
}

#[test]
fn a_damaged_saved_copy_is_an_error() {
    let p = std::env::temp_dir().join(format!("studio-sync-{}.json", std::process::id()));
    std::fs::write(&p, b"{\"format\":1,\"cave\":\"x\"").unwrap();
    let r = Copy::load(Path::new(&p)).err();
    std::fs::remove_file(&p).unwrap();
    assert!(matches!(r, Some(Error::Damaged(_))));
}
