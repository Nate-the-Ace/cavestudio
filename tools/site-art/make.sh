#!/usr/bin/env bash
# Makes the website's moving cavers again, into site/ or the folder given: needs the interface served on 127.0.0.1:8792, Chrome, magick and cwebp.
set -euo pipefail
cd "$(dirname "$0")"; T=$(mktemp -d)
for p in caver:shaft project:sections; do WAIT=5000 node shoot.mjs "http://127.0.0.1:8792/app/ui/index.html?sample=${p%%:*}&cave=deep" "$T/x.png" 1200 800 1 "return await (await import('/tools/site-art/art.js')).${p##*:}()" > "$T/${p##*:}.txt" & done; wait
python3 pack.py "$T" "${1:-../../site}"; rm -r "$T"
