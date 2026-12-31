use studio_ink::{Offscreen, View, bounds};

fn setup() -> (Vec<studio_cave::Leg>, Offscreen, View) {
    let p = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../studio-cave/tests/caves/StairstepCave.cavecad"
    );
    let legs = studio_cave::read(&std::fs::read(p).unwrap()).unwrap().legs;
    let (lo, hi) = bounds(&legs);
    let ft_per_px = ((hi[0] - lo[0] + 60.0) / 1024.0).max((hi[1] - lo[1] + 60.0) / 768.0);
    let view = View {
        origin_ft: [
            (lo[0] + hi[0]) / 2.0 - 512.0 * ft_per_px,
            (lo[1] + hi[1]) / 2.0 + 384.0 * ft_per_px,
        ],
        ft_per_px,
        px_per_in: 100.0,
        lamp_ft: [legs[10].a[0], legs[10].a[1]],
        lamp_dir: 0.6,
        lamp_on: 0.0,
        tile_px: [0.0; 2],
        z_range: [lo[2], hi[2]],
        ..Default::default()
    };
    let draw = Offscreen::new(&legs).unwrap();
    (legs, draw, view)
}

#[test]
fn passages_are_inked_and_far_paper_is_bare() {
    let (legs, draw, view) = setup();
    let img = draw.image(&view, 1024, 768).unwrap();
    let out = concat!(env!("CARGO_MANIFEST_DIR"), "/../../out");
    std::fs::create_dir_all(out).unwrap();
    let mut e = png::Encoder::new(
        std::fs::File::create(format!("{out}/stairstep.png")).unwrap(),
        1024,
        768,
    );
    e.set_color(png::ColorType::Rgba);
    e.write_header().unwrap().write_image_data(&img).unwrap();
    let at = |x: usize, y: usize| <[u8; 4]>::try_from(&img[(y * 1024 + x) * 4..][..4]).unwrap();
    let paper = [250, 248, 242, 255];
    assert_eq!(at(1, 1), paper);
    let l = legs[10];
    let mid = [(l.a[0] + l.b[0]) / 2.0, (l.a[1] + l.b[1]) / 2.0];
    let px = ((mid[0] - view.origin_ft[0]) / view.ft_per_px) as usize;
    let py = ((view.origin_ft[1] - mid[1]) / view.ft_per_px) as usize;
    let sum = |c: [u8; 4]| c.iter().map(|&v| u32::from(v)).sum::<u32>();
    assert!(sum(at(px, py)) + 60 < sum(paper), "{:?}", at(px, py));
}

#[test]
fn four_tiles_match_the_whole() {
    let (_, draw, view) = setup();
    for lamp_on in [0.0, 1.0] {
        let view = View { lamp_on, ..view };
        let whole = draw.image(&view, 1024, 768).unwrap();
        for (tx, ty) in [(0, 0), (512, 0), (0, 384), (512, 384)] {
            let tile = draw
                .image(
                    &View {
                        tile_px: [tx as f32, ty as f32],
                        ..view
                    },
                    512,
                    384,
                )
                .unwrap();
            for y in 0..384 {
                let a = &whole[((ty + y) * 1024 + tx) * 4..][..512 * 4];
                let b = &tile[y * 512 * 4..][..512 * 4];
                let worst = a.iter().zip(b).map(|(a, b)| a.abs_diff(*b)).max().unwrap();
                assert!(worst <= 1, "tile {tx},{ty} row {y} differs by {worst}");
            }
        }
    }
}

/// Pictures for a person to judge: `STUDIO_PICTURES=folder cargo test -p studio-ink looks`.
#[test]
fn the_four_looks_differ() {
    let bytes = include_bytes!("../../studio-cave/tests/caves/StairstepCave.cavecad");
    let legs = studio_cave::read(bytes).unwrap().legs;
    let (lo, hi) = studio_ink::bounds(&legs);
    let draw = Offscreen::new(&legs).unwrap();
    let (w, h) = (1500, 1100);
    let ft_per_px = ((hi[0] - lo[0] + 60.0) / w as f32).max((hi[1] - lo[1] + 60.0) / h as f32);
    let mut seen: Vec<Vec<u8>> = Vec::new();
    for style in studio_ink::Style::ALL {
        let view = |ft_per_px: f32, at: [f32; 2]| View {
            origin_ft: [at[0] - w as f32 / 2.0 * ft_per_px, at[1] + h as f32 / 2.0 * ft_per_px],
            ft_per_px,
            px_per_in: 20.0 / ft_per_px,
            z_range: [lo[2], hi[2]],
            look: style.look(),
            ..Default::default()
        };
        let whole = draw
            .image(&view(ft_per_px, [(lo[0] + hi[0]) / 2.0, (lo[1] + hi[1]) / 2.0]), w, h)
            .unwrap();
        for other in &seen {
            let differs = |a: &[u8], b: &[u8]| a.iter().zip(b).any(|(a, b)| a.abs_diff(*b) > 12);
            let n = other
                .chunks(4)
                .zip(whole.chunks(4))
                .filter(|(a, b)| differs(a, b))
                .count();
            assert!(
                n > whole.len() / 4 / 50,
                "{style:?} looks like another: {n} pixels differ"
            );
        }
        if let Ok(dir) = std::env::var("STUDIO_PICTURES") {
            let near = draw
                .image(&view(ft_per_px / 4.0, [legs[40].a[0], legs[40].a[1]]), w, h)
                .unwrap();
            for (name, p) in [("whole", &whole), ("near", &near)] {
                let mut out = format!("P6 {w} {h} 255\n").into_bytes();
                out.extend(p.chunks(4).flat_map(|c| &c[..3]));
                std::fs::write(format!("{dir}/{style:?}-{name}.ppm"), out).unwrap();
            }
        }
        seen.push(whole);
    }
}
