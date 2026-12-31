#!/usr/bin/env bash
# Publishes site/ to cavestudio.app on Cloudflare.   tools/site-cloud/deploy.sh          put the site live
#                                                    tools/site-cloud/deploy.sh list     the addresses gathered so far
set -euo pipefail
cd "$(dirname "$0")"; node test.mjs
w() { npx --yes wrangler@4.177.0 "$@"; }
if [ "${1:-}" = list ]; then w d1 execute cavestudio-list --remote --command 'SELECT email, at FROM addresses ORDER BY at'; else w deploy; fi
