#!/usr/bin/env python3
"""Writes THIRD-PARTY-NOTICES.txt: every part made by others that is inside the Mac and Windows apps, with its licence.
Run it after any change to Cargo.lock. `--check` only says whether the file is current."""
import json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "THIRD-PARTY-NOTICES.txt"
TARGETS = ["aarch64-apple-darwin", "x86_64-apple-darwin", "x86_64-pc-windows-msvc", "aarch64-pc-windows-msvc"]
LICENCE = re.compile(r"^(licen[cs]e|copying|copyright|notice|unlicense)", re.I)


def run(*a):
    return subprocess.run(a, cwd=ROOT, check=True, capture_output=True, text=True).stdout


shipped = set()
for t in TARGETS:
    tree = run("cargo", "tree", "--locked", "-p", "cavestudio", "--target", t, "-e", "normal,no-proc-macro", "--prefix", "none", "--format", "{p}")
    shipped |= {tuple(l.split()[:2]) for l in tree.splitlines() if l}
meta = json.loads(run("cargo", "metadata", "--locked", "--format-version", "1"))
packages = sorted((p for p in meta["packages"] if (p["name"], "v" + p["version"]) in shipped and (p["source"] or "").startswith("registry")), key=lambda p: (p["name"], p["version"]))

HERE = Path(__file__).resolve().parent / "licences"
# for a part that ships no licence text: the standard one, simplest first
PREFER = ["MIT", "BSD-3-Clause", "Apache-2.0"]

texts = {}
for p in packages:
    folder = Path(p["manifest_path"]).parent
    files = sorted(f for f in folder.iterdir() if LICENCE.match(f.name) and f.is_file())
    if (folder / "LICENSES").is_dir():
        files += sorted((folder / "LICENSES").iterdir())
    if not files:
        kind = next(k for k in PREFER if k in (p["license"] or ""))  # stops here if none fits: look into it
        by = ", ".join(p["authors"]) or f"the authors of {p['name']}"
        text = f"Copyright (c) {by}\n\n" + (HERE / f"{kind}.txt").read_text().strip()
        texts.setdefault(text, []).append(f"{p['name']} {p['version']}")
    for f in files:
        text = "\n".join(l.rstrip() for l in f.read_text(errors="replace").strip().splitlines())
        texts.setdefault(text, []).append(f"{p['name']} {p['version']}")

rule = "=" * 78
out = ["CaveStudio includes the parts below, made by others and used under their own licences.", ""]
for p in packages:
    out.append(f"{p['name']} {p['version']} - {p['license'] or 'see its licence'} - {p['repository'] or 'https://crates.io/crates/' + p['name']}")
mpl = [p for p in packages if "MPL" in (p["license"] or "")]
for p in mpl:
    out += ["", f"{p['name']} is covered by the Mozilla Public License 2.0. It is used unchanged. Its source code is free from", f"https://crates.io/api/v1/crates/{p['name']}/{p['version']}/download and from {p['repository']}"]
out += ["", rule, "The Rust standard library - MIT OR Apache-2.0 - https://github.com/rust-lang/rust", rule, (HERE / "rust-library.txt").read_text().strip()]
out += ["", rule, "Lucide icons - ISC and MIT - https://lucide.dev", rule, (HERE / "Lucide.txt").read_text().strip()]
for text, names in sorted(texts.items(), key=lambda kv: kv[1]):
    out += ["", rule, "\n".join(names), rule, text]
body = "\n".join(out) + "\n"
print(f"{len(packages)} parts, {len(texts)} licence texts, MPL: {[p['name'] for p in mpl]}")
if "--check" in sys.argv:
    sys.exit(0 if OUT.exists() and OUT.read_text() == body else "THIRD-PARTY-NOTICES.txt is out of date: run tools/notices.py")
OUT.write_text(body)
