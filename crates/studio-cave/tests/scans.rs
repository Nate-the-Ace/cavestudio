//! `STUDIO_CAVE=<cave file> cargo test -p studio-cave --test scans -- --ignored --nocapture` reads a real cave's pages.
//! With `STUDIO_OUT=<file>` it also writes the cave there, for `?real` in the browser.

#[test]
#[ignore = "needs a real cave with scans"]
fn a_real_cave_has_its_pages_in_place() {
    let path = std::env::var("STUDIO_CAVE").unwrap();
    let c = studio_cave::read(&std::fs::read(&path).unwrap()).unwrap();
    let folder = std::path::Path::new(&path).with_file_name("scans");
    let mut n = std::collections::BTreeMap::new();
    for s in &c.scans {
        let there = folder.join(s.page.trim_start_matches("scans/")).is_file();
        let seen = (
            s.view,
            there,
            !s.trim.is_empty(),
            s.warp.is_some(),
            s.clean,
            s.pins.len().min(3),
        );
        *n.entry(seen).or_insert(0) += 1;
        assert!(s.m.iter().all(|v| v.is_finite()));
    }
    println!("(view, on disk, trimmed, bent, clean, pins): how many\n{n:#?}");
    let lengths = c.scans.iter().map(|s| s.m[0].hypot(s.m[1]) * 100.0);
    println!("feet in 100 pixels: {:.1?}", lengths.collect::<Vec<_>>());
    if let Ok(out) = std::env::var("STUDIO_OUT") {
        let legs: Vec<[f32; 8]> = c.legs.iter().map(|l| bytemuck::cast(*l)).collect();
        let stations: Vec<_> = c
            .stations
            .iter()
            .map(|s| (&s.name, s.at[0], s.at[1], s.at[2]))
            .collect();
        let v = serde_json::json!({ "name": "A real cave", "source": { "name": "A real cave" }, "legs": legs, "stations": stations, "photos": [],
            "declination": c.declination, "words": c.words, "lines": c.lines, "sections": c.sections, "scans": c.scans, "notes": c.notes, "trips": c.trips, "people": c.people });
        std::fs::write(out, v.to_string()).unwrap();
    }
}
