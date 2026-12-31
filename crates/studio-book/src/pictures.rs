//! The photos placed on the sheets, behind the log in the same file. Each is proven by a hash of its own, so damage to one
//! costs only that one, and none slows down a step. They are kept by the name the cave knows them by.

use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet};

const MARK: &[u8; 16] = b"\0CaveStudio pic\x01";
const END: &[u8; 16] = b"\0CaveStudio end\x01";
/// Mark, name, length, hash.
const HEAD: usize = 16 + 64 + 8 + 32;

pub type Pictures = BTreeMap<String, Vec<u8>>;

/// True for what may name a picture: 64 digits of a SHA-256. It also names a file, so nothing else will do.
pub fn is_name(sha: &str) -> bool {
    sha.len() == 64 && sha.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
}

/// The name of a picture as it was taken.
pub fn name_of(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

fn proof(name: &[u8], picture: &[u8]) -> [u8; 32] {
    Sha256::new().chain_update(name).chain_update(picture).finalize().into()
}

/// The file: the log, the pictures, and where they begin.
pub fn with(mut log: Vec<u8>, pictures: &Pictures) -> Vec<u8> {
    if pictures.is_empty() {
        return log;
    }
    let start = log.len() as u64;
    log.reserve(pictures.values().map(|p| HEAD + p.len()).sum::<usize>() + 24);
    for (sha, p) in pictures.iter().filter(|(s, _)| is_name(s)) {
        log.extend(MARK);
        log.extend(sha.as_bytes());
        log.extend((p.len() as u64).to_le_bytes());
        log.extend(proof(sha.as_bytes(), p));
        log.extend(p);
    }
    log.extend(start.to_le_bytes());
    log.extend(END);
    log
}

fn find(bytes: &[u8], what: &[u8]) -> Option<usize> {
    bytes.windows(what.len()).position(|w| w == what)
}

/// How much of a file's end [`begins`] needs.
pub const TAIL: u64 = 24;

/// Where the pictures begin, by the end of a file.
pub fn begins(end: &[u8]) -> Option<u64> {
    Some(u64::from_le_bytes(*end.strip_suffix(END)?.last_chunk()?))
}

/// The log alone.
pub fn log(bytes: &[u8]) -> &[u8] {
    let told = begins(bytes).and_then(|at| usize::try_from(at).ok());
    let at = told
        .filter(|at| *at <= bytes.len())
        .or_else(|| find(bytes, MARK))
        .unwrap_or(bytes.len());
    &bytes[..at]
}

/// Every picture that is still whole.
pub fn of(bytes: &[u8]) -> Pictures {
    let mut out = Pictures::new();
    each(bytes, |name, p| drop(out.insert(name.into(), p.to_vec())));
    out
}

/// The names of all that are whole.
pub fn names(bytes: &[u8]) -> BTreeSet<String> {
    let mut out = BTreeSet::new();
    each(bytes, |name, _| {
        out.insert(name.into());
    });
    out
}

fn each(bytes: &[u8], mut f: impl FnMut(&str, &[u8])) {
    let mut rest = &bytes[log(bytes).len()..];
    while let Some(at) = find(rest, MARK) {
        rest = &rest[at..];
        let read = || {
            let head = rest.get(..HEAD)?;
            let len = usize::try_from(u64::from_le_bytes(head[80..88].try_into().ok()?)).ok()?;
            let p = rest.get(HEAD..HEAD.checked_add(len)?)?;
            let name = std::str::from_utf8(&head[16..80]).ok().filter(|n| is_name(n))?;
            (proof(name.as_bytes(), p) == head[88..]).then_some((name, p))
        };
        let Some((name, p)) = read() else {
            rest = &rest[1..]; // the next one may be whole
            continue;
        };
        rest = &rest[HEAD + p.len()..];
        f(name, p);
    }
}

#[test]
fn damage_costs_only_the_picture_it_hits() {
    let name = |n: u8| format!("{n:064x}");
    let all: Pictures = (1..=5).map(|n| (name(n), vec![n; 1000 + usize::from(n)])).collect();
    let log_only = vec![7; 500];
    let file = with(log_only.clone(), &all);
    assert_eq!((log(&file), of(&file)), (&log_only[..], all.clone()));
    assert_eq!(with(log_only.clone(), &Pictures::new()), log_only);
    let start = |n: usize| 500 + (0..n).map(|i| HEAD + 1001 + i).sum::<usize>();
    // in a picture, in its head, and the end of the file gone
    for hit in [start(2) + 400, start(2) + 5, start(2) + 82] {
        let mut bad = file.clone();
        bad[hit] ^= 0xff;
        let mut left = all.clone();
        left.remove(&name(3));
        assert_eq!((log(&bad).len(), of(&bad)), (500, left));
    }
    let cut = &file[..start(4) + 200];
    assert_eq!((log(cut).len(), of(cut).len()), (500, 4));
    assert!(!is_name("../../etc") && !is_name(""));
}
