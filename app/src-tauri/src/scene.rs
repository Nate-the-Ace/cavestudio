//! A cave as the page draws it. A project carries one, so it opens the same on any computer.

use serde::{Deserialize, Serialize};
use studio_cave::{Cave, Declination, Drawn, Note, Person, Photo, Scan, Section, Trip, Words};

/// Where a cave came from: a file, or the CaveCAD server. Neither for the sample.
#[derive(Clone, Default, Serialize, Deserialize)]
pub struct Source {
    /// A bookmark to the `.cavecad` file, for reading only.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub file: Option<String>,
    /// Where it is in the caves folder.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub folder: Option<String>,
    /// The cave's id on the server.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub server: Option<String>,
    #[serde(default)]
    pub name: String,
}

#[derive(Clone, Serialize)]
pub struct Scene {
    name: String,
    source: Source,
    /// East, north, up and half-width at both ends, in feet.
    legs: Vec<[f32; 8]>,
    stations: Vec<(String, f32, f32, f32)>,
    photos: Vec<Photo>,
    declination: Option<Declination>,
    words: Vec<Words>,
    lines: Vec<Drawn>,
    sections: Vec<Section>,
    scans: Vec<Scan>,
    notes: Vec<Note>,
    trips: Vec<Trip>,
    people: Vec<Person>,
    /// The file was damaged and this is what could be read of it.
    damage: Option<studio_cave::Damage>,
}

impl Scene {
    pub fn new(cave: Cave, name: &str, source: Source) -> Self {
        Self {
            name: spaced(name),
            source,
            legs: cave.legs.iter().map(|l| bytemuck::cast(*l)).collect(),
            stations: cave
                .stations
                .into_iter()
                .map(|s| (s.name, s.at[0], s.at[1], s.at[2]))
                .collect(),
            photos: cave.photos,
            declination: cave.declination,
            words: cave.words,
            lines: cave.lines,
            sections: cave.sections,
            scans: cave.scans,
            notes: cave.notes,
            trips: cave.trips,
            people: cave.people,
            damage: cave.damage,
        }
    }

    pub fn read(bytes: &[u8], name: &str, source: Source) -> Result<Self, String> {
        let mut cave = studio_cave::read(bytes)?;
        cave.photos.clear(); // one opened by itself brings no pictures; see `shelf::read_cave`
        Ok(Self::new(cave, name, source))
    }
}

/// "StairstepCave" as people write it.
fn spaced(name: &str) -> String {
    let mut out = String::new();
    for c in name.chars() {
        if c.is_uppercase() && out.ends_with(char::is_lowercase) {
            out.push(' ');
        }
        out.push(c);
    }
    out
}

#[test]
fn file_names_become_cave_names() {
    assert_eq!(spaced("StairstepCave"), "Stairstep Cave");
    assert_eq!(spaced("Big Room II"), "Big Room II");
}
