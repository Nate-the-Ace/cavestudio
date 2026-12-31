//! Bends passages gently through their stations. Only the drawing bends: every station stays where it was surveyed.

use studio_cave::Leg;

const PIECES: usize = 8;

fn near(a: [f32; 3], b: [f32; 3]) -> bool {
    a.iter().zip(b).all(|(a, b)| (a - b).abs() < 0.01)
}

fn length(v: [f32; 3]) -> f32 {
    v.iter().map(|v| v * v).sum::<f32>().sqrt()
}

/// Cuts each leg into short pieces along a curve. Junctions and dead ends stay straight, as nothing says which way
/// they should lean.
pub fn bend(legs: &[Leg]) -> Vec<Leg> {
    // the one other end that meets leg `i` at `p`
    let beyond = |i: usize, p: [f32; 3]| {
        let mut found = None;
        for (j, l) in legs.iter().enumerate() {
            let far = if near(l.a, p) {
                l.b
            } else if near(l.b, p) {
                l.a
            } else {
                continue;
            };
            if j != i && found.replace(far).is_some() {
                return None;
            }
        }
        found
    };
    let mut out = Vec::with_capacity(legs.len() * PIECES);
    for (i, l) in legs.iter().enumerate() {
        let run: [f32; 3] = std::array::from_fn(|k| l.b[k] - l.a[k]);
        let long = length(run);
        // direction halfway between this leg and its neighbour, as long as this leg so short legs do not loop
        let lean = |other: Option<[f32; 3]>, from: [f32; 3], sign: f32| {
            let Some(o) = other else { return run };
            let next: [f32; 3] = std::array::from_fn(|k| (o[k] - from[k]) * sign);
            let n = length(next).max(1e-3);
            let sum: [f32; 3] = std::array::from_fn(|k| run[k] / long.max(1e-3) + next[k] / n);
            let s = length(sum);
            if s < 0.5 { run } else { sum.map(|v| v / s * long) }
        };
        let start = lean(beyond(i, l.a), l.a, -1.0);
        let end = lean(beyond(i, l.b), l.b, 1.0);
        let at = |n: usize| {
            let t = n as f32 / PIECES as f32;
            let (t2, t3) = (t * t, t * t * t);
            let p: [f32; 3] = std::array::from_fn(|k| {
                l.a[k] * (2.0 * t3 - 3.0 * t2 + 1.0)
                    + start[k] * (t3 - 2.0 * t2 + t)
                    + l.b[k] * (3.0 * t2 - 2.0 * t3)
                    + end[k] * (t3 - t2)
            });
            let ease = t2 * (3.0 - 2.0 * t);
            (p, l.ra + (l.rb - l.ra) * ease)
        };
        out.extend((0..PIECES).map(|n| {
            let ((a, ra), (b, rb)) = (at(n), at(n + 1));
            Leg { a, ra, b, rb }
        }));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn curves_pass_through_every_station() {
        let leg = |a, b| Leg { a, ra: 3.0, b, rb: 5.0 };
        let legs = [
            leg([0.0; 3], [10.0, 0.0, 0.0]),
            leg([20.0, 10.0, -5.0], [10.0, 0.0, 0.0]), // surveyed the other way round
        ];
        let c = bend(&legs);
        assert_eq!(c.len(), 2 * PIECES);
        for (i, l) in legs.iter().enumerate() {
            assert!(near(c[i * PIECES].a, l.a) && near(c[(i + 1) * PIECES - 1].b, l.b));
        }
        // both legs leave the shared station along one line
        let (p, q) = (c[PIECES - 1], c[2 * PIECES - 1]);
        let turn = |l: Leg| (l.b[1] - l.a[1]).atan2(l.b[0] - l.a[0]);
        let bent = (turn(p) - turn(q)).abs();
        assert!((bent - std::f32::consts::PI).abs() < 0.25, "{bent}");
    }
}
