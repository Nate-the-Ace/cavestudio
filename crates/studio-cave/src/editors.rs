//! Who has edited a cave, as its file remembers them.

use cave_oplog::OpStore;

/// What CaveCAD calls someone who never gave a name.
const DEVICES: [&str; 4] = ["Laptop", "iPad", "Phone", "Guest"];

/// The names in the file's own history, each once. Members by the name shown now, others by the one they typed.
pub fn editors(bytes: &[u8]) -> Result<Vec<String>, String> {
    let file = cave_sqlite::CaveFile::from_bytes(bytes).map_err(|e| format!("{e:?}"))?;
    let users = pollster::block_on(file.users()).map_err(|e| format!("{e:?}"))?;
    let mut out: Vec<String> = vec![];
    for u in users {
        let name = if u.name.trim().is_empty() { u.guest_name } else { u.name };
        let name = name.trim().to_string();
        if !name.is_empty() && !DEVICES.contains(&name.as_str()) && !out.contains(&name) {
            out.push(name);
        }
    }
    out.sort_by_key(|n| n.to_lowercase());
    Ok(out)
}
