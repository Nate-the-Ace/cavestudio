//! Pushes the reader with damaged files and very large surveys. The quick part runs with the other tests; the long part is
//! `cargo test --release -p studio-cave --test soak -- --ignored --nocapture`.

use cave_doc::{Action, ActorId, Document, Field, Kind, Value};
use cave_id::Id;
use std::collections::HashSet;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::time::Instant;

fn next(seed: &mut u64) -> usize {
    *seed ^= *seed << 13;
    *seed ^= *seed >> 7;
    *seed ^= *seed << 17;
    *seed as usize
}

fn caves() -> [Vec<u8>; 2] {
    ["PitfallCave", "StairstepCave"]
        .map(|n| std::fs::read(format!("{}/tests/caves/{n}.cavecad", env!("CARGO_MANIFEST_DIR"))).unwrap())
}

const KINDS: [&str; 8] = [
    "a few wrong bytes",
    "a lost 4 KB sector",
    "a tenth lost in one place",
    "cut short",
    "a piece put in twice",
    "the beginning lost",
    "a bare database, 2 sectors lost",
    "a piece missing",
];

fn hurt(cave: &[u8], kind: usize, seed: &mut u64) -> Vec<u8> {
    let mut b = match kind {
        6 => cave_sqlite::CaveFile::from_bytes(cave).unwrap().to_bytes().unwrap(),
        _ => cave.to_vec(),
    };
    let len = b.len();
    let mut blank = |b: &mut Vec<u8>, n: usize| {
        let at = next(seed) % (len - n);
        b[at..at + n].fill(0);
    };
    match kind {
        0 => {
            for _ in 0..=next(seed) % 6 {
                let at = next(seed) % len;
                b[at] = next(seed) as u8;
            }
        }
        1 => blank(&mut b, 4096),
        2 => blank(&mut b, len / 10),
        3 => b.truncate(len / 5 + next(seed) % (len * 4 / 5)),
        4 => {
            let at = next(seed) % (len - 400);
            let piece = b[at..at + 1 + next(seed) % 400].to_vec();
            b.splice(at..at, piece);
        }
        7 => {
            let at = next(seed) % (len - 400);
            b.drain(at..at + 1 + next(seed) % 400);
        }
        5 => b[..64 + next(seed) % 512].fill(0),
        _ => {
            blank(&mut b, 4096);
            blank(&mut b, 4096);
        }
    }
    b
}

type Whole = HashSet<String>;

/// Every change of a cave, as text.
fn changes(d: &Document) -> Whole {
    d.snapshot().iter().map(|op| format!("{op:?}")).collect()
}

#[derive(Default, Clone, Copy)]
struct Score {
    tried: usize,
    opened: usize,
    whole: usize,
    kept: f64,
    least: f64,
    crashed: usize,
    slowest: u128,
}

fn score(cave: &[u8], truth: &Whole, kind: usize, seed: &mut u64, s: &mut Score) {
    let b = hurt(cave, kind, seed);
    let t = Instant::now();
    s.tried += 1;
    match catch_unwind(AssertUnwindSafe(|| {
        studio_cave::read(&b).map(|_| studio_cave::document(&b).unwrap().0)
    })) {
        Err(_) => s.crashed += 1,
        Ok(Err(_)) => s.least = 0.0,
        Ok(Ok(d)) => {
            let got = changes(&d);
            let part = got.intersection(truth).count() as f64 / truth.len() as f64;
            s.opened += 1;
            s.whole += usize::from(part == 1.0);
            s.kept += part;
            s.least = s.least.min(part);
        }
    }
    s.slowest = s.slowest.max(t.elapsed().as_millis());
}

/// The sample cave without and with CaveCAD's self-repair trailer, and all its changes.
fn sample() -> ([Vec<u8>; 2], Whole) {
    let file = caves()[1].clone();
    let len = cave_shield::data_len(&file).unwrap_or(file.len());
    let bare = file[..len].to_vec();
    let mut guarded = bare.clone();
    guarded.extend(cave_shield::guard(&bare));
    let (doc, damage) = studio_cave::document(&bare).unwrap();
    assert_eq!(damage, None);
    ([bare, guarded], changes(&doc))
}

/// `n` shots in a chain that branches now and then.
fn survey(n: usize) -> Document {
    let id = |s: String| Id::from_name(&s);
    let mut d = Document::new(ActorId(1));
    let mut seed = 88172645463325252;
    let trip = id("trip".into());
    let mut all = vec![Action::Create {
        id: trip,
        kind: Kind::Trip,
    }];
    for i in 0..=n {
        let st = id(format!("s{i}"));
        all.push(Action::Create {
            id: st,
            kind: Kind::Station,
        });
        all.push(Action::Set {
            id: st,
            field: Field::StationLabel,
            value: Value::Text(format!("A{i}")),
        });
    }
    for i in 1..=n {
        let shot = id(format!("shot{i}"));
        let from = if next(&mut seed).is_multiple_of(30) {
            next(&mut seed) % i
        } else {
            i - 1
        };
        all.push(Action::Create {
            id: shot,
            kind: Kind::Shot,
        });
        let num = |v: f64| Value::Number(Some(v));
        for (field, value) in [
            (Field::ShotTrip, Value::Ref(Some(trip))),
            (Field::ShotFrom, Value::Ref(Some(id(format!("s{from}"))))),
            (Field::ShotTo, Value::Ref(Some(id(format!("s{i}"))))),
            (Field::ShotDistance, num(8.0)),
            (Field::ShotAzimuth, num((next(&mut seed) % 360) as f64)),
            (Field::ShotInclination, num(-3.0)),
            (Field::ShotLeft, num(1.5)),
            (Field::ShotRight, num(2.0)),
            (Field::ShotUp, num(2.0)),
            (Field::ShotDown, num(1.0)),
        ] {
            all.push(Action::Set { id: shot, field, value });
        }
    }
    d.edit(all).unwrap();
    d
}

#[test]
fn a_damaged_cave_gives_back_what_it_holds() {
    let ([bare, guarded], truth) = sample();
    let mut seed = 7;
    for (kind, name) in KINDS.iter().enumerate() {
        for file in [&bare, &guarded] {
            let mut s = Score {
                least: 1.0,
                ..Default::default()
            };
            for _ in 0..2 {
                score(file, &truth, kind, &mut seed, &mut s);
            }
            assert_eq!(s.crashed, 0);
            // only the trailer can bring back a lost beginning
            if std::ptr::eq(file, &guarded) {
                assert_eq!(s.opened, 2, "{}", name);
                assert!(matches!(kind, 3 | 6) || s.whole == 2, "{}", name);
            }
        }
    }
    assert!(studio_cave::read(b"not a cave").is_err());
}

#[test]
#[ignore = "long"]
fn damaged_caves_for_a_minute() {
    let (files, truth) = sample();
    let start = Instant::now();
    let (files, truth) = (&files, &truth);
    std::thread::scope(|s| {
        let work: Vec<_> = (0..KINDS.len())
            .map(|kind| {
                s.spawn(move || {
                    let mut seed = 1000 + kind as u64 * 7919;
                    let mut scores = [Score {
                        least: 1.0,
                        ..Default::default()
                    }; 2];
                    while start.elapsed().as_secs() < 25 {
                        for (f, s) in files.iter().zip(&mut scores) {
                            score(f, truth, kind, &mut seed, s);
                        }
                    }
                    scores
                })
            })
            .collect();
        for (kind, w) in work.into_iter().enumerate() {
            for (s, how) in w.join().unwrap().iter().zip(["no trailer", "trailer"]) {
                let share = |n: usize| n as f64 * 100.0 / s.tried as f64;
                println!(
                    "{:32} {how:11} {:5} tried, {:5.1}% opened, {:5.1}% whole, kept {:5.1}% on average, {:5.1}% at worst, {} crashed, slowest {} ms",
                    KINDS[kind],
                    s.tried,
                    share(s.opened),
                    share(s.whole),
                    s.kept * 100.0 / s.opened.max(1) as f64,
                    s.least * 100.0,
                    s.crashed,
                    s.slowest
                );
                assert_eq!(s.crashed, 0);
            }
        }
    });
}

#[test]
#[ignore = "long"]
fn large_surveys() {
    for n in [500, 2_000, 8_000] {
        let d = survey(n);
        let t = Instant::now();
        let cave = studio_cave::from_document(&d);
        println!(
            "{n} shots: read in {} ms, {} sections",
            t.elapsed().as_millis(),
            cave.sections.len()
        );
        assert_eq!(cave.legs.len(), n);
    }
}
