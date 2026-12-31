fn bytes(name: &str) -> (std::path::PathBuf, Vec<u8>) {
    let p = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("tests/caves")
        .join(name);
    let b = std::fs::read(&p).unwrap();
    (p, b)
}

#[test]
fn stairstep_reads_and_is_untouched() {
    let (path, before) = bytes("StairstepCave.cavecad");
    let cave = studio_cave::read(&before).unwrap();
    assert_eq!(cave.legs.len(), 108);
    let z = cave.legs.iter().flat_map(|l| [l.a[2], l.b[2]]);
    let (lo, hi) = z.fold((f32::MAX, f32::MIN), |(lo, hi), v| (lo.min(v), hi.max(v)));
    assert!((hi - lo - 246.0).abs() < 0.1, "depth {}", hi - lo);
    // the first station is where measuring starts, and every passage runs between stations
    assert_eq!(cave.stations[0].at, [0.0; 3]);
    assert!(cave.stations.iter().all(|s| !s.name.is_empty()));
    let known = |p: [f32; 3]| cave.stations.iter().any(|s| s.at == p);
    assert!(cave.legs.iter().all(|l| known(l.a) && known(l.b)));
    assert_eq!(before, std::fs::read(path).unwrap());
}

#[test]
fn half_a_file_still_draws_half_a_cave() {
    let (_, mut b) = bytes("PitfallCave.cavecad");
    b.truncate(b.len() / 2);
    let all = studio_cave::read(&bytes("PitfallCave.cavecad").1).unwrap();
    let half = studio_cave::read(&b).unwrap();
    assert_eq!(all.damage, None);
    assert!(half.damage.is_some() && !half.legs.is_empty() && half.legs.len() <= all.legs.len());
    assert!(studio_cave::read(b"not a cave").is_err());
}

#[test]
fn declination_is_the_newest_trip_that_has_one() {
    use cave_doc::{Action, ActorId, Field, Kind, Value};
    let mut doc = cave_doc::Document::new(ActorId(1));
    assert_eq!(studio_cave::from_document(&doc).declination, None);
    for (n, value) in [Some(-4.5), Some(-5.2), None].into_iter().enumerate() {
        let id = cave_id::Id::from_name(&format!("trip {n}"));
        let set = |field, v| Action::Set {
            id,
            field,
            value: Value::Number(v),
        };
        doc.edit(vec![
            Action::Create { id, kind: Kind::Trip },
            set(Field::TripOrder, Some(n as f64)),
            set(Field::TripDeclination, value),
            Action::Set {
                id,
                field: Field::TripDate,
                value: Value::Text(format!("2026-0{}-15", n + 6)),
            },
        ])
        .unwrap();
    }
    let found = studio_cave::from_document(&doc).declination.unwrap();
    assert_eq!((found.degrees, found.date.as_str()), (-5.2, "2026-07-15"));
}
