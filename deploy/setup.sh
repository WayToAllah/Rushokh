#!/usr/bin/env bash
# One-time setup of a Rasokh v2 instance on the server, next to the current site (which keeps running untouched).
#
#   curl -fsSL https://raw.githubusercontent.com/WayToAllah/Rushokh/v2/deploy/setup.sh | sudo bash -s beta
#
# Instance "beta" (default): beta.rusuokh.com on port 4100 from branch v2, with a copy of the current site's data.
# Safe to run again: it never recreates the database, the secrets or the settings file if they exist.
#
# What it does:
#   1) installs PostgreSQL (and swap on small servers so the build has memory)
#   2) creates the instance's database and a settings file /etc/rasokh/<instance>.env (asks for the Resend key)
#   3) installs the services: the site, auto-deploy after GitHub CI passes, daily database backup
#   4) first build and start, then copies the current site's data into it (beta only)
#   5) adds the subdomain to the existing Cloudflare tunnel
set -euo pipefail

main() {
INSTANCE="${1:-beta}"
case "$INSTANCE" in
  beta) DEF_DOMAIN=beta.rusuokh.com; DEF_PORT=4100; DEF_BRANCH=v2 ;;
  prod) DEF_DOMAIN=rusuokh.com;      DEF_PORT=4200; DEF_BRANCH=main ;;
  *)    DEF_DOMAIN="$INSTANCE.rusuokh.com"; DEF_PORT=4300; DEF_BRANCH=v2 ;;
esac
DOMAIN="${DOMAIN:-$DEF_DOMAIN}"
PORT="${PORT:-$DEF_PORT}"
BRANCH="${BRANCH:-$DEF_BRANCH}"
REPO_URL=https://github.com/WayToAllah/Rushokh.git
ROOT="/opt/rasokh/v2-$INSTANCE"
CONF="/etc/rasokh/$INSTANCE.env"
DB="rasokh_$INSTANCE"
APP_USER=rasokh

step() { echo; echo "===== $* ====="; }
ask() { local v; read -r -p "$1" v </dev/tty; echo "$v"; }
ask_secret() { local v; read -r -s -p "$1" v </dev/tty; echo >&2; echo "$v"; }

[ "$(id -u)" -eq 0 ] || { echo "Run with sudo."; exit 1; }
command -v systemctl >/dev/null || { echo "systemd is required."; exit 1; }

step "1/6 Packages"
if command -v apt-get >/dev/null; then
  apt-get update -y -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq git curl ca-certificates openssl postgresql postgresql-client >/dev/null
elif command -v dnf >/dev/null; then
  dnf install -y -q git curl openssl postgresql-server postgresql >/dev/null
  if [ ! -f /var/lib/pgsql/data/PG_VERSION ]; then postgresql-setup --initdb; fi
  # Local password logins (the default on this family is "ident", which doesn't work for an app user)
  sed -i -E 's/^(host\s+all\s+all\s+(127\.0\.0\.1\/32|::1\/128)\s+)ident/\1md5/' /var/lib/pgsql/data/pg_hba.conf
else
  echo "Unsupported system (Ubuntu/Debian or Oracle Linux/RHEL)."; exit 1
fi
systemctl enable --now postgresql >/dev/null 2>&1 || systemctl enable --now postgresql.service
if ! node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=5)?0:1)' 2>/dev/null; then
  echo "Node.js 22.5+ is required (the current site already uses it: $(node -v 2>/dev/null || echo missing))."; exit 1
fi
echo "Node $(node -v) — $(psql --version)"

# The build needs ~2GB of memory: add swap on small servers
mem_kb=$(awk '/MemTotal/ {print $2}' /proc/meminfo)
if [ "$mem_kb" -lt 3000000 ] && ! swapon --show | grep -q .; then
  echo "Small server ($((mem_kb / 1024))MB): adding a 4GB swap file"
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap -q /swapfile && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

step "2/6 User, folders and code"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --home-dir /opt/rasokh --shell /usr/sbin/nologin "$APP_USER"
mkdir -p "$ROOT/releases" /etc/rasokh "/var/lib/rasokh-v2/$INSTANCE" "/var/backups/rasokh/$INSTANCE"
chmod 700 "/var/backups/rasokh/$INSTANCE"
chown "$APP_USER:$APP_USER" "$ROOT" "$ROOT/releases"
if [ ! -d "$ROOT/repo/.git" ]; then
  setpriv --reuid="$APP_USER" --regid="$APP_USER" --init-groups env HOME="$ROOT" git clone -q --branch "$BRANCH" "$REPO_URL" "$ROOT/repo"
fi
SRC="$ROOT/repo/deploy"

step "3/6 Database"
if ! runuser -u postgres -- psql -tAc "select 1 from pg_roles where rolname='$DB'" | grep -q 1; then
  DB_PASS=$(openssl rand -hex 24)
  runuser -u postgres -- psql -q -c "create role $DB login password '$DB_PASS'"
  runuser -u postgres -- psql -q -c "create database $DB owner $DB encoding 'UTF8' template template0"
  echo "created database $DB"
else
  DB_PASS=""
  echo "database $DB already exists (kept as is)"
fi

step "4/6 Settings ($CONF)"
if [ ! -f "$CONF" ]; then
  [ -n "$DB_PASS" ] || { echo "The database exists but $CONF is missing. Restore the file, or drop the database to start over."; exit 1; }
  echo "Resend API key for sending email from noreply@rusuokh.com (resend.com → API Keys):"
  RESEND=$(ask_secret "  RESEND_API_KEY: ")
  [ -n "$RESEND" ] || { echo "The key is required (the site can't send verification and password reset emails without it)."; exit 1; }
  ALLOW=""
  if [ "$INSTANCE" != "prod" ]; then
    echo "This copy contains real student data. Emails will be sent ONLY to these addresses (comma-separated, e.g. you@gmail.com,@yourteam.com):"
    ALLOW=$(ask "  EMAIL_ALLOWLIST: ")
    [ -n "$ALLOW" ] || { echo "Required on a test copy, so tests never email real students."; exit 1; }
  fi
  echo "Cloudflare Turnstile against automated signups (optional — press Enter to skip, can be added later):"
  TS_SITE=$(ask "  TURNSTILE_SITE_KEY: ")
  TS_SECRET=""
  [ -n "$TS_SITE" ] && TS_SECRET=$(ask_secret "  TURNSTILE_SECRET_KEY: ")
  REPLY_TO=$(ask "Reply-to address for emails (optional, e.g. the academy's inbox): ")

  # The old site's session key, so logged-in students move over without logging in again
  LEGACY=""
  [ -r /opt/rasokh/app/db/.jwt-secret ] && LEGACY=$(tr -d '\r\n' < /opt/rasokh/app/db/.jwt-secret)
  [ -z "$LEGACY" ] && [ -r /opt/rasokh/app/.env ] && LEGACY=$(grep -E '^JWT_SECRET=' /opt/rasokh/app/.env | head -1 | cut -d= -f2- | tr -d '"'"'"'\r')

  umask 027
  cat > "$CONF" <<CONF
# Rasokh v2 — instance "$INSTANCE". Secrets: readable by root and the rasokh user only.
NODE_ENV=production
PORT=$PORT
HOSTNAME=127.0.0.1
NEXT_TELEMETRY_DISABLED=1
RASOKH_BRANCH=$BRANCH
APP_URL=https://$DOMAIN
DATABASE_URL=postgresql://$DB:$DB_PASS@127.0.0.1:5432/$DB
BETTER_AUTH_SECRET=$(openssl rand -base64 48 | tr -d '\n')
RESEND_API_KEY=$RESEND
EMAIL_FROM="رسوخ <noreply@rusuokh.com>"
${REPLY_TO:+EMAIL_REPLY_TO=$REPLY_TO}
${ALLOW:+EMAIL_ALLOWLIST=$ALLOW}
${TS_SITE:+TURNSTILE_SITE_KEY=$TS_SITE}
${TS_SECRET:+TURNSTILE_SECRET_KEY=$TS_SECRET}
${LEGACY:+LEGACY_JWT_SECRET=$LEGACY}
CONF
  umask 022
  chown root:"$APP_USER" "$CONF"; chmod 640 "$CONF"
  echo "saved $CONF"
else
  echo "$CONF exists (kept as is)"
fi

step "5/6 Services"
install -m 755 "$SRC/rasokh-v2-deploy.sh" /usr/local/bin/rasokh-v2-deploy
install -m 755 "$SRC/rasokh-v2-backup.sh" /usr/local/bin/rasokh-v2-backup
install -m 755 "$SRC/rasokh-v2-import-legacy.sh" /usr/local/bin/rasokh-v2-import-legacy
install -m 644 "$SRC"/systemd/*.service "$SRC"/systemd/*.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable "rasokh-v2@$INSTANCE" >/dev/null 2>&1

if [ ! -L "$ROOT/current" ]; then
  echo "First build (a few minutes)..."
  /usr/local/bin/rasokh-v2-deploy "$INSTANCE" --skip-ci
fi
systemctl enable --now "rasokh-v2-deploy@$INSTANCE.timer" "rasokh-v2-backup@$INSTANCE.timer" >/dev/null 2>&1

if [ "$INSTANCE" = "beta" ] && [ -r /opt/rasokh/app/db/rasokh.db ]; then
  users=$(runuser -u postgres -- psql -tAd "$DB" -c "select count(*) from users")
  if [ "$users" = "0" ]; then
    echo "Copying the current site's data (the old site is not modified)..."
    /usr/local/bin/rasokh-v2-import-legacy "$INSTANCE" --commit
  else
    echo "The database already has data; to refresh it from the current site: sudo rasokh-v2-import-legacy $INSTANCE --commit --force"
  fi
fi

step "6/6 Cloudflare tunnel → $DOMAIN"
CF=/etc/cloudflared/config.yml
if [ "$INSTANCE" = "prod" ]; then
  echo "prod: the domain switch is a separate, deliberate step (see deploy/README.md → Cutover)."
elif [ -f "$CF" ]; then
  if ! grep -q "hostname: $DOMAIN" "$CF"; then
    backup="$CF.bak-$(date +%s)"
    cp "$CF" "$backup"
    # Our rule goes first in the ingress list, with the same indentation as the existing rules
    awk -v host="$DOMAIN" -v port="$PORT" '
      { print }
      /^ingress:/ && !done {
        if ((getline nxt) > 0) { match(nxt, /^[ ]*/); ind = substr(nxt, 1, RLENGTH) } else { ind = "  " }
        print ind "- hostname: " host
        print ind "  service: http://localhost:" port
        if (nxt != "") print nxt
        done = 1
      }' "$backup" > "$CF"
    if command -v cloudflared >/dev/null && ! cloudflared --config "$CF" tunnel ingress validate >/dev/null 2>&1; then
      echo "⚠️  the edited tunnel config doesn't validate; restoring the previous one"
      cp "$backup" "$CF"
    else
      echo "added $DOMAIN to $CF (previous version: $backup)"
    fi
  fi
  for svc in cloudflared-rasokh rasokh-tunnel cloudflared; do
    if systemctl is-active --quiet "$svc"; then systemctl restart "$svc"; echo "restarted $svc"; break; fi
  done
  TUNNEL_ID=$(awk '/^tunnel:/ {print $2}' "$CF")
  if ! cloudflared tunnel route dns "$TUNNEL_ID" "$DOMAIN" >/dev/null 2>&1; then
    echo "➜ Add one DNS record in Cloudflare (rusuokh.com → DNS → Add record):"
    echo "    Type: CNAME   Name: ${DOMAIN%%.rusuokh.com}   Target: $TUNNEL_ID.cfargotunnel.com   Proxy: on (orange)"
  else
    echo "DNS record for $DOMAIN created"
  fi
else
  echo "No $CF found: point $DOMAIN to http://localhost:$PORT in your tunnel settings."
fi

echo
if curl -fsS -m 5 "http://127.0.0.1:$PORT/api/health" >/dev/null; then
  echo "✅ Done. $INSTANCE is running: https://$DOMAIN"
else
  echo "⚠️  The site isn't answering yet: journalctl -u rasokh-v2@$INSTANCE -n 50"
fi
cat <<INFO
  Status:        systemctl status rasokh-v2@$INSTANCE
  Deploy log:    journalctl -u rasokh-v2-deploy@$INSTANCE
  Backups:       /var/backups/rasokh/$INSTANCE (daily 03:15, 14 days)
  Settings:      $CONF  (after editing: sudo systemctl restart rasokh-v2@$INSTANCE)
INFO
}

main "$@"
