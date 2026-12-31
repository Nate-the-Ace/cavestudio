use std::io::Cursor;
use studio_export::{Colors, File, Font, Kind, Letters, Page, Place};

struct None_;
impl Letters for None_ {
    fn outline(&self, _: &Font, _: &str) -> Option<String> {
        None
    }
}

/// A 36 by 24 inch sheet at 300 dots an inch, with a paper grain, in every kind. Run with `--release -- --ignored`.
#[test]
#[ignore = "takes a while"]
fn wall_size() {
    const T: u32 = 2048;
    let mut n = 1u32;
    let tile: Vec<u8> = (0..T * T)
        .flat_map(|i| {
            n = n.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            let v = 235 + (n >> 29) as u8 - (i % T / 200) as u8;
            [v, v - 6, v - 20, 255]
        })
        .collect();
    let (w, h) = (10800, 7200);
    for kind in [Kind::Pdf, Kind::Png, Kind::Jpeg, Kind::Tiff] {
        let t = std::time::Instant::now();
        let mut f = File::new(Cursor::new(Vec::new()), kind, Colors::Screen, Box::new(None_)).unwrap();
        f.page(Page {
            inches: [36.0, 24.0],
            dots: [w, h],
            clear: false,
        })
        .unwrap();
        for y in (0..h).step_by(T as usize) {
            for x in (0..w).step_by(T as usize) {
                let dots = [T.min(w - x), T.min(h - y)];
                let part: Vec<u8> = tile
                    .chunks((T * 4) as usize)
                    .take(dots[1] as usize)
                    .flat_map(|r| &r[..(dots[0] * 4) as usize])
                    .copied()
                    .collect();
                let inches = [x, y, dots[0], dots[1]].map(|n| f64::from(n) / 300.0);
                f.piece(
                    &Place {
                        dots,
                        at: [x, y],
                        inches,
                        clear: false,
                        blend: String::new(),
                    },
                    &part,
                )
                .unwrap();
            }
        }
        let size = f.finish().unwrap().into_inner().len();
        println!("{kind:?}: {:.1} s, {} MB", t.elapsed().as_secs_f64(), size / 1_000_000);
    }
}
