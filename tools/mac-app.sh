#!/bin/sh
# Builds out/CaveStudio.app the way the App Store needs it: sandboxed and signed. Uploads nothing.
set -e
cd "$(dirname "$0")/.."
# DEBUG=1 adds the Debug menu, to try the app as bought and as not bought; never for the store
cargo build --release -p cavestudio --features "tauri/custom-protocol${DEBUG:+,debug-purchase}"
app="${APP:-out/CaveStudio.app}" # another place while the usual one is open
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp target/release/cavestudio "$app/Contents/MacOS/CaveStudio"
python3 tools/notices.py --check
cp THIRD-PARTY-NOTICES.txt "$app/Contents/Resources/"
cp app/src-tauri/icons/icon.icns "$app/Contents/Resources/"
cat > "$app/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>CaveStudio${DEBUG:+ Debug}</string>
  <key>CFBundleIdentifier</key><string>app.cavestudio.desktop</string>
  <key>CFBundleExecutable</key><string>CaveStudio</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleIconFile</key><string>icon</string>
  <key>CFBundleShortVersionString</key><string>0.0.1</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>CFBundleURLTypes</key><array><dict>
    <key>CFBundleURLName</key><string>app.cavestudio.desktop</string>
    <key>CFBundleURLSchemes</key><array><string>cavestudio</string></array>
  </dict></array>
  <key>LSMinimumSystemVersion</key><string>26.0</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.graphics-design</string>
  <key>NSHighResolutionCapable</key><true/>
</dict></plist>
P
codesign --force --options runtime --entitlements app/src-tauri/store.entitlements --sign "${SIGN:-Apple Development}" "$app"
codesign --verify --strict "$app" && echo "built $app"
