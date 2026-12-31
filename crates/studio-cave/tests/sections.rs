use cave_doc::{Action, ActorId, Document, Field, Kind, Value};
use cave_geom::{Path, Point};
use cave_id::Id;

fn id(name: &str) -> Id {
    Id::from_name(name)
}

fn make(doc: &mut Document, name: &str, kind: Kind, fields: Vec<(Field, Value)>) {
    let set = |(field, value)| Action::Set {
        id: id(name),
        field,
        value,
    };
    let create = Action::Create { id: id(name), kind };
    doc.edit(std::iter::once(create).chain(fields.into_iter().map(set)).collect())
        .unwrap();
}

fn text(s: &str) -> Value {
    Value::Text(s.into())
}

fn feet(v: f64) -> Value {
    Value::Number(Some(v * 0.3048))
}

/// 100 ft due north from A1 to A2, where the passage is 10 left, 20 right, 8 up and 4 down.
fn surveyed() -> Document {
    let mut d = Document::new(ActorId(1));
    make(&mut d, "trip", Kind::Trip, vec![(Field::TripName, text("ONE"))]);
    make(&mut d, "a", Kind::Station, vec![(Field::StationLabel, text("A1"))]);
    make(&mut d, "b", Kind::Station, vec![(Field::StationLabel, text("A2"))]);
    let shot = vec![
        (Field::ShotTrip, Value::Ref(Some(id("trip")))),
        (Field::ShotFrom, Value::Ref(Some(id("a")))),
        (Field::ShotTo, Value::Ref(Some(id("b")))),
        (Field::ShotDistance, feet(100.0)),
        (Field::ShotAzimuth, Value::Number(Some(0.0))),
        (Field::ShotInclination, Value::Number(Some(0.0))),
        (Field::ShotLeft, feet(10.0)),
        (Field::ShotRight, feet(20.0)),
        (Field::ShotUp, feet(8.0)),
        (Field::ShotDown, feet(4.0)),
    ];
    make(&mut d, "shot", Kind::Shot, shot);
    d
}

fn draw(d: &mut Document, name: &str, kind: &str, closed: bool, points: &[(f64, f64)]) {
    let points = points
        .iter()
        .map(|&(x, y)| Point::new(x * 0.3048, y * 0.3048))
        .collect();
    let path = Path::Spline {
        points,
        widths: None,
        closed,
    };
    let fields = vec![
        (Field::FeatureType, text(kind)),
        (Field::FeatureView, text("section")),
        (Field::FeatureStation, Value::Ref(Some(id("b")))),
        (Field::FeaturePath, Value::Path(Some(path))),
    ];
    make(d, name, Kind::Feature, fields);
}

fn reach(points: &[[f32; 2]]) -> [f32; 4] {
    let by = |i: usize, f: fn(f32, f32) -> f32, z| points.iter().map(|p| p[i]).fold(z, f).round();
    [
        by(0, f32::min, 1e9),
        by(1, f32::min, 1e9),
        by(0, f32::max, -1e9),
        by(1, f32::max, -1e9),
    ]
}

#[test]
fn a_measured_section_faces_along_the_survey() {
    let cave = studio_cave::from_document(&surveyed());
    let s = cave.sections.iter().find(|s| s.station == "A2").unwrap();
    assert_eq!(reach(&s.measured), [-10.0, -4.0, 20.0, 8.0]);
    assert!(s.right[0] > 0.999, "looking north, right is east: {:?}", s.right);
    assert!(s.up[2] > 0.999);
    assert!(s.wall.is_empty() && s.lines.is_empty());
    assert_eq!(s.at[1].round(), 100.0);
}

#[test]
fn a_drawn_wall_and_what_is_drawn_with_it_come_through() {
    let mut d = surveyed();
    draw(
        &mut d,
        "w",
        "wall",
        true,
        &[(-12.0, 0.0), (0.0, 9.0), (22.0, 0.0), (0.0, -5.0)],
    );
    draw(&mut d, "l", "ledge", false, &[(-5.0, 1.0), (0.0, 2.0), (6.0, 1.0)]);
    draw(&mut d, "p", "sym-pit", false, &[(3.0, -4.0), (3.0, -2.0)]);
    let cave = studio_cave::from_document(&d);
    let s = cave.sections.iter().find(|s| s.station == "A2").unwrap();
    let r = reach(&s.wall);
    assert!(s.wall.len() > 30 && r[0] <= -12.0 && r[2] >= 22.0, "{r:?}");
    let kinds: Vec<_> = s.lines.iter().map(|l| (l.kind.as_str(), l.points.len())).collect();
    assert!(kinds.contains(&("sym-pit", 2)), "{kinds:?}");
    assert!(kinds.iter().any(|(k, n)| *k == "ledge" && *n > 3), "{kinds:?}");
    assert_eq!(s.lines.len(), 2, "the wall is not drawn twice");
}

#[test]
fn a_station_with_no_walls_has_no_section() {
    let cave = studio_cave::from_document(&surveyed());
    assert!(cave.sections.iter().all(|s| s.station != "A1"));
}
