//! Everything written in a cave: the words drawn on its map, the notes kept with it, its trips and the people on them.

use crate::FT;
use cave_doc::{Document, Entity, Field, Kind, Value};
use cave_id::Id;
use std::collections::{BTreeMap, HashMap};

/// Words drawn in CaveCAD: text, a leader, a passage name, a symbol's label, or any other line that carries words.
#[derive(Clone, PartialEq, Debug, serde::Serialize)]
pub struct Words {
    pub id: String,
    /// CaveCAD's own name for what they are on: `text`, `callout`, `name`, `sym-…`, or a line type. New types come through.
    pub kind: String,
    /// Where they were drawn: `map`, `profile` or `section`.
    pub view: String,
    pub text: String,
    /// What was noted about the drawn thing, which the map does not show.
    pub note: String,
    /// On the map and profiles, east, north, up in the same feet as [`crate::Leg`]; on a section, feet across and up from
    /// its station. A leader's are its first tip, the note, then its other tips; text's are its start and its height away;
    /// a symbol's are its middle, its edge and where its label was put.
    pub points: Vec<[f32; 3]>,
    /// The profile run, or the section's station.
    pub on: String,
    /// CaveCAD's own settings for the words, as stored.
    pub style: String,
    pub look: String,
}

/// A line, an area or a symbol drawn in CaveCAD on the map or a profile.
#[derive(Clone, PartialEq, Debug, serde::Serialize)]
pub struct Drawn {
    pub id: String,
    /// CaveCAD's own name for its type: `wall`, `ledge`, `fill-sand`, `sym-…`. New types come through.
    pub kind: String,
    /// Where it was drawn: `map` or `profile`.
    pub view: &'static str,
    /// East, north, up in the same feet as [`crate::Leg`]. A symbol's are its middle and its edge.
    pub points: Vec<[f32; 3]>,
    pub closed: bool,
    /// One `0` or `1` for each point: whether the stretch after it is straight. Empty when all of it is curved.
    pub straight: String,
}

/// A note kept with the cave but not drawn on its map.
#[derive(Clone, PartialEq, Debug, serde::Serialize)]
pub struct Note {
    /// The same each time the cave is read.
    pub id: String,
    /// `survey`, `team`, `voice` or `scan`.
    pub kind: &'static str,
    pub title: String,
    pub text: String,
    /// Empty for one not tied to a station.
    pub station: String,
    pub at: Option<[f32; 3]>,
    /// Which of [`crate::Cave::trips`], if known.
    pub trip: Option<usize>,
    /// Who recorded it, or has the lead.
    pub by: String,
    /// The team's mark on the station: `open`, `pushed`, …
    pub status: String,
}

#[derive(Clone, PartialEq, Debug, serde::Serialize)]
pub struct Trip {
    pub name: String,
    /// `YYYY-MM-DD`, or empty.
    pub date: String,
    pub team: Vec<Member>,
    pub instruments: String,
}

#[derive(Clone, PartialEq, Debug, serde::Serialize)]
pub struct Member {
    pub name: String,
    /// What they did on the trip, or empty.
    pub role: String,
}

/// Someone who worked on the cave.
#[derive(Clone, PartialEq, Debug, serde::Serialize)]
pub struct Person {
    pub name: String,
    pub trips: usize,
    pub roles: Vec<String>,
    /// Dates of their first and last dated trips, or empty.
    pub first: String,
    pub last: String,
    /// How many of the cave's photos they took.
    pub photos: usize,
}

pub(crate) struct Placed<'a> {
    pub doc: &'a Document,
    pub at: &'a HashMap<Id, [f32; 3]>,
    /// The first station, in metres.
    pub start: [f64; 3],
}

impl Placed<'_> {
    fn feet(&self, p: [f64; 3]) -> [f32; 3] {
        std::array::from_fn(|i| ((p[i] - self.start[i]) * FT) as f32)
    }

    /// Everything drawn that is not words. Symbols with a label come with the words, so they are not in here.
    pub fn drawn(&self) -> Vec<Drawn> {
        let map = cave_scene::map_lines_3d(self.doc, false);
        let profiles = cave_scene::profile_sketches_3d(self.doc, false);
        let on = |view, lines: Vec<cave_scene::Sketch3d>| {
            lines
                .into_iter()
                .filter(|l| {
                    l.points.len() > 1
                        && !matches!(l.kind.as_str(), "text" | "callout" | "name")
                        && !(l.kind.starts_with("sym-") && !l.text.trim().is_empty())
                })
                .map(|l| Drawn {
                    points: l.points.iter().map(|p| self.feet(*p)).collect(),
                    closed: l.closed || l.kind.starts_with("fill-"),
                    straight: l.straight,
                    id: l.id,
                    kind: l.kind,
                    view,
                })
                .collect::<Vec<_>>()
        };
        let mut out = on("map", map);
        out.extend(on("profile", profiles));
        out.sort_by(|a, b| a.id.cmp(&b.id));
        out
    }

    pub fn words(&self) -> Vec<Words> {
        let map = cave_scene::map_lines_3d(self.doc, false);
        let tips: HashMap<&str, &[[f64; 3]]> = map.iter().map(|l| (l.id.as_str(), l.points.as_slice())).collect();
        let on_map = map.iter().map(|l| {
            let points = if l.kind == "callout" {
                fastened(&l.points, &l.style, &tips)
            } else {
                l.points.clone()
            };
            ("map", l, points)
        });
        let profiles = cave_scene::profile_sketches_3d(self.doc, false);
        let on_profiles = profiles.iter().map(|l| ("profile", l, l.points.clone()));
        let mut out: Vec<Words> = on_map
            .chain(on_profiles)
            .map(|(view, l, points)| Words {
                id: l.id.clone(),
                kind: l.kind.clone(),
                view: view.into(),
                text: l.text.clone(),
                note: String::new(),
                points: points.into_iter().map(|p| self.feet(p)).collect(),
                on: l.run.clone(),
                style: l.style.clone(),
                look: l.look.clone(),
            })
            .collect();
        for (station, sketches) in cave_scene::sketches_by_station(self.doc, &Default::default()) {
            let on = self.label(station);
            out.extend(sketches.into_iter().map(|s| {
                Words {
                    id: s.id,
                    kind: s.kind,
                    view: "section".into(),
                    text: s.text,
                    note: String::new(),
                    points: s
                        .points
                        .iter()
                        .map(|p| [(p[0] * FT) as f32, (p[1] * FT) as f32, 0.0])
                        .collect(),
                    on: on.clone(),
                    style: s.style,
                    look: s.look,
                }
            }));
        }
        let notes: HashMap<String, String> = self
            .each(Kind::Feature)
            .map(|(id, e)| (id.to_string(), e.text(Field::FeatureNote)))
            .collect();
        for w in &mut out {
            w.note = notes.get(&w.id).cloned().unwrap_or_default();
        }
        out.extend(self.each(Kind::Text).filter_map(|(id, e)| {
            let Value::Point(Some(p)) = e.get(Field::TextAt) else {
                return None;
            };
            let up = e.number(Field::TextHeight).unwrap_or(0.0);
            let ground = self.start[2];
            Some(Words {
                id: id.to_string(),
                kind: "text".into(),
                view: "map".into(),
                text: e.text(Field::TextBody),
                note: String::new(),
                points: vec![self.feet([p.x, p.y, ground]), self.feet([p.x, p.y + up, ground])],
                on: String::new(),
                style: String::new(),
                look: String::new(),
            })
        }));
        out.retain(|w| !(w.text.trim().is_empty() && w.note.trim().is_empty()));
        out.sort_by(|a, b| a.id.cmp(&b.id));
        out
    }

    pub fn notes(&self) -> Vec<Note> {
        let trips: HashMap<String, usize> = cave_notebook::trips(self.doc)
            .iter()
            .enumerate()
            .map(|(i, t)| (t.id.to_string(), i))
            .collect();
        let by_id: HashMap<String, [f32; 3]> = self.at.iter().map(|(id, p)| (id.to_string(), *p)).collect();
        let mut out = Vec::new();
        for r in cave_scene::station_rows(self.doc, false, "") {
            let at = by_id.get(&r.id).copied();
            let note = |id, kind, text: &str, trip| Note {
                id,
                kind,
                title: String::new(),
                text: text.trim().into(),
                station: r.station.clone(),
                at,
                trip,
                by: String::new(),
                status: String::new(),
            };
            for (i, n) in r.notes.iter().enumerate() {
                out.push(note(format!("{}-{i}", r.id), "survey", &n.text, Some(n.trip)));
            }
            if !(r.team.trim().is_empty() && r.status.is_empty() && r.who.is_empty()) {
                out.push(Note {
                    by: r.who.clone(),
                    status: r.status.clone(),
                    ..note(format!("{}-team", r.id), "team", &r.team, None)
                });
            }
        }
        for n in cave_voice::Resolver::new(self.doc).list() {
            out.push(Note {
                id: n.id,
                kind: "voice",
                title: n.title,
                text: n.text,
                at: n.station.and_then(|s| by_id.get(&s).copied()),
                station: n.station_label,
                trip: n.trip.and_then(|t| trips.get(&t).copied()),
                by: n.by_name,
                status: String::new(),
            });
        }
        out.extend(self.each(Kind::Scan).map(|(id, e)| Note {
            id: id.to_string(),
            kind: "scan",
            title: e.text(Field::ScanPath),
            text: e.text(Field::ScanNote),
            station: String::new(),
            at: None,
            trip: None,
            by: String::new(),
            status: String::new(),
        }));
        out.retain(|n| n.kind == "team" || !n.text.trim().is_empty() || (n.kind == "voice" && !n.title.is_empty()));
        out
    }

    /// Trips in survey order, each with its team: people added one by one and names only typed in the team line.
    pub fn trips(&self) -> Vec<Trip> {
        let trip = |t: cave_notebook::TripChoice| Trip {
            instruments: self
                .doc
                .entity(t.id)
                .map(|e| e.text(Field::TripInstruments))
                .unwrap_or_default(),
            team: cave_team::team(self.doc, t.id)
                .into_iter()
                .map(|m| Member {
                    name: m.name,
                    role: m.role,
                })
                .collect(),
            name: t.name,
            date: t.date,
        };
        cave_notebook::trips(self.doc).into_iter().map(trip).collect()
    }

    /// Everyone on a trip, in the cave's list of cavers, or behind a photo; most trips first.
    pub fn people(&self, trips: &[Trip], photos: &[crate::Photo]) -> Vec<Person> {
        let mut by: BTreeMap<String, Person> = BTreeMap::new();
        fn find<'a>(by: &'a mut BTreeMap<String, Person>, name: &str) -> &'a mut Person {
            by.entry(cave_team::name_key(name)).or_insert_with(|| Person {
                name: name.trim().into(),
                trips: 0,
                roles: vec![],
                first: String::new(),
                last: String::new(),
                photos: 0,
            })
        }
        for c in cave_team::contributors(self.doc, &[]) {
            find(&mut by, &c.name);
        }
        for t in trips {
            for m in &t.team {
                let p = find(&mut by, &m.name);
                p.trips += 1;
                if !m.role.is_empty() && !p.roles.contains(&m.role) {
                    p.roles.push(m.role.clone());
                }
                if !t.date.is_empty() {
                    if p.first.is_empty() || t.date < p.first {
                        p.first = t.date.clone();
                    }
                    if t.date > p.last {
                        p.last = t.date.clone();
                    }
                }
            }
        }
        for photo in photos.iter().filter(|p| !p.by.is_empty()) {
            find(&mut by, &photo.by).photos += 1;
        }
        by.remove("");
        let mut out: Vec<Person> = by.into_values().collect();
        out.sort_by_key(|p| std::cmp::Reverse(p.trips)); // by name within a count
        out
    }

    fn each(&self, kind: Kind) -> impl Iterator<Item = (Id, &Entity)> {
        self.doc
            .ids_of(kind)
            .into_iter()
            .filter_map(|id| Some((id, self.doc.entity(id)?)))
    }

    pub fn label(&self, station: Id) -> String {
        self.doc
            .entity(station)
            .map(|e| e.text(Field::StationLabel))
            .unwrap_or_default()
    }
}

/// A leader's points with every tip that is fastened to another drawn thing moved to where that thing is now. The style's
/// tenth part says which: `tip=thing#vertex`, separated by commas. The note, point 1, is never fastened.
fn fastened(points: &[[f64; 3]], style: &str, lines: &HashMap<&str, &[[f64; 3]]>) -> Vec<[f64; 3]> {
    let mut out = points.to_vec();
    for pair in style.split(';').nth(9).unwrap_or_default().split(',') {
        let to = pair.split_once('=').and_then(|(tip, to)| {
            let (id, vertex) = to.split_once('#')?;
            let at = *lines.get(id)?.get(vertex.parse::<usize>().ok()?)?;
            Some((tip.parse::<usize>().ok()?, at))
        });
        if let Some((tip, at)) = to
            && tip != 1
            && tip < out.len()
        {
            out[tip] = at;
        }
    }
    out
}

#[test]
fn a_fastened_tip_follows_what_it_points_at() {
    let wall = [[5.0, 5.0, 0.0], [6.0, 7.0, 1.0]];
    let lines = HashMap::from([("w", wall.as_slice())]);
    let tip = [[0.0; 3], [9.0; 3], [2.0; 3]];
    let style = ";;;arrow;;;1;;;0=w#1,1=w#0,2=gone#0";
    assert_eq!(fastened(&tip, style, &lines), [wall[1], [9.0; 3], [2.0; 3]]);
    assert_eq!(fastened(&tip, "", &lines), tip);
}
