//! Letter shapes and print colors from the Mac itself. Fonts stay on the computer: an exported file gets outlines only.

use objc2_core_foundation::{CFRange, CFRetained, CFString, CGPoint};
use objc2_core_graphics::{
    CGColor, CGColorRenderingIntent, CGColorSpace, CGPath, CGPathElement, CGPathElementType, kCGColorSpaceGenericCMYK,
};
use objc2_core_text::{CTFont, CTFontSymbolicTraits, CTFontUIFontType};
use std::ffi::c_void;
use std::fmt::Write;
use std::ptr::{NonNull, null};
use studio_export::{Cmyk, Font, Letters};

/// Points a font is opened at; the outlines are brought down to one unit.
const SIZE: f64 = 1000.0;

pub struct MacLetters;

fn named(name: &str) -> Option<CFRetained<CTFont>> {
    let own = match name {
        "-apple-system" | "system-ui" | "BlinkMacSystemFont" => {
            // SAFETY: plain values in, an owned font out.
            return unsafe { CTFont::new_ui_font_for_language(CTFontUIFontType::System, SIZE, None) };
        }
        "serif" => "Times",
        "sans-serif" => "Helvetica",
        "monospace" => "Menlo",
        "cursive" => "Apple Chancery",
        n => n,
    };
    // SAFETY: no matrix is given, which is allowed.
    let f = unsafe { CTFont::with_name(&CFString::from_str(own), SIZE, null()) };
    // another font comes back when there is none of that name
    // SAFETY: reads the font's own name.
    unsafe { f.family_name() }
        .to_string()
        .eq_ignore_ascii_case(own)
        .then_some(f)
}

fn font(want: &Font) -> CFRetained<CTFont> {
    let mut names = want.family.split(',').map(|n| n.trim().trim_matches(['"', '\'']));
    // SAFETY: no matrix is given, which is allowed.
    let f = names
        .find_map(named)
        .unwrap_or_else(|| unsafe { CTFont::with_name(&CFString::from_str("Georgia"), SIZE, null()) });
    let mut traits = CTFontSymbolicTraits::empty();
    if want.weight >= 600 {
        traits |= CTFontSymbolicTraits::TraitBold;
    }
    if want.italic {
        traits |= CTFontSymbolicTraits::TraitItalic;
    }
    if traits.is_empty() {
        return f;
    }
    // SAFETY: as above; None when the family has no such style, and then the plain one does.
    unsafe { f.copy_with_symbolic_traits(SIZE, null(), traits, traits) }.unwrap_or(f)
}

/// Adds one step of an outline to the text `info` points at.
unsafe extern "C-unwind" fn step(info: *mut c_void, e: NonNull<CGPathElement>) {
    // SAFETY: `outline` passes its own String, and the element is good while this runs.
    let (out, e) = unsafe { (&mut *info.cast::<(String, CGPoint)>(), e.as_ref()) };
    // SAFETY: each kind of step has at least as many points as are read for it below.
    let p = |i: usize| unsafe { *e.points.as_ptr().add(i) };
    let n = |v: f64| v / SIZE;
    let (text, at) = (&mut out.0, &mut out.1);
    let _ = match e.r#type {
        CGPathElementType::MoveToPoint => {
            *at = p(0);
            writeln!(text, "{:.5} {:.5} m", n(at.x), n(at.y))
        }
        CGPathElementType::AddLineToPoint => {
            *at = p(0);
            writeln!(text, "{:.5} {:.5} l", n(at.x), n(at.y))
        }
        CGPathElementType::AddQuadCurveToPoint => {
            let (a, c, b) = (*at, p(0), p(1));
            let third = |v: f64, c: f64| v + (c - v) * 2.0 / 3.0;
            *at = b;
            writeln!(
                text,
                "{:.5} {:.5} {:.5} {:.5} {:.5} {:.5} c",
                n(third(a.x, c.x)),
                n(third(a.y, c.y)),
                n(third(b.x, c.x)),
                n(third(b.y, c.y)),
                n(b.x),
                n(b.y)
            )
        }
        CGPathElementType::AddCurveToPoint => {
            let (a, c, b) = (p(0), p(1), p(2));
            *at = b;
            writeln!(
                text,
                "{:.5} {:.5} {:.5} {:.5} {:.5} {:.5} c",
                n(a.x),
                n(a.y),
                n(c.x),
                n(c.y),
                n(b.x),
                n(b.y)
            )
        }
        _ => writeln!(text, "h"),
    };
}

impl Letters for MacLetters {
    fn outline(&self, want: &Font, letter: &str) -> Option<String> {
        let units: Vec<u16> = letter.encode_utf16().collect();
        if units.is_empty() {
            return Some(String::new());
        }
        let whole = CFRange {
            location: 0,
            length: units.len() as isize,
        };
        // SAFETY: the range covers the string; a font that has the letter comes back, or the last resort.
        let f = unsafe { font(want).for_string(&CFString::from_str(letter), whole) };
        let mut glyphs = vec![0u16; units.len()];
        // SAFETY: both lists are as long as is said.
        let found = unsafe {
            f.glyphs_for_characters(
                NonNull::new(units.as_ptr().cast_mut())?,
                NonNull::new(glyphs.as_mut_ptr())?,
                units.len() as isize,
            )
        };
        if !found {
            return None;
        }
        let mut out = (String::new(), CGPoint { x: 0.0, y: 0.0 });
        // the second half of a wide letter has no shape of its own
        for g in glyphs.into_iter().filter(|g| *g != 0) {
            // SAFETY: a glyph of this font, and no matrix. A space has no path.
            if let Some(p) = unsafe { f.path_for_glyph(g, null()) } {
                // SAFETY: `out` outlives the call, and `step` reads it as what it is.
                unsafe { CGPath::apply(Some(&p), (&raw mut out).cast(), Some(step)) };
            }
        }
        Some(out.0)
    }
}

/// How the Mac itself turns screen colors into print inks.
pub fn inks() -> Cmyk {
    // SAFETY: a name the system owns.
    let space = CGColorSpace::with_name(Some(unsafe { kCGColorSpaceGenericCMYK }));
    Cmyk::new(|[r, g, b]| {
        let c = CGColor::new_srgb(r, g, b, 1.0);
        // SAFETY: both are owned here, and no options are given.
        let c = unsafe {
            CGColor::new_copy_by_matching_to_color_space(
                space.as_deref(),
                CGColorRenderingIntent::RenderingIntentRelativeColorimetric,
                Some(&c),
                None,
            )
        }?;
        let n = CGColor::number_of_components(Some(&c));
        let p = CGColor::components(Some(&c));
        // SAFETY: four inks and how clear the color is, which is checked first.
        (n == 5 && !p.is_null()).then(|| unsafe { [*p, *p.add(1), *p.add(2), *p.add(3)] })
    })
    .unwrap_or_else(Cmyk::plain)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn letters_have_shapes() {
        let f = |family: &str, weight, italic| Font {
            family: family.into(),
            weight,
            italic,
        };
        let plain = MacLetters.outline(&f("Georgia, serif", 400, false), "A").unwrap();
        assert!(plain.contains(" m\n") && plain.contains(" l\n") && plain.trim_end().ends_with('h'));
        assert_ne!(plain, MacLetters.outline(&f("Georgia", 700, false), "A").unwrap());
        assert_ne!(plain, MacLetters.outline(&f("Georgia", 400, true), "A").unwrap());
        assert_ne!(
            plain,
            MacLetters
                .outline(&f("-apple-system, \"Segoe UI\"", 400, false), "A")
                .unwrap()
        );
        assert_eq!(MacLetters.outline(&f("Georgia", 400, false), " ").unwrap(), "");
        // one Georgia does not have
        assert!(!MacLetters.outline(&f("Georgia", 400, false), "洞").unwrap().is_empty());
    }

    #[test]
    fn inks_are_the_macs_own() {
        let c = studio_export::Colors::Print(Box::new(inks()));
        let d = c.dots(&[255, 255, 255, 255, 0, 0, 0, 255, 200, 40, 30, 255]);
        assert!(d[..4].iter().all(|v| *v < 3), "white has no ink: {d:?}");
        assert!(d[7] > 200, "black is mostly black: {d:?}");
        assert!(
            d[9] > 180 && d[10] > 150 && d[8] < 80,
            "red is magenta and yellow: {d:?}"
        );
    }
}
