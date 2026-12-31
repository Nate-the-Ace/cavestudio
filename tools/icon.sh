#!/bin/sh
# Draws the app icon in every size from the logo in docs/prototypes/logos.js. Run it again after changing the logo.
set -e
cd "$(dirname "$0")/.."
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
to=app/src-tauri/icons
cp docs/prototypes/logos.js "$work/logos.mjs"
node --input-type=module -e "
import { logo } from '$work/logos.mjs'; import { writeFileSync } from 'node:fs';
writeFileSync('$to/icon.svg', logo('Headlamp S', 'Paper', 1024)); writeFileSync('$to/icon-small.svg', logo('Headlamp S', 'Paper', 1024, false));" # no grid where it would only blur
cat > "$work/draw.swift" <<'S'
import AppKit
let a = CommandLine.arguments
for size in [16, 32, 48, 64, 128, 256, 512, 1024] {
  let art = NSImage(contentsOfFile: "\(a[1])/icon\(size < 64 ? "-small" : "").svg")!
  let map = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: map); NSGraphicsContext.current!.imageInterpolation = .high
  art.draw(in: NSRect(x: 0, y: 0, width: size, height: size)); NSGraphicsContext.current!.flushGraphics()
  try! map.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(a[2])/\(size).png"))
}
S
swift "$work/draw.swift" "$to" "$work"
cp "$work/1024.png" "$to/icon.png"
set="$work/icon.iconset"; mkdir "$set"
for s in 16 32 128 256 512; do cp "$work/$s.png" "$set/icon_${s}x$s.png"; cp "$work/$((s * 2)).png" "$set/icon_${s}x$s@2x.png"; done
iconutil -c icns "$set" -o "$to/icon.icns"
# Windows: one file holding a PNG for each size
python3 - "$work" "$to/icon.ico" <<'P'
import struct, sys
sizes = [16, 32, 48, 64, 128, 256]
art = [open(f"{sys.argv[1]}/{s}.png", "rb").read() for s in sizes]
at, head = 6 + 16 * len(art), struct.pack("<3H", 0, 1, len(art))
for s, a in zip(sizes, art):
    head += struct.pack("<4B2H2I", s % 256, s % 256, 0, 0, 1, 32, len(a), at)
    at += len(a)
open(sys.argv[2], "wb").write(head + b"".join(art))
P
echo "drew $to"
