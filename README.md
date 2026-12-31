# CaveStudio

Salon maps, posters and expedition prints from [CaveCAD](https://cavecad.com) `.cavecad` files. CaveStudio only reads the survey; it never changes it.

In the making: it works, but no release is out yet. News is at [cavestudio.app](https://cavestudio.app).

## Look at it in a browser

The interface runs with a sample cave in a browser that has WebGPU. From this folder:

```bash
python3 -m http.server 8792 --bind 127.0.0.1
```

Then open <http://127.0.0.1:8792/app/ui/index.html?sample=project>.

## Where things are

- `app/ui`: the interface
- `app/src-tauri`: the Mac app around it (built by `tools/mac-app.sh`)
- `crates`: reading caves, keeping sheets, drawing, export, and the connection to CaveCAD's server
- `site`, `tools/site-cloud`: the website
- `docs/design.md`, `docs/stage-1-plan.md`: what it is and how it is built

Run `cargo test` for the checks. `cargo deny check licenses sources` must pass before a change to the dependencies is committed.

## License

Free software under the GNU General Public License, version 3 or later: see `LICENSE`. The parts made by others are listed in `THIRD-PARTY-NOTICES.txt`.
