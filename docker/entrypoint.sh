#!/bin/sh
set -eu
if [ "${ZHIYUAN_SKIP_PREFLIGHT:-}" != "1" ]; then
  node --conditions=react-server --import tsx scripts/preflight.ts
fi
node --conditions=react-server --import tsx scripts/migrate.ts
node --conditions=react-server --import tsx scripts/seed.ts
exec node node_modules/next/dist/bin/next start -H 0.0.0.0 -p 3000
