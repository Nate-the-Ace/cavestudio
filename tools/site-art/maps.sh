#!/usr/bin/env bash
# Makes the website's still maps again (maps.js), the picture of the app and the picture shown with shared links, into site/ or the folder given: needs the interface served on 127.0.0.1:8792, Chrome, magick and cwebp.
set -euo pipefail
cd "$(dirname "$0")"; T=$(mktemp -d); I="${1:-../../site}/img"; at='http://127.0.0.1:8792/app/ui/index.html?sample='
one() { WAIT=3000 node shoot.mjs "$at$2&cave=deep" "$T/x-$1.png" 1300 900 .3 "return await (await import('/tools/site-art/maps.js')).MAPS['$1'](2400)" > "$T/$1.txt"; grep -o 'data:image/jpeg;base64,[A-Za-z0-9+/=]*' "$T/$1.txt" | head -1 | cut -d, -f2 | base64 -d > "$T/$1.jpg"; cwebp -quiet -q 82 "$T/$1.jpg" -o "$I/$1.webp"; }
one ink project & one water photos & one expedition project & wait
one night project & one blueprint project & one rows caver & wait
one profile project & WAIT=4000 node shoot.mjs "${at}project&cave=deep" "$T/app.png" 1440 900 1.8 "await (await import('/tools/site-art/maps.js')).MAPS.ink(300); await new Promise((r) => setTimeout(r, 1500))" > /dev/null & wait
cwebp -quiet -q 84 "$T/app.png" -o "$I/app.webp"; magick "$T/ink.jpg" -resize x570 -bordercolor '#1d1b19' -border 10 -background '#c9cdca' -gravity center -extent 1200x630 -quality 88 "$I/share.jpg"
echo "The big room's place on its sheet, for .spot in site/index.html: $(grep -o '[0-9.]*,[0-9.]*,[0-9.]*,[0-9.]* data' "$T/rows.txt" | cut -d' ' -f1)"; rm -r "$T"
