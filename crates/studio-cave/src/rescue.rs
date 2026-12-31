//! Gets back what a damaged `.cavecad` still holds, without the database engine: every change is found by its shape in
//! the raw bytes and kept only if its own hash proves it is as it was written. Nothing is guessed, and the file is never
//! written to.

use crate::inflate;
use cave_oplog::{Decoded, OpRow, Upcasters, decode_row, repair::repair_by_hash};
use std::collections::{BTreeMap, HashSet};

/// What damage cost a cave.
#[derive(Clone, Copy, PartialEq, Eq, Debug, serde::Serialize)]
pub struct Damage {
    /// Changes that were read.
    pub kept: usize,
    /// Changes known to be gone. There may be more where the file does not say.
    pub lost: usize,
}

const HEADER: usize = 16;
/// About the bytes hashed while looking for a single wrong byte in changes that were nearly read.
const WORK: u64 = 60_000_000;

/// A number as SQLite writes it: seven bits to a byte.
fn varint(b: &[u8], at: &mut usize) -> Option<u64> {
    let mut v = 0;
    for i in 0..9 {
        let c = u64::from(*b.get(*at)?);
        *at += 1;
        if i == 8 {
            return Some(v << 8 | c);
        }
        v = v << 7 | c & 127;
        if c < 128 {
            break;
        }
    }
    Some(v)
}

fn size(serial: u64) -> Option<usize> {
    Some(match serial {
        0 | 8 | 9 => 0,
        1..=4 => serial as usize,
        5 => 6,
        6 | 7 => 8,
        12.. => usize::try_from((serial - 12) / 2).ok()?,
        _ => return None,
    })
}

fn number(serial: u64, b: &[u8]) -> Option<u64> {
    match serial {
        8 => Some(0),
        9 => Some(1),
        1..=6 => {
            let sign = if b[0] & 128 == 0 { 0 } else { -1i64 };
            Some(b.iter().fold(sign, |v, &c| v << 8 | i64::from(c)) as u64)
        }
        _ => None,
    }
}

/// The columns of a record starting at `b[0]`, if it has `N` of them and they fit.
fn columns<const N: usize>(b: &[u8]) -> Option<[(u64, &[u8]); N]> {
    let mut at = 0;
    let head = usize::try_from(varint(b, &mut at)?).ok()?;
    if head <= N || head > 1 + N * 9 {
        return None;
    }
    let (mut out, mut from) = ([(0, &b[..0]); N], head);
    for o in &mut out {
        let serial = varint(b, &mut at)?;
        let to = from.checked_add(size(serial)?)?;
        *o = (serial, b.get(from..to)?);
        from = to;
    }
    (at == head).then_some(out)
}

/// A row of `cave_ops`, sound or not. Text that is no longer text gets replacement characters, which the repair can undo.
fn change(b: &[u8]) -> Option<OpRow> {
    // a cheap look first: this runs at every byte of the file
    if !(12..=40).contains(b.first()?) || *b.get(1)? != 0 {
        return None;
    }
    let c = columns::<11>(b)?;
    let text = |i: usize| (c[i].0 >= 13 && c[i].0 % 2 == 1).then(|| String::from_utf8_lossy(c[i].1).into_owned());
    let num = |i: usize| number(c[i].0, c[i].1);
    Some(OpRow {
        actor: num(1)?,
        clock: num(2)?,
        txn: num(3)?,
        kind: text(4)?,
        field: text(5)?,
        target_id: text(6)?,
        pv: u32::try_from(num(7)?).ok()?,
        payload: text(8)?,
        op_hash: c[9].1.try_into().ok()?,
        recorded_at: None,
    })
}

#[derive(Default)]
struct Found {
    sound: BTreeMap<(u64, u64), OpRow>,
    hurt: Vec<OpRow>,
    /// The highest row number seen: rows are numbered without gaps.
    last: u64,
    /// The oldest changes of a cave whose log was shortened, and the last row they stand for.
    old: Vec<cave_doc::Op>,
    old_to: u64,
}

impl Found {
    fn add(&mut self, row: OpRow) -> bool {
        let good = row.compute_hash().is_ok_and(|h| h == row.op_hash);
        if good {
            self.sound.entry(row.semantic_key()).or_insert(row);
        } else {
            self.hurt.push(row);
        }
        good
    }

    /// Long rows continue on other pages, which only a whole database can lead to.
    fn pages(&mut self, db: &[u8]) {
        let word = |at: usize| db.get(at..at + 2).map(|b| usize::from(b[0]) << 8 | usize::from(b[1]));
        let page = match word(16) {
            Some(1) => 65536,
            Some(p) if p >= 512 && p.is_power_of_two() => p,
            _ => 4096,
        };
        for (n, _) in db.chunks(page).enumerate() {
            let (base, head) = (n * page, if n == 0 { 100 } else { 0 });
            if db.get(base + head) != Some(&13) {
                continue;
            }
            let cells = word(base + head + 3).unwrap_or(0).min(page / 4);
            for i in 0..cells {
                let Some(at) = word(base + head + 8 + i * 2).filter(|&c| c < page) else {
                    continue;
                };
                let mut at = base + at;
                let Some((len, row)) = varint(db, &mut at).zip(varint(db, &mut at)) else {
                    continue;
                };
                let Some(whole) = whole(db, page, at, base + page, len) else {
                    continue;
                };
                if let Some(c) = change(&whole) {
                    if self.add(c) {
                        self.last = self.last.max(row);
                    }
                } else if let Some(c) = columns::<5>(&whole)
                    && row == 1
                    && let Some(to) = number(c[1].0, c[1].1)
                    && number(c[3].0, c[3].1).is_some_and(|n| n > 0)
                    && let Ok(ops) = serde_json::from_slice(c[2].1)
                {
                    (self.old, self.old_to) = (ops, to);
                }
            }
        }
    }

    /// Rows in stretches that have lost their place in the database.
    fn anywhere(&mut self, bytes: &[u8]) {
        let mut at = 0;
        while at < bytes.len() {
            if let Some(c) = change(&bytes[at..]) {
                self.add(c);
            }
            at += 1;
        }
    }
}

/// A row's bytes, put together from the pages it is spread over.
fn whole(db: &[u8], page: usize, at: usize, end: usize, len: u64) -> Option<std::borrow::Cow<'_, [u8]>> {
    let len = usize::try_from(len).ok().filter(|&l| l <= db.len())?;
    if len <= page - 35 {
        return db.get(at..(at + len).min(end)).map(Into::into);
    }
    let least = (page - 12) * 32 / 255 - 23;
    let here = match least + (len - least) % (page - 4) {
        k if k <= page - 35 => k,
        _ => least,
    };
    let mut out = db.get(at..at + here)?.to_vec();
    let link = |at: usize| Some(u32::from_be_bytes(db.get(at..at + 4)?.try_into().ok()?) as usize);
    let mut next = link(at + here)?;
    while out.len() < len {
        let from = next.checked_sub(1)?.checked_mul(page)?;
        let take = (len - out.len()).min(page - 4);
        out.extend_from_slice(db.get(from + 4..from + 4 + take)?);
        next = link(from)?;
    }
    Some(out.into())
}

/// Puts back in step a file that has gained or lost some bytes along the way. The self-repair trailer finds only bytes that
/// changed where they are, but it says how long the file was: closing or opening the gap near the right place leaves
/// little enough wrong for the trailer to mend. The result is whole, or there is none.
pub fn in_step(bytes: &[u8]) -> Option<Vec<u8>> {
    use cave_shield::Mend;
    let foot = bytes.last_chunk::<36>().filter(|f| f.starts_with(b"CAVEGRD\0"))?;
    if cave_shield::crc32(&foot[..32]).to_le_bytes() != foot[32..] {
        return None;
    }
    let len = usize::try_from(u64::from_le_bytes(foot[16..24].try_into().ok()?)).ok()?;
    if len > bytes.len().saturating_mul(2) {
        return None;
    }
    let want = len + cave_shield::guard(&vec![0; len]).len();
    let (extra, short) = (bytes.len().saturating_sub(want), want.saturating_sub(bytes.len()));
    if extra == short {
        return None;
    }
    const TRIES: usize = 24;
    (0..=TRIES).find_map(|i| {
        let at = (len / TRIES * i).min(bytes.len() - extra);
        let mut b = bytes[..at].to_vec();
        b.resize(at + short, 0);
        b.extend_from_slice(&bytes[at + extra..]);
        match cave_shield::mend(&b) {
            Mend::Mended { data, .. } => Some(data),
            Mend::Sound { data_len, .. } => {
                b.truncate(data_len);
                Some(b)
            }
            _ => None,
        }
    })
}

/// Every change in a damaged file that its own hash proves.
pub struct Rows {
    pub sound: Vec<OpRow>,
    /// The highest row number seen, which is how many there were at least.
    pub last: u64,
    old: Vec<cave_doc::Op>,
    old_to: u64,
}

pub fn rows(bytes: &[u8]) -> Rows {
    use cave_shield::Mend;
    let mended;
    let data = match cave_shield::mend(bytes) {
        Mend::Mended { data, .. } => {
            mended = data;
            &mended[..]
        }
        Mend::Sound { data_len, .. } | Mend::Beyond { data_len, .. } => &bytes[..data_len],
        Mend::None => bytes,
    };
    let mut found = Found::default();
    found.pages(data);
    found.anywhere(data); // a bare database, or a file whose beginning is gone
    if found.sound.is_empty() && data.len() > HEADER {
        for (i, piece) in inflate::pieces(&data[HEADER..]).iter().enumerate() {
            if i == 0 {
                found.pages(piece);
            }
            found.anywhere(piece);
        }
    }
    let mut work = WORK;
    let mut tried = HashSet::new();
    for row in std::mem::take(&mut found.hurt) {
        if found.sound.contains_key(&row.semantic_key()) || !tried.insert(row.op_hash) || work == 0 {
            continue;
        }
        let share = work.min(WORK / 20);
        match repair_by_hash(&row, share) {
            Some(r) => {
                found.sound.entry(r.semantic_key()).or_insert(r);
            }
            None => work -= share,
        }
    }
    Rows {
        sound: found.sound.into_values().collect(),
        last: found.last,
        old: found.old,
        old_to: found.old_to,
    }
}

/// The cave as far as the file still tells it. None when it holds no changes at all.
pub fn rescue(bytes: &[u8]) -> Option<(cave_doc::Document, Damage)> {
    let found = rows(bytes);
    let up = Upcasters::builtin();
    let mut doc = cave_doc::Document::new(cave_doc::ActorId(1));
    let kept = found.old.iter().filter(|op| doc.apply(op).is_ok()).count()
        + found
            .sound
            .iter()
            .filter(|r| matches!(decode_row(r, &up), Decoded::Known(op) if doc.apply(&op).is_ok()))
            .count();
    let lost = found.last.saturating_sub(found.old_to) as usize;
    let lost = lost.saturating_sub(found.sound.len());
    (kept > 0).then_some((doc, Damage { kept, lost }))
}
