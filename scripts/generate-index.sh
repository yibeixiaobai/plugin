#!/usr/bin/env bash
set -euo pipefail

MARKET_DIR="$(cd "$(dirname "$0")/.." && pwd)"
WINKOO_DIR="${WINKOO_DIR:-/Users/crcc/Documents/winkoo}"
TITLE="${MARKET_TITLE:-My Winkoo Plugin Market}"
DESCRIPTION="${MARKET_DESCRIPTION:-Custom Winkoo plugin marketplace.}"

if [ ! -d "$WINKOO_DIR/apps/plugin-market-generator" ]; then
  echo "Error: WINKOO_DIR not found or missing apps/plugin-market-generator: $WINKOO_DIR" >&2
  exit 1
fi

pnpm --dir "$WINKOO_DIR" --filter @winkoo/plugin-market-generator start \
  --input "$MARKET_DIR/plugins.txt" \
  --output "$MARKET_DIR/index.json" \
  --title "$TITLE" \
  --description "$DESCRIPTION" \
  --categories "$MARKET_DIR/categories.json"
