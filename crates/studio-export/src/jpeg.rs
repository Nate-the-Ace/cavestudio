//! JPEG pictures, written a few rows at a time so any height fits. Baseline, no color thinning.

use std::io::{self, Write};

const ZIGZAG: [usize; 64] = [
    0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21,
    28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54,
    47, 55, 62, 63,
];
/// The standard's example tables, for brightness and for color.
const ROUGH: [[u8; 64]; 2] = [
    [
        16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29,
        51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121,
        120, 101, 72, 92, 95, 98, 112, 100, 103, 99,
    ],
    [
        17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99,
        99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99,
        99, 99, 99, 99, 99, 99, 99, 99,
    ],
];
const DC: [([u8; 16], &[u8]); 2] = [
    (
        [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
        &[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    ),
    (
        [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0],
        &[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    ),
];

/// The standard's table for the rest of a block, used for brightness and color alike. It lists the commonest pairs of
/// a run of zeros and a size first; the rare ones all have sixteen bits.
fn ac_table() -> ([u8; 16], Vec<u8>) {
    let mut s = vec![
        0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07, 0x22, 0x71,
        0x14, 0x32, 0x81, 0x91, 0xa1, 0x08, 0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0, 0x24, 0x33, 0x62, 0x72,
        0x82,
    ];
    let mut rest: Vec<u8> = (0..16u8)
        .flat_map(|run| (1..=10).map(move |size| run << 4 | size))
        .collect();
    rest.retain(|v| !s.contains(v));
    s.extend(rest);
    ([0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 125], s)
}

type Codes = Vec<(u32, u32)>;

fn codes((counts, symbols): (&[u8; 16], &[u8])) -> Codes {
    let mut out = vec![(0, 0); 256];
    let (mut code, mut s) = (0u32, 0);
    for (len, n) in counts.iter().enumerate() {
        for _ in 0..*n {
            out[usize::from(symbols[s])] = (code, len as u32 + 1);
            code += 1;
            s += 1;
        }
        code <<= 1;
    }
    out
}

pub struct Jpeg<W: Write> {
    out: W,
    w: usize,
    parts: usize,
    /// Rows waiting until there are eight.
    rows: Vec<u8>,
    steps: [[f32; 64]; 2],
    dc: [Codes; 2],
    ac: Codes,
    last: [i32; 3],
    bits: u64,
    held: u32,
    ready: Vec<u8>,
}

impl<W: Write> Jpeg<W> {
    /// `parts`: 1 for gray, 3 for color. `quality` from 1 to 100.
    pub fn new(mut out: W, w: u32, h: u32, parts: usize, quality: u32, dpi: u32) -> io::Result<Self> {
        let size = |n: u32| u16::try_from(n).map_err(|_| io::Error::other("too large for a JPEG file"));
        let ([wh, wl], [hh, hl]) = (size(w)?.to_be_bytes(), size(h)?.to_be_bytes());
        let k = if quality < 50 {
            5000 / quality.max(1)
        } else {
            200 - quality.min(100) * 2
        };
        let tables = ROUGH.map(|t| t.map(|v| ((u32::from(v) * k + 50) / 100).clamp(1, 255) as u8));
        let ac = ac_table();
        let [dh, dl] = (dpi as u16).to_be_bytes();
        let mut head = vec![
            0xff, 0xd8, 0xff, 0xe0, 0, 16, b'J', b'F', b'I', b'F', 0, 1, 1, 1, dh, dl, dh, dl, 0, 0,
        ];
        for (i, t) in tables.iter().enumerate() {
            head.extend([0xff, 0xdb, 0, 67, i as u8]);
            head.extend(ZIGZAG.map(|z| t[z]));
        }
        head.extend([0xff, 0xc0, 0, 8 + 3 * parts as u8, 8, hh, hl, wh, wl, parts as u8]);
        for i in 0..parts as u8 {
            head.extend([i + 1, 0x11, i.min(1)]);
        }
        for (class, (counts, symbols)) in [(0, DC[0]), (1, DC[1]), (0x10, (ac.0, &ac.1[..]))] {
            head.extend([0xff, 0xc4]);
            head.extend((19 + symbols.len() as u16).to_be_bytes());
            head.push(class);
            head.extend(counts);
            head.extend(symbols);
        }
        head.extend([0xff, 0xda, 0, 6 + 2 * parts as u8, parts as u8]);
        for i in 0..parts as u8 {
            head.extend([i + 1, i.min(1) << 4]);
        }
        head.extend([0, 63, 0]);
        out.write_all(&head)?;
        // the quick transform leaves its results scaled; the same scale goes into the steps
        let s = |i: usize| {
            if i == 0 {
                1.0
            } else {
                (i as f64 * std::f64::consts::PI / 16.0).cos() * std::f64::consts::SQRT_2
            }
        };
        let steps =
            tables.map(|t| std::array::from_fn(|i| (1.0 / (f64::from(t[i]) * s(i / 8) * s(i % 8) * 8.0)) as f32));
        Ok(Self {
            out,
            w: w as usize,
            parts,
            rows: Vec::new(),
            steps,
            dc: [codes((&DC[0].0, DC[0].1)), codes((&DC[1].0, DC[1].1))],
            ac: codes((&ac.0, &ac.1)),
            last: [0; 3],
            bits: 0,
            held: 0,
            ready: Vec::new(),
        })
    }

    /// Whole rows, any number of them.
    pub fn rows(&mut self, dots: &[u8]) -> io::Result<()> {
        self.rows.extend_from_slice(dots);
        let eight = self.w * self.parts * 8;
        let rows = std::mem::take(&mut self.rows);
        let mut whole = rows.chunks_exact(eight);
        for r in &mut whole {
            self.eight(r)?;
        }
        self.rows = whole.remainder().to_vec();
        Ok(())
    }

    fn eight(&mut self, rows: &[u8]) -> io::Result<()> {
        let line = self.w * self.parts;
        for x in (0..self.w).step_by(8) {
            let mut b = [[0f32; 64]; 3];
            let [first, second, third] = &mut b;
            for (i, ((light, blue), red)) in first.iter_mut().zip(second).zip(third).enumerate() {
                let at = i / 8 * line + (x + i % 8).min(self.w - 1) * self.parts;
                if self.parts == 1 {
                    *light = f32::from(rows[at]) - 128.0;
                } else {
                    let [r, g, u] = [0, 1, 2].map(|n| f32::from(rows[at + n]));
                    *light = 0.299 * r + 0.587 * g + 0.114 * u - 128.0;
                    *blue = -0.168_736 * r - 0.331_264 * g + 0.5 * u;
                    *red = 0.5 * r - 0.418_688 * g - 0.081_312 * u;
                }
            }
            for (n, block) in b.iter_mut().enumerate().take(self.parts) {
                self.block(n, block);
            }
        }
        self.out.write_all(&self.ready)?;
        self.ready.clear();
        Ok(())
    }

    fn block(&mut self, n: usize, b: &mut [f32; 64]) {
        for i in 0..8 {
            turn(b, i * 8, 1);
        }
        for i in 0..8 {
            turn(b, i, 8);
        }
        let kind = n.min(1);
        let q: [i32; 64] = std::array::from_fn(|i| (b[ZIGZAG[i]] * self.steps[kind][ZIGZAG[i]]).round() as i32);
        let d = q[0] - self.last[n];
        self.last[n] = q[0];
        let size = size_of(d);
        let (c, l) = self.dc[kind][size as usize];
        self.put(c, l);
        self.number(d, size);
        let mut run = 0;
        for v in &q[1..] {
            if *v == 0 {
                run += 1;
                continue;
            }
            while run > 15 {
                let (c, l) = self.ac[0xf0];
                self.put(c, l);
                run -= 16;
            }
            let v = (*v).clamp(-1023, 1023);
            let size = size_of(v);
            let (c, l) = self.ac[(run << 4 | size) as usize];
            self.put(c, l);
            self.number(v, size);
            run = 0;
        }
        if run > 0 {
            let (c, l) = self.ac[0];
            self.put(c, l);
        }
    }

    fn number(&mut self, v: i32, size: u32) {
        let v = if v < 0 { v + (1 << size) - 1 } else { v };
        self.put(v as u32, size);
    }

    fn put(&mut self, code: u32, len: u32) {
        self.bits = self.bits << len | u64::from(code);
        self.held += len;
        while self.held >= 8 {
            self.held -= 8;
            let b = (self.bits >> self.held) as u8;
            self.ready.push(b);
            if b == 0xff {
                self.ready.push(0);
            }
        }
    }

    pub fn finish(mut self) -> io::Result<W> {
        let line = self.w * self.parts;
        if !self.rows.is_empty() {
            let mut rows = std::mem::take(&mut self.rows);
            while rows.len() < line * 8 {
                rows.extend_from_within(rows.len() - line..);
            }
            self.eight(&rows)?;
        }
        if self.held > 0 {
            let n = 8 - self.held;
            self.put((1 << n) - 1, n);
        }
        self.out.write_all(&self.ready)?;
        self.out.write_all(&[0xff, 0xd9])?;
        Ok(self.out)
    }
}

fn size_of(v: i32) -> u32 {
    32 - v.unsigned_abs().leading_zeros()
}

/// Eight numbers to their cosine parts, by Arai, Agui and Nakajima's short way.
fn turn(b: &mut [f32; 64], at: usize, step: usize) {
    let v: [f32; 8] = std::array::from_fn(|i| b[at + i * step]);
    let (s, d): ([f32; 4], [f32; 4]) = (
        std::array::from_fn(|i| v[i] + v[7 - i]),
        std::array::from_fn(|i| v[i] - v[7 - i]),
    );
    let (a, c, e, g) = (s[0] + s[3], s[1] + s[2], s[0] - s[3], s[1] - s[2]);
    let mut put = |i: usize, x: f32| b[at + i * step] = x;
    put(0, a + c);
    put(4, a - c);
    let z = (g + e) * std::f32::consts::FRAC_1_SQRT_2;
    put(2, e + z);
    put(6, e - z);
    let (a, c, e) = (d[3] + d[2], d[2] + d[1], d[1] + d[0]);
    let z5 = (a - e) * 0.382_683_43;
    let z2 = 0.541_196_1 * a + z5;
    let z4 = 1.306_563 * e + z5;
    let z3 = c * std::f32::consts::FRAC_1_SQRT_2;
    let (z11, z13) = (d[0] + z3, d[0] - z3);
    put(5, z13 + z2);
    put(3, z13 - z2);
    put(1, z11 + z4);
    put(7, z11 - z4);
}
