#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null; then echo 'Node.js 22+ required (https://nodejs.org/)'; exit 1; fi
if [ ! -f dist/index.html ]; then
  npm ci --ignore-scripts --no-fund --no-audit
  npm run build
fi
exec node local.mjs "$@"
