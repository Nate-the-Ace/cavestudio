//! The long part: `cargo test --release -p studio-book -- --include-ignored --nocapture`.

use serde_json::{Value, json};
use std::time::Instant;
use studio_book::Book;

fn next(seed: &mut u64) -> usize {
    *seed = seed
        .wrapping_mul(6_364_136_223_846_793_005)
        .wrapping_add(1_442_695_040_888_963_407);
    (*seed >> 33) as usize
}

/// Sheets as the page writes them: `n` things on each of two sheets, and a long survey.
fn sheets(n: usize) -> Value {
    let legs: Vec<_> = (0..450)
        .map(|i| json!([i, 0.1 * f64::from(i), 0, 3, i + 1, 0.1, -0.5, 3.25]))
        .collect();
    let item = |id: usize| json!({"id": id, "t": "path", "p": [[id, 0.1], [2, 1e-7]], "st": {"stroke": "#333"}, "m": [1, 0, 0, 1, 0, 0]});
    let sheet = |id: usize| {
        let items: Vec<_> = (0..n).map(|i| item(id * 10_000 + i)).collect();
        json!({"id": id, "n": format!("Sheet {id}"), "group": "", "doc": {"W": 36, "H": 24, "map": {"x": 1.5, "y": 2, "look": "Ink"}, "skip": {}, "layers": [
            {"n": "Drawing", "on": true, "items": items}, {"n": "Cave", "on": true, "cave": true, "items": []}]}})
    };
    json!({"cavestudio": 1, "scene": {"name": "Ü \"Cave\"", "source": {"folder": "a/a.cavecad"}, "legs": legs, "stations": [["A1", 0, 0, 0]], "photos": []},
        "sheets": [sheet(1), sheet(2)], "on": 2, "seq": 50_000, "tiles": {"1": "data:x"}, "saved": true})
}

fn items(p: &mut Value, sheet: usize, layer: usize) -> &mut Vec<Value> {
    p["sheets"][sheet]["doc"]["layers"][layer]["items"]
        .as_array_mut()
        .unwrap()
}

/// What the book says, without its own name.
fn says(text: &str) -> Value {
    let mut p: Value = serde_json::from_str(text).unwrap();
    p.as_object_mut().unwrap().remove("book");
    p
}

/// One thing a person might do.
fn edit(p: &mut Value, seed: &mut u64, id: usize) {
    let (s, l) = (next(seed) % 2, next(seed) % 2);
    let len = items(p, s, l).len();
    match next(seed) % 8 {
        0 | 1 => items(p, s, l).push(json!({"id": id, "t": "text", "s": "Ünder \u{1f987}", "x": 0.1 + 0.2})),
        2 if len > 0 => drop(items(p, s, l).remove(next(seed) % len)),
        3 if len > 0 => {
            let o = items(p, s, l).remove(next(seed) % len);
            let to = next(seed) % len;
            items(p, s, l).insert(to, o);
        }
        4 if len > 0 => {
            let o = items(p, s, l).remove(next(seed) % len);
            items(p, s, 1 - l).insert(0, o);
        }
        5 if len > 0 => {
            let at = next(seed) % len;
            items(p, s, l)[at]["x"] = json!(next(seed) as f64 / 7.0);
        }
        6 => p["sheets"][s]["doc"]["map"]["x"] = json!(next(seed) as f64 / 3.0),
        _ => p["sheets"].as_array_mut().unwrap().swap(0, 1),
    }
}

/// A book with `steps` edits in it, and the sheets after each.
fn history(n: usize, steps: usize) -> (Book, Vec<Value>) {
    let (mut p, mut seed) = (sheets(n), 3);
    let mut b = Book::new(None).unwrap();
    b.update(&p.to_string(), Some(1)).unwrap();
    let mut all = vec![p.clone()];
    for i in 0..steps {
        edit(&mut p, &mut seed, 90_000 + i);
        if b.update(&p.to_string(), Some(2 + i as i64)).unwrap() > 0 {
            all.push(p.clone());
        }
    }
    (b, all)
}

#[test]
fn says_what_was_put_in_at_every_step() {
    let (mut p, mut seed) = (sheets(6), 11);
    let mut b = Book::new(Some("mine".into())).unwrap();
    b.update(&p.to_string(), None).unwrap();
    assert_eq!(says(&b.text()), p);
    for i in 0..400 {
        edit(&mut p, &mut seed, 90_000 + i);
        b.update(&p.to_string(), None).unwrap();
        assert_eq!(says(&b.text()), p, "step {i}");
    }
    // what the page compares as text comes back in the order it was given
    p["scene"]["source"] = json!({"server": "x", "file": null, "name": "a"});
    items(&mut p, 0, 0).push(json!({"id": 77, "z": 1, "a": 2, "m": 3}));
    b.update(&p.to_string(), None).unwrap();
    let (back, damage) = Book::read(&b.bytes().unwrap(), &[], None).unwrap();
    assert!(
        back.text()
            .contains(r#""source":{"server":"x","file":null,"name":"a"}"#)
    );
    assert!(back.text().contains(r#"{"id":77,"z":1,"a":2,"m":3}"#));
    assert_eq!((back.id(), damage), ("mine", None));
    assert_eq!(says(&back.text()), p);
    assert_eq!(
        b.update(&back.text(), None).unwrap(),
        0,
        "the same sheets are no change"
    );
}

#[test]
fn a_small_edit_is_a_small_change() {
    let mut p = sheets(500);
    let mut b = Book::new(None).unwrap();
    b.update(&p.to_string(), None).unwrap();
    items(&mut p, 0, 0)[250]["st"]["stroke"] = json!("#f00");
    assert_eq!(b.update(&p.to_string(), None).unwrap(), 1);
    let o = items(&mut p, 0, 0).remove(400);
    items(&mut p, 0, 0).insert(3, o);
    assert_eq!(b.update(&p.to_string(), None).unwrap(), 1, "moved in its list");
    items(&mut p, 0, 0).remove(7);
    assert_eq!(b.update(&p.to_string(), None).unwrap(), 1);
}

#[test]
fn goes_back_to_any_moment() {
    let (b, all) = history(4, 60);
    let moments = b.moments();
    assert_eq!(moments.len(), all.len());
    for (m, was) in moments.iter().zip(&all) {
        let mut said = says(&b.at(m.to));
        said["on"] = was["on"].clone();
        assert_eq!(&said, was);
    }
}

#[test]
fn odd_sheets_come_back_as_they_were() {
    let mut p = sheets(1);
    items(&mut p, 0, 0).extend([
        json!({"id": 5}),
        json!({"id": 5, "x": 1}),
        json!({"t": "no id"}),
        json!(null),
    ]);
    let mut b = Book::new(None).unwrap();
    b.update(&p.to_string(), None).unwrap();
    assert_eq!(says(&b.text()), p);
    // half of a character, as a page can send it
    let half = p.to_string().replace("no id", "a\\ud83d b\\\\ud83d");
    b.update(&half, None).unwrap();
    assert!(b.text().contains("a\u{fffd} b\\\\ud83d"));
    assert!(b.update("{\"cavestudio\":1", None).is_err());
}

#[test]
fn a_live_one_keeps_each_step_on_the_disk() {
    let path = std::env::temp_dir().join(format!("cavestudio-live-{}", std::process::id()));
    let mut p = sheets(3);
    let mut b = Book::new(None).unwrap().live(&path).unwrap();
    b.update(&p.to_string(), None).unwrap();
    p["sheets"][0]["n"] = json!("Changed");
    b.update(&p.to_string(), None).unwrap();
    // not closed first, as when the computer stops
    let back = Book::resume(&path).unwrap();
    assert_eq!(says(&back.text()), p);
    drop((b, back));
    std::fs::remove_file(path).unwrap();
}

#[test]
fn takes_what_is_lost_from_another_copy() {
    let (b, all) = history(40, 100);
    let whole = b.bytes().unwrap();
    let mut bad = whole.clone();
    let len = bad.len();
    bad[len / 5..len / 2].fill(0);
    let (alone, damage) = Book::read(&bad, &[], None).unwrap();
    assert!(damage.unwrap().lost > 0 && damage.unwrap().kept > 0);
    assert_ne!(says(&alone.text()), all[all.len() - 1]);
    let (helped, damage) = Book::read(&bad, std::slice::from_ref(&whole), None).unwrap();
    assert_eq!(damage.unwrap().lost, 0);
    let mut said = says(&helped.text());
    for k in ["on", "tiles", "saved"] {
        said[k] = all[0][k].clone();
    }
    assert_eq!(said, all[all.len() - 1]);
    assert_eq!(helped.id(), b.id());
    // sheets of something else are no help
    let other = history(3, 3).0.bytes().unwrap();
    assert!(
        Book::read(&bad, std::slice::from_ref(&other), Some(&other))
            .unwrap()
            .1
            .unwrap()
            .lost
            > 0
    );
    // nothing left at all
    assert!(Book::read(&vec![0; len], std::slice::from_ref(&whole), None).is_err());
    let (twin, damage) = Book::read(&vec![0; len], &[], Some(&whole)).unwrap();
    assert!(damage.is_some() && twin.moments() == b.moments());
}

const KINDS: [&str; 8] = [
    "three wrong characters",
    "a lost 4 KB sector",
    "a tenth lost in one place",
    "a third lost in one place",
    "cut short",
    "a piece put in twice",
    "a piece missing",
    "the beginning lost",
];

fn hurt(file: &[u8], kind: usize, seed: &mut u64) -> Vec<u8> {
    let mut b = file.to_vec();
    let len = b.len();
    let mut blank = |b: &mut Vec<u8>, n: usize| {
        let at = next(seed) % (len - n);
        b[at..at + n].fill(0);
    };
    match kind {
        0 => (0..3).for_each(|_| {
            let at = next(seed) % len;
            b[at] = next(seed) as u8;
        }),
        1 => blank(&mut b, 4096),
        2 => blank(&mut b, len / 10),
        3 => blank(&mut b, len / 3),
        4 => b.truncate(len / 5 + next(seed) % (len * 4 / 5)),
        5 => {
            let at = next(seed) % (len - 400);
            let piece = b[at..at + 1 + next(seed) % 400].to_vec();
            b.splice(at..at, piece);
        }
        6 => {
            let at = next(seed) % (len - 400);
            b.drain(at..at + 1 + next(seed) % 400);
        }
        _ => b[..64 + next(seed) % 4096].fill(0),
    }
    b
}

#[test]
#[ignore = "long"]
fn damaged_books() {
    let (b, all) = history(60, 300);
    let (file, last) = (b.bytes().unwrap(), &all[all.len() - 1]);
    let things = |p: &Value| -> usize {
        let layers = |s: &Value| s["doc"]["layers"].as_array().map_or(vec![], Clone::clone);
        let sheets = p["sheets"].as_array().unwrap();
        sheets
            .iter()
            .flat_map(layers)
            .map(|l| l["items"].as_array().map_or(0, Vec::len))
            .sum()
    };
    let full: std::collections::HashSet<String> = ids(last);
    println!("{} KB, {} steps, {} things", file.len() / 1024, all.len(), things(last));
    std::thread::scope(|s| {
        for (kind, name) in KINDS.iter().enumerate() {
            let (file, full) = (&file, &full);
            s.spawn(move || {
                let (mut seed, mut tried, mut opened, mut same, mut kept, mut worst) = (77 + kind as u64, 0, 0, 0, 0.0, 1.0f64);
                let start = Instant::now();
                while start.elapsed().as_secs() < 25 {
                    tried += 1;
                    let Ok((b, _)) = Book::read(&hurt(file, kind, &mut seed), &[], None) else { continue };
                    opened += 1;
                    let got = ids(&says(&b.text()));
                    let part = got.intersection(full).count() as f64 / full.len() as f64;
                    same += usize::from(got == *full);
                    kept += part;
                    worst = worst.min(part);
                }
                println!("{name:26} {tried:5} tried, {:5.1}% opened, {:5.1}% nothing lost, {:5.1}% of things kept, {:5.1}% at worst",
                    f64::from(opened) * 100.0 / f64::from(tried), same as f64 * 100.0 / f64::from(tried), kept * 100.0 / f64::from(opened.max(1)), worst * 100.0);
            });
        }
    });
}

/// Every thing on the sheets, as it is.
fn ids(p: &Value) -> std::collections::HashSet<String> {
    let mut out = std::collections::HashSet::new();
    for s in p["sheets"].as_array().unwrap() {
        for l in s["doc"]["layers"].as_array().into_iter().flatten() {
            out.extend(
                l["items"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .map(|o| format!("{} {o}", s["id"])),
            );
        }
    }
    out
}

#[test]
#[ignore = "long"]
fn many_steps() {
    let t = Instant::now();
    let (b, _) = history(1000, 3000);
    println!(
        "3000 steps on 2000 things: {} ms each",
        t.elapsed().as_millis() as f64 / 3000.0
    );
    let t = Instant::now();
    println!("{} steps told in {} ms", b.steps().len(), t.elapsed().as_millis());
    let t = Instant::now();
    let f = b.bytes().unwrap();
    println!(
        "saved and read back in {} ms, {} KB",
        t.elapsed().as_millis(),
        f.len() / 1024
    );
}

/// What the History panel gets to put into words.
#[test]
fn steps_say_what_they_did() {
    let page = |items: Value, map: Value| {
        json!({"cavestudio": 1, "book": "b", "scene": {"name": "A", "legs": []}, "seq": 9, "sheets": [
            {"id": 47, "n": "Plan", "doc": {"map": map, "layers": [{"n": "Words", "items": items}]}}
        ]})
        .to_string()
    };
    let text = |m: Value| json!({"id": 52, "t": "text", "key": "name", "m": m});
    let mut b = Book::new(Some("b".into())).unwrap();
    let steps = [
        page(json!([]), json!({"x": 1, "ratio": 50})),
        page(json!([text(json!([1, 0, 0, 1, 0, 0]))]), json!({"x": 1, "ratio": 50})),
        page(json!([text(json!([1, 0, 0, 1, 3, 0]))]), json!({"x": 1, "ratio": 50})),
        page(json!([text(json!([0, 1, -1, 0, 3, 0]))]), json!({"x": 1, "ratio": 50})),
        page(json!([text(json!([0, 2, -2, 0, 3, 0]))]), json!({"x": 2, "ratio": 50})),
        page(json!([]), json!({"x": 2, "ratio": 50})),
    ];
    for (i, s) in steps.iter().enumerate() {
        b.update(s, Some(i as i64)).unwrap();
    }
    let told = b.steps();
    let short: Vec<String> = told
        .iter()
        .map(|s| {
            let one = |d: &studio_book::Deed| format!("{} {} {}", d.how, d.what, d.fields.join(","));
            s.deeds.iter().map(one).collect::<Vec<_>>().join("; ")
        })
        .collect();
    assert!(short[0].contains("add 47 "), "{short:?}");
    assert_eq!(
        short[1..],
        [
            "add 47/52 ",
            "put 47/52 move",
            "put 47/52 turn",
            "put 47 doc.map.x; put 47/52 size",
            "drop 47/52 "
        ]
    );
    assert_eq!(
        told[5].deeds[0].key.as_deref(),
        Some("name"),
        "what went is still known"
    );
    assert_eq!(
        told.iter().map(|s| s.to).collect::<Vec<_>>(),
        b.moments().iter().map(|m| m.to).collect::<Vec<_>>()
    );
    for (s, step) in steps.iter().zip(&told) {
        assert_eq!(
            serde_json::from_str::<Value>(&b.at(step.to)).unwrap()["sheets"],
            serde_json::from_str::<Value>(s).unwrap()["sheets"]
        );
    }
}
