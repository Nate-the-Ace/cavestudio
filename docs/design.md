# CaveStudio design

Status: approved by Nathan, 2026-12-27. Section 5 was added later that day and awaits approval. Stage 0 is under way.

## 1. What it is

A desktop app that turns a `.cavecad` cave into a salon-quality map or poster. CaveCAD records the cave. CaveStudio is where the cartographer draws it beautifully.

- **For:** cave mappers making convention entries, grotto posters and expedition prints.
- **Goal:** a sheet good enough to enter in the NSS cartographic salon.
- **Sold as:** free to download with every tool open. A one-time purchase removes the watermark from exports. No subscription. No account is needed: caves stored on the computer always work. Invited CaveCAD members can also sign in and use their caves from the CaveCAD server (section 5).

**Rules that shape everything**

1. **No AI in the product.** Every effect is a tool with controls, or plain geometry worked out from the survey.
2. **The cartographer has the last word.** Anything placed automatically can be moved, changed or removed, and stays that way.
3. **CaveStudio never edits survey**, in this or any later version. The `.cavecad` file is never changed, and nothing is ever sent to a cave on the server.
4. **Sheets carry names and numbers only.** Scales are round ratios (1:100, 1:250), and drawn at exactly that ratio.
5. **Invented detail is never passed off as survey.** The app adds no floor detail on its own.

**Not in version 1:** shared editing, animation, tablets, plug-ins, opening other survey programs' files.

## 2. The tools

"Starts as" is what appears before the cartographer touches anything.

### Cave

| Tool | What the cartographer does | Starts as |
|---|---|---|
| **Place view** | Drops a plan, profile, section, lifted view or 3D view on the page | Plan at the largest round scale that fits |
| **Scale and turn** | Picks a round ratio, turns the view; north arrow and scale bar follow | North up |
| **Levels** | Drags passages between levels, renames, reorders, hides | Passages grouped by depth |
| **Wall shaper** | Pulls walls in or out, adds alcoves and pillars, sets roughness by stretch | Walls drawn in CaveCAD; otherwise estimated from left/right/up/down and marked "estimated" in the panel |
| **Look** | Picks Ink and wash, Watercolour, Expedition or Lamplight, then adjusts line weight, shading, texture, paper and depth colour. Depth colour has its own palette, range and key, the same on plan, profile and detail | Ink and wash |

### Layered passages

| Tool | What the cartographer does | Starts as |
|---|---|---|
| **Stacking** | Chooses solid or see-through for the whole map or one crossing; sets gap, shadow and dash strength | Solid, upper level on top |
| **Lifted view** | Drags to tilt, spread and turn the levels | Two or more levels, evenly spread |
| **Shafts** | Sets width, texture and drop labels | Every steep drop drawn as real passage |
| **Sheets** | Adds, names, copies, orders and deletes sheets on tabs along the bottom. Wall and ground edits, the cave name and the credits belong to the cave and show on every sheet; look, page size and words belong to each sheet, with a button that puts one look on all. Sends a selection to another sheet. A section kept on a sheet without a plan still shows its cut line on the plan, where it can be dragged | One sheet |
| **Level pages** | Turns on one page per level, others ghosted behind | Off: stacked on one page |

### Sections and profile

| Tool | What the cartographer does | Starts as |
|---|---|---|
| **Section line** | Draws a line across the map. The section appears, cutting every level under it, with rock thickness measured. Dragging the line updates it | Letters assigned in order (A – A′) |
| **Detail view** | Draws a square or round frame around part of a plan or profile. An enlarged copy appears with its own scale, joined by two straight lines: facing corners for square frames, outside tangents for round ones. Dragging either frame updates the copy and the lines | None |
| **Section shaper** | Reshapes the outline and floor | CaveCAD's drawn section if there is one; otherwise estimated |
| **Profile** | Places the cave from the side. Projected: turns the looking direction. Extended: picks the main route or one run, drawn on one line at the largest round scale that fits across the page (or a chosen scale, with the page grown to fit), or stacked in rows (fit the page, or 2 to 8) with every row and its tall scale on one shared left edge, and letters where one row carries on in the next; dragging a row's end moves the break. Sets its own round scale, named in the title when it differs from the plan. Names, symbols, ledges and cavers go on it like on the plan, and names, symbols and cavers stay with their passage when the view turns | Extended, the main route on one line. Stacked rows have their own starting sheet, without the plan. Projected faces the cave's longest side |

### Surface

| Tool | What the cartographer does | Starts as |
|---|---|---|
| **Ground** | Turns on the hillside around a profile; picks limestone, sandstone, shale or plain rock, its color, layer thickness, tilt and detail, and a paler hill behind; drags the side and bottom edges to show more or less rock; pulls points on the ground line up or down where the data is wrong, with a reach for how far each pull spreads. Touch-ups are kept in the project, never in the cave file, and show in every profile and in the topo. Rows far below the surface cut the rock short, or show the ground on every row | The elevation already in the CaveCAD file. If there is none, the cartographer downloads it or opens an elevation file |
| **Topo** | Draws contours over the cave, since the ground lies above it, with shaded relief beneath; sets interval, relief strength and color | Off |
| **Trees** | Plants pine, oak or juniper on the hillside, drags them along it, sets height, removes them | None |
| **Elevation scale** | Places a tall scale left or right of a profile, with level lines across it; sets steps, from the entrance or above sea level. It is as long as the profile | Beside every profile, measured from the entrance |

Downloads use the same USGS source as CaveCAD, which covers the United States. Elsewhere, the cartographer opens an elevation file.

### Drawing on the floor

| Tool | What the cartographer does | Starts as |
|---|---|---|
| **Floor brush** | Paints breakdown, cobbles, sand, clay, flowstone or water; sets size, density and variation | Areas already drawn in CaveCAD |
| **Line brush** | Draws ledges, slopes, rimstone and ceiling changes; tick marks follow the line | Lines already drawn in CaveCAD |
| **Water** | Marks a pool, stream or flooded passage; drags the water level up or down on the profile and every open passage below it fills; sets the depth bands and their colors. A key and the elevation scale show the bands | Water areas already drawn in CaveCAD |
| **Symbols** | Places, turns and sizes cave symbols | Symbols already placed in CaveCAD |
| **Pen and eraser** | Draws freehand ink with pressure; erases any art, including generated marks | Empty |

Strokes stop at passage walls unless that is turned off. "New variation" reshuffles a painted area; otherwise its marks never change by themselves.

### Cavers and light

| Tool | What the cartographer does | Starts as |
|---|---|---|
| **Cavers** | Adds any number to a section or profile; picks man, woman or heavy; walks them along the floor. No two stand alike: stance, arms, lean and gait vary a little from caver to caver, stay as they are once placed, and a button gives another | None; pose follows ceiling height and can be overridden |
| **Headlamps** | Drags the beam, sets brightness, width and warmth. The caver faces the way the lamp points, and the head tilts to match | On in large rooms, off elsewhere |

Cavers are drawn to the view's scale: 6 ft, 5 ft 6 in and 6 ft.

### Page

| Tool | What the cartographer does | Starts as |
|---|---|---|
| **Words** | Types titles and notes; passage names snap to a passage and slide along it | Cave name, length and depth |
| **Photos** | Picks from the cave's own photos, listed by station; one still on the phone shows as not there yet. Click or drag to place, corners resize, sides crop, zoom and slide the picture inside its frame; square or round; thin line, white border or none. A line, a number or both tie it to its station on plan and profile, with a wedge for the compass direction recorded with it. Dragging the mark moves it to another station on the sheet, never in the survey. One picture keeps one number on every sheet, and a sheet of photos is numbered on the plan. Shows dots per inch, marked below 150 | Empty; line to its station |
| **Frames** | Moves, resizes, aligns and stacks everything on the page | From the chosen template |
| **Title block** | Holds the cave name, surveyors, drafter and date once for the whole project. Every sheet that carries them follows; font, size, colour and place belong to each sheet. A long name shrinks to fit and long credits wrap. One sheet can break away with its own words | On every template sheet |
| **Furniture** | Adds north arrow, scale bar, symbol key and credits. The key lists only what the sheet uses | From the template |
| **Templates** | Starts from Salon, Grotto poster, Expedition or Blank; saves their own | Salon |
| **Salon check** | Shows which usual elements are missing | Name, north, scale bar, vertical control, dates, key, sections, cartographer |

## 3. How a session goes

1. Open a `.cavecad` file, or a cave from the CaveCAD server, and pick a template and paper size.
2. A complete, plain sheet appears.
3. Work on it directly: everything on the page can be selected, dragged and changed.
4. Export a print PDF or PNG.

Pages down the left, sheet in the middle, controls for the selected thing on the right, tools along the top. Undo covers everything, including look changes.

## 4. When the survey changes

The Studio file remembers which `.cavecad` it came from and keeps a copy of the cave as last used, so it opens even if the original moves.

- A server cave's copy stays current by itself while online. The sheet does not: it shows that changes are waiting.
- **Update map** previews what moved before applying it. It is never automatic.
- Art is attached to passages, not to page positions, so it moves with them.
- Art whose passage was deleted goes to a **Loose items** list. Nothing is dropped silently.

## 5. Caves on the CaveCAD server

Decided by Nathan, 2026-12-27: invited members only, and caves first, posters next.

**What a member sees.** Open shows two lists: On this computer, and CaveCAD. The second lists their own caves and those shared with them, with the owner's name. A server cave opens like any other, with its station photos. Buying CaveStudio does not include a CaveCAD account.

**How it works**

| Step | How | Exists today? |
|---|---|---|
| Sign in | In the web browser, with the CaveCAD account. The browser hands the app a one-time code | Built on a CaveCAD branch; not on the live server yet |
| List caves | Asks the server which caves this member may open | Yes |
| Get a cave | Latest full copy, then every edit after it | Yes |
| Stay current | One open connection per open cave; after a break, asks only for what it missed | Yes |
| Photos | Fetched when needed, then kept | Yes |
| Sync posters | Upload and download of `.cavestudio` files | No. New on the server, after stage 1 |

- **Read-only is enforced by the server.** CaveStudio gets its own kind of sign-in, and the server refuses any change to a cave from it. A mistake in CaveStudio then cannot alter a survey.
- **Offline first.** Each cave opens from its copy on the computer. The server only refreshes that copy.
- **Same path for both.** Local or server, a cave reaches the drawing tools as the same thing. No tool knows where it came from.
- **Written in Rust** (new part, **studio-sync**), not in the web panels. The sign-in is kept in the Mac Keychain or Windows Credential Manager.
- **Versions.** CaveCAD can add survey features before CaveStudio knows them. An edit CaveStudio cannot read stops the refresh and says to update CaveStudio. It never draws a half-read cave.
- **Network permission.** Apple's sandbox needs it for the panels anyway (stage 0 results). The app contacts the CaveCAD server only after someone signs in.

**Posters, when they sync.** A poster belongs to the person who made it and shows on their own computers. Sharing one poster between people is not planned. If it was changed on two computers while offline, both versions are kept.

**Server changes needed, all in the CaveCAD project:** the CaveStudio return link and sign-in kind, refusing changes from it, and later the poster store. Each is tested on a private copy of the server before the live one.

**To settle before release**
- Apple's rules on apps that offer Google sign-in, and on accounts, must be checked. Reviewers will need a working test account.
- If CaveCAD lets an owner forbid keeping a copy, CaveStudio must follow it.

## 6. How it is built

One native engine in Rust draws both screen and print, so they match. Menus and panels are web-based inside a small desktop shell (Tauri). Panels are solid and the canvas sits in its own rectangle, because see-through panels on Mac need a private Apple setting the App Store does not permit.

| Part | Job |
|---|---|
| **studio-doc** | The project: pages, frames, art, undo, saving |
| **studio-sync** | Sign-in, list of server caves, keeping copies current, later posters |
| **studio-cave** | Reads `.cavecad`; supplies levels, crossings, sections, profiles, ceiling heights |
| **studio-ink** | Turns shapes into art: walls, washes, floor marks, shadows, lamplight, figures |
| **studio-3d** | 3D and lifted views |
| **studio-page** | Layout, text, templates, scales, keys |
| **studio-view** | Screen canvas: zoom, selection, handles |
| **studio-export** | PDF and PNG, watermark |
| **studio-app** | Window, menus, panels, store purchase |

Each part is testable alone. Only studio-app knows about windows or stores, and only studio-sync about the server.

**Project file:** one `.cavestudio` file holding the project, the cave copy and photos. It has a version number, and newer versions always open older files. Saving writes a new file, then swaps it in, so a crash cannot destroy the last save.

**Print:** lines and text stay sharp at any size. Textures and light are drawn at 300 dpi, in tiles, so a 48 × 36 in sheet does not need huge memory.

**Privacy:** exports never include coordinates in hidden file data. Entrance location appears only if typed in.

## 7. License

**Changed by Nathan on 2026-12-31: CaveStudio moves to GPL-3.0-or-later.** The price was only ever meant to pay for hosting, and hosting is free. Every outside part it uses allows this. The rest of this section is the earlier closed-source plan, kept for the record.

- Separate private repository. Nothing from the *Craft projects or QCAD.
- Outside libraries must carry a permissive licence. An automatic check stops the build otherwise.
- CaveCAD's Rust modules may be reused. Nathan confirmed on 2026-12-27 that they are our own code, rewritten for our own engine, and that a closed licence for CaveStudio is fine.

## 8. When things go wrong

| Situation | What happens |
|---|---|
| `.cavecad` missing | Opens from the saved copy; offers to find the file |
| `.cavecad` damaged or too new | Says so; leaves the project untouched |
| No wall measurements | Draws a thin passage, marked "estimated" |
| Graphics card unsupported | Falls back to slower drawing |
| Export fails or disk is full | Removes the partial file; project is safe |
| Server unreachable | Works from the saved copy; refreshes when back online |
| Sign-in expired | Asks to sign in again; saved copies still open |
| No longer shared with this person | Their sheets and saved copy still open; no more updates |
| Server cave newer than CaveStudio understands | Keeps the last good copy; says to update CaveStudio |
| Store unreachable | A past purchase keeps working offline |

## 9. Order of work

Each stage gets its own plan and approval. A stage is done when Nathan can do its test using only the tools.

| Stage | Contents | Test |
|---|---|---|
| **0. Prove it** | Native canvas with web panels in one window on Mac and Windows; print-size drawing; a store-style build that opens a file; read a server cave | Measurements below are met |
| **1. First sheet** | Open a cave from the computer or, signed in, from the server, Salon and Blank templates, plan view, wall shaper, four looks, words, furniture, frames, undo, save, update map, watermarked export | Make a plain Pitfall sheet and print it |
| **2. Layers** | Poster sync, levels, stacking, shafts, level pages, lifted view, section line, section shaper, profile, detail view, elevation scale, ground, topo | Rebuild the Stairstep sheet, without floor marks or cavers |
| **3. Floor** | Floor brush, line brush, symbols, water, pen, eraser | Draw a floor plan by hand that beats the art study |
| **4. Life** | Cavers, headlamps, 3D view, photos, trees | Rebuild the Big Room section |
| **5. Release** | Remaining templates, salon check, purchase and clean export, store listings | Three other cave mappers each finish a sheet |

**Stage 0 passes if**, on a 48 × 36 in Stairstep sheet:
- panning and zooming hold 60 frames a second on Nathan's Mac
- a brush stroke or beam drag shows within 50 thousandths of a second
- a 300 dpi PDF exports in under a minute
- an edit made in CaveCAD reaches CaveStudio's copy within 5 seconds (the live server is asked every 3), and CaveStudio cannot change the cave
- panels and canvas stay aligned while the window is resized

If web panels and the native canvas will not share a window well, the panels are built natively too. The engine does not change.

## 10. Testing

- Geometry: known answers from the made-up test caves (Pitfall, Stairstep, Plumbline Pit).
- Art: drawn sheets compared with approved pictures, on Mac and Windows.
- Scale: measure exported PDFs and confirm 1:250 is 1:250.
- Files: every released version's sample files must still open.
- Sync: against a private copy of the CaveCAD server with made-up caves, including dropped connections, expired sign-in and refused changes.
- A real, complicated cave of Nathan's before stage 3 begins.

## 11. Decided

1. *(Replaced on 2026-12-31 by section 7: free, and open source.)* **App stores only.** The stores handle payment. No licence keys, no payment handling of our own. The website links to the stores.
2. **Mac first**, Windows in the same release if stage 0 goes well.
3. **Watermark** is a visible mark across free exports.

4. **Server access** is for invited CaveCAD members only. Caves and photos come down first; posters sync later. Survey never goes up.
5. **Salon targets**, from Nathan's notes on nine winning maps: hillside with trees (Laurel Caverns, Silvertip), topo (Sistema Cheve), depth color (Fisher Ridge), very dense detail (Sarah Furnace), pull-out details (Antelope Springs), tall elevation scale (Sunshine Canyon), water depth color (Taj Mahal), photos tied to the map (Slaughter Canyon).

**Density test.** Sarah Furnace has 10 miles of passage on one sheet. Before release, a maze of that size must open, pan smoothly and print sharply.

**Still open:** the current salon rules.
