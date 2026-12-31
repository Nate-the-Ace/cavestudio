//! The scanned notebook pages someone matched to the cave: where each lies, its outline and how CaveCAD shows it.

use crate::FT;
use crate::words::Placed;
use cave_doc::Field;
use cave_id::Id;
use cave_scans::{Positions, Tps};
use std::collections::{BTreeSet, HashMap};

/// One sketch on a page, as it is placed in one view.
#[derive(Clone, PartialEq, Debug, serde::Serialize)]
pub struct Scan {
    /// The same for as long as the page keeps its name.
    pub id: String,
    /// What the cave calls the page.
    pub page: String,
    /// `map`, `profile`, or `section`.
    pub view: &'static str,
    /// The section's station.
    pub station: String,
    /// From the page's pixels to feet in that view, as a canvas takes it. Up is up, so `m[3]` is mostly negative.
    pub m: [f64; 6],
    /// Set when the page is bent to fit, in place of `m`. In feet too.
    pub warp: Option<Tps>,
    /// The outline it is trimmed to, in pixels; empty for the whole page.
    pub trim: Vec<[f64; 2]>,
    /// For a profile, whose own lay-out differs: pixels, and the place in the cave.
    pub pins: Vec<([f64; 2], [f32; 3])>,
    pub clean: bool,
    pub strength: f64,
    pub opacity: f64,
}

impl Placed<'_> {
    pub fn scans(&self, solved: &cave_survey::Resolved) -> Vec<Scan> {
        let off = cave_scans::folders_off(self.doc);
        let gone = |p: &str| {
            let in_off = |f: &String| p.strip_prefix(f.as_str()).is_some_and(|r| r.starts_with('/'));
            cave_scans::is_hidden(self.doc, p) || off.iter().any(in_off)
        };
        let mut out = Vec::new();
        let mut add =
            |view: &'static str, key: &str, at: &Positions, from: [f64; 2], places: Option<&HashMap<Id, [f32; 3]>>| {
                for p in cave_scans::placements(self.doc, key, at) {
                    if gone(&p.path) {
                        continue;
                    }
                    let [a, b, c, d, e, f] = p.matrix;
                    let feet = |v: f64| v * FT;
                    let warp = p.warp.clone().map(|mut w| {
                        w.ax[0] -= from[0];
                        w.ay[0] -= from[1];
                        let all = w.wx.iter_mut().chain(&mut w.wy).chain(&mut w.ax).chain(&mut w.ay);
                        all.for_each(|v| *v *= FT);
                        w
                    });
                    let station = key.strip_prefix("section:").and_then(|s| s.parse().ok());
                    out.push(Scan {
                        id: format!("{key}|{}", cave_scans::piece_path(&p.path, p.piece)),
                        page: p.path,
                        view,
                        station: station.map(|id| self.label(id)).unwrap_or_default(),
                        m: [feet(a), feet(d), feet(b), feet(e), feet(c - from[0]), feet(f - from[1])],
                        pins: places
                            .map(|w| pins(&p.matrix, at, w, &p.stations, p.trim.as_ref()))
                            .unwrap_or_default(),
                        warp,
                        trim: p.trim.unwrap_or_default(),
                        clean: p.look.clean,
                        strength: p.look.strength,
                        opacity: p.look.opacity,
                    });
                }
            };
        let map = solved
            .stations
            .iter()
            .map(|(id, s)| (*id, (s.pos.x, s.pos.y)))
            .collect();
        add("map", cave_scans::MAP, &map, [self.start[0], self.start[1]], None);
        let mut views = BTreeSet::new();
        for t in cave_scans::trip_order(self.doc) {
            let kept = self
                .doc
                .entity(t)
                .map(|e| e.map(Field::TripScanAlign))
                .unwrap_or_default();
            views.extend(
                kept.keys()
                    .filter(|k| k.starts_with("section:"))
                    .filter_map(|k| Some(k.split_once('|')?.0.to_string())),
            );
        }
        for v in views {
            if let Ok(id) = v["section:".len()..].parse::<Id>()
                && self.at.contains_key(&id)
            {
                add("section", &v, &Positions::from([(id, (0.0, 0.0))]), [0.0; 2], None);
            }
        }
        for run in cave_scans::profile_runs(self.doc) {
            let axes = cave_scene::profile_axes(self.doc, &run, true).unwrap_or_default();
            let known: Vec<_> = axes
                .iter()
                .filter_map(|a| Some((a.id.parse::<Id>().ok()?, a)))
                .collect();
            let at = known.iter().map(|(id, a)| (*id, (a.s, a.z))).collect();
            let places = known
                .iter()
                .filter_map(|(id, _)| Some((*id, *self.at.get(id)?)))
                .collect();
            add("profile", &format!("profile:{run}"), &at, [0.0; 2], Some(&places));
        }
        out
    }
}

/// The matched stations of a page; with fewer than two of them, every station that lies on it.
fn pins(
    m: &[f64; 6],
    at: &Positions,
    places: &HashMap<Id, [f32; 3]>,
    matched: &[Id],
    trim: Option<&cave_scans::Outline>,
) -> Vec<([f64; 2], [f32; 3])> {
    let det = m[0] * m[4] - m[1] * m[3];
    let one = |id: &Id| {
        let ((x, y), place) = (at.get(id)?, places.get(id)?);
        let (x, y) = (x - m[2], y - m[5]);
        let px = [(m[4] * x - m[1] * y) / det, (m[0] * y - m[3] * x) / det];
        px.iter().all(|v| v.is_finite()).then_some((px, *place))
    };
    let known: BTreeSet<_> = matched.iter().collect();
    let out: Vec<_> = known.into_iter().filter_map(one).collect();
    if out.len() > 1 {
        return out;
    }
    let on = |p: &[f64; 2]| trim.is_none_or(|t| within(t, p));
    let all: BTreeSet<_> = at.keys().collect();
    all.into_iter().filter_map(one).filter(|(p, _)| on(p)).collect()
}

fn within(shape: &[[f64; 2]], p: &[f64; 2]) -> bool {
    let mut last = shape.last();
    shape.iter().fold(false, |inside, a| {
        let b = last.replace(a).unwrap_or(a);
        inside ^ ((a[1] > p[1]) != (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0])
    })
}
