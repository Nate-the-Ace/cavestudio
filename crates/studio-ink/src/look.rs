//! The four looks and what a cartographer can adjust in each.

/// How a drawing is inked and coloured. Colours are 0 to 1; the fourth number is unused.
#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq, bytemuck::Pod, bytemuck::Zeroable)]
pub struct Look {
    pub paper: [f32; 4],
    pub ink: [f32; 4],
    /// Passage colour at the bottom, middle and top of the cave.
    pub low: [f32; 4],
    pub mid: [f32; 4],
    pub high: [f32; 4],
    /// Wall thickness: 1 is 0.02 inch on paper.
    pub line: f32,
    /// How strongly the depth colours show, from grey to full.
    pub depth: f32,
    pub shading: f32,
    pub texture: f32,
    /// What the rock beside a wall gets: one of the numbers below.
    pub edge: u32,
    pub pad: [u32; 3],
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Style {
    InkAndWash,
    Watercolour,
    Expedition,
    Lamplight,
}

impl Style {
    pub const ALL: [Self; 4] = [Self::InkAndWash, Self::Watercolour, Self::Expedition, Self::Lamplight];

    pub fn look(self) -> Look {
        let c = |rgb: [u8; 3]| [rgb[0], rgb[1], rgb[2], 255].map(|v| f32::from(v) / 255.0);
        let make = |paper, ink, low, mid, high, line, depth, shading| Look {
            paper: c(paper),
            ink: c(ink),
            low: c(low),
            mid: c(mid),
            high: c(high),
            line,
            depth,
            shading,
            texture: 1.0,
            edge: self as u32,
            pad: [0; 3],
        };
        match self {
            Self::InkAndWash => make(
                [250, 248, 242],
                [24, 26, 29],
                [138, 154, 168],
                [190, 196, 198],
                [234, 226, 208],
                1.0,
                0.75,
                0.8,
            ),
            Self::Watercolour => make(
                [252, 248, 239],
                [58, 44, 40],
                [56, 112, 142],
                [160, 174, 130],
                [232, 166, 96],
                0.7,
                0.95,
                0.75,
            ),
            Self::Expedition => make(
                [233, 216, 180],
                [60, 38, 22],
                [164, 128, 86],
                [196, 164, 118],
                [226, 202, 154],
                0.95,
                0.9,
                0.8,
            ),
            Self::Lamplight => make(
                [15, 18, 21],
                [242, 218, 176],
                [104, 58, 34],
                [186, 120, 66],
                [252, 202, 122],
                0.6,
                1.0,
                0.9,
            ),
        }
    }
}

impl Default for Look {
    fn default() -> Self {
        Style::InkAndWash.look()
    }
}
