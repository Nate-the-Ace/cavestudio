//! What colors a file is written in.

/// Steps along each side of a print table.
const N: usize = 17;

/// Screen colors to the four print inks: a table of the results at 17 steps of red, green and blue, blended between.
pub struct Cmyk(Vec<[u8; 4]>);

impl Cmyk {
    /// `f` gives the inks for one color, each from 0 to 1. None where it cannot.
    pub fn new(f: impl Fn([f64; 3]) -> Option<[f64; 4]>) -> Option<Self> {
        let at = |i: usize| i as f64 / (N - 1) as f64;
        let mut t = Vec::with_capacity(N * N * N);
        for r in 0..N {
            for g in 0..N {
                for b in 0..N {
                    let inks = f([at(r), at(g), at(b)])?;
                    t.push(inks.map(|v| (v.clamp(0.0, 1.0) * 255.0).round() as u8));
                }
            }
        }
        Some(Self(t))
    }

    /// Without the computer's own print colors: what the three inks share is printed in black instead.
    pub fn plain() -> Self {
        Self::new(|rgb| {
            let k = 1.0 - rgb.iter().copied().fold(0.0, f64::max);
            let ink = |v: f64| if k >= 1.0 { 0.0 } else { (1.0 - v - k) / (1.0 - k) };
            Some([ink(rgb[0]), ink(rgb[1]), ink(rgb[2]), k])
        })
        .expect("always gives a color")
    }

    fn of(&self, rgb: [u8; 3]) -> [u8; 4] {
        let p = rgb.map(|v| f32::from(v) / 255.0 * (N - 1) as f32);
        let i = p.map(|v| (v as usize).min(N - 2));
        let f = [0, 1, 2].map(|n| p[n] - i[n] as f32);
        let mut out = [0.0f32; 4];
        for c in 0..8 {
            let on = [c >> 2 & 1, c >> 1 & 1, c & 1];
            let k: f32 = (0..3).map(|n| if on[n] == 1 { f[n] } else { 1.0 - f[n] }).product();
            let q = self.0[((i[0] + on[0]) * N + i[1] + on[1]) * N + i[2] + on[2]];
            for n in 0..4 {
                out[n] += f32::from(q[n]) * k;
            }
        }
        out.map(|v| v.round() as u8)
    }
}

pub enum Colors {
    Screen,
    Gray,
    Print(Box<Cmyk>),
}

fn gray([r, g, b]: [u8; 3]) -> u8 {
    ((u32::from(r) * 2126 + u32::from(g) * 7152 + u32::from(b) * 722 + 5000) / 10000) as u8
}

impl Colors {
    /// Numbers for each dot.
    pub fn parts(&self) -> usize {
        match self {
            Self::Gray => 1,
            Self::Screen => 3,
            Self::Print(_) => 4,
        }
    }

    pub fn pdf_name(&self) -> &'static str {
        match self {
            Self::Gray => "/DeviceGray",
            Self::Screen => "/DeviceRGB",
            Self::Print(_) => "/DeviceCMYK",
        }
    }

    /// The dots in these colors, without how clear they are.
    pub fn dots(&self, rgba: &[u8]) -> Vec<u8> {
        let px = rgba.as_chunks::<4>().0;
        let mut out = Vec::with_capacity(px.len() * self.parts());
        match self {
            Self::Gray => out.extend(px.iter().map(|p| gray([p[0], p[1], p[2]]))),
            Self::Screen => px.iter().for_each(|p| out.extend(&p[..3])),
            Self::Print(t) => {
                // neighbours are often the same
                let mut last = ([0u8; 3], t.of([0; 3]));
                for p in px {
                    let c = [p[0], p[1], p[2]];
                    if c != last.0 {
                        last = (c, t.of(c));
                    }
                    out.extend(last.1);
                }
            }
        }
        out
    }

    /// The PDF words that take up this color, for lines or for filling.
    pub fn pdf(&self, c: [f64; 4], line: bool) -> String {
        let b = [c[0], c[1], c[2]].map(|v| (v.clamp(0.0, 1.0) * 255.0).round() as u8);
        let n = |v: u8| format!("{:.4} ", f64::from(v) / 255.0);
        match self {
            Self::Gray => format!("{}{}\n", n(gray(b)), if line { "G" } else { "g" }),
            Self::Screen => format!("{}{}{}{}\n", n(b[0]), n(b[1]), n(b[2]), if line { "RG" } else { "rg" }),
            Self::Print(t) => {
                // plain grays print in black ink alone, so small words do not need four plates to line up
                let q = if b[0] == b[1] && b[1] == b[2] {
                    [0, 0, 0, 255 - b[0]]
                } else {
                    t.of(b)
                };
                let inks: String = q.iter().map(|v| n(*v)).collect();
                format!("{inks}{}\n", if line { "K" } else { "k" })
            }
        }
    }
}
