# CaveStudio stage 0 plan: prove it

> **For agentic workers:** use superpowers-extended-cc:executing-plans, one task at a time. Tick the boxes as you go.

**Goal:** Show that one window can hold web panels and a fast native canvas, that the same drawing code prints at full size, and that a store-style build can open a cave.

**Architecture:** A Rust drawing engine (wgpu) paints passages from the survey. In the app, solid web panels fill the window and a native canvas view sits on top of them in its own rectangle. Print uses the same shader, tile by tile, with lines and text added as vectors.

**Tech stack:** Rust 1.99, wgpu, Tauri 2 (`unstable` off, `macos-private-api` off), objc2 on Mac, windows-rs on Windows, plain TypeScript for the few test panels.

**Decided already**
- "CaveStudio will never edit survey."
- CaveCAD's Rust modules may be reused under a closed licence.
- "App Store only is the plan."
- No *Craft code. No AI in the product.
- Mac first; Windows in the same release if this stage goes well.

**This is a trial.** The code may be thrown away. What must survive is the answer to each measurement.

## One change from the design

The design left open how canvas and panels share a window. Common practice is see-through panels over the canvas. On Mac that needs a private Apple setting (`drawsBackground`, in wry 0.57 `src/wkwebview/mod.rs`), and Apple does not permit private settings in the App Store.

So panels stay solid, and the canvas sits above them in its own rectangle. **Consequence:** web menus cannot open over the canvas. Menus there must be native, and handles are drawn by the engine.

## Files

New private repository: `~/Documents/github/cavestudio`

| File | Job |
|---|---|
| `Cargo.toml`, `deny.toml` | Workspace; licence rules |
| `crates/studio-cave/src/lib.rs` | `.cavecad` to passages, read-only |
| `crates/studio-ink/src/lib.rs`, `ink.wgsl` | GPU drawing, screen and off-screen |
| `crates/studio-export/src/lib.rs` | Tiles to PDF |
| `app/src-tauri/src/canvas/{mod,mac,win}.rs` | Native canvas view and its position |
| `app/src-tauri/src/main.rs`, `app/index.html` | Window and test panels |
| `docs/stage-0-results.md` | Measurements and verdict |

---

## Task 1: Repository and licence gate

**Done when**
- [ ] `cargo deny check licenses` passes
- [ ] Adding a GPL crate makes it fail (try it, then undo it)

Steps:
- [ ] `git init`; workspace with the three crates, each `publish = false`
- [ ] Reuse CaveCAD by fixed commit, never by branch:

```toml
[workspace.dependencies]
cave-sqlite = { git = "https://github.com/Nate-the-Ace/cavecad-rs", rev = "<full hash of the commit in use that day>" }
cave-oplog  = { git = "https://github.com/Nate-the-Ace/cavecad-rs", rev = "<same hash>" }
cave-survey = { git = "https://github.com/Nate-the-Ace/cavecad-rs", rev = "<same hash>" }
```

- [ ] `deny.toml`:

```toml
[licenses]
allow = ["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "Zlib", "Unicode-3.0", "CC0-1.0", "BSL-1.0"]
private = { ignore = true }   # our own unpublished crates
[sources]
unknown-git = "deny"
allow-git = ["https://github.com/Nate-the-Ace/cavecad-rs"]
```

A licence outside this list stops the build and is raised with Nathan, not added quietly.

- [ ] Commit

## Task 2: Read a cave without touching it

**Done when**
- [ ] Stairstep gives 108 plotted legs, and depth within 0.1 ft of 246 ft
- [ ] The file's bytes are identical before and after

Copy `StairstepCave.cavecad` and `PitfallCave.cavecad` from `cavecad-rs/crates/cave-sqlite/tests/museum/v2-shield/` into `crates/studio-cave/tests/caves/`.

- [ ] Write the failing test:

```rust
#[test]
fn stairstep_reads_and_is_untouched() {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/caves/StairstepCave.cavecad");
    let before = std::fs::read(path).unwrap();
    let cave = studio_cave::read(&before).unwrap();
    assert_eq!(cave.legs.len(), 108);
    let z = |f: fn(f32, f32) -> f32, s| cave.legs.iter().flat_map(|l| [l.a[2], l.b[2]]).fold(s, f);
    assert!((z(f32::max, f32::MIN) - z(f32::min, f32::MAX) - 246.0).abs() < 0.1);
    assert_eq!(before, std::fs::read(path).unwrap());
}
```

- [ ] Implement. Working from bytes means there is no path that could write back:

```rust
/// One passage leg in feet: x east, y north, z up. `ra`/`rb` are half-widths.
#[repr(C)]
#[derive(Clone, Copy, Debug, bytemuck::Pod, bytemuck::Zeroable)]
pub struct Leg { pub a: [f32; 3], pub ra: f32, pub b: [f32; 3], pub rb: f32 }
pub struct Cave { pub legs: Vec<Leg> }

pub fn read(bytes: &[u8]) -> Result<Cave, Error> {
    let file = cave_sqlite::CaveFile::from_bytes(bytes)?;
    let (doc, _) = block_on(cave_oplog::load_report(&file, ActorId(1)))?;
    let ex = cave_survey::extract(&doc);
    let placed = cave_survey::resolve(&ex.legs, &ex.fixed);
    // For each plotted leg: both placed stations, metres to feet,
    // half-width = (left + right) / 2 from ex.lruds, or 3 ft where unmeasured.
    // Shots excluded from the plot are skipped.
    legs_in_feet(&ex, &placed).map(|legs| Cave { legs })
}
```

The leg loop skips shots marked "exclude from plot". Station positions come from `placed.stations`.

- [ ] Commit

## Task 3: Draw passages on the graphics card

**Done when**
- [ ] A 1024 × 768 Stairstep picture renders with no window open
- [ ] A point on a passage is darker than bare paper; a point far away is exactly paper
- [ ] Drawing the same area whole or as four tiles gives the same pixels, within 1/255

The tile test matters most: it is what makes print match screen.

- [ ] Interface shared by screen and print:

```rust
#[repr(C)]
#[derive(Clone, Copy, bytemuck::Pod, bytemuck::Zeroable)]
pub struct View {
    pub origin_ft: [f32; 2],   // cave position of the picture's top-left
    pub ft_per_px: f32,
    pub px_per_in: f32,        // keeps ink the same thickness on paper
    pub lamp_ft: [f32; 2],
    pub lamp_dir: f32,
    pub lamp_on: f32,
}
impl Ink {
    pub fn new(device: &wgpu::Device, format: wgpu::TextureFormat, legs: &[Leg]) -> Self;
    pub fn draw(&self, queue: &wgpu::Queue, pass: &mut wgpu::RenderPass<'_>, view: &View);
}
pub fn render_image(legs: &[Leg], view: &View, w: u32, h: u32) -> Vec<u8>; // RGBA
```

- [ ] Shader core. Noise is keyed to cave position, never to screen position, so tiles join:

```wgsl
fn leg_dist(p: vec2f, l: Leg) -> f32 {
  let d = l.b.xy - l.a.xy;
  let t = clamp(dot(p - l.a.xy, d) / max(dot(d, d), 1e-6), 0.0, 1.0);
  return distance(p, l.a.xy + d * t) - mix(l.ra, l.rb, t);
}
fn wall(p: vec2f) -> f32 {            // below zero is passage
  var d = 1e9;
  for (var i = cell_start(p); i < cell_end(p); i++) { d = min(d, leg_dist(p, legs[cell_items[i]])); }
  return d + (fbm(p / 6.0) - 0.5) * 2.6;
}
```

`cell_*` read a grid of 20 ft squares built once on the processor. Each square lists the legs within 20 ft, so a pixel checks a handful, not all 108. Ink line, floor shading, rock stipple and the lamp cone are carried over from the art study.

- [ ] Commit

## Task 4: Native canvas beside web panels (Mac)

**Done when**
- [ ] Canvas shows Stairstep between a left and a right web panel
- [ ] Typing in a panel works, then dragging on the canvas works, with no extra click
- [ ] After 100 scripted resizes, canvas and its slot differ by at most 1 pixel
- [ ] Moving the window between two screens keeps it sharp

- [ ] The page reports its empty slot, and Rust moves the native view there:

```ts
const slot = document.querySelector('#canvas-slot')!;
const send = () => { const r = slot.getBoundingClientRect();
  invoke('place_canvas', { x: r.x, y: r.y, w: r.width, h: r.height }); };
new ResizeObserver(send).observe(slot); addEventListener('resize', send); send();
```

- [ ] `canvas/mac.rs`: make an `NSView` with a `CAMetalLayer`, add it above the web view, create the wgpu surface from it, all on the main thread. Flip y, since Mac counts from the bottom. Mouse, wheel and pinch go straight to Rust, not through the web page.
- [ ] Commit

**If this fails:** stop here and report. The fallback is native panels, and that is Nathan's call.

## Task 5: Measure the feel

**Done when**
- [ ] Panning and zooming the 48 × 36 in sheet: 99 of 100 frames under 16.7 ms
- [ ] Dragging the lamp: 95 of 100 updates on screen within 50 ms

- [ ] A scripted run replays 20 seconds of pan, zoom and lamp drag. It records time from input to finished frame and prints the figures
- [ ] Run it three times, and report the worst run
- [ ] Nathan tries it by hand. Numbers alone do not pass this task
- [ ] Commit

## Task 6: Full-size print

**Done when**
- [ ] A 48 × 36 in, 300 dpi PDF exports in under 60 seconds, using under 2 GB of memory
- [ ] A 100 ft bar at 1:250 measures 4.8 in in the PDF, within 0.01 in
- [ ] No tile seams at 400% zoom
- [ ] The title can be selected as text

The sheet is 14,400 × 10,800 pixels: 88 tiles of up to 1,350 × 1,350.

- [ ] Test the scale first:

```rust
#[test]
fn scale_is_true() {
    assert!((studio_export::feet_to_inches(100.0, 250.0) - 4.8).abs() < 1e-9);
}
pub fn feet_to_inches(ft: f64, ratio: f64) -> f64 { ft * 12.0 / ratio }
```

- [ ] Render each tile, compress it, write it to the PDF, and drop it before the next
- [ ] Add title and scale bar as vectors, with an embedded open-licence font
- [ ] Commit

## Task 7: Store-style Mac build

**Done when**
- [ ] The app runs in Apple's sandbox and opens Stairstep from Documents through the normal Open window
- [ ] It exports a PDF through the normal Save window
- [ ] It reopens the same cave after a restart
- [ ] No outside network connection is made

- [ ] Permissions, and no others:

```xml
<key>com.apple.security.app-sandbox</key><true/>
<key>com.apple.security.files.user-selected.read-write</key><true/>
<key>com.apple.security.files.bookmarks.app-scope</key><true/>
```

- [ ] Build, sign with the Apple Development certificate already on this Mac, run, and check the sandbox is really on
- [ ] List any private Apple names in the finished app. Some come with Tauri itself; record them

This cannot prove Apple will accept the app. Only a real submission can. Nothing is uploaded in this stage.

- [ ] Commit

## Task 8: Windows

**Done when**
- [ ] Tasks 4, 5 and 6 pass on a real Windows PC
- [ ] An MSIX package, the Microsoft Store format, installs and opens a cave

- [ ] `canvas/win.rs`: a child window placed above the web view, with the same `place_canvas` command
- [ ] Build on Windows, then run the Task 5 script there

**Needs Nathan:** a Windows PC with ordinary graphics. A build server can compile it but cannot judge the feel. If none is at hand, this task waits and Mac goes ahead.

## Task 10: Read a server cave

Added 2026-12-27. Runs before Task 9. Does not need Windows.

**Done when**, against a private copy of the CaveCAD server on this Mac with made-up caves only
- [x] Sign-in through the browser returns to CaveStudio, and survives a restart
- [x] The list shows the member's own cave and a shared one
- [x] Stairstep from the server draws the same 108 legs as the file
- [x] An edit made in CaveCAD reaches CaveStudio within 5 seconds (the live server is asked every 3)
- [x] After the connection is cut, it catches up with nothing lost or repeated
- [x] The server refuses every attempt to change a cave with a CaveStudio sign-in
- [x] An edit from a newer CaveCAD is refused with a clear message, and the last good copy still opens
- [x] It all works in the sandboxed build

Steps
- [x] In CaveCAD, on its own branch: a `studio` sign-in kind, the `cavestudio://auth` return link, and refusal of changes, with tests. Nathan approves before it goes near the live server
- [x] `crates/studio-sync`: sign-in exchange, cave list, full copy plus later edits, reconnecting
- [x] Open window: list of server caves
- [ ] Commit

## Task 9: Verdict

- [ ] `docs/stage-0-results.md`: every target, the measured figure, pass or fail, and what surprised us
- [ ] Recommendation: go on, go on with native panels, or rethink
- [ ] Nathan decides. Stage 1 gets its own plan

## Order

1, 2 and 3 in turn. Then 4 and 6 can go in either order. 5 follows 4. 7 follows 4 and 6. 8 follows 5 and 6. 10 follows 7. 9 is last.
