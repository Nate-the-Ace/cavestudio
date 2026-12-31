//! SVG files: the painted parts as pictures, the drawings as they are, for work in other drawing programs.

use crate::{Colors, Page, Place, pdf::photo};
use std::io::{self, Write};

pub struct Svg<W: Write> {
    out: W,
    colors: Colors,
    open: bool,
}

/// Three bytes as four letters.
fn letters(b: &[u8]) -> String {
    const L: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut s = String::with_capacity(b.len().div_ceil(3) * 4);
    for c in b.chunks(3) {
        let v = c.iter().fold(0u32, |v, b| v << 8 | u32::from(*b)) << (8 * (3 - c.len()));
        for i in 0..4 {
            s.push(if i > c.len() {
                '='
            } else {
                char::from(L[(v >> (18 - 6 * i) & 63) as usize])
            });
        }
    }
    s
}

impl<W: Write> Svg<W> {
    pub fn new(out: W, colors: Colors) -> Self {
        Self {
            out,
            colors,
            open: false,
        }
    }

    pub fn page(&mut self, page: Page) -> io::Result<()> {
        if self.open {
            return Err(io::Error::other("this kind of file has one page"));
        }
        self.open = true;
        let [w, h] = page.inches;
        writeln!(
            self.out,
            "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" width=\"{w}in\" \
             height=\"{h}in\" viewBox=\"0 0 {w} {h}\">"
        )
    }

    pub fn piece(&mut self, place: &Place, rgba: &[u8]) -> io::Result<()> {
        let [w, h] = place.dots;
        let data = if place.clear {
            // a PNG of its own, for the parts that can be seen through
            let mut one = crate::flat::Flat::new(io::Cursor::new(Vec::new()), crate::Kind::Png, Colors::Screen);
            one.page(Page {
                inches: [f64::from(w) / 96.0, f64::from(h) / 96.0],
                dots: [w, h],
                clear: true,
            })?;
            one.piece(
                &Place {
                    at: [0; 2],
                    ..place.clone()
                },
                rgba,
            )?;
            format!("image/png;base64,{}", letters(&one.finish()?.into_inner()))
        } else {
            format!("image/jpeg;base64,{}", letters(&photo(&self.colors, rgba, w, h)?))
        };
        let [x, y, iw, ih] = place.inches;
        let mix = if place.blend.is_empty() || !place.blend.bytes().all(|b| b.is_ascii_lowercase() || b == b'-') {
            String::new()
        } else {
            format!(" style=\"mix-blend-mode:{}\"", place.blend)
        };
        writeln!(
            self.out,
            "<image x=\"{x}\" y=\"{y}\" width=\"{iw}\" height=\"{ih}\" preserveAspectRatio=\"none\"{mix} \
             xlink:href=\"data:{data}\"/>"
        )
    }

    pub fn markup(&mut self, text: &str) -> io::Result<()> {
        writeln!(self.out, "{text}")
    }

    pub fn finish(mut self) -> io::Result<W> {
        writeln!(self.out, "</svg>")?;
        self.out.flush()?;
        Ok(self.out)
    }
}
