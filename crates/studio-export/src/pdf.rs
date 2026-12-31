//! PDF files: painted tiles below, and words and lines as shapes above them.

use crate::{Clip, Colors, Font, Page, Place, Shape, Words, jpeg::Jpeg};
use flate2::{Compression, write::ZlibEncoder};
use std::collections::HashMap;
use std::fmt::Write as _;
use std::io::{self, Write};

/// Where letter shapes come from. Fonts stay on the computer; the file gets only the outlines.
pub trait Letters: Send {
    /// The outline of a letter one unit tall, y up from the line it stands on, as PDF path words. Empty for a space,
    /// None when no font has it.
    fn outline(&self, font: &Font, letter: &str) -> Option<String>;
}

pub struct Pdf<W: Write> {
    out: W,
    at: usize,
    starts: Vec<usize>,
    colors: Colors,
    letters: Box<dyn Letters>,
    known: HashMap<(Font, String), Option<String>>,
    page: Option<Page>,
    pages: Vec<usize>,
    ops: String,
    /// What the page's words name: pictures and faded groups, and ways of mixing.
    things: String,
    states: HashMap<String, usize>,
}

pub fn squeeze(b: &[u8]) -> io::Result<Vec<u8>> {
    let mut z = ZlibEncoder::new(Vec::new(), Compression::fast());
    z.write_all(b)?;
    z.finish()
}

/// Solid dots as a JPEG picture.
pub fn photo(colors: &Colors, rgba: &[u8], w: u32, h: u32) -> io::Result<Vec<u8>> {
    let mut j = Jpeg::new(Vec::new(), w, h, colors.parts(), 94, 300)?;
    j.rows(&colors.dots(rgba))?;
    j.finish()
}

/// How the file names a mix the page knows by `n`.
fn mix(n: &str) -> Option<&'static str> {
    Some(match n {
        "multiply" => "Multiply",
        "screen" => "Screen",
        "overlay" => "Overlay",
        "soft-light" => "SoftLight",
        "hard-light" => "HardLight",
        "color-dodge" => "ColorDodge",
        "color-burn" => "ColorBurn",
        "darken" => "Darken",
        "lighten" => "Lighten",
        "difference" => "Difference",
        "exclusion" => "Exclusion",
        "hue" => "Hue",
        "saturation" => "Saturation",
        "color" => "Color",
        "luminosity" => "Luminosity",
        _ => return None,
    })
}

/// Path words of a page (M, L, C, Z) as a PDF's.
fn path(d: &str) -> io::Result<String> {
    let bad = || io::Error::other("a line the file cannot hold");
    let mut out = String::with_capacity(d.len() + d.len() / 4);
    // letters may touch their numbers: M1 2L3 4Z
    let mut spaced = String::with_capacity(d.len() * 2);
    for c in d.chars() {
        if matches!(c, 'M' | 'L' | 'C' | 'Z') {
            spaced.extend([' ', c, ' ']);
        } else {
            spaced.push(c);
        }
    }
    let mut words = spaced.split_ascii_whitespace();
    while let Some(k) = words.next() {
        let (n, name) = match k {
            "M" => (2, "m"),
            "L" => (2, "l"),
            "C" => (6, "c"),
            "Z" => (0, "h"),
            _ => return Err(bad()),
        };
        for _ in 0..n {
            let v = words.next().ok_or_else(bad)?;
            // PDF has no 1e-7
            let v: f64 = v.parse().ok().filter(|v: &f64| v.is_finite()).ok_or_else(bad)?;
            let _ = write!(out, "{v:.5} ");
        }
        out += name;
        out.push('\n');
    }
    Ok(out)
}

fn matrix(m: &[f64; 6]) -> String {
    format!(
        "{:.7} {:.7} {:.7} {:.7} {:.6} {:.6} cm\n",
        m[0], m[1], m[2], m[3], m[4], m[5]
    )
}

fn back(m: &[f64; 6]) -> Option<[f64; 6]> {
    let d = m[0] * m[3] - m[1] * m[2];
    (d.abs() > 1e-18).then(|| {
        [
            m[3] / d,
            -m[1] / d,
            -m[2] / d,
            m[0] / d,
            (m[2] * m[5] - m[3] * m[4]) / d,
            (m[1] * m[4] - m[0] * m[5]) / d,
        ]
    })
}

impl<W: Write> Pdf<W> {
    pub fn new(out: W, colors: Colors, letters: Box<dyn Letters>) -> io::Result<Self> {
        let mut p = Self {
            out,
            at: 0,
            starts: vec![0, 0], // the list of pages and the root, written last
            colors,
            letters,
            known: HashMap::new(),
            page: None,
            pages: Vec::new(),
            ops: String::new(),
            things: String::new(),
            states: HashMap::new(),
        };
        p.raw(b"%PDF-1.7\n%\xe2\xe3\xcf\xd3\n")?;
        Ok(p)
    }

    fn raw(&mut self, b: &[u8]) -> io::Result<()> {
        self.at += b.len();
        self.out.write_all(b)
    }

    fn object(&mut self, about: &str, stream: Option<&[u8]>) -> io::Result<usize> {
        self.starts.push(0);
        let n = self.starts.len();
        self.object_as(n, about, stream)?;
        Ok(n)
    }

    fn object_as(&mut self, n: usize, about: &str, stream: Option<&[u8]>) -> io::Result<()> {
        self.starts[n - 1] = self.at;
        match stream {
            None => self.raw(format!("{n} 0 obj\n<< {about} >>\nendobj\n").as_bytes()),
            Some(s) => {
                self.raw(format!("{n} 0 obj\n<< {about} /Length {} >>\nstream\n", s.len()).as_bytes())?;
                self.raw(s)?;
                self.raw(b"\nendstream\nendobj\n")
            }
        }
    }

    pub fn page(&mut self, page: Page) -> io::Result<()> {
        self.close()?;
        self.page = Some(page);
        // inches, y down, from here on
        self.ops = format!("72 0 0 -72 0 {:.4} cm\n", page.inches[1] * 72.0);
        Ok(())
    }

    fn close(&mut self) -> io::Result<()> {
        let Some(page) = self.page.take() else { return Ok(()) };
        let ops = squeeze(std::mem::take(&mut self.ops).as_bytes())?;
        let content = self.object("/Filter /FlateDecode", Some(&ops))?;
        let uses = self.uses();
        self.things.clear();
        let [w, h] = page.inches.map(|i| i * 72.0);
        let n = self.object(
            &format!(
                "/Type /Page /Parent 1 0 R /MediaBox [0 0 {w:.4} {h:.4}] /Contents {content} 0 R /Resources << {uses} >>"
            ),
            None,
        )?;
        self.pages.push(n);
        Ok(())
    }

    fn uses(&self) -> String {
        let states: String = self.states.values().map(|n| format!("/S{n} {n} 0 R ")).collect();
        format!("/XObject << {}>> /ExtGState << {states}>>", self.things)
    }

    /// The name of a way of painting, made the first time it is asked for.
    fn state(&mut self, about: String) -> io::Result<String> {
        if let Some(n) = self.states.get(&about) {
            return Ok(format!("/S{n} gs\n"));
        }
        let n = self.object(&format!("/Type /ExtGState {about}"), None)?;
        self.states.insert(about, n);
        Ok(format!("/S{n} gs\n"))
    }

    pub fn piece(&mut self, place: &Place, rgba: &[u8]) -> io::Result<()> {
        let [w, h] = place.dots;
        let mut about = format!(
            "/Type /XObject /Subtype /Image /Width {w} /Height {h} /ColorSpace {} /BitsPerComponent 8",
            self.colors.pdf_name()
        );
        if place.clear {
            let clear: Vec<u8> = rgba.as_chunks::<4>().0.iter().map(|p| p[3]).collect();
            if clear.iter().all(|a| *a == 0) {
                return Ok(());
            }
            let n = self.object(
                &format!(
                    "/Type /XObject /Subtype /Image /Width {w} /Height {h} /ColorSpace /DeviceGray /BitsPerComponent 8 \
                     /Filter /FlateDecode"
                ),
                Some(&squeeze(&clear)?),
            )?;
            let _ = write!(about, " /SMask {n} 0 R");
        }
        let parts = self.colors.parts();
        let body = if parts == 4 || place.clear {
            let _ = write!(
                about,
                " /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors {parts} /Columns {w} >>"
            );
            let dots = self.colors.dots(rgba);
            let mut above = vec![0u8; w as usize * parts];
            let mut z = ZlibEncoder::new(Vec::new(), Compression::fast());
            let mut line = Vec::with_capacity(above.len() + 1);
            for row in dots.chunks_exact(above.len()) {
                line.clear();
                line.push(2);
                line.extend(row.iter().zip(&above).map(|(a, b)| a.wrapping_sub(*b)));
                above.copy_from_slice(row);
                z.write_all(&line)?;
            }
            z.finish()?
        } else {
            about += " /Filter /DCTDecode";
            photo(&self.colors, rgba, w, h)?
        };
        let n = self.object(&about, Some(&body))?;
        let _ = write!(self.things, "/T{n} {n} 0 R ");
        self.ops += "q\n";
        if let Some(m) = mix(&place.blend) {
            let state = self.state(format!("/BM /{m}"))?;
            self.ops += &state;
        }
        let [x, y, iw, ih] = place.inches;
        let _ = write!(self.ops, "{iw:.6} 0 0 {:.6} {x:.6} {:.6} cm /T{n} Do\nQ\n", -ih, y + ih);
        Ok(())
    }

    pub fn shapes(&mut self, shapes: &[Shape]) -> io::Result<()> {
        if self.page.is_none() {
            return Err(io::Error::other("no page"));
        }
        for s in shapes {
            let ops = self.shape(s)?;
            self.ops += &ops;
        }
        Ok(())
    }

    fn clip(c: &Clip) -> io::Result<String> {
        // the shape is laid down in its own units, and those are then left again
        let Some(b) = back(&c.m) else {
            return Ok("0 0 0 0 re W n\n".into());
        };
        let d = path(&c.d)?;
        let d = if d.is_empty() { "0 0 0 0 re\n".into() } else { d };
        Ok(format!(
            "{}{d}{} n\n{}",
            matrix(&c.m),
            if c.even { "W*" } else { "W" },
            matrix(&b)
        ))
    }

    fn shape(&mut self, s: &Shape) -> io::Result<String> {
        let mut o = String::from("q\n");
        for c in &s.clips {
            o += &Self::clip(c)?;
        }
        if !s.kids.is_empty() {
            let mut inner = String::new();
            for k in &s.kids {
                inner += &self.shape(k)?;
            }
            if s.fade >= 1.0 {
                return Ok(o + &inner + "Q\n");
            }
            let [w, h] = self.page.map(|p| p.inches).unwrap_or_default();
            let uses = self.uses();
            let n = self.object(
                &format!(
                    "/Type /XObject /Subtype /Form /BBox [-1 -1 {:.4} {:.4}] /Group << /S /Transparency /CS {} >> \
                     /Resources << {uses} >> /Filter /FlateDecode",
                    w + 1.0,
                    h + 1.0,
                    self.colors.pdf_name()
                ),
                Some(&squeeze(inner.as_bytes())?),
            )?;
            let _ = write!(self.things, "/T{n} {n} 0 R ");
            o += &self.state(format!("/ca {:.4} /CA 1", s.fade.max(0.0)))?;
            let _ = writeln!(o, "/T{n} Do\nQ");
            return Ok(o);
        }
        let clear = |c: Option<[f64; 4]>| c.map_or(1.0, |c| c[3]);
        let (fill, stroke) = (
            s.fill.filter(|c| c[3] > 0.0),
            s.stroke.filter(|c| c[3] > 0.0 && s.width > 0.0),
        );
        if fill.is_none() && stroke.is_none() {
            return Ok(String::new());
        }
        if clear(fill) < 1.0 || clear(stroke) < 1.0 {
            o += &self.state(format!("/ca {:.4} /CA {:.4}", clear(fill), clear(stroke)))?;
        }
        if let Some(c) = fill {
            o += &self.colors.pdf(c, false);
        }
        if let Some(c) = stroke {
            o += &self.colors.pdf(c, true);
            let _ = writeln!(o, "{} J {} j {:.3} M", s.cap.min(2), s.join.min(2), s.miter.max(1.0));
        }
        o += &matrix(&s.m);
        if let Some(w) = &s.words {
            o += &self.words(w, s, fill.is_some(), stroke.is_some());
            return Ok(o + "Q\n");
        }
        let d = path(&s.d)?;
        if d.is_empty() {
            return Ok(String::new());
        }
        if stroke.is_some() {
            let _ = writeln!(o, "{:.6} w", s.width);
            if s.dash.iter().sum::<f64>() > 0.0 {
                let dash: String = s.dash.iter().map(|v| format!("{:.5} ", v.max(0.0))).collect();
                let _ = writeln!(o, "[{dash}] {:.5} d", s.shift);
            }
        }
        let f = if s.even { "f*\n" } else { "f\n" };
        match (fill.is_some(), stroke.is_some()) {
            (true, true) if s.under => o += &format!("{d}S\n{d}{f}"),
            (true, true) => o += &format!("{d}{f}{d}S\n"),
            (true, false) => o += &format!("{d}{f}"),
            _ => o += &format!("{d}S\n"),
        }
        Ok(o + "Q\n")
    }

    fn words(&mut self, w: &Words, s: &Shape, fill: bool, stroke: bool) -> String {
        let mut o = String::new();
        if w.size <= 0.0 {
            return o;
        }
        if stroke {
            // each letter is laid down one unit tall, so its line is thinner by as much
            let _ = writeln!(o, "{:.6} w", s.width / w.size);
        }
        let mut lay = |kind: &str| {
            for (l, x, y, slant) in &w.letters {
                let key = (w.font.clone(), l.clone());
                let d = self.known.entry(key).or_insert_with_key(|k| {
                    let found = self.letters.outline(&k.0, &k.1);
                    found.or_else(|| self.letters.outline(&k.0, "?"))
                });
                let Some(d) = d.as_deref().filter(|d| !d.is_empty()) else {
                    continue;
                };
                let (sin, cos) = slant.to_radians().sin_cos();
                let z = w.size;
                o += "q\n";
                o += &matrix(&[cos * z, sin * z, sin * z, -cos * z, *x, *y]);
                o += d;
                o += kind;
                o += "\nQ\n";
            }
        };
        let order: &[(&str, bool)] = if s.under {
            &[("S", stroke), ("f", fill)]
        } else {
            &[("f", fill), ("S", stroke)]
        };
        for (kind, on) in order {
            if *on {
                lay(kind);
            }
        }
        o
    }

    pub fn finish(mut self) -> io::Result<W> {
        self.close()?;
        if self.pages.is_empty() {
            return Err(io::Error::other("no pages"));
        }
        let kids: String = self.pages.iter().map(|n| format!("{n} 0 R ")).collect();
        self.object_as(
            1,
            &format!("/Type /Pages /Kids [{kids}] /Count {}", self.pages.len()),
            None,
        )?;
        self.object_as(2, "/Type /Catalog /Pages 1 0 R", None)?;
        let table_at = self.at;
        let mut table = format!("xref\n0 {}\n0000000000 65535 f \n", self.starts.len() + 1);
        for s in &self.starts {
            let _ = writeln!(table, "{s:010} 00000 n ");
        }
        let _ = write!(
            table,
            "trailer\n<< /Size {} /Root 2 0 R >>\nstartxref\n{table_at}\n%%EOF\n",
            self.starts.len() + 1
        );
        self.raw(table.as_bytes())?;
        self.out.flush()?;
        Ok(self.out)
    }
}
