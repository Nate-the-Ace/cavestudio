#!/bin/sh
# Opens a working copy that redraws whenever crates/studio-ink/src/ink.wgsl is saved.
set -e
cd "$(dirname "$0")/.."
cargo build -p cavestudio
app=out/live/CaveStudio.app
mkdir -p "$app/Contents/MacOS"
cp target/debug/cavestudio "$app/Contents/MacOS/CaveStudio"
cat > "$app/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>CaveStudio</string>
  <key>CFBundleIdentifier</key><string>app.cavestudio.desktop</string>
  <key>CFBundleExecutable</key><string>CaveStudio</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>NSHighResolutionCapable</key><true/>
</dict></plist>
P
codesign --force --sign - "$app"
exec "$app/Contents/MacOS/CaveStudio"
