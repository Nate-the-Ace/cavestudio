//! Unpacks a damaged deflate stream as far as it goes, then looks for the next block that makes sense and goes on from
//! there. What comes out may hold wrong bytes: the caller keeps only what can be proven.

const MOST: usize = 1 << 29;
/// A block found by searching must give at least this much before it is believed.
const BELIEVE: usize = 512;

struct Bits<'a> {
    data: &'a [u8],
    at: usize,
}

impl Bits<'_> {
    fn take(&mut self, n: usize) -> Option<usize> {
        let mut v = 0;
        for i in 0..n {
            let byte = *self.data.get((self.at + i) / 8)?;
            v |= usize::from(byte >> ((self.at + i) % 8) & 1) << i;
        }
        self.at += n;
        Some(v)
    }
}

/// How many codes there are of each length, and the symbols in code order.
struct Codes {
    count: [u16; 16],
    symbols: Vec<u16>,
}

impl Codes {
    /// None when the lengths cannot be a real set of codes.
    fn new(lengths: &[u8]) -> Option<Self> {
        let mut count = [0u16; 16];
        for &l in lengths {
            count[usize::from(l)] += 1;
        }
        let used = lengths.len() - usize::from(count[0]);
        count[0] = 0;
        let mut left = 1i32;
        for c in &count[1..] {
            left = left * 2 - i32::from(*c);
            if left < 0 {
                return None;
            }
        }
        if left > 0 && used > 1 {
            return None;
        }
        let mut symbols = Vec::with_capacity(used);
        for l in 1..16u8 {
            symbols.extend((0..lengths.len()).filter(|&s| lengths[s] == l).map(|s| s as u16));
        }
        Some(Self { count, symbols })
    }

    fn read(&self, b: &mut Bits) -> Option<usize> {
        let (mut code, mut first, mut index) = (0i32, 0i32, 0i32);
        for c in &self.count[1..] {
            code |= b.take(1)? as i32;
            let c = i32::from(*c);
            if code - c < first {
                return self
                    .symbols
                    .get((index + code - first) as usize)
                    .map(|&s| usize::from(s));
            }
            index += c;
            first = (first + c) << 1;
            code <<= 1;
        }
        None
    }
}

fn code_lengths(b: &mut Bits) -> Option<(Codes, Codes)> {
    const ORDER: [usize; 19] = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
    let (lits, dists, n) = (b.take(5)? + 257, b.take(5)? + 1, b.take(4)? + 4);
    if lits > 286 || dists > 30 {
        return None;
    }
    let mut lens = [0u8; 19];
    for &i in &ORDER[..n] {
        lens[i] = b.take(3)? as u8;
    }
    let codes = Codes::new(&lens)?;
    let mut all: Vec<u8> = Vec::with_capacity(lits + dists);
    while all.len() < lits + dists {
        let (value, times) = match codes.read(b)? {
            16 => (*all.last()?, 3 + b.take(2)?),
            17 => (0, 3 + b.take(3)?),
            18 => (0, 11 + b.take(7)?),
            l => (l as u8, 1),
        };
        all.extend(std::iter::repeat_n(value, times));
    }
    if all.len() != lits + dists || all[256] == 0 {
        return None;
    }
    Some((Codes::new(&all[..lits])?, Codes::new(&all[lits..])?))
}

/// One block onto the end of `out`. Gives whether it was the last one, or None where it stops making sense; what it gave
/// up to there stays in `out`. `gap` lets it point back at bytes that were lost.
fn block(b: &mut Bits, out: &mut Vec<u8>, gap: bool) -> Option<bool> {
    let last = b.take(1)? == 1;
    let (lits, dists) = match b.take(2)? {
        0 => {
            b.at = b.at.div_ceil(8) * 8;
            let (len, check) = (b.take(16)?, b.take(16)?);
            if len != check ^ 0xffff {
                return None;
            }
            let from = b.at / 8;
            out.extend_from_slice(b.data.get(from..from + len)?);
            b.at += len * 8;
            return Some(last);
        }
        1 => {
            let l: Vec<u8> = (0..288)
                .map(|i| match i {
                    0..=143 => 8,
                    144..=255 => 9,
                    256..=279 => 7,
                    _ => 8,
                })
                .collect();
            (Codes::new(&l)?, Codes::new(&[5; 32])?)
        }
        2 => code_lengths(b)?,
        _ => return None,
    };
    loop {
        match lits.read(b)? {
            256 => return Some(last),
            s @ 0..=255 => out.push(s as u8),
            s => {
                let s = s - 257;
                let len = match s {
                    0..=7 => 3 + s,
                    28 => 258,
                    8..=27 => {
                        let extra = s / 4 - 1;
                        3 + ((4 + s % 4) << extra) + b.take(extra)?
                    }
                    _ => return None,
                };
                let far = match dists.read(b)? {
                    d @ 0..=3 => 1 + d,
                    d @ 4..=29 => {
                        let extra = d / 2 - 1;
                        1 + ((2 + d % 2) << extra) + b.take(extra)?
                    }
                    _ => return None,
                };
                if far > out.len() && !gap {
                    return None;
                }
                for _ in 0..len {
                    out.push(out.len().checked_sub(far).map_or(0, |i| out[i]));
                }
            }
        }
        if out.len() > MOST {
            return None;
        }
    }
}

/// Every stretch that can be unpacked, in order. The first one starts where the data does.
pub fn pieces(data: &[u8]) -> Vec<Vec<u8>> {
    let mut b = Bits { data, at: 0 };
    let (mut all, mut out) = (Vec::new(), Vec::new());
    let end = data.len() * 8;
    loop {
        let start = b.at;
        match block(&mut b, &mut out, !all.is_empty()) {
            Some(false) => continue,
            Some(true) if end - b.at < 64 => break,
            _ => {}
        }
        // the next block may start anywhere
        let found = (start + 1..end).find_map(|at| {
            let mut t = Bits { data, at: at + 1 };
            if t.take(2)? != 2 {
                return None;
            }
            code_lengths(&mut t)?;
            let (mut t, mut trial) = (Bits { data, at }, Vec::new());
            block(&mut t, &mut trial, true).filter(|_| trial.len() >= BELIEVE)?;
            Some((t.at, trial))
        });
        let Some((at, trial)) = found else { break };
        all.push(std::mem::replace(&mut out, trial));
        b.at = at;
    }
    all.push(out);
    all
}
