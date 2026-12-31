use cave_doc::{Action, ActorId, AnchorPoint, AnchoredPath, Document, Field, Kind, Value};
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

/// One leg 100 ft east from A1 to A2, with something of every sort written on it.
fn written() -> Document {
    let mut d = Document::new(ActorId(1));
    make(
        &mut d,
        "trip",
        Kind::Trip,
        vec![
            (Field::TripName, text("ENTRANCE")),
            (Field::TripDate, text("2026-06-15")),
            (Field::TripTeam, text("Dana Lee, Sam Roe")),
            (Field::TripStartNote, text("GATE LOCKED")),
            (Field::TripOrder, Value::Number(Some(0.0))),
        ],
    );
    make(&mut d, "a", Kind::Station, vec![(Field::StationLabel, text("A1"))]);
    make(
        &mut d,
        "b",
        Kind::Station,
        vec![
            (Field::StationLabel, text("A2")),
            (Field::StationTeamNote, text("bring rope")),
            (Field::StationStatus, text("open")),
        ],
    );
    make(
        &mut d,
        "shot",
        Kind::Shot,
        vec![
            (Field::ShotTrip, Value::Ref(Some(id("trip")))),
            (Field::ShotFrom, Value::Ref(Some(id("a")))),
            (Field::ShotTo, Value::Ref(Some(id("b")))),
            (Field::ShotDistance, Value::Number(Some(30.48))),
            (Field::ShotAzimuth, Value::Number(Some(90.0))),
            (Field::ShotInclination, Value::Number(Some(0.0))),
            (Field::ShotNote, text("LEAD, blows air")),
        ],
    );
    let line = |kind: &str, words: &str, points: &[(f64, f64)]| {
        let path = AnchoredPath {
            frames: vec![(id("a"), id("b"))],
            points: points.iter().map(|&(u, v)| AnchorPoint { frame: 0, u, v }).collect(),
            widths: None,
            closed: false,
        };
        vec![
            (Field::FeatureType, text(kind)),
            (Field::FeatureView, text("map")),
            (Field::FeatureText, text(words)),
            (Field::FeatureAnchored, Value::Anchored(Some(path))),
        ]
    };
    make(
        &mut d,
        "t",
        Kind::Feature,
        line("text", "Big Room", &[(0.5, 0.0), (0.5, 3.048)]),
    );
    make(
        &mut d,
        "l",
        Kind::Feature,
        line("callout", "Old ladder", &[(0.1, 0.0), (0.5, 6.0), (0.9, 0.0)]),
    );
    make(
        &mut d,
        "n",
        Kind::Feature,
        line("name", "Mud Alley", &[(0.0, 1.0), (1.0, 1.0)]),
    );
    make(&mut d, "w", Kind::Feature, line("wall", "", &[(0.0, 2.0), (1.0, 2.0)]));
    make(
        &mut d,
        "x",
        Kind::Feature,
        line("made-up-later", "New thing", &[(0.2, 0.0), (0.3, 0.0)]),
    );
    make(
        &mut d,
        "v",
        Kind::VoiceNote,
        vec![
            (Field::NoteStation, Value::Ref(Some(id("b")))),
            (Field::NoteText, text("Loose block on the left")),
        ],
    );
    make(
        &mut d,
        "s",
        Kind::Scan,
        vec![
            (Field::ScanPath, text("page 1.jpg")),
            (Field::ScanNote, text("north is wrong here")),
        ],
    );
    d
}

#[test]
fn words_drawn_on_the_map_are_read_where_they_lie() {
    let c = studio_cave::from_document(&written());
    let of = |t: &str| c.words.iter().find(|w| w.text == t).unwrap();
    assert_eq!(
        c.words.len(),
        4,
        "a wall with nothing written is not words: {:?}",
        c.words
    );
    let near = |p: [f32; 3], q: [f32; 3]| p.iter().zip(q).all(|(a, b)| (a - b).abs() < 0.01);
    let t = of("Big Room");
    assert!(
        near(t.points[0], [50.0, 0.0, 0.0]) && near(t.points[1], [50.0, 10.0, 0.0]),
        "{t:?}"
    );
    let l = of("Old ladder");
    assert_eq!(
        (l.kind.as_str(), l.view.as_str(), l.points.len()),
        ("callout", "map", 3)
    );
    assert!(
        near(l.points[0], [10.0, 0.0, 0.0]) && near(l.points[2], [90.0, 0.0, 0.0]),
        "{l:?}"
    );
    assert_eq!(of("Mud Alley").kind, "name");
    assert_eq!(of("New thing").kind, "made-up-later");
}

#[test]
fn notes_keep_their_station_and_sort() {
    let c = studio_cave::from_document(&written());
    let mut got: Vec<_> = c
        .notes
        .iter()
        .map(|n| (n.kind, n.station.as_str(), n.text.as_str(), n.at.map(|p| p[0].round())))
        .collect();
    got.sort_by_key(|n| (n.0, n.1));
    assert_eq!(
        got,
        [
            ("scan", "", "north is wrong here", None),
            ("survey", "A1", "GATE LOCKED", Some(0.0)),
            ("survey", "A2", "LEAD, blows air", Some(100.0)),
            ("team", "A2", "bring rope", Some(100.0)),
            ("voice", "A2", "Loose block on the left", Some(100.0)),
        ]
    );
    assert_eq!(c.notes.iter().find(|n| n.kind == "team").unwrap().status, "open");
}

#[test]
fn everyone_on_a_trip_is_counted_once() {
    let mut d = written();
    make(&mut d, "dana", Kind::Caver, vec![(Field::CaverName, text("Dana Lee"))]);
    make(
        &mut d,
        "two",
        Kind::Trip,
        vec![
            (Field::TripName, text("BACK AGAIN")),
            (Field::TripDate, text("2026-08-02")),
            (Field::TripTeam, text("dana  lee")),
            (Field::TripOrder, Value::Number(Some(1.0))),
        ],
    );
    make(
        &mut d,
        "member",
        Kind::TripMember,
        vec![
            (Field::MemberTrip, Value::Ref(Some(id("two")))),
            (Field::MemberCaver, Value::Ref(Some(id("dana")))),
            (Field::MemberRole, text("book")),
        ],
    );
    let c = studio_cave::from_document(&d);
    assert_eq!(c.trips.len(), 2);
    assert_eq!(c.trips[0].team.len(), 2);
    let who: Vec<_> = c.people.iter().map(|p| (p.name.as_str(), p.trips)).collect();
    assert_eq!(who, [("Dana Lee", 2), ("Sam Roe", 1)]);
    let dana = &c.people[0];
    assert_eq!((dana.first.as_str(), dana.last.as_str()), ("2026-06-15", "2026-08-02"));
    assert_eq!(dana.roles, ["book"]);
}

#[test]
fn lines_drawn_on_the_map_are_read_where_they_lie() {
    let c = studio_cave::from_document(&written());
    let kinds: Vec<&str> = c.lines.iter().map(|l| l.kind.as_str()).collect();
    assert_eq!(
        kinds,
        ["made-up-later", "wall"],
        "words are not lines, and new types come through"
    );
    let wall = &c.lines[1];
    assert_eq!((wall.view, wall.closed), ("map", false));
    assert!(wall.points.iter().all(|p| (p[1].abs() - 6.56).abs() < 0.01), "{wall:?}");
}
