//! Writes finished sheets as PDF, PNG, JPEG, TIFF or SVG files. The page paints itself in tiles, left to right and top
//! to bottom, so a wall-sized sheet never has to fit in memory. In a PDF, words and lines come as shapes and stay sharp
//! at any size. Nothing about the cave is written but what can be seen: no coordinates, no names, no hidden text.

mod flat;
mod ink;
mod jpeg;
mod pdf;
mod svg;

pub use ink::{Cmyk, Colors};
pub use pdf::Letters;

use serde::Deserialize;
use std::io::{self, Seek, Write};

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Pdf,
    Png,
    Jpeg,
    Tiff,
    Svg,
}

/// A page, in inches of paper and in dots.
#[derive(Clone, Copy, Debug, Deserialize)]
pub struct Page {
    pub inches: [f64; 2],
    pub dots: [u32; 2],
    /// See-through where nothing is painted. PNG only.
    #[serde(default)]
    pub clear: bool,
}

/// Where a painted piece lies on its page. `at` is in dots for the kinds that are all dots, which take the pieces in
/// order; the others go by `inches`: left, top, width, height.
#[derive(Clone, Debug, Deserialize)]
pub struct Place {
    pub dots: [u32; 2],
    #[serde(default)]
    pub at: [u32; 2],
    pub inches: [f64; 4],
    /// Has clear parts.
    #[serde(default)]
    pub clear: bool,
    /// How it mixes with what lies below, by the name the page has for it.
    #[serde(default)]
    pub blend: String,
}

/// A drawn thing. Lengths are in the thing's own units, which `m` turns into inches on the page, y down.
#[derive(Clone, Debug, Deserialize)]
pub struct Shape {
    #[serde(default = "same")]
    pub m: [f64; 6],
    /// Lines: M, L, C and Z only, all absolute.
    #[serde(default)]
    pub d: String,
    #[serde(default)]
    pub even: bool,
    #[serde(default)]
    pub fill: Option<[f64; 4]>,
    #[serde(default)]
    pub stroke: Option<[f64; 4]>,
    #[serde(default)]
    pub width: f64,
    #[serde(default)]
    pub cap: u8,
    #[serde(default)]
    pub join: u8,
    #[serde(default)]
    pub miter: f64,
    #[serde(default)]
    pub dash: Vec<f64>,
    #[serde(default)]
    pub shift: f64,
    /// The line goes under the fill, as around words on a map.
    #[serde(default)]
    pub under: bool,
    /// Only what lies inside all of these shows.
    #[serde(default)]
    pub clips: Vec<Clip>,
    #[serde(default)]
    pub words: Option<Words>,
    /// Several things faded as one.
    #[serde(default)]
    pub kids: Vec<Shape>,
    #[serde(default = "one")]
    pub fade: f64,
}

#[derive(Clone, Debug, Deserialize)]
pub struct Clip {
    pub m: [f64; 6],
    pub d: String,
    #[serde(default)]
    pub even: bool,
}

/// Letters, each at the place and slant (in degrees) the page gave it.
#[derive(Clone, Debug, Deserialize)]
pub struct Words {
    pub font: Font,
    pub size: f64,
    pub letters: Vec<(String, f64, f64, f64)>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Hash)]
pub struct Font {
    /// As the page lists them, first choice first.
    pub family: String,
    pub weight: u16,
    pub italic: bool,
}

fn same() -> [f64; 6] {
    [1.0, 0.0, 0.0, 1.0, 0.0, 0.0]
}

fn one() -> f64 {
    1.0
}

/// One file being written.
pub enum File<W: Write + Seek> {
    Pdf(Box<pdf::Pdf<W>>),
    Flat(Box<flat::Flat<W>>),
    Svg(svg::Svg<W>),
}

impl<W: Write + Seek> File<W> {
    pub fn new(out: W, kind: Kind, colors: Colors, letters: Box<dyn Letters>) -> io::Result<Self> {
        Ok(match kind {
            Kind::Pdf => Self::Pdf(Box::new(pdf::Pdf::new(out, colors, letters)?)),
            Kind::Svg => Self::Svg(svg::Svg::new(out, colors)),
            _ => Self::Flat(Box::new(flat::Flat::new(out, kind, colors))),
        })
    }

    pub fn page(&mut self, page: Page) -> io::Result<()> {
        if page.dots.contains(&0) || !page.inches.iter().all(|i| i.is_finite() && *i > 0.0) {
            return Err(io::Error::other("an empty page"));
        }
        match self {
            Self::Pdf(f) => f.page(page),
            Self::Flat(f) => f.page(page),
            Self::Svg(f) => f.page(page),
        }
    }

    /// A painted piece, four bytes a dot.
    pub fn piece(&mut self, place: &Place, rgba: &[u8]) -> io::Result<()> {
        let [w, h] = place.dots.map(|n| n as usize);
        if w == 0 || h == 0 || rgba.len() != w * h * 4 {
            return Err(io::Error::other("a piece of the wrong size"));
        }
        match self {
            Self::Pdf(f) => f.piece(place, rgba),
            Self::Flat(f) => f.piece(place, rgba),
            Self::Svg(f) => f.piece(place, rgba),
        }
    }

    pub fn shapes(&mut self, shapes: &[Shape]) -> io::Result<()> {
        match self {
            Self::Pdf(f) => f.shapes(shapes),
            _ => Err(io::Error::other("this kind of file has no shapes")),
        }
    }

    /// Drawings for an SVG file, as they are.
    pub fn markup(&mut self, text: &str) -> io::Result<()> {
        match self {
            Self::Svg(f) => f.markup(text),
            _ => Err(io::Error::other("this kind of file has no markup")),
        }
    }

    pub fn finish(self) -> io::Result<W> {
        match self {
            Self::Pdf(f) => f.finish(),
            Self::Flat(f) => f.finish(),
            Self::Svg(f) => f.finish(),
        }
    }
}
