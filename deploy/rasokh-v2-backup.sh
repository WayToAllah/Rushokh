#!/usr/bin/env bash
# rasokh-v2-backup <instance>: a daily full database backup (pg_dump custom format), keeps the last 14 days.
# If /etc/rasokh/backup-hook.sh exists it's called with the file path, to copy it off the server (rclone, s3, ...).
# Restore: sudo -u postgres pg_restore --clean --if-exists -d <db> <file>
set -euo pipefail
INSTANCE="${1:?usage: rasokh-v2-backup <instance>}"
set -a; . "/etc/rasokh/$INSTANCE.env"; set +a
DIR="/var/backups/rasokh/$INSTANCE"
DB_NAME=$(node -e 'console.log(new URL(process.argv[1]).pathname.slice(1))' "$DATABASE_URL")
mkdir -p "$DIR"; chmod 700 "$DIR"
file="$DIR/daily-$(date +%Y-%m-%d).dump"
runuser -u postgres -- pg_dump -Fc "$DB_NAME" > "$file.tmp" && mv "$file.tmp" "$file"
# A backup is only useful if it can be read back: list its contents as a quick check
runuser -u postgres -- pg_restore --list < "$file" >/dev/null
ls -1t "$DIR"/daily-*.dump | tail -n +15 | xargs -r rm -f
[ -x /etc/rasokh/backup-hook.sh ] && /etc/rasokh/backup-hook.sh "$file"
echo "✅ backup $file ($(du -h "$file" | cut -f1))"
