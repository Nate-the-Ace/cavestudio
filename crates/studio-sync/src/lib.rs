//! Reads caves from the CaveCAD server and keeps a copy on this computer current. It has no way to change a cave:
//! nothing here sends one anywhere, and the server refuses changes from a CaveStudio sign-in.

mod signin;
pub use signin::SignIn;

use cave_doc::{ActorId, Document, Op};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use std::io::{BufRead, BufReader, Read};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Error {
    /// No answer, or the server is in trouble. Worth trying again.
    Offline(String),
    SignedOut,
    /// The person has no CaveCAD membership.
    NotMember,
    /// This cave is not, or no longer, shared with them.
    NoAccess,
    /// The cave holds something this version of CaveStudio does not know.
    UpdateNeeded(String),
    /// The server or the saved copy sent something that makes no sense.
    Damaged(String),
}

impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Error::Offline(_) => write!(f, "The CaveCAD server cannot be reached."),
            Error::SignedOut => write!(f, "Please sign in to CaveCAD again."),
            Error::NotMember => write!(f, "CaveCAD is invite only."),
            Error::NoAccess => write!(f, "This cave is not shared with you."),
            Error::UpdateNeeded(_) => write!(f, "This cave needs a newer version of CaveStudio."),
            Error::Damaged(_) => write!(f, "This cave could not be read."),
        }
    }
}

impl std::error::Error for Error {}

/// One line of the cave list.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Listed {
    pub id: String,
    pub name: String,
    pub owner: String,
    /// Shared with this person by someone else.
    pub shared: bool,
    /// False for caves locked before CaveCAD kept them open; CaveCAD must open those once first.
    pub readable: bool,
}

/// Who a sign-in belongs to, as CaveCAD shows them.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Me {
    pub name: String,
    pub email: String,
    pub colour: String,
    /// A small picture as a data URL.
    pub avatar: Option<String>,
}

pub struct Server {
    agent: ureq::Agent,
    base: String,
    token: String,
}

/// A stream is read for at most this long before asking again, so a dead connection is noticed. Nothing is missed:
/// each request names the last edit already held.
const LISTEN: Duration = Duration::from_secs(60);
/// Pause between requests when the server answers and hangs up, as CaveCAD itself waits.
const POLL: Duration = Duration::from_secs(3);
const MAX_ANSWER: u64 = 256 * 1024 * 1024;
/// What the CaveCAD server itself takes.
const MAX_PHOTO: u64 = 25 * 1024 * 1024;

fn damaged(e: impl std::fmt::Display) -> Error {
    Error::Damaged(e.to_string())
}

fn failed(e: ureq::Error) -> Error {
    match e {
        ureq::Error::StatusCode(401) => Error::SignedOut,
        ureq::Error::StatusCode(403 | 404) => Error::NoAccess,
        e => Error::Offline(e.to_string()),
    }
}

fn agent() -> ureq::Agent {
    let tls = ureq::tls::TlsConfig::builder()
        .provider(ureq::tls::TlsProvider::NativeTls)
        .root_certs(ureq::tls::RootCerts::PlatformVerifier)
        .build();
    ureq::Agent::config_builder()
        .tls_config(tls)
        .timeout_connect(Some(Duration::from_secs(10)))
        .timeout_recv_response(Some(Duration::from_secs(20)))
        .timeout_recv_body(Some(LISTEN))
        .max_redirects(0) // the sign-in must never follow a redirect to another address
        .build()
        .into()
}

impl Server {
    /// Contacts nobody yet.
    pub fn new(base: &str, token: &str) -> Self {
        Self {
            agent: agent(),
            base: base.trim_end_matches('/').into(),
            token: token.into(),
        }
    }

    /// Ends this sign-in on the server too.
    pub fn sign_out(self) -> Result<(), Error> {
        let url = format!("{}/api/studio-signout", self.base);
        let post = self
            .agent
            .post(url)
            .header("Authorization", format!("Bearer {}", self.token));
        post.header("Content-Type", "application/json")
            .send("{}")
            .map_err(failed)?;
        Ok(())
    }

    fn get(&self, path: &str) -> Result<impl Read + use<>, Error> {
        let res = self
            .agent
            .get(format!("{}{path}", self.base))
            .header("Authorization", format!("Bearer {}", self.token))
            .call()
            .map_err(failed)?;
        Ok(res.into_body().into_reader())
    }

    fn json<T: DeserializeOwned>(&self, path: &str) -> Result<T, Error> {
        let mut text = String::new();
        // read first, so a broken connection is not mistaken for a broken answer
        self.get(path)?
            .take(MAX_ANSWER)
            .read_to_string(&mut text)
            .map_err(|e| Error::Offline(e.to_string()))?;
        serde_json::from_str(&text).map_err(damaged)
    }

    /// One picture of a cave, proven to be the one asked for.
    pub fn photo(&self, cave: &str, sha: &str) -> Result<Vec<u8>, Error> {
        if sha.len() != 64 || !sha.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err(Error::Damaged("not a photo".into()));
        }
        let res = self
            .agent
            .get(format!("{}/api/caves/{cave}/scans/{sha}", self.base))
            .header("Authorization", format!("Bearer {}", self.token))
            .config()
            .timeout_recv_body(Some(Duration::from_secs(300))) // 25 MB from a slow connection
            .build()
            .call()
            .map_err(failed)?;
        let mut bytes = Vec::new();
        let mut body = res.into_body().into_reader().take(MAX_PHOTO);
        body.read_to_end(&mut bytes)
            .map_err(|e| Error::Offline(e.to_string()))?;
        if signin::hex_sha(&bytes) != sha {
            return Err(Error::Damaged("the photo is not the one asked for".into()));
        }
        Ok(bytes)
    }

    pub fn me(&self) -> Result<Me, Error> {
        self.json("/api/studio-me")
    }

    pub fn list(&self) -> Result<Vec<Listed>, Error> {
        #[derive(Deserialize)]
        struct Label {
            locked: String,
        }
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Row {
            id: String,
            label: Option<Label>,
            storage: String,
            role: String,
            owner_name: Option<String>,
        }
        #[derive(Deserialize)]
        struct Answer {
            caves: Vec<Row>,
        }
        #[derive(Deserialize)]
        struct Name {
            name: String,
        }
        let a: Answer = self.json("/api/caves").map_err(|e| match e {
            Error::NoAccess => Error::NotMember,
            e => e,
        })?;
        Ok(a.caves
            .into_iter()
            .map(|r| {
                let readable = r.storage == "open";
                let name = r
                    .label
                    .filter(|_| readable)
                    .and_then(|l| serde_json::from_str::<Name>(&l.locked).ok());
                Listed {
                    name: name
                        .map(|n| n.name)
                        .filter(|n| !n.is_empty())
                        .unwrap_or_else(|| "Untitled cave".into()),
                    owner: r.owner_name.unwrap_or_default(),
                    shared: r.role != "owner",
                    readable,
                    id: r.id,
                }
            })
            .collect())
    }
}

fn ops(text: &str) -> Result<Vec<Op>, Error> {
    // a kind or field this build has never heard of fails here, before anything is applied
    serde_json::from_str(text).map_err(|e| Error::UpdateNeeded(e.to_string()))
}

#[derive(Deserialize)]
struct Line {
    t: String,
    #[serde(default)]
    number: u64,
    #[serde(default)]
    locked: String,
}

/// A server cave as held on this computer.
pub struct Copy {
    id: String,
    pub doc: Document,
    /// Number of the last edit held.
    last: u64,
}

#[derive(Serialize, Deserialize)]
struct Saved {
    format: u32,
    cave: String,
    last: u64,
    ops: serde_json::Value,
}

impl Copy {
    pub fn new(id: &str) -> Self {
        Self {
            id: id.into(),
            doc: Document::new(ActorId(1)),
            last: 0,
        }
    }

    pub fn last(&self) -> u64 {
        self.last
    }

    pub fn load(path: &Path) -> Result<Self, Error> {
        let s: Saved = serde_json::from_slice(&std::fs::read(path).map_err(damaged)?).map_err(damaged)?;
        if s.format != 1 {
            return Err(Error::UpdateNeeded(format!("saved copy format {}", s.format)));
        }
        let mut copy = Self::new(&s.cave);
        copy.apply(&serde_json::from_value::<Vec<Op>>(s.ops).map_err(|e| Error::UpdateNeeded(e.to_string()))?)?;
        copy.last = s.last;
        Ok(copy)
    }

    /// Writes a new file, then swaps it in, so a crash leaves the old copy whole.
    pub fn save(&self, path: &Path) -> std::io::Result<()> {
        let ops = serde_json::to_value(self.doc.snapshot())?;
        let s = Saved {
            format: 1,
            cave: self.id.clone(),
            last: self.last,
            ops,
        };
        let part = path.with_extension("part");
        std::fs::write(&part, serde_json::to_vec(&s)?)?;
        std::fs::File::open(&part)?.sync_all()?;
        std::fs::rename(part, path)
    }

    fn apply(&mut self, ops: &[Op]) -> Result<(), Error> {
        ops.iter()
            .try_for_each(|op| self.doc.apply(op))
            .map_err(|e| Error::UpdateNeeded(format!("{e:?}")))
    }

    /// Takes the server's full copy, if it is newer than this one.
    fn catch_up(&mut self, server: &Server) -> Result<bool, Error> {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Snapshot {
            up_to: u64,
            key_version: u32,
            locked: String,
        }
        #[derive(Deserialize)]
        struct Answer {
            snapshot: Option<Snapshot>,
        }
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Body {
            up_to: u64,
            ops: String,
        }
        // after=0 also means "none held", and a first full copy is numbered 0
        let after = if self.last == 0 {
            String::new()
        } else {
            format!("?after={}", self.last)
        };
        let a: Answer = server.json(&format!("/api/caves/{}/snapshot{after}", self.id))?;
        let Some(s) = a.snapshot else { return Ok(false) };
        if s.key_version != 0 {
            return Err(Error::Damaged("locked cave".into()));
        }
        let b: Body = serde_json::from_str(&s.locked).map_err(damaged)?;
        if b.up_to != s.up_to {
            return Err(Error::Damaged("full copy has the wrong number".into()));
        }
        let was = self.doc.revision();
        self.apply(&ops(&b.ops)?)?;
        self.last = self.last.max(s.up_to);
        Ok(self.doc.revision() != was)
    }

    /// Takes one edit. False if it was already held.
    fn take(&mut self, line: &Line) -> Result<bool, Error> {
        #[derive(Deserialize)]
        struct Body {
            ops: String,
        }
        if line.number <= self.last {
            return Ok(false);
        }
        let b: Body = serde_json::from_str(&line.locked).map_err(damaged)?;
        self.apply(&ops(&b.ops)?)?;
        self.last = line.number;
        Ok(true)
    }

    /// Follows the cave until `stop`, or until something only a person can fix. `changed` runs after each batch of
    /// edits, once the copy is whole; it is where to save and redraw. After an error, throw this copy away and load
    /// the saved one: an unreadable edit may have been half taken in.
    pub fn follow(
        &mut self,
        server: &Server,
        stop: &AtomicBool,
        mut changed: impl FnMut(&Self),
        mut online: impl FnMut(bool),
    ) -> Result<(), Error> {
        let mut wait = Duration::from_millis(500);
        while !stop.load(Ordering::Relaxed) {
            match self.listen(server, stop, &mut changed, &mut online) {
                Ok(()) => wait = Duration::from_millis(500),
                Err(Error::Offline(_)) => {
                    online(false);
                    sleep(wait, stop);
                    wait = (wait * 2).min(Duration::from_secs(30));
                }
                Err(e) => return Err(e),
            }
        }
        Ok(())
    }

    /// One connection's worth.
    fn listen(
        &mut self,
        server: &Server,
        stop: &AtomicBool,
        changed: &mut impl FnMut(&Self),
        online: &mut impl FnMut(bool),
    ) -> Result<(), Error> {
        let mut news = self.catch_up(server)?;
        let start = std::time::Instant::now();
        let body = server.get(&format!("/api/caves/{}/stream?after={}", self.id, self.last))?;
        let mut live = false;
        for text in BufReader::new(body).lines() {
            if stop.load(Ordering::Relaxed) {
                return Ok(());
            }
            // a cut or timed-out connection keeps what came whole; the next one asks for the rest
            let Ok(text) = text else { break };
            // a line cut short is the same thing
            let Ok(line) = serde_json::from_str::<Line>(&text) else {
                break;
            };
            match line.t.as_str() {
                "entry" => {
                    news |= self.take(&line)?;
                }
                "live" => {
                    live = true;
                    online(true);
                }
                _ => {}
            }
            if live && std::mem::take(&mut news) {
                changed(self);
            }
        }
        if news {
            changed(self);
        }
        if !live {
            return Err(Error::Offline("cut off while catching up".into()));
        }
        // a server that answers and hangs up at once is polled; one that held the line is asked again straight away
        if start.elapsed() < POLL {
            sleep(POLL, stop);
        }
        Ok(())
    }
}

fn sleep(d: Duration, stop: &AtomicBool) {
    let end = std::time::Instant::now() + d;
    while !stop.load(Ordering::Relaxed) && std::time::Instant::now() < end {
        std::thread::sleep(Duration::from_millis(50));
    }
}
