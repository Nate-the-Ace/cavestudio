use std::io::Cursor;
use studio_export::{Cmyk, Colors, File, Font, Kind, Letters, Page, Place, Shape};

/// Every letter is a box half as wide as it is tall.
struct Boxes;
impl Letters for Boxes {
    fn outline(&self, _: &Font, l: &str) -> Option<String> {
        Some(if l == " " {
            String::new()
        } else {
            "0 0 m 0.5 0 l 0.5 0.7 l 0 0.7 l h\n".into()
        })
    }
}

const W: u32 = 130;
const H: u32 = 75;

/// Red to the right, green downwards.
fn dot(x: u32, y: u32) -> [u8; 4] {
    [
        (x * 255 / W) as u8,
        (y * 255 / H) as u8,
        90,
        if x < 20 { 0 } else { 255 },
    ]
}

fn file(kind: Kind, colors: Colors, clear: bool) -> Vec<u8> {
    let mut f = File::new(Cursor::new(Vec::new()), kind, colors, Box::new(Boxes)).unwrap();
    f.page(Page {
        inches: [1.3, 0.75],
        dots: [W, H],
        clear,
    })
    .unwrap();
    for (y, h) in [(0, 50), (50, 25)] {
        for (x, w) in [(0, 70), (70, 60)] {
            let rgba: Vec<u8> = (y..y + h)
                .flat_map(|v| (x..x + w).flat_map(move |u| dot(u, v)))
                .collect();
            let inches = [x, y, w, h].map(|n| f64::from(n) / 100.0);
            f.piece(
                &Place {
                    dots: [w, h],
                    at: [x, y],
                    inches,
                    clear,
                    blend: String::new(),
                },
                &rgba,
            )
            .unwrap();
        }
    }
    if kind == Kind::Pdf {
        let shapes = r##"[
            {"d":"M 0.1 0.1 L 0.5 0.1 C 0.6 0.1 0.6 0.3 0.5 0.3 Z","fill":[1,0,0,1],"stroke":[0,0,0,0.5],"width":0.01,"dash":[0.02,0.01]},
            {"m":[1,0,0,1,0.2,0.5],"fill":[0,0,0,1],"stroke":[1,1,1,1],"width":0.02,"under":true,
             "words":{"font":{"family":"Georgia, serif","weight":400,"italic":false},"size":0.2,"letters":[["A",0,0,0],[" ",0.1,0,0],["b",0.2,0,30]]}},
            {"fade":0.4,"clips":[{"m":[1,0,0,1,0,0],"d":"M 0 0 L 1 0 L 1 1 Z"}],"kids":[{"d":"M 0 0 L 1 0 L 1 1 Z","fill":[0,0,1,1]}]}
        ]"##;
        f.shapes(&serde_json::from_str::<Vec<Shape>>(shapes).unwrap()).unwrap();
    }
    f.finish().unwrap().into_inner()
}

/// Read back by a program that had no part in writing it. Only on a Mac, where one is always there.
#[cfg(target_os = "macos")]
fn seen(bytes: &[u8], end: &str) -> Vec<[u8; 3]> {
    let dir = std::env::temp_dir().join(format!("studio-export-{}-{end}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let (a, b) = (dir.join(format!("a.{end}")), dir.join("b.bmp"));
    std::fs::write(&a, bytes).unwrap();
    let run = std::process::Command::new("sips")
        .args(["-s", "format", "bmp"])
        .arg(&a)
        .arg("--out")
        .arg(&b)
        .output()
        .unwrap();
    assert!(run.status.success(), "{end}: {}", String::from_utf8_lossy(&run.stderr));
    let b = std::fs::read(b).unwrap();
    std::fs::remove_dir_all(dir).unwrap();
    let n = |at: usize| i32::from_le_bytes(b[at..at + 4].try_into().unwrap());
    let (from, w, h, bits) = (n(10) as usize, n(18), n(22), usize::from(b[28]) / 8);
    assert_eq!((w, h.abs()), (W as i32, H as i32), "{end}");
    let line = (w as usize * bits).div_ceil(4) * 4;
    (0..H as usize)
        .flat_map(|y| {
            let row = if h > 0 { H as usize - 1 - y } else { y };
            (0..W as usize).map(move |x| from + row * line + x * bits)
        })
        .map(|i| [b[i + 2], b[i + 1], b[i]])
        .collect()
}

#[cfg(target_os = "macos")]
#[test]
fn pictures_read_back_as_they_were() {
    for (kind, end, off) in [(Kind::Png, "png", 1), (Kind::Tiff, "tiff", 1), (Kind::Jpeg, "jpg", 9)] {
        let got = seen(&file(kind, Colors::Screen, false), end);
        for y in 0..H {
            for x in 0..W {
                let (g, want) = (got[(y * W + x) as usize], dot(x, y));
                for n in 0..3 {
                    assert!(g[n].abs_diff(want[n]) <= off, "{end} at {x},{y}: {g:?}, not {want:?}");
                }
            }
        }
        let gray = seen(&file(kind, Colors::Gray, false), end);
        assert!(
            gray.iter().all(|g| g[0].abs_diff(g[1]) < 2 && g[1].abs_diff(g[2]) < 2),
            "{end} is gray"
        );
    }
}

#[test]
fn print_colors() {
    let t = Colors::Print(Box::new(Cmyk::plain()));
    assert_eq!(
        t.dots(&[255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255]),
        [0, 0, 0, 0, 0, 0, 0, 255, 0, 255, 255, 0]
    );
    let tiff = file(Kind::Tiff, t, false);
    assert!(tiff.starts_with(b"II*\0"));
    assert!(!file(Kind::Pdf, Colors::Print(Box::new(Cmyk::plain())), false).is_empty());
}

#[test]
fn a_pdf_is_whole() {
    for clear in [false, true] {
        let out = file(Kind::Pdf, Colors::Screen, clear);
        // every entry in the table of contents points at the object it names
        let text = String::from_utf8_lossy(&out[out.len() - 2000..]).into_owned();
        let table: usize = text
            .rsplit("startxref\n")
            .next()
            .unwrap()
            .lines()
            .next()
            .unwrap()
            .parse()
            .unwrap();
        let table = String::from_utf8_lossy(&out[table..]).into_owned();
        let starts: Vec<usize> = table
            .lines()
            .filter_map(|l| l.strip_suffix(" 00000 n ")?.parse().ok())
            .collect();
        assert!(starts.len() > 7);
        for (i, s) in starts.iter().enumerate() {
            assert!(
                out[*s..].starts_with(format!("{} 0 obj", i + 1).as_bytes()),
                "object {}",
                i + 1
            );
        }
        if let Ok(dir) = std::env::var("KEEP") {
            std::fs::write(format!("{dir}/clear-{clear}.pdf"), &out).unwrap();
        }
    }
}

#[test]
fn an_svg_holds_pictures_and_drawings() {
    let mut f = File::new(Cursor::new(Vec::new()), Kind::Svg, Colors::Screen, Box::new(Boxes)).unwrap();
    f.page(Page {
        inches: [1.0, 1.0],
        dots: [1, 1],
        clear: false,
    })
    .unwrap();
    let place = Place {
        dots: [1, 1],
        at: [0, 0],
        inches: [0.0, 0.0, 1.0, 1.0],
        clear: true,
        blend: "multiply".into(),
    };
    f.piece(&place, &[1, 2, 3, 4]).unwrap();
    f.markup("<path d=\"M0 0L1 1\"/>").unwrap();
    let s = String::from_utf8(f.finish().unwrap().into_inner()).unwrap();
    assert!(s.contains("image/png;base64,iVBORw0KGgo") && s.contains("multiply") && s.trim_end().ends_with("</svg>"));
}

#[test]
fn wrong_pieces_are_refused() {
    let place = |at, dots| Place {
        dots,
        at,
        inches: [0.0; 4],
        clear: false,
        blend: String::new(),
    };
    let start = || {
        let mut f = File::new(Cursor::new(Vec::new()), Kind::Png, Colors::Screen, Box::new(Boxes)).unwrap();
        f.page(Page {
            inches: [1.0, 1.0],
            dots: [4, 4],
            clear: false,
        })
        .unwrap();
        f
    };
    assert!(start().piece(&place([0, 0], [4, 4]), &[0; 3]).is_err());
    assert!(start().piece(&place([2, 0], [2, 4]), &[0; 32]).is_err());
    assert!(start().finish().is_err());
    assert!(
        start()
            .page(Page {
                inches: [0.0, 1.0],
                dots: [4, 4],
                clear: false
            })
            .is_err()
    );
}

#[test]
#[ignore = "only to look at"]
fn keep_one_of_each() {
    let dir = std::env::var("KEEP").unwrap();
    for (kind, end) in [(Kind::Png, "png"), (Kind::Tiff, "tiff"), (Kind::Jpeg, "jpg")] {
        std::fs::write(format!("{dir}/one.{end}"), file(kind, Colors::Screen, false)).unwrap();
    }
}
