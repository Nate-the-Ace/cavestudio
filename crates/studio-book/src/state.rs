//! A cave's sheets taken apart into things that change on their own, and put together again.
//!
//! A thing has a name and fields: `file`, `scene`, a sheet (`47`), a layer (`47/L0`), an item (`47/52`). What lies in a
//! list knows its place in it (`@`), a number between those of its neighbours, so moving one thing changes that thing alone.

use serde_json::{Map, Value, json};
use std::collections::{BTreeMap, HashMap};

pub type Fields = Map<String, Value>;
pub type State = BTreeMap<String, Fields>;

/// Belongs to one look at the file, not to the work: which sheet is in front, the small pictures, where it is saved.
pub const LOOK: [&str; 4] = ["on", "tiles", "file", "saved"];
/// Long lists of the survey are kept in parts of this many, so damage takes only a part.
const PART: usize = 200;
pub const PLACE: &str = "@";

/// A name for each thing of a list: its id, or a made-up one when it has none or shares it.
fn names<'a>(list: &'a [Value], under: &str) -> Vec<(String, &'a Value)> {
    let mut seen: HashMap<String, usize> = HashMap::new();
    let mut name = |v: &Value| {
        let id = match v.get("id") {
            Some(Value::String(s)) => s.replace('/', "_"),
            Some(Value::Number(n)) => n.to_string(),
            _ => "none".into(),
        };
        let n = seen.entry(id.clone()).and_modify(|n| *n += 1).or_insert(0);
        if *n == 0 {
            format!("{under}{id}")
        } else {
            format!("{under}{id}~{n}")
        }
    };
    list.iter().map(|v| (name(v), v)).collect()
}

/// Places for a list in its new order. What is still in order keeps its place; only the others get a new one.
fn places(list: &[String], parent: &str, before: &State) -> Vec<f64> {
    let had = |name: &String| {
        let p = before.get(name)?.get(PLACE)?;
        (p.get(0)?.as_str()? == parent).then(|| p.get(1)?.as_f64())?
    };
    let old: Vec<Option<f64>> = list.iter().map(had).collect();
    // the longest run of old places that still rises
    let mut ends: Vec<usize> = vec![];
    let mut from = vec![None; old.len()];
    for (i, v) in old.iter().enumerate() {
        let Some(v) = v else { continue };
        let at = ends.partition_point(|&e| old[e] < Some(*v));
        from[i] = at.checked_sub(1).map(|k| ends[k]);
        if at == ends.len() { ends.push(i) } else { ends[at] = i }
    }
    let mut keep = vec![None; old.len()];
    let mut at = ends.last().copied();
    while let Some(i) = at {
        keep[i] = old[i];
        at = from[i];
    }
    let mut out = Vec::with_capacity(old.len());
    let mut last = None;
    let mut i = 0;
    while i < keep.len() {
        if let Some(v) = keep[i] {
            out.push(v);
            last = Some(v);
            i += 1;
            continue;
        }
        let run = keep[i..].iter().take_while(|k| k.is_none()).count();
        let next = keep.get(i + run).copied().flatten();
        for k in 1..=run {
            out.push(match (last, next) {
                (Some(a), Some(b)) => a + (b - a) * k as f64 / (run + 1) as f64,
                (None, Some(b)) => b - (run + 1 - k) as f64,
                (a, None) => a.unwrap_or(0.0) + k as f64,
            });
        }
        last = out.last().copied();
        i += run;
    }
    // no room left between two neighbours: everything in this list moves apart
    if out.windows(2).any(|w| w[1] - w[0] < 1e-9) {
        out = (1..=out.len()).map(|n| n as f64).collect();
    }
    out
}

/// Takes the page's sheets apart. `before` gives what has not moved its place.
pub fn apart(p: &Value, before: &State) -> Option<State> {
    let mut out = State::new();
    let mut file = p.as_object()?.clone();
    for k in LOOK.iter().chain(&["book", "damage"]) {
        file.shift_remove(*k);
    }
    if let Some(Value::Object(scene)) = file.get("scene") {
        let mut f = Fields::new();
        for (k, v) in scene {
            match v.as_array() {
                Some(a) if a.len() > PART => {
                    f.insert(format!("{k}#"), json!(a.len()));
                    for (i, part) in a.chunks(PART).enumerate() {
                        f.insert(format!("{k}#{i}"), json!(part));
                    }
                }
                _ => {
                    f.insert(k.clone(), v.clone());
                }
            }
        }
        out.insert("scene".into(), f);
        file.insert("scene".into(), json!({}));
    }
    let sheets = file.insert("sheets".into(), json!([]))?;
    out.insert("file".into(), file);
    let sheets = names(sheets.as_array()?, "");
    let order: Vec<String> = sheets.iter().map(|s| s.0.clone()).collect();
    for ((name, sheet), at) in sheets.into_iter().zip(places(&order, "", before)) {
        let mut f = sheet.as_object()?.clone();
        f.insert(PLACE.into(), json!(["", at]));
        if let Some(Value::Object(doc)) = f.get("doc").cloned() {
            f.insert("doc".into(), json!({}));
            for (k, v) in doc {
                let Some(layers) = v.as_array().filter(|_| k == "layers") else {
                    f.insert(format!("doc.{k}"), v);
                    continue;
                };
                f.insert("doc.layers".into(), json!([]));
                let mut items: Vec<(String, &Value)> = vec![];
                let mut counts = vec![];
                for layer in layers {
                    let list = layer.get("items").and_then(Value::as_array);
                    counts.push(list.map(Vec::len));
                    items.extend(list.into_iter().flatten().map(|v| (String::new(), v)));
                }
                // named across the layers, so an item keeps its name when it moves to another
                let all: Vec<Value> = items.iter().map(|i| i.1.clone()).collect();
                let mut all = names(&all, &format!("{name}/")).into_iter();
                for (i, (layer, count)) in layers.iter().zip(counts).enumerate() {
                    let own = format!("{name}/L{i}");
                    let mut l = layer.as_object()?.clone();
                    l.insert(PLACE.into(), json!([name, i]));
                    if let Some(count) = count {
                        l.insert("items".into(), json!([]));
                        let mine: Vec<_> = all.by_ref().take(count).collect();
                        let order: Vec<String> = mine.iter().map(|m| m.0.clone()).collect();
                        for ((item, v), at) in mine.into_iter().zip(places(&order, &own, before)) {
                            let mut f = Fields::new();
                            match v.as_object() {
                                Some(o) => f.clone_from(o),
                                None => drop(f.insert("~".into(), v.clone())),
                            }
                            f.insert(PLACE.into(), json!([own, at]));
                            out.insert(item, f);
                        }
                    }
                    out.insert(own, l);
                }
            }
        }
        out.insert(name, f);
    }
    Some(out)
}

/// What lies in `parent`, in order. What lost its place comes last.
fn within<'a>(s: &'a State, parent: &str, is: impl Fn(&str) -> bool) -> Vec<(&'a String, &'a Fields)> {
    let mut all: Vec<_> = s
        .iter()
        .filter(|(name, f)| match f.get(PLACE).and_then(|p| p.get(0)) {
            Some(p) => p == parent,
            None => is(name),
        })
        .collect();
    let at = |f: &Fields| f.get(PLACE).and_then(|p| p.get(1)?.as_f64()).unwrap_or(f64::MAX);
    all.sort_by(|a, b| at(a.1).total_cmp(&at(b.1)));
    all
}

fn plain(f: &Fields) -> Fields {
    let mut f = f.clone();
    f.shift_remove(PLACE);
    f
}

fn scene(f: &Fields) -> Value {
    let mut out = Fields::new();
    for (k, v) in f {
        let Some((name, part)) = k.split_once('#') else {
            out.insert(k.clone(), v.clone());
            continue;
        };
        if out.contains_key(name) || !(part.is_empty() || part.parse::<usize>().is_ok()) {
            continue;
        }
        let last = f
            .keys()
            .filter_map(|k| k.strip_prefix(name)?.strip_prefix('#')?.parse::<usize>().ok())
            .max();
        let len = f.get(&format!("{name}#")).and_then(Value::as_u64);
        let len = len.map_or_else(|| last.map_or(0, |l| (l + 1) * PART), |l| l as usize);
        let mut list: Vec<Value> = vec![];
        for i in 0..len.div_ceil(PART) {
            if let Some(Value::Array(a)) = f.get(&format!("{name}#{i}")) {
                list.extend(a.iter().cloned());
            } else if name == "legs" {
                // others count passages by number: the lost ones stay, without any length
                let end = list
                    .last()
                    .and_then(|l: &Value| Some(l.as_array()?.get(4..8)?.to_vec()));
                let end = end.unwrap_or_else(|| vec![json!(0), json!(0), json!(0), json!(1)]);
                let gone = json!([end.clone(), end].concat());
                list.extend(std::iter::repeat_n(gone, PART.min(len - i * PART)));
            }
        }
        out.insert(name.to_string(), Value::Array(list));
    }
    // the page needs these, even when the damage took them
    for k in ["legs", "stations", "photos"] {
        out.entry(k).or_insert_with(|| json!([]));
    }
    Value::Object(out)
}

/// The page's sheets again.
pub fn together(s: &State) -> Value {
    let none = Fields::new();
    let mut p = s.get("file").unwrap_or(&none).clone();
    if let Some(f) = s.get("scene") {
        p.insert("scene".into(), scene(f));
    }
    // everything by where it lies, so each list is gathered once
    let is_sheet = |n: &str| !n.contains('/') && n != "file" && n != "scene";
    let sheets = within(s, "", is_sheet).into_iter().filter(|(n, _)| is_sheet(n));
    let mut by: HashMap<&str, Vec<(&String, &Fields)>> = HashMap::new();
    for (n, f) in s.iter().filter(|(n, _)| n.contains('/')) {
        let own = n.split_once('/').map_or("", |x| x.0);
        let layer = n[own.len() + 1..].starts_with('L');
        let lies = f.get(PLACE).and_then(|p| p.get(0)?.as_str());
        match lies {
            Some(p) => by.entry(p).or_default().push((n, f)),
            None if layer => by.entry(own).or_default().push((n, f)),
            None => {} // an item without its beginning is no item
        }
    }
    let at = |f: &Fields| f.get(PLACE).and_then(|p| p.get(1)?.as_f64()).unwrap_or(f64::MAX);
    for list in by.values_mut() {
        list.sort_by(|a, b| at(a.1).total_cmp(&at(b.1)));
    }
    let of = |n: &str| by.get(n).map_or(&[][..], Vec::as_slice);
    let sheets: Vec<Value> = sheets
        .map(|(name, f)| {
            let mut out = Fields::new();
            let mut doc = Fields::new();
            if let Ok(id) = name.parse::<u64>() {
                out.insert("id".into(), json!(id)); // its name still says it when that change is lost
            }
            for (k, v) in plain(f) {
                match k.strip_prefix("doc.") {
                    Some(k) => drop(doc.insert(k.to_string(), v)),
                    None => drop(out.insert(k, v)),
                }
            }
            let layers: Vec<Value> = of(name)
                .iter()
                .map(|(l, f)| {
                    let mut f = plain(f);
                    let items: Vec<Value> = of(l)
                        .iter()
                        .map(|(_, f)| f.get("~").cloned().unwrap_or_else(|| Value::Object(plain(f))))
                        .collect();
                    if !items.is_empty() || f.contains_key("items") {
                        f.insert("items".into(), Value::Array(items));
                    }
                    Value::Object(f)
                })
                .collect();
            if !layers.is_empty() {
                doc.insert("layers".into(), Value::Array(layers));
            }
            if !doc.is_empty() {
                out.insert("doc".into(), Value::Object(doc));
            }
            Value::Object(out)
        })
        .collect();
    p.insert("sheets".into(), Value::Array(sheets));
    Value::Object(p)
}
