# Stage 0 results

Measured 2026-12-27 on Nathan's Mac (Apple M5, one 60 Hz screen).

| Target | Measured | Result |
|---|---|---|
| Licence gate blocks a GPL package | Blocked in a trial copy | Pass |
| Licence gate passes for the app | Five MPL-2.0 parts that come with Tauri allowed by name, decided 2026-12-27. Only `option-ext` is in the app | Pass |
| Read Stairstep, file unchanged | 108 legs, 246 ft deep, same bytes | Pass |
| Print tiles match the whole picture | Within 1 of 255 | Pass |
| Canvas stays in its slot, 100 resizes | 0.00 px off | Pass |
| Type in a panel, then use the canvas, no extra click | Works, both ways, twice | Pass |
| Moving between two screens stays sharp | Only one screen attached | **Not tested** |
| Pan and zoom, 99 of 100 frames on time | No missed refresh in 3 runs, nor in a 1460 x 1114 point canvas | Pass |
| Lamp drag, 95 of 100 within 50 ms | 21.7 ms; 27.7 ms in the large window | Pass |
| Detail window drag | 21.2 ms; 26.3 ms in the large window | Pass |
| Feel by hand | | **Waiting on Nathan** |
| 48 x 36 in, 300 dpi PDF under 60 s and 2 GB | 1.3 s, 0.57 GB, 14 MB file | Pass |
| 100 ft at 1:250 is 4.8 in, within 0.01 | 4.800 in | Pass |
| No tile seams | Seam strips differ no more than strips elsewhere | Pass |
| Title is selectable text | Read back by the Mac's PDF viewer | Pass |
| Runs in Apple's sandbox | Yes, with one permission more than planned | Pass, see below |
| Open, export and reopen in the sandbox | Open window appears; nothing has been chosen in it yet | **Waiting on Nathan** |
| No outside connection | None seen from the app itself; Apple's web helper was not checked | Partly tested |
| Windows | No PC | **Not started** |

Times to a finished picture stop when the graphics card is done. The screen shows it at its next refresh, up to 16.7 ms
later. The speed runs change the view directly, not through a real mouse. The cave is small (108 legs); a very large cave
is not measured.

## What surprised us

- **Sandbox needs the outgoing network permission.** Without `com.apple.security.network.client`, Apple's web view crashes
  and the panels stay blank. A copy with only that permission added had no crashes. The page's own rules still block
  outside addresses.
- **The web page runs behind the title bar.** The canvas was 32 points too high until that was allowed for.
- **Private Apple names come with Tauri.** wry sets `fullScreenEnabled` and `allowsPictureInPictureMediaPlayback`; tao has
  `_wantsKeyDownForEvent:`. `drawsBackground` is in the file but only used for see-through or coloured windows, which we
  do not have. Only a real submission shows whether Apple objects.
- The test page is plain JavaScript, not TypeScript, so the trial needs no web build tools.
- The print font, STIX Two Text, is under the SIL Open Font License. Its full text must ship with the app.

## Task 10, reading part: caves from the CaveCAD server (2026-12-27)

Run with `tools/sync-check.sh`, against a throwaway copy of the server on this Mac with made-up people and caves. The live server was not contacted and the CaveCAD project was not changed.

| Check | Result |
|---|---|
| List shows own cave, shared cave with owner's name, nothing to a stranger | Pass |
| Stairstep from the server has the same 108 legs as the file | Pass |
| Edit arrives, server holding the line | 0.04 s at worst of 5 |
| Edit arrives, server polled | 3.06 s at worst of 5 |
| Server stopped and restarted, 25 edits made meanwhile | All arrive; copy identical to CaveCAD's |
| Closed, edited elsewhere, reopened from the saved copy | Catches up; identical |
| Edit with an unknown survey kind | Refused with "needs a newer version"; last good copy still opens |
| Wrong sign-in; cave not shared | Clear error for each |
| Sandboxed app: draws the cave, leaves the sheet alone on an edit, updates on Update map | Pass |

- CaveCAD's deployment notes set the live server to polling. Edits there will take about 3 seconds, not the 2 in the design.
- An HTTP library default bundled certificates under a licence outside the allowed list. The Mac's own are used instead.

## Task 10, sign-in part (2026-12-27)

CaveCAD change: branch `feat/cavestudio-signin`, commit `c7e546dc`, checked out at `../cavecad-rs-studio`. Not pushed, not merged, not on the live server. Same test script, same private server.

| Check | Result |
|---|---|
| Emailed-code sign-in returns to CaveStudio by its own link | Pass, in the sandboxed app |
| Still signed in after a restart (Mac Keychain) | Pass |
| Sign out ends it on the server, clears the Keychain and removes the saved copies | Pass |
| Stolen link, reused code, link from another sign-in | Refused |
| CaveStudio code used to get a full CaveCAD sign-in | Refused |
| 28 kinds of change, asked by the cave's own owner | All refused |
| Taken off a cave while it is open | Updates stop with a message; saved copy stays |
| CaveCAD server's own tests | 193 of 193 |

- CaveStudio sign-ins have their own table. If the server is put back to an older version, they stop working rather than turning into full ones.
- CaveStudio is not registered as a device: CaveCAD would have shared locked caves' keys with it.
- The app shows nothing about CaveCAD until `base()` in `app/src-tauri/src/server.rs` names the live server. Do that only after the live server has the change: an older one would sign the person in to the website instead.
- Not tested: a real Google sign-in (only that it remembers CaveStudio asked), and the app opening the browser itself (the test plays the browser).

## Task 10, photo part (2026-12-27)

Same script, same private server, made-up pictures only.

| Check | Result |
|---|---|
| Photos listed with station and caption, in survey order | Pass |
| JPEG, PNG and HEIC shown; a sideways phone photo comes out upright | Pass |
| Picture that does not match its fingerprint, or in a cave not shared | Refused |
| Photo still on the phone | Empty frame; asked for again every 30 seconds |
| Server off: cave and photos already seen still open | Pass |
| Print-size picture, up to 4096 across, upright and without where it was taken | Pass |
| Station position, compass heading and photographer come with each photo | Position and heading tested; photographer not |
| Photo taken out of the cave | Leaves the page and this computer |
| Sign out | Removes them all |

- A photo is fetched when scrolled into view, not when the cave opens: a big cave could hold gigabytes. One never scrolled to is not there offline.
- The original is kept beside a 480-pixel copy. The small copy carries no location; the original keeps whatever the phone wrote.
- Four pictures are read at a time, to limit memory. Not measured with hundreds of large photos.
- Not done: video clips, photos beside a `.cavecad` file on this computer (the sandbox grants the file, not its folder), and putting a photo on the app's own sheet (the interface mockup shows how it will work).

## Notices

`THIRD-PARTY-NOTICES.txt` lists the 233 parts made by others in the Mac and Windows apps, with their licences, the font and the Rust library. `tools/notices.py` writes it, and the app build stops if it is out of date. It is a draft: to be read through before release, and the app still needs a place to show it.
