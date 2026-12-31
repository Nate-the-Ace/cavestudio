#!/bin/sh
# Tests studio-sync against a private, throwaway copy of the CaveCAD server. Only committed files are copied, so no
# settings or data come along, and nothing is written to the CaveCAD project.
set -e
cd "$(dirname "$0")/.."
from="${CAVECAD:-../cavecad-rs}"
copy=$(mktemp -d)
trap 'rm -rf "$copy"' EXIT
git -C "$from" archive "${CAVECAD_REF:-feat/cavestudio-signin}" apps/server | tar -x -C "$copy"
app="$PWD/${APP:-out/CaveStudio.app}/Contents/MacOS/CaveStudio"
[ -x "$app" ] || { echo "run tools/mac-app.sh first"; exit 1; }
STUDIO_APP="$app" CAVECAD_SERVER="$copy/apps/server" cargo test -p studio-sync -- --include-ignored --nocapture "$@"
