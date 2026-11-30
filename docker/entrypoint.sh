#!/bin/sh
set -eu
node --conditions=react-server --import tsx scripts/migrate.ts
node --conditions=react-server --import tsx scripts/seed.ts
exec node node_modules/next/dist/bin/next start -H 0.0.0.0 -p 3000
