#!/usr/bin/env bash
# Build locally, upload a new release, switch it live, health-check, roll back on failure.
# Usage: scripts/deploy.sh staging|production
# Needs: DEPLOY_HOST (ssh target, e.g. user@host) in the environment or .env.deploy (git-ignored).
set -euo pipefail
TARGET=${1:?staging|production}
cd "$(dirname "$0")/.."
[ -f .env.deploy ] && . ./.env.deploy
: "${DEPLOY_HOST:?set DEPLOY_HOST}"
REMOTE=${DEPLOY_DIR:-kpi-nekudev}
case $TARGET in
  staging) LINK=staging; URL=https://kpi-staging.nekudev.com; HOSTHDR=kpi-staging.nekudev.com ;;
  production) LINK=current; URL=https://kpi.nekudev.com; HOSTHDR=kpi.nekudev.com ;;
  *) echo "unknown target"; exit 2 ;;
esac
REL=$(date -u +%Y%m%d%H%M%S)

if [ "${SKIP_BUILD:-0}" != 1 ]; then
  pnpm build
  pnpm api:build
fi
python3 -m http.server 4329 -d dist >/dev/null 2>&1 & SRV=$!
sleep 1
node scripts/pdf.mjs http://localhost:4329
kill $SRV
node scripts/csp.mjs dist > dist/_csp.caddy
node scripts/precompress.mjs dist

ssh "$DEPLOY_HOST" "mkdir -p $REMOTE/releases $REMOTE/data $REMOTE/data-staging $REMOTE/backups $REMOTE/api/dist"
# Both hostnames must resolve to some release for Caddy to start; use a placeholder until the first real deploy.
ssh "$DEPLOY_HOST" "cd $REMOTE/releases && if [ ! -d placeholder ]; then mkdir placeholder && printf '<!doctype html><meta charset=utf-8><title>kpi.nekudev.com</title><p>Скоро.' > placeholder/index.html && cp placeholder/index.html placeholder/404.html && printf 'header X-Robots-Tag noindex\\n' > placeholder/_csp.caddy; fi; [ -e current ] || ln -s placeholder current; [ -e staging ] || ln -s placeholder staging"

rsync -az --delete deploy/ "$DEPLOY_HOST:$REMOTE/" --exclude '*.env' --exclude 'cloudflared/credentials.json' --exclude releases --exclude data --exclude data-staging --exclude backups --exclude api
rsync -az api/dist/server.mjs "$DEPLOY_HOST:$REMOTE/api/dist/"
# Secrets: merge .env.production (if present) into the API env files on the server. Values are never printed.
if [ -f .env.production ]; then
  for pair in "api.env https://kpi.nekudev.com" "api-staging.env https://kpi-staging.nekudev.com"; do
    set -- $pair
    # The Telegram login widget only works on the domain set in BotFather (production).
    filter='^[A-Z_]+=.+'; [ "$1" = api-staging.env ] && filter='^(GOOGLE|GITHUB)_[A-Z_]+=.+'
    { echo "ORIGIN=$2"; echo "TRUST_PROXY=1"; grep -E "$filter" .env.production; } | ssh "$DEPLOY_HOST" "umask 077; cat > $REMOTE/$1"
  done
fi
PREV=$(ssh "$DEPLOY_HOST" "readlink $REMOTE/releases/$LINK || true")
# Reuse unchanged files from the previous release to keep uploads small.
LINKDEST=""
[ -n "$PREV" ] && LINKDEST="--link-dest=../$PREV"
rsync -az $LINKDEST dist/ "$DEPLOY_HOST:$REMOTE/releases/$REL/"

switch() {
  ssh "$DEPLOY_HOST" "cd $REMOTE/releases && ln -sfn $1 $LINK.tmp && mv -Tf $LINK.tmp $LINK && cd .. && docker compose up -d --build --remove-orphans >/dev/null && docker compose exec -T web caddy reload --config /etc/caddy/Caddyfile >/dev/null"
}
check() {
  for i in 1 2 3 4 5 6; do
    if ssh "$DEPLOY_HOST" "wget -qO- --header 'Host: $HOSTHDR' http://127.0.0.1:8197/api/health >/dev/null && wget -qO- --header 'Host: $HOSTHDR' http://127.0.0.1:8197/ | grep -q '<html'"; then
      if [ "${SKIP_PUBLIC_CHECK:-0}" = 1 ] || curl -fsS --max-time 10 "$URL/api/health" >/dev/null; then return 0; fi
    fi
    sleep 5
  done
  return 1
}

switch "$REL"
if check; then
  echo "deployed $REL to $TARGET ($URL)"
  ssh "$DEPLOY_HOST" "cd $REMOTE/releases && ls -1d 20* | sort | head -n -6 | while read d; do [ \"\$d\" != \"\$(readlink current)\" ] && [ \"\$d\" != \"\$(readlink staging)\" ] && rm -rf \"\$d\"; done; true"
else
  echo "health check FAILED, rolling back to ${PREV:-nothing}" >&2
  [ -n "$PREV" ] && switch "$PREV"
  exit 1
fi
