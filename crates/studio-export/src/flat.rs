//! Files that are all dots: PNG, JPEG and TIFF. Pieces come left to right, top to bottom, and are written a band at a
//! time.

use crate::{Colors, Kind, Page, Place, jpeg::Jpeg, pdf::squeeze};
use flate2::{Compression, Crc, write::ZlibEncoder};
use std::io::{self, Seek, SeekFrom, Write};

/// Rows in one strip of a TIFF file, few enough for any reader.
const STRIP: usize = 64;

pub struct Flat<W: Write + Seek> {
    colors: Colors,
    kind: Kind,
    to: To<W>,
    page: Page,
    /// The row of pieces being put together, how far across it is filled, how tall it is, and how much is written.
    band: Vec<u8>,
    x: usize,
    tall: usize,
    done: usize,
}

enum To<W: Write + Seek> {
    Waiting(W),
    Png {
        out: W,
        z: ZlibEncoder<Vec<u8>>,
        above: Vec<u8>,
    },
    Jpeg(Box<Jpeg<W>>),
    Tiff {
        out: W,
        at: u64,
        strips: Vec<[u32; 2]>,
        rows: Vec<u8>,
    },
    Broken,
}

fn chunk(out: &mut impl Write, name: &[u8; 4], body: &[u8]) -> io::Result<()> {
    let mut crc = Crc::new();
    crc.update(name);
    crc.update(body);
    out.write_all(&(body.len() as u32).to_be_bytes())?;
    out.write_all(name)?;
    out.write_all(body)?;
    out.write_all(&crc.sum().to_be_bytes())
}

/// One PNG row, stored as its difference from a guess: the dot before, the one above, or the nearest of three. The
/// guess that leaves the smallest numbers is taken.
fn guess(row: &[u8], above: &[u8], step: usize, out: &mut Vec<u8>) {
    let paeth = |a: u8, b: u8, c: u8| {
        let (x, y, z) = (i16::from(a), i16::from(b), i16::from(c));
        let p = x + y - z;
        let (pa, pb, pc) = ((p - x).abs(), (p - y).abs(), (p - z).abs());
        if pa <= pb && pa <= pc {
            a
        } else if pb <= pc {
            b
        } else {
            c
        }
    };
    let left = |r: &[u8], i: usize| if i < step { 0 } else { r[i - step] };
    let best = [1u8, 2, 4]
        .map(|kind| {
            let mut line = Vec::with_capacity(row.len() + 1);
            line.push(kind);
            line.extend((0..row.len()).map(|i| {
                row[i].wrapping_sub(match kind {
                    1 => left(row, i),
                    2 => above[i],
                    _ => paeth(left(row, i), above[i], left(above, i)),
                })
            }));
            let cost: u64 = line[1..]
                .iter()
                .map(|v| u64::from(v.cast_signed().unsigned_abs()))
                .sum();
            (cost, line)
        })
        .into_iter()
        .min_by_key(|g| g.0);
    if let Some((_, line)) = best {
        out.extend(line);
    }
}

impl<W: Write + Seek> Flat<W> {
    pub fn new(out: W, kind: Kind, colors: Colors) -> Self {
        let page = Page {
            inches: [0.0; 2],
            dots: [0; 2],
            clear: false,
        };
        Self {
            colors,
            kind,
            to: To::Waiting(out),
            page,
            band: Vec::new(),
            x: 0,
            tall: 0,
            done: 0,
        }
    }

    /// Numbers for each dot, with one for how clear it is.
    fn parts(&self) -> usize {
        self.colors.parts() + usize::from(self.page.clear)
    }

    pub fn page(&mut self, page: Page) -> io::Result<()> {
        let To::Waiting(mut out) = std::mem::replace(&mut self.to, To::Broken) else {
            return Err(io::Error::other("this kind of file has one page"));
        };
        let [w, h] = page.dots;
        self.page = page;
        self.page.clear &= self.kind == Kind::Png;
        let dpi = f64::from(w) / page.inches[0];
        self.to = match self.kind {
            Kind::Jpeg => {
                if matches!(self.colors, Colors::Print(_)) {
                    return Err(io::Error::other("no print colors in a JPEG file"));
                }
                To::Jpeg(Box::new(Jpeg::new(
                    out,
                    w,
                    h,
                    self.colors.parts(),
                    94,
                    dpi.round() as u32,
                )?))
            }
            Kind::Tiff => {
                out.write_all(b"II*\0\0\0\0\0")?;
                To::Tiff {
                    out,
                    at: 8,
                    strips: Vec::new(),
                    rows: Vec::new(),
                }
            }
            _ => {
                if matches!(self.colors, Colors::Print(_)) {
                    return Err(io::Error::other("no print colors in a PNG file"));
                }
                out.write_all(b"\x89PNG\r\n\x1a\n")?;
                let color = if self.parts() < 3 { 0 } else { 2 } + if self.page.clear { 4 } else { 0 };
                let mut head = [w.to_be_bytes(), h.to_be_bytes()].concat();
                head.extend([8, color, 0, 0, 0]);
                chunk(&mut out, b"IHDR", &head)?;
                chunk(&mut out, b"sRGB", &[0])?;
                let per_metre = ((dpi / 0.0254).round() as u32).to_be_bytes();
                chunk(&mut out, b"pHYs", &[&per_metre[..], &per_metre, &[1]].concat())?;
                let above = vec![0; w as usize * self.parts()];
                To::Png {
                    out,
                    z: ZlibEncoder::new(Vec::new(), Compression::fast()),
                    above,
                }
            }
        };
        Ok(())
    }

    pub fn piece(&mut self, place: &Place, rgba: &[u8]) -> io::Result<()> {
        let [w, h] = place.dots.map(|n| n as usize);
        let [wide, high] = self.page.dots.map(|n| n as usize);
        if self.x == 0 {
            self.tall = h;
            self.band.clear();
            self.band.resize(wide * h * self.parts(), 0);
        }
        let at = [self.x, self.done].map(|n| n as u32);
        if place.at != at || self.x + w > wide || h != self.tall || self.done + h > high {
            return Err(io::Error::other("a piece out of order"));
        }
        let (n, parts) = (self.colors.parts(), self.parts());
        let dots = self.colors.dots(rgba);
        for y in 0..h {
            let to = &mut self.band[(y * wide + self.x) * parts..][..w * parts];
            let from = &dots[y * w * n..][..w * n];
            if parts == n {
                to.copy_from_slice(from);
            } else {
                for (x, (t, f)) in to.chunks_exact_mut(parts).zip(from.chunks_exact(n)).enumerate() {
                    t[..n].copy_from_slice(f);
                    t[n] = rgba[(y * w + x) * 4 + 3];
                }
            }
        }
        self.x += w;
        if self.x == wide {
            self.x = 0;
            self.done += h;
            self.write_band()?;
        }
        Ok(())
    }

    fn write_band(&mut self) -> io::Result<()> {
        let parts = self.parts();
        let line = self.page.dots[0] as usize * parts;
        match &mut self.to {
            To::Jpeg(j) => j.rows(&self.band),
            To::Png { out, z, above } => {
                let mut b = Vec::with_capacity(line + 1);
                for row in self.band.chunks_exact(line) {
                    b.clear();
                    guess(row, above, parts, &mut b);
                    above.copy_from_slice(row);
                    z.write_all(&b)?;
                    if z.get_ref().len() > 1 << 20 {
                        chunk(out, b"IDAT", z.get_ref())?;
                        z.get_mut().clear();
                    }
                }
                Ok(())
            }
            To::Tiff { out, at, strips, rows } => {
                // every strip but the last is full, wherever one row of pieces ends
                rows.extend_from_slice(&self.band);
                let whole = if self.done == self.page.dots[1] as usize {
                    rows.len()
                } else {
                    rows.len() / (line * STRIP) * (line * STRIP)
                };
                let left = rows.split_off(whole);
                for b in rows.chunks_mut(line * STRIP) {
                    for row in b.chunks_exact_mut(line) {
                        for i in (parts..line).rev() {
                            row[i] = row[i].wrapping_sub(row[i - parts]);
                        }
                    }
                    let z = squeeze(b)?;
                    let from = u32::try_from(*at)
                        .ok()
                        .filter(|a| a.checked_add(z.len() as u32).is_some())
                        .ok_or_else(|| io::Error::other("too large for a TIFF file"))?;
                    strips.push([from, z.len() as u32]);
                    out.write_all(&z)?;
                    *at += z.len() as u64;
                }
                *rows = left;
                Ok(())
            }
            _ => Err(io::Error::other("no page")),
        }
    }

    pub fn finish(self) -> io::Result<W> {
        let parts = self.parts() as u32;
        let [w, h] = self.page.dots;
        if self.done != h as usize {
            return Err(io::Error::other("the page is not finished"));
        }
        let mut out = match self.to {
            To::Jpeg(j) => j.finish()?,
            To::Png { mut out, z, .. } => {
                chunk(&mut out, b"IDAT", &z.finish()?)?;
                chunk(&mut out, b"IEND", &[])?;
                out
            }
            To::Tiff {
                mut out,
                mut at,
                strips,
                ..
            } => {
                let mut put = |b: &[u8]| -> io::Result<u32> {
                    if at % 2 == 1 {
                        out.write_all(&[0])?;
                        at += 1;
                    }
                    let from = u32::try_from(at).map_err(|_| io::Error::other("too large for a TIFF file"))?;
                    out.write_all(b)?;
                    at += b.len() as u64;
                    Ok(from)
                };
                let list = |v: &mut dyn Iterator<Item = u32>| v.flat_map(u32::to_le_bytes).collect::<Vec<u8>>();
                let one = strips.len() == 1;
                let starts = put(&list(&mut strips.iter().map(|s| s[0])))?;
                let sizes = put(&list(&mut strips.iter().map(|s| s[1])))?;
                let dpi = (f64::from(w) / self.page.inches[0] * 100.0).round() as u32;
                let res = put(&list(&mut [dpi, 100].into_iter()))?;
                let bits = if parts == 1 {
                    8
                } else {
                    put(&[8, 0].repeat(parts as usize))?
                };
                let look = match parts {
                    1 => 1,
                    3 => 2,
                    _ => 5,
                };
                let n = strips.len() as u32;
                let (starts, sizes) = if one {
                    (strips[0][0], strips[0][1])
                } else {
                    (starts, sizes)
                };
                // tag, what kind of number (3 short, 4 long, 5 fraction), how many, and the number or where it is
                let tags: [[u32; 4]; 13] = [
                    [256, 4, 1, w],
                    [257, 4, 1, h],
                    [258, 3, parts, bits],
                    [259, 3, 1, 8],
                    [262, 3, 1, look],
                    [273, 4, n, starts],
                    [277, 3, 1, parts],
                    [278, 4, 1, STRIP as u32],
                    [279, 4, n, sizes],
                    [282, 5, 1, res],
                    [283, 5, 1, res],
                    [296, 3, 1, 2],
                    [317, 3, 1, 2],
                ];
                let mut b = (tags.len() as u16).to_le_bytes().to_vec();
                for [tag, kind, count, v] in tags {
                    b.extend((tag as u16).to_le_bytes());
                    b.extend((kind as u16).to_le_bytes());
                    b.extend(count.to_le_bytes());
                    b.extend(v.to_le_bytes());
                }
                b.extend([0; 4]);
                let list = put(&b)?;
                out.seek(SeekFrom::Start(4))?;
                out.write_all(&list.to_le_bytes())?;
                out
            }
            _ => return Err(io::Error::other("no page")),
        };
        out.flush()?;
        Ok(out)
    }
}
