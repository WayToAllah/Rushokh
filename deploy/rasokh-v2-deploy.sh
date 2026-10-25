#!/usr/bin/env bash
# rasokh-v2-deploy <instance> [--skip-ci]
#
# Deploys the latest commit of the instance's branch, only after GitHub CI passed on it:
#   1) build in the repo checkout (the running site is untouched meanwhile)
#   2) database backup, then migrations
#   3) the build becomes a new release folder; the "current" link switches to it atomically; restart
#   4) if /api/health doesn't answer with the new release id, switch back to the previous release
# Runs every 2 minutes from rasokh-v2-deploy@<instance>.timer. Log: journalctl -u rasokh-v2-deploy@<instance>
set -euo pipefail

INSTANCE="${1:?usage: rasokh-v2-deploy <instance> [--skip-ci]}"
SKIP_CI=0
[ "${2:-}" = "--skip-ci" ] && SKIP_CI=1

CONF="/etc/rasokh/$INSTANCE.env"
ROOT="/opt/rasokh/v2-$INSTANCE"
REPO="$ROOT/repo"
STATE="/var/lib/rasokh-v2/$INSTANCE"
BACKUPS="/var/backups/rasokh/$INSTANCE"
APP_USER=rasokh
API="https://api.github.com/repos/WayToAllah/Rushokh"
WORKFLOW=".github/workflows/ci.yml"
KEEP_RELEASES=5
KEEP_PREDEPLOY_BACKUPS=10

[ -r "$CONF" ] || { echo "missing $CONF (run deploy/setup.sh first)"; exit 1; }
set -a
# shellcheck disable=SC1090
. "$CONF"
set +a
: "${RASOKH_BRANCH:?RASOKH_BRANCH missing in $CONF}" "${PORT:?PORT missing in $CONF}" "${DATABASE_URL:?}"

mkdir -p "$STATE" "$BACKUPS"
exec 9>"$STATE/lock"
flock -n 9 || exit 0

as_app() { setpriv --reuid="$APP_USER" --regid="$APP_USER" --init-groups env HOME="$ROOT" PATH="$PATH" "$@"; }
short() { echo "${1:0:7}"; }
say_once() {
  local key="$1"; shift
  if [ "$(cat "$STATE/last" 2>/dev/null)" != "$key" ]; then echo "$*"; echo "$key" > "$STATE/last"; fi
}
healthy() {
  local want="$1"
  for _ in $(seq 1 30); do
    if curl -fsS -m 3 "http://127.0.0.1:$PORT/api/health" 2>/dev/null | grep -q "\"version\":\"$want\""; then return 0; fi
    sleep 2
  done
  return 1
}

current=""
[ -L "$ROOT/current" ] && current=$(basename "$(readlink -f "$ROOT/current")")
latest=$(as_app git -C "$REPO" ls-remote origin "refs/heads/$RASOKH_BRANCH" 2>/dev/null | cut -f1) || latest=""
[ -n "$latest" ] || { say_once unreachable "⚠️  GitHub unreachable, will retry."; exit 0; }
[ "$latest" = "$current" ] && exit 0
grep -qx "$latest" "$STATE/failed" 2>/dev/null && exit 0

if [ "$SKIP_CI" = 0 ]; then
  ci=$(curl -fsS -m 20 -H "Accept: application/vnd.github+json" "$API/actions/runs?head_sha=$latest&event=push" 2>/dev/null \
    | node -e '
        let s = "";
        process.stdin.on("data", (d) => (s += d)).on("end", () => {
          try {
            const runs = (JSON.parse(s).workflow_runs || []).filter((r) => r.path === process.argv[1]);
            if (!runs.length) return console.log("pending");
            const last = runs.sort((a, b) => b.run_attempt - a.run_attempt || b.id - a.id)[0];
            if (last.status !== "completed") return console.log("pending");
            console.log(last.conclusion === "success" ? "success" : "failure");
          } catch { console.log("pending"); }
        });' "$WORKFLOW") || ci=pending
  case "$ci" in
    pending) say_once "$latest pending" "⏳ new version $(short "$latest"), waiting for GitHub CI."; exit 0 ;;
    failure) echo "$latest" >> "$STATE/failed"; echo "❌ CI failed on $(short "$latest"); not deploying. Still on $(short "${current:-none}")."; exit 0 ;;
  esac
fi

echo "🔨 building $(short "$latest") ($RASOKH_BRANCH)"
as_app git -C "$REPO" fetch -q origin "$RASOKH_BRANCH"
as_app git -C "$REPO" checkout -q --force --detach "$latest"
if [ ! -d "$REPO/node_modules" ] || [ "$(cat "$STATE/lockhash" 2>/dev/null)" != "$(sha256sum "$REPO/package-lock.json" | cut -d' ' -f1)" ]; then
  (cd "$REPO" && as_app npm ci --include=dev --no-audit --no-fund --loglevel=error)
  sha256sum "$REPO/package-lock.json" | cut -d' ' -f1 > "$STATE/lockhash"
fi
if ! (cd "$REPO" && as_app env RELEASE_ID="$latest" NEXT_TELEMETRY_DISABLED=1 npm run build >"$STATE/build.log" 2>&1); then
  echo "$latest" >> "$STATE/failed"
  echo "❌ build failed for $(short "$latest"); site untouched. Last lines:"; tail -n 30 "$STATE/build.log"
  exit 1
fi

# Backup before migrations (custom format: restore with pg_restore)
DB_NAME=$(node -e 'console.log(new URL(process.argv[1]).pathname.slice(1))' "$DATABASE_URL")
dump="$BACKUPS/predeploy-$(date +%Y-%m-%d_%H-%M)-$(short "$latest").dump"
runuser -u postgres -- pg_dump -Fc "$DB_NAME" > "$dump"
ls -1t "$BACKUPS"/predeploy-*.dump 2>/dev/null | tail -n +$((KEEP_PREDEPLOY_BACKUPS + 1)) | xargs -r rm -f

# Migrations are additive by policy (new tables/columns only), so the previous release keeps working if we roll back
(cd "$REPO" && as_app npm run -s db:migrate)

release="$ROOT/releases/$latest"
rm -rf "$release"
cp -a "$REPO/.next/standalone" "$release"
chown -R "$APP_USER:$APP_USER" "$release"
ln -sfn "$release" "$ROOT/current.tmp" && mv -T "$ROOT/current.tmp" "$ROOT/current"
systemctl restart "rasokh-v2@$INSTANCE"

if healthy "$latest"; then
  echo "✅ $INSTANCE is now on $(short "$latest"): $(as_app git -C "$REPO" log -1 --format=%s "$latest")"
  echo "$latest ok" > "$STATE/last"
  # Keep the server-side scripts and units in step with the release (copy then rename: a running script keeps its old file)
  for f in deploy backup import-legacy; do
    cp "$REPO/deploy/rasokh-v2-$f.sh" "/usr/local/bin/.rasokh-v2-$f.new" && chmod 755 "/usr/local/bin/.rasokh-v2-$f.new" \
      && mv -f "/usr/local/bin/.rasokh-v2-$f.new" "/usr/local/bin/rasokh-v2-$f"
  done
  for u in "$REPO"/deploy/systemd/*; do cmp -s "$u" "/etc/systemd/system/$(basename "$u")" || { install -m 644 "$u" /etc/systemd/system/; reload=1; }; done
  [ "${reload:-0}" = 1 ] && systemctl daemon-reload
  # Keep the newest releases (and never delete the current one)
  ls -1dt "$ROOT"/releases/*/ | tail -n +$((KEEP_RELEASES + 1)) | { grep -v "$latest" || true; } | xargs -r rm -rf
  exit 0
fi

echo "$latest" >> "$STATE/failed"
echo "❌ $(short "$latest") didn't answer after restart."
journalctl -u "rasokh-v2@$INSTANCE" -n 30 --no-pager -o cat || true
if [ -n "$current" ] && [ -d "$ROOT/releases/$current" ]; then
  ln -sfn "$ROOT/releases/$current" "$ROOT/current.tmp" && mv -T "$ROOT/current.tmp" "$ROOT/current"
  systemctl restart "rasokh-v2@$INSTANCE"
  if healthy "$current"; then echo "↩️  rolled back to $(short "$current"). Pre-deploy backup: $dump"; exit 1; fi
fi
echo "🚨 site not answering. Manual check: journalctl -u rasokh-v2@$INSTANCE -n 100"
exit 1
