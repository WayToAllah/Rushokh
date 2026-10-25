#!/usr/bin/env bash
# rasokh-v2-import-legacy <instance> [--commit] [--force]
# Copies the old site's data (SQLite) into the instance's database.
#   without --commit: a full trial inside a transaction that is rolled back, and prints the reconciliation report
#   --commit: the actual import (refuses a database that already has users, unless --force which wipes it first)
# The old database is never modified: we read from a consistent snapshot taken while the old site keeps running.
set -euo pipefail
INSTANCE="${1:?usage: rasokh-v2-import-legacy <instance> [--commit] [--force]}"; shift
set -a; . "/etc/rasokh/$INSTANCE.env"; set +a
SRC="${LEGACY_DB:-/opt/rasokh/app/db/rasokh.db}"
REPO="/opt/rasokh/v2-$INSTANCE/repo"
STATE="/var/lib/rasokh-v2/$INSTANCE"
[ -r "$SRC" ] || { echo "old database not found: $SRC (set LEGACY_DB=/path/to/rasokh.db)"; exit 1; }
mkdir -p "$STATE"
snap="$STATE/legacy-$(date +%Y-%m-%d_%H-%M-%S).db"
node -e 'const { DatabaseSync } = require("node:sqlite"); const d = new DatabaseSync(process.argv[1], { readOnly: true }); d.exec(`VACUUM INTO '"'"'${process.argv[2]}'"'"'`);' "$SRC" "$snap"
chown rasokh:rasokh "$snap"; chmod 600 "$snap"
echo "snapshot: $snap"
cd "$REPO"
setpriv --reuid=rasokh --regid=rasokh --init-groups env HOME="/opt/rasokh/v2-$INSTANCE" PATH="$PATH" npm run -s import:legacy -- "$snap" "$@"
