//! A cave's sheets as a log of changes, kept the way CaveCAD keeps a cave: SQLite rows, each with a hash of its own that
//! proves it. The sheets are what the changes add up to, so any earlier moment can be had again, and what one damaged
//! file has lost can be taken from another that shares its history.
//!
//! The store, the hashes and the self-repair are CaveCAD's. What the changes mean is ours: `add` a whole thing, `put` one
//! field (or take it away), `drop` a thing. CaveCAD knows none of these and leaves them alone.

pub mod pictures;
mod state;

use cave_oplog::canon::op_hash;
use cave_oplog::{AppendCtx, OpRow, OpStore, OplogError, TxnBatch, TxnMeta};
use cave_sqlite::CaveFile;
use pollster::block_on;
use serde_json::{Map, Value, json};
use state::{Fields, LOOK, State, apart, together};
use std::collections::{BTreeMap, HashSet};
use std::path::Path;
use studio_cave::Damage;

type Key = (u64, u64);

pub struct Book {
    file: CaveFile,
    id: String,
    /// By clock, then by who made them: the order they count in.
    rows: BTreeMap<Key, OpRow>,
    state: State,
    /// Who makes the changes from now on.
    me: u64,
}

/// What one step did to one thing.
#[derive(Clone, PartialEq, Debug, serde::Serialize)]
pub struct Deed {
    /// `add`, `drop` or `put`.
    pub how: &'static str,
    /// The thing's name in the log: `scene`, `47`, `47/L0` or `47/52`.
    pub what: String,
    /// The kind of item, and which of the lines of the title block it is.
    pub t: Option<String>,
    pub key: Option<String>,
    /// What changed: fields, and for a field with parts the part, as `doc.map.x`. For how an item lies on the page `move`,
    /// `turn` or `size`.
    pub fields: Vec<String>,
}

/// One step of the history, in enough detail to say what it was.
#[derive(Clone, PartialEq, Debug, serde::Serialize)]
pub struct Told {
    pub to: u64,
    pub time: Option<i64>,
    /// The first of them; `more` is how many others there were.
    pub deeds: Vec<Deed>,
    pub more: usize,
}

/// Steps can change a whole survey. Nobody reads that many.
const DEEDS: usize = 40;

/// Names for what differs between two values of a field.
fn parts(field: &str, was: Option<&Value>, is: Option<&Value>) -> Vec<String> {
    if field == "m" {
        let m = |v: Option<&Value>| -> Option<Vec<f64>> { v?.as_array()?.iter().map(Value::as_f64).collect() };
        if let (Some(a), Some(b)) = (m(was), m(is))
            && a.len() == 6
            && b.len() == 6
        {
            let near = |x: f64, y: f64| (x - y).abs() < 1e-6;
            let area = |m: &[f64]| m[0] * m[3] - m[1] * m[2];
            let how = if (0..4).all(|i| near(a[i], b[i])) {
                "move"
            } else if near(area(&a), area(&b)) {
                "turn"
            } else {
                "size"
            };
            return vec![how.into()];
        }
    }
    let (Some(Value::Object(a)), Some(Value::Object(b))) = (was, is) else {
        return vec![field.into()];
    };
    let keys = a.keys().chain(b.keys().filter(|k| !a.contains_key(*k)));
    keys.filter(|k| a.get(*k) != b.get(*k))
        .map(|k| format!("{field}.{k}"))
        .collect()
}

/// One step of the history.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Moment {
    /// Give this to [`Book::at`].
    pub to: u64,
    /// Milliseconds since 1970.
    pub time: Option<i64>,
    pub changes: usize,
}

fn text(e: OplogError) -> String {
    e.to_string()
}

/// A number nobody else has, small enough for any reader.
fn chance() -> u64 {
    use std::hash::{BuildHasher, Hasher};
    (std::collections::hash_map::RandomState::new().build_hasher().finish() >> 12).max(1)
}

/// True for a log, false for the older sheets files, which are text.
pub fn is_book(bytes: &[u8]) -> bool {
    bytes.iter().find(|b| !b.is_ascii_whitespace()) != Some(&b'{')
}

/// Reads what the page sends. Half of a character in two parts, which is no character, becomes the mark for one.
fn parse(text: &str) -> Result<Value, String> {
    serde_json::from_str(text).or_else(|e| {
        let mut out = String::with_capacity(text.len());
        let mut rest = text;
        while let Some(at) = rest.find('\\') {
            let c = rest.as_bytes();
            let half = c.get(at + 1..at + 4).is_some_and(|x| {
                x[..2].eq_ignore_ascii_case(b"ud") && matches!(x[2], b'8'..=b'9' | b'a'..=b'f' | b'A'..=b'F')
            });
            let len = if half { 6 } else { 2 };
            out.push_str(&rest[..at]);
            let Some(this) = rest.get(at..at + len) else {
                return Err(e.to_string());
            };
            out.push_str(if half { "\\ufffd" } else { this });
            rest = &rest[at + len..];
        }
        out.push_str(rest);
        serde_json::from_str(&out).map_err(|e| e.to_string())
    })
}

/// The book some sheets belong to, as the page names it.
pub fn id_of(text: &str) -> Option<String> {
    Some(parse(text).ok()?.get("book")?.as_str()?.to_string())
}

fn value(r: &OpRow) -> Option<Value> {
    Some(serde_json::from_str::<Value>(&r.payload).ok()?.get_mut("v")?.take())
}

fn apply(s: &mut State, r: &OpRow) {
    match (r.kind.as_str(), value(r)) {
        ("add", Some(Value::Object(f))) => drop(s.insert(r.target_id.clone(), f)),
        ("drop", _) => drop(s.remove(&r.target_id)),
        // an item that lost its beginning is no item any more
        ("put", _) if is_item(&r.target_id) && !s.contains_key(&r.target_id) => {}
        ("put", v) => {
            let f = s.entry(r.target_id.clone()).or_default();
            match v {
                Some(v) => drop(f.insert(r.field.clone(), v)),
                None => drop(f.shift_remove(&r.field)),
            }
        }
        _ => {}
    }
}

fn play<'a>(rows: impl Iterator<Item = &'a OpRow>) -> State {
    let mut s = State::new();
    rows.for_each(|r| apply(&mut s, r));
    s
}

fn is_item(name: &str) -> bool {
    name.split_once('/').is_some_and(|(_, own)| !own.starts_with('L'))
}

type Change = (&'static str, String, String, Value);

fn changes(from: &State, to: &State) -> Vec<Change> {
    let mut out: Vec<Change> = vec![];
    for name in from.keys().filter(|n| !to.contains_key(*n)) {
        out.push(("drop", name.clone(), String::new(), json!({})));
    }
    let none = Fields::new();
    for (name, f) in to {
        let had = from.get(name);
        // an item comes whole; the rest field by field, so that no single change holds a sheet
        if had.is_none() && is_item(name) {
            out.push(("add", name.clone(), String::new(), json!({ "v": f })));
            continue;
        }
        let had = had.unwrap_or(&none);
        for (k, v) in f.iter().filter(|(k, v)| had.get(*k) != Some(v)) {
            out.push(("put", name.clone(), k.clone(), json!({ "v": v })));
        }
        for k in had.keys().filter(|k| !f.contains_key(*k)) {
            out.push(("put", name.clone(), k.clone(), json!({})));
        }
    }
    out
}

impl Book {
    fn with(file: CaveFile, id: String, rows: impl IntoIterator<Item = OpRow>) -> Self {
        let rows: BTreeMap<_, _> = rows.into_iter().map(|r| ((r.clock, r.actor), r)).collect();
        let state = play(rows.values());
        Self {
            file,
            id,
            rows,
            state,
            me: chance(),
        }
    }

    /// An empty one in memory.
    pub fn new(id: Option<String>) -> Result<Self, String> {
        let id = id.unwrap_or_else(|| format!("{:013x}{:013x}", chance(), chance()));
        Ok(Self::with(CaveFile::memory(&id).map_err(text)?, id, []))
    }

    /// Makes a file of this one, where each later change is on the disk as soon as it is made.
    pub fn live(self, path: &Path) -> Result<Self, String> {
        std::fs::write(path, self.file.to_bytes().map_err(text)?).map_err(|e| e.to_string())?;
        Ok(Self {
            file: CaveFile::open(path).map_err(text)?,
            ..self
        })
    }

    /// Opens a live one again to go on with it. Only when nothing is wrong with it.
    pub fn resume(path: &Path) -> Option<Self> {
        Self::sound(CaveFile::open(path).ok()?)
    }

    fn sound(file: CaveFile) -> Option<Self> {
        let rows = block_on(file.read_ops(0)).ok()?;
        let all = rows.len() as u64;
        let good = rows.iter().all(|(_, r)| r.compute_hash().is_ok_and(|h| h == r.op_hash));
        let whole = block_on(file.txns())
            .ok()?
            .iter()
            .map(|t| u64::from(t.n_ops))
            .sum::<u64>()
            == all;
        let last = rows.last().is_none_or(|(n, _)| *n == all);
        if !good || !whole || !last || !file.integrity_check().is_ok_and(|w| w.is_empty() || w == ["ok"]) {
            return None;
        }
        let id = file.cave_id();
        Some(Self::with(file, id, rows.into_iter().map(|(_, r)| r)))
    }

    /// Reads a file. A damaged one gives back every change that can be proven, and what it has lost is looked for in
    /// `others`, which count only when they share its history. When nothing at all is left of it, `twin`, the copy kept of
    /// this very file, stands in.
    pub fn read(bytes: &[u8], others: &[Vec<u8>], twin: Option<&[u8]>) -> Result<(Self, Option<Damage>), String> {
        let open = |b: &[u8]| Self::sound(CaveFile::from_bytes(b).ok()?);
        if let Some(b) = open(bytes).or_else(|| open(&studio_cave::in_step(bytes)?)) {
            return Ok((b, None));
        }
        let left = studio_cave::rows(bytes);
        let (mut id, mut look) = (None, None);
        let mut last = left.last as usize;
        let mut rows: BTreeMap<Key, OpRow> = BTreeMap::new();
        let ours: HashSet<[u8; 32]> = left.sound.iter().map(|r| r.op_hash).collect();
        let kin = others
            .iter()
            .filter_map(|b| open(b))
            .filter(|b| b.rows.values().any(|r| ours.contains(&r.op_hash)));
        for b in kin.chain(twin.filter(|_| ours.is_empty()).and_then(open)) {
            if b.rows.len() >= last || look.is_none() {
                look = b.file.meta_get("look").ok().flatten();
            }
            last = last.max(b.rows.len());
            id = Some(b.id);
            rows.extend(b.rows);
        }
        rows.extend(left.sound.into_iter().map(|r| ((r.clock, r.actor), r)));
        if rows.is_empty() {
            return Err("It is damaged, and nothing in it can be read.".into());
        }
        let mut out = Self::new(id)?;
        let damage = Damage {
            kept: rows.len(),
            lost: last.saturating_sub(rows.len()),
        };
        out.take(rows.into_values().collect())?;
        if let Some(look) = look {
            out.file.meta_set("look", &look).map_err(text)?;
        }
        Ok((out, Some(damage)))
    }

    /// Adds changes made elsewhere; those already here are passed over.
    fn take(&mut self, rows: Vec<OpRow>) -> Result<(), String> {
        let mut steps: BTreeMap<Key, Vec<OpRow>> = BTreeMap::new();
        for r in rows {
            if !self.rows.contains_key(&(r.clock, r.actor)) {
                steps.entry((r.txn, r.actor)).or_default().push(r);
            }
        }
        for ((txn, actor), rows) in steps {
            let time = rows.iter().find_map(|r| r.recorded_at);
            self.append(txn, actor, rows, time)?;
        }
        self.state = play(self.rows.values());
        Ok(())
    }

    /// Takes over the history of another copy of the same sheets.
    pub fn join(&mut self, other: &Self) -> Result<(), String> {
        self.take(other.rows.values().cloned().collect())
    }

    fn append(&mut self, txn: u64, actor: u64, rows: Vec<OpRow>, time: Option<i64>) -> Result<(), String> {
        let meta = TxnMeta {
            actor,
            txn,
            label: String::new(),
            detail: String::new(),
            scope: String::new(),
            grp: None,
            undoes: None,
            n_ops: rows.len() as u32,
            recorded_at: time,
        };
        let batch = TxnBatch { meta, rows };
        let done = block_on(self.file.append_txn(&batch, &AppendCtx { recorded_at: time })).map_err(text)?;
        if done.quarantined > 0 {
            return Err("a change could not be kept".into());
        }
        self.rows
            .extend(batch.rows.into_iter().map(|r| ((r.clock, r.actor), r)));
        Ok(())
    }

    /// Records what is different in the page's sheets, as one step. Gives how many changes that took.
    pub fn update(&mut self, sheets: &str, time: Option<i64>) -> Result<usize, String> {
        let p = parse(sheets)?;
        let to = apart(&p, &self.state).ok_or("It is not a CaveStudio file.")?;
        let list = changes(&self.state, &to);
        let first = self.rows.last_key_value().map_or(1, |(k, _)| k.0 + 1);
        let mut rows = Vec::with_capacity(list.len());
        for (clock, (kind, target, field, payload)) in (first..).zip(&list) {
            let payload = payload.to_string();
            let hash = op_hash(self.me, clock, kind, target, field, 1, &payload).map_err(text)?;
            rows.push(OpRow {
                actor: self.me,
                clock,
                txn: first,
                kind: (*kind).into(),
                field: field.clone(),
                target_id: target.clone(),
                pv: 1,
                payload,
                op_hash: hash,
                recorded_at: time,
            });
        }
        if !rows.is_empty() {
            self.append(first, self.me, rows, time)?;
            self.state = to;
        }
        let look: Map<String, Value> = LOOK
            .iter()
            .filter_map(|k| Some(((*k).to_string(), p.get(*k)?.clone())))
            .collect();
        self.file
            .meta_set("look", &Value::Object(look).to_string())
            .map_err(text)?;
        Ok(list.len())
    }

    /// The sheets as the page takes them.
    pub fn text(&self) -> String {
        self.told(&self.state)
    }

    fn told(&self, s: &State) -> String {
        let mut p = together(s);
        let look = self.file.meta_get("look").ok().flatten();
        let look = look.and_then(|l| serde_json::from_str::<Fields>(&l).ok());
        p["book"] = json!(self.id);
        for (k, v) in look.into_iter().flatten() {
            p[k] = v;
        }
        p.to_string()
    }

    /// Every step there has been, oldest first.
    pub fn moments(&self) -> Vec<Moment> {
        let mut out: BTreeMap<Key, Moment> = BTreeMap::new();
        for r in self.rows.values() {
            let m = out.entry((r.txn, r.actor)).or_insert(Moment {
                to: 0,
                time: r.recorded_at,
                changes: 0,
            });
            m.to = m.to.max(r.clock);
            m.changes += 1;
        }
        out.into_values().collect()
    }

    /// Every step there has been, oldest first, and what each one did.
    pub fn steps(&self) -> Vec<Told> {
        let mut s = State::new();
        let mut out: Vec<(Key, Told)> = vec![];
        for r in self.rows.values() {
            let step = (r.txn, r.actor);
            if out.last().is_none_or(|o| o.0 != step) {
                let told = Told {
                    to: r.clock,
                    time: r.recorded_at,
                    deeds: vec![],
                    more: 0,
                };
                out.push((step, told));
            }
            let was = s.get(&r.target_id);
            let how = match r.kind.as_str() {
                "drop" => "drop",
                _ if was.is_none() => "add",
                _ => "put",
            };
            // what it was, for something that goes, and what it is for the rest
            let word = |s: &State, k: &str| Some(s.get(&r.target_id)?.get(k)?.as_str()?.to_string());
            let (mut t, mut key) = (word(&s, "t"), word(&s, "key"));
            let old = (how == "put")
                .then(|| was.and_then(|f| f.get(&r.field)).cloned())
                .flatten();
            apply(&mut s, r);
            if how == "add" {
                (t, key) = (word(&s, "t"), word(&s, "key"));
            }
            let Some((_, told)) = out.last_mut() else { continue };
            told.to = told.to.max(r.clock);
            let fields = if how == "put" {
                parts(
                    &r.field,
                    old.as_ref(),
                    s.get(&r.target_id).and_then(|f| f.get(&r.field)),
                )
            } else {
                vec![]
            };
            if let Some(d) = told.deeds.iter_mut().find(|d| d.what == r.target_id) {
                if d.how == "put" {
                    d.fields.extend(fields);
                }
            } else if told.deeds.len() < DEEDS {
                told.deeds.push(Deed {
                    how,
                    what: r.target_id.clone(),
                    t,
                    key,
                    fields,
                });
            } else {
                told.more += 1;
            }
        }
        out.into_iter().map(|o| o.1).collect()
    }

    /// The sheets as they were at a moment.
    pub fn at(&self, moment: u64) -> String {
        self.told(&play(self.rows.values().filter(|r| r.clock <= moment)))
    }

    /// Every photo that was ever on the sheets, so that any step can be shown again.
    pub fn photos(&self) -> HashSet<String> {
        fn look(v: &Value, out: &mut HashSet<String>) {
            match v {
                Value::Object(o) => o.iter().for_each(|(k, v)| match v {
                    Value::String(s) if k == "sha" => drop(out.insert(s.clone())),
                    v => look(v, out),
                }),
                Value::Array(a) => a.iter().for_each(|v| look(v, out)),
                _ => {}
            }
        }
        let mut out = HashSet::new();
        // the survey lists all of the cave's photos, placed or not
        for r in self
            .rows
            .values()
            .filter(|r| r.target_id != "scene" && r.payload.contains("sha"))
        {
            look(&serde_json::from_str(&r.payload).unwrap_or_default(), &mut out);
        }
        for r in self
            .rows
            .values()
            .filter(|r| r.field.contains("sha") && r.target_id != "scene")
        {
            let mut v = serde_json::from_str(&r.payload).unwrap_or_default();
            if let Value::Object(o) = &mut v
                && let Some(s) = o.values().find_map(Value::as_str)
            {
                v = s.into();
            }
            out.extend(v.as_str().map(String::from));
        }
        out.retain(|s| pictures::is_name(s));
        out
    }

    pub fn id(&self) -> &str {
        &self.id
    }

    /// The whole file. Not compressed, so that damage costs only the changes it hits, and with CaveCAD's self-repair at
    /// the end. What is given back has been read again and says the same.
    pub fn bytes(&self) -> Result<Vec<u8>, String> {
        let mut b = self.file.to_bytes().map_err(text)?;
        b.extend(cave_shield::guard(&b));
        match Self::read(&b, &[], None) {
            Ok((back, None)) if back.state == self.state && back.rows.len() == self.rows.len() => Ok(b),
            _ => Err("The new file could not be read back, so the old one was left as it is.".into()),
        }
    }
}
