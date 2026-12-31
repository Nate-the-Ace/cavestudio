//! Reads a `.cavecad` file. Works from bytes, so nothing here can write back to the survey.

mod editors;
mod inflate;
mod package;
mod rescue;
mod scans;
mod sections;
mod words;

use cave_survey::StationLrud;
use std::collections::HashMap;

pub use editors::editors;
pub use package::page;
pub use rescue::Damage;
pub use rescue::{Rows, in_step, rows};
pub use scans::Scan;
pub use sections::{Line, Section};
pub use words::{Drawn, Member, Note, Person, Trip, Words};

const FT: f64 = 1.0 / 0.3048;
/// Half-width in feet where nobody measured one.
const UNMEASURED: f32 = 3.0;

/// One passage leg in feet: x east, y north, z up. `ra`/`rb` are half-widths.
#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq, bytemuck::Pod, bytemuck::Zeroable)]
pub struct Leg {
    pub a: [f32; 3],
    pub ra: f32,
    pub b: [f32; 3],
    pub rb: f32,
}

/// A survey station: its name and where it is, in the same feet as [`Leg`].
#[derive(Clone, PartialEq, Debug)]
pub struct Station {
    pub name: String,
    pub at: [f32; 3],
}

/// Positions are measured from the first station surveyed, so a cave tied to a map grid keeps its fine detail.
#[derive(Clone, Debug)]
pub struct Cave {
    pub legs: Vec<Leg>,
    pub stations: Vec<Station>,
    pub photos: Vec<Photo>,
    /// Where magnetic north lay, if the survey says.
    pub declination: Option<Declination>,
    pub words: Vec<Words>,
    pub lines: Vec<Drawn>,
    pub sections: Vec<Section>,
    /// The notebook pages placed in it.
    pub scans: Vec<Scan>,
    pub notes: Vec<Note>,
    /// In survey order.
    pub trips: Vec<Trip>,
    pub people: Vec<Person>,
    /// Set when the file was damaged and this is what could be read of it.
    pub damage: Option<Damage>,
}

/// The survey inside a `.cavecad` file, and what damage took from it.
pub fn document(bytes: &[u8]) -> Result<(cave_doc::Document, Option<Damage>), String> {
    let bytes = &*package::cave(bytes);
    let why = match whole(bytes) {
        Ok(doc) => return Ok((doc, None)),
        // a file from a newer CaveCAD is not damaged
        Err(e @ cave_oplog::OplogError::NewerFormat { .. }) => return Err(format!("{e}")),
        Err(e) => e,
    };
    if let Some(doc) = in_step(bytes).and_then(|b| whole(&b).ok()) {
        return Ok((doc, None));
    }
    rescue::rescue(bytes)
        .map(|(doc, d)| (doc, Some(d)))
        .ok_or_else(|| why.to_string())
}

/// Every change of a file that is as it was written.
fn whole(bytes: &[u8]) -> Result<cave_doc::Document, cave_oplog::OplogError> {
    use cave_oplog::OplogError::Decode;
    let file = cave_sqlite::CaveFile::from_bytes(bytes)?;
    let (doc, report) = pollster::block_on(cave_oplog::load_report(&file, cave_doc::ActorId(1)))?;
    let checked = pollster::block_on(cave_oplog::verify(&file))?;
    if !checked.bad_rows.is_empty() || !checked.bad_checkpoints.is_empty() || !report.rejected.is_empty() {
        return Err(Decode("the file is damaged".into()));
    }
    Ok(doc)
}

pub fn read(bytes: &[u8]) -> Result<Cave, String> {
    let (doc, damage) = document(bytes)?;
    Ok(Cave {
        damage,
        ..from_document(&doc)
    })
}

/// The same cave, however its survey reached this computer.
pub fn from_document(doc: &cave_doc::Document) -> Cave {
    let ex = cave_survey::extract(doc);
    let solved = cave_survey::resolve(&ex.legs, &ex.fixed);
    let mut placed: Vec<_> = solved.stations.iter().map(|(id, s)| (*id, s)).collect();
    placed.sort_by_key(|(_, s)| s.seq);
    let start = placed.first().map(|(_, s)| s.pos);
    let at: HashMap<_, [f32; 3]> = placed
        .iter()
        .zip(start.into_iter().cycle())
        .map(|((id, s), o)| {
            let feet = [s.pos.x - o.x, s.pos.y - o.y, s.pos.z - o.z].map(|metres| (metres * FT) as f32);
            (*id, feet)
        })
        .collect();
    let half = |l: Option<&StationLrud>| match l.map(|l| (l.left, l.right)) {
        Some((Some(l), Some(r))) => ((l + r) / 2.0 * FT) as f32,
        Some((Some(v), None) | (None, Some(v))) => (v * FT) as f32,
        _ => UNMEASURED,
    };
    let legs = ex
        .legs
        .iter()
        .filter(|leg| {
            !doc.entity(leg.shot)
                .is_some_and(|e| e.flag(cave_doc::Field::ShotExcludeFromPlot))
        })
        .filter_map(|leg| {
            Some(Leg {
                a: *at.get(&leg.from)?,
                ra: half(ex.lruds.get(&leg.from)),
                b: *at.get(&leg.to)?,
                rb: half(ex.lruds.get(&leg.to)),
            })
        })
        .collect();
    let stations = placed
        .iter()
        .map(|(id, _)| Station {
            name: doc
                .entity(*id)
                .map(|e| e.text(cave_doc::Field::StationLabel))
                .unwrap_or_default(),
            at: at[id],
        })
        .collect();
    let by_id = at.iter().map(|(id, p)| (id.to_string(), *p)).collect();
    let photos = photos(doc, &by_id);
    let written = words::Placed {
        doc,
        at: &at,
        start: start.map_or([0.0; 3], |p| [p.x, p.y, p.z]),
    };
    let order: Vec<_> = placed.iter().map(|(id, _)| *id).collect();
    let trips = written.trips();
    Cave {
        legs,
        stations,
        declination: declination(doc),
        words: written.words(),
        lines: written.drawn(),
        sections: written.sections(&ex, &solved, &order),
        scans: written.scans(&solved),
        notes: written.notes(),
        people: written.people(&trips, &photos),
        trips,
        photos,
        damage: None,
    }
}

/// How far magnetic north lay from true north on a survey trip.
#[derive(Clone, PartialEq, Debug, serde::Serialize)]
pub struct Declination {
    /// East of true north; west is negative.
    pub degrees: f64,
    /// The trip's date, `YYYY-MM-DD`, or empty.
    pub date: String,
}

/// The newest trip that has one, as on CaveCAD's own sheets.
fn declination(doc: &cave_doc::Document) -> Option<Declination> {
    let trips = cave_notebook::trips(doc);
    let of = |id| doc.entity(id)?.number(cave_doc::Field::TripDeclination);
    trips.iter().rev().find_map(|t| {
        Some(Declination {
            degrees: of(t.id)?,
            date: t.date.clone(),
        })
    })
}

/// A still picture taken at a station.
#[derive(Clone, PartialEq, Debug, serde::Serialize)]
pub struct Photo {
    pub id: String,
    /// Where its picture is in the cave's own folder.
    #[serde(skip)]
    pub path: String,
    /// The picture's SHA-256: what it is fetched and kept by.
    pub sha: String,
    /// Empty for a photo not tied to a station yet.
    pub station: String,
    pub caption: String,
    /// Who took it, or empty.
    pub by: String,
    /// Degrees from north the camera faced, if the phone recorded it.
    pub heading: Option<f64>,
    /// Where its station is, in the same feet as [`Leg`]. None until it has a station the survey reaches.
    pub at: Option<[f32; 3]>,
}

/// The cave's photos in survey order. Video clips are left out.
fn photos(doc: &cave_doc::Document, placed: &HashMap<String, [f32; 3]>) -> Vec<Photo> {
    let list = cave_photo::Resolver::new(doc).list();
    let still = |p: &cave_photo::PhotoInfo| {
        let ext = p.path.rsplit('.').next().unwrap_or_default().to_ascii_lowercase();
        p.seconds.is_none() && cave_photo::EXTENSIONS.contains(&ext.as_str())
    };
    list.into_iter()
        .filter(still)
        .map(|p| Photo {
            id: p.id,
            path: p.path,
            sha: p.sha,
            station: p.station_label,
            at: p.station.and_then(|s| placed.get(&s).copied()),
            caption: p.caption,
            by: p.by_name,
            heading: p.shown_heading,
        })
        .collect()
}
