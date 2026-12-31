//! The cross sections a cave holds at its stations: the measured wall and what was drawn over it.

use crate::FT;
use crate::words::Placed;
use cave_id::Id;
use cave_mesh::{ColorMode, LegRings, LoftMode, MeshInput, build_with_rings, cut_outline, frame_at};
use cave_survey::Vec3;
use std::collections::{BTreeMap, HashMap};

/// Samples between two drawn points of a curve.
const PER: usize = 6;

/// The section at one station. Shapes are in feet across and up from the station.
#[derive(Clone, PartialEq, Debug, serde::Serialize)]
pub struct Section {
    /// The station's own id; names can repeat.
    pub id: String,
    pub station: String,
    /// The station, in the same feet as [`crate::Leg`].
    pub at: [f32; 3],
    /// Which way "across" and "up" run: east, north, up.
    pub right: [f32; 3],
    pub up: [f32; 3],
    /// The closed wall someone drew, or empty.
    pub wall: Vec<[f32; 2]>,
    /// The measured wall, or empty where too little was measured.
    pub measured: Vec<[f32; 2]>,
    /// Everything else drawn on it.
    pub lines: Vec<Line>,
}

#[derive(Clone, PartialEq, Debug, serde::Serialize)]
pub struct Line {
    /// CaveCAD's own name for it: a line type, `fill-…`, or `sym-…`, whose points are its middle and its edge.
    pub kind: String,
    pub points: Vec<[f32; 2]>,
    pub closed: bool,
}

fn feet(p: &[f64; 2]) -> [f32; 2] {
    p.map(|v| (v * FT) as f32)
}

fn way(v: Vec3) -> [f32; 3] {
    [v.x as f32, v.y as f32, v.z as f32]
}

impl Placed<'_> {
    /// Every station with a measured or drawn section, in survey order.
    pub fn sections(&self, ex: &cave_survey::Extracted, solved: &cave_survey::Resolved, order: &[Id]) -> Vec<Section> {
        let stations: BTreeMap<Id, Vec3> = solved.stations.iter().map(|(id, s)| (*id, s.pos)).collect();
        let mut rings: Vec<LegRings> = Vec::new();
        let input = MeshInput {
            stations: &stations,
            legs: &solved.legs,
            splays: &ex.splays,
            first_arrival_lruds: &ex.first_arrival_lruds,
            start_lruds: &ex.start_lruds,
            station_trip: &ex.station_trip,
            color: ColorMode::Trip,
            loft: LoftMode::Full,
            fill_gaps: false,
            section_walls: &HashMap::new(),
        };
        build_with_rings(&input, &mut |r| rings.push(r.clone()));
        // as CaveCAD chooses: the first leg arriving at a station, else the first leaving it
        let mut leg: HashMap<Id, (&LegRings, bool)> = HashMap::new();
        for r in &rings {
            leg.entry(r.to).or_insert((r, true));
        }
        for r in &rings {
            leg.entry(r.from).or_insert((r, false));
        }
        let filter = Default::default();
        let (mut walls, _) = cave_scene::section_walls(self.doc, false, &filter);
        let mut drawn = cave_scene::sketches_by_station(self.doc, &filter);
        let one = |id: &Id| {
            let (r, end) = *leg.get(id)?;
            let (centre, dir) = if end { (r.b, r.dir_b) } else { (r.a, r.dir_a) };
            let mut frame = frame_at(dir)?;
            let wall = walls.remove(id);
            if let Some(w) = &wall {
                (frame.right, frame.up) = (w.across, w.up);
            }
            let dot = |a: Vec3, b: Vec3| a.x * b.x + a.y * b.y + a.z * b.z;
            let measured: Vec<_> = cut_outline(r, if end { 1.0 } else { 0.0 })
                .unwrap_or_default()
                .into_iter()
                .map(|(_, p)| {
                    let v = Vec3::new(p.x - centre.x, p.y - centre.y, p.z - centre.z);
                    feet(&[dot(v, frame.right), dot(v, frame.up)])
                })
                .collect();
            let wall: Vec<_> = wall.map(|w| thinned(&w.points)).unwrap_or_default();
            let lines: Vec<_> = drawn
                .remove(id)
                .unwrap_or_default()
                .into_iter()
                .filter(|s| !(s.kind == "text" || s.kind == "callout"))
                .filter(|s| !(s.kind == "wall" && s.closed && !wall.is_empty()))
                .map(|s| {
                    let points = if s.kind.starts_with("sym-") {
                        s.points
                    } else {
                        let flags = cave_geom::spline::straight_flags(&s.straight, s.points.len());
                        cave_geom::spline::smooth_mixed(&s.points, s.closed, PER, &flags)
                    };
                    Line {
                        kind: s.kind,
                        points: points.iter().map(feet).collect(),
                        closed: s.closed,
                    }
                })
                .collect();
            (!(measured.is_empty() && wall.is_empty() && lines.is_empty())).then(|| Section {
                id: id.to_string(),
                station: self.label(*id),
                at: self.at[id],
                right: way(frame.right),
                up: way(frame.up),
                wall,
                measured,
                lines,
            })
        };
        order.iter().filter_map(one).collect()
    }
}

/// CaveCAD samples a wall every few centimetres; a sheet needs about 160 points round it.
fn thinned(points: &[[f64; 2]]) -> Vec<[f32; 2]> {
    points.iter().step_by((points.len() / 160).max(1)).map(feet).collect()
}
