//! CaveCAD saves a cave that has scans as a zip: the cave file, and its pages in `scans` beside it.

use std::borrow::Cow;

const ZIP: &[u8] = b"PK\x03\x04";
/// Nothing in a cave is larger than this unpacked.
const MOST: usize = 1 << 29;

struct Entry<'a> {
    name: String,
    packed: &'a [u8],
    deflated: bool,
}

impl Entry<'_> {
    fn open(&self) -> Option<Vec<u8>> {
        if !self.deflated {
            return Some(self.packed.to_vec());
        }
        miniz_oxide::inflate::decompress_to_vec_with_limit(self.packed, MOST).ok()
    }
}

fn number(b: &[u8], at: usize, n: usize) -> Option<usize> {
    let b = b.get(at..at.checked_add(n)?)?;
    Some(b.iter().rev().fold(0, |a, v| a << 8 | usize::from(*v)))
}

/// The list at the end of a zip. Empty when it is not one, or its end is gone.
fn entries(zip: &[u8]) -> Vec<Entry<'_>> {
    let mut out = Vec::new();
    if !zip.starts_with(ZIP) {
        return out;
    }
    let from = zip.len().saturating_sub(22 + 0xffff);
    let Some(end) = zip[from..].windows(4).rposition(|w| w == b"PK\x05\x06") else {
        return out;
    };
    let mut at = number(zip, from + end + 16, 4).unwrap_or(zip.len());
    while zip.get(at..).is_some_and(|z| z.starts_with(b"PK\x01\x02")) {
        let one = || {
            let n = |o, len| number(zip, at + o, len);
            let (size, long, head) = (n(20, 4)?, n(28, 2)?, n(42, 4)?);
            let name = String::from_utf8_lossy(zip.get(at + 46..at + 46 + long)?).replace('\\', "/");
            let start = head + 30 + number(zip, head + 26, 2)? + number(zip, head + 28, 2)?;
            let packed = zip.get(start..start.checked_add(size)?)?;
            let kind = n(10, 2)?;
            let next = at + 46 + long + n(30, 2)? + n(32, 2)?;
            Some((
                next,
                (kind == 0 || kind == 8).then_some(Entry {
                    name,
                    packed,
                    deflated: kind == 8,
                }),
            ))
        };
        let Some((next, entry)) = one() else { break };
        out.extend(entry);
        at = next;
    }
    out
}

fn is_cave(e: &Entry) -> bool {
    e.name.to_lowercase().ends_with(".cavecad")
}

/// The cave file itself, out of its package when it is in one.
pub fn cave(bytes: &[u8]) -> Cow<'_, [u8]> {
    let inside = entries(bytes).iter().find(|e| is_cave(e)).and_then(Entry::open);
    inside.map_or(Cow::Borrowed(bytes), Cow::Owned)
}

/// A notebook page out of a package. `page` is what the cave calls it, with or without `scans/`.
pub fn page(bytes: &[u8], page: &str) -> Option<Vec<u8>> {
    let all = entries(bytes);
    let cave = &all.iter().find(|e| is_cave(e))?.name;
    let beside = cave.rfind('/').map_or("", |i| &cave[..=i]);
    [page, page.strip_prefix("scans/").unwrap_or(page)]
        .iter()
        .find_map(|p| all.iter().find(|e| e.name == format!("{beside}scans/{p}"))?.open())
}

#[cfg(test)]
pub fn pack(files: &[(&str, &[u8], bool)]) -> Vec<u8> {
    let (mut out, mut list) = (Vec::new(), Vec::new());
    let le = |v: usize, n: usize| v.to_le_bytes()[..n].to_vec();
    for (name, data, deflate) in files {
        let packed = if *deflate {
            miniz_oxide::deflate::compress_to_vec(data, 6)
        } else {
            data.to_vec()
        };
        let head = out.len();
        let same = [le(20, 2), le(0, 2), le(if *deflate { 8 } else { 0 }, 2), le(0, 8)].concat();
        let sizes = [le(packed.len(), 4), le(data.len(), 4), le(name.len(), 2), le(0, 2)].concat();
        out.extend([ZIP, &same, &sizes, name.as_bytes(), &packed].concat());
        list.extend(
            [
                b"PK\x01\x02".as_slice(),
                &le(20, 2),
                &same,
                &sizes,
                &le(0, 2),
                &le(0, 8),
            ]
            .concat(),
        );
        list.extend([le(head, 4), name.as_bytes().to_vec()].concat());
    }
    let (at, n) = (out.len(), files.len());
    let end = [le(0, 4), le(n, 2), le(n, 2), le(list.len(), 4), le(at, 4), le(0, 2)].concat();
    [out, list, b"PK\x05\x06".to_vec(), end].concat()
}

#[test]
fn a_package_gives_its_cave_and_its_pages() {
    let zip = pack(&[
        ("Big.cavecad", b"the cave", true),
        ("scans/trip 1/p1.jpg", b"page one", false),
    ]);
    assert_eq!(&*cave(&zip), b"the cave");
    for name in ["trip 1/p1.jpg", "scans/trip 1/p1.jpg"] {
        assert_eq!(page(&zip, name).unwrap(), b"page one");
    }
    assert!(page(&zip, "p2.jpg").is_none());
    assert_eq!(&*cave(b"SQLite format 3"), b"SQLite format 3");
    // cut short or spoiled anywhere, it never falls over
    for i in 0..zip.len() {
        page(&zip[..i], "trip 1/p1.jpg");
        let mut bad = zip.clone();
        bad[i] ^= 0xff;
        page(&bad, "trip 1/p1.jpg");
    }
}
