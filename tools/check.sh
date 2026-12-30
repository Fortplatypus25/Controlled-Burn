#!/bin/sh
# syntax check of all game modules (node only checks .mjs files strictly as modules)
cd "$(dirname "$0")/.." && d=$(mktemp -d) && for f in game/js/*.js; do cp "$f" "$d/$(basename "$f" .js).mjs"; node --check "$d/$(basename "$f" .js).mjs" 2>&1 | head -5; done; rm -r "$d"
node "$(dirname "$0")/imports.mjs"
