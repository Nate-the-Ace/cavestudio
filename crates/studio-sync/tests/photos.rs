//! Photos of one's own, and those CaveCAD keeps beside a cave, in the built app.

use cave_id::Id;
use sha2::Digest;
use std::process::Command;

/// A small picture: an uncompressed bitmap, 64 by 48.
fn picture() -> Vec<u8> {
    let mut b = b"BM".to_vec();
    for n in [54 + 64 * 48 * 3, 0, 54, 40, 64, 48, 1 | 24 << 16, 0, 0, 0, 0, 0, 0u32] {
        b.extend(n.to_le_bytes());
    }
    b.extend((0..64 * 48 * 3).map(|i| (i % 251) as u8));
    b
}

#[test]
#[ignore = "needs a built app: tools/sync-check.sh"]
fn own_photos_in_the_app() {
    let app = std::env::var("STUDIO_APP").expect("run tools/sync-check.sh");
    let sample = include_bytes!("../../studio-cave/tests/caves/StairstepCave.cavecad");
    let (mut doc, _) = studio_cave::document(sample).unwrap();
    let (photo, id) = (picture(), Id::from_name("beside"));
    let new = cave_photo::NewPhoto {
        ext: "png".into(),
        sha: sha2::Sha256::digest(&photo)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect(),
        size: photo.len() as u64,
        station: doc.ids_of(cave_doc::Kind::Station).first().copied(),
        label: String::new(),
        trip: None,
        caption: "Beside".into(),
        heading: None,
        tilt: None,
        taken_at: String::new(),
        seconds: None,
    };
    doc.edit(cave_photo::add(&doc, id, &new).unwrap()).unwrap();
    let file = cave_sqlite::CaveFile::from_bytes(sample).unwrap();
    let ops = serde_json::to_string(&doc.take_outbox()).unwrap();
    let ctx = cave_oplog::AppendCtx { recorded_at: None };
    assert!(file.import_ops_json(&ops, &ctx).unwrap() > 0);
    let bytes = file.to_bytes().unwrap();
    assert_eq!(studio_cave::read(&bytes).unwrap().photos.len(), 1);

    let hex = |b: &[u8]| b.iter().map(|b| format!("{b:02x}")).collect::<String>();
    let given = format!("{} {} {}", cave_photo::path_of(id, "png"), hex(&photo), hex(&bytes));
    let out = Command::new(app)
        .env("STUDIO_CHECK", "photos")
        .env("STUDIO_PHOTO_CAVE", given)
        .output()
        .unwrap();
    let said = String::from_utf8_lossy(&out.stdout);
    println!("{said}");
    assert!(!said.contains(": NO"), "{said}");
    assert_eq!(said.matches(": yes").count(), 13);
}
