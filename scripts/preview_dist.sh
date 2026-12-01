#!/usr/bin/env bash
# Serve the production build the way Cloudflare does — under the /alfacat
# prefix. Astro emits absolute paths like /alfacat/watchlist.js, so serving
# dist/ at the web root 404s every asset. The dev server is the normal way to
# preview; this exists for checking the real built output.
set -euo pipefail
PROJECT="$(cd "$(dirname "$0")/.." && pwd)"
STAGE="$PROJECT/.preview"
rm -rf "$STAGE/alfacat"
mkdir -p "$STAGE/alfacat"
rsync -a --delete "$PROJECT/dist/" "$STAGE/alfacat/"
exec npx -y serve "$STAGE" -l 4399
