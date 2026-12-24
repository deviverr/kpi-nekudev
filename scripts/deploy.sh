#!/usr/bin/env bash
# Build locally, upload a new release, switch it live, health-check, roll back on failure.
# Usage: scripts/deploy.sh staging|production     deploy the current checkout
#        scripts/deploy.sh rollback staging|production [release]   go back to the previous (or the named) release
# Needs: rsync, ssh, and DEPLOY_HOST (ssh target, e.g. user@host) in the environment or .env.deploy (git-ignored).
# A release is its static files (releases/<id>) plus the API image kpi-nekudev-api:<id>; each environment has its own
# image tag, so a staging deploy never changes the production API and a rollback restores both parts.
set -euo pipefail
ROLLBACK=0
if [ "${1:-}" = rollback ]; then ROLLBACK=1; shift; fi
TARGET=${1:?staging|production}
cd "$(dirname "$0")/.."
[ -f .env.deploy ] && . ./.env.deploy
: "${DEPLOY_HOST:?set DEPLOY_HOST}"
REMOTE=${DEPLOY_DIR:-kpi-nekudev}
IMAGE=kpi-nekudev-api
case $TARGET in
  staging) LINK=staging; URL=https://kpi-staging.nekudev.com; HOSTHDR=kpi-staging.nekudev.com; SERVICES="api-staging web tunnel" ;;
  production) LINK=current; URL=https://kpi.nekudev.com; HOSTHDR=kpi.nekudev.com; SERVICES= ;;
  *) echo "unknown target"; exit 2 ;;
esac

# Point the environment at release $1: static files and API image together. No SERVICES = the whole stack.
switch() {
  ssh "$DEPLOY_HOST" "set -e; cd $REMOTE
    if docker image inspect $IMAGE:$1 >/dev/null 2>&1; then docker tag $IMAGE:$1 $IMAGE:$TARGET; fi
    ln -sfn $1 releases/$LINK.tmp && mv -Tf releases/$LINK.tmp releases/$LINK
    docker compose up -d --remove-orphans $SERVICES >/dev/null
    docker compose exec -T web caddy reload --config /etc/caddy/Caddyfile >/dev/null"
}
check() {
  for _ in 1 2 3 4 5 6; do
    if ssh "$DEPLOY_HOST" "wget -qO- --header 'Host: $HOSTHDR' http://127.0.0.1:8197/api/health >/dev/null && wget -qO- --header 'Host: $HOSTHDR' http://127.0.0.1:8197/ | grep -q '<html'"; then
      if [ "${SKIP_PUBLIC_CHECK:-0}" = 1 ] || curl -fsS --max-time 10 "$URL/api/health" >/dev/null; then return 0; fi
    fi
    sleep 5
  done
  return 1
}

if [ $ROLLBACK = 1 ]; then
  TO=${2:-$(ssh "$DEPLOY_HOST" "cat $REMOTE/releases/$LINK.prev 2>/dev/null || true")}
  NOW=$(ssh "$DEPLOY_HOST" "readlink $REMOTE/releases/$LINK")
  [ -n "$TO" ] && [ "$TO" != "$NOW" ] || { echo "no earlier release than $NOW is recorded; name one from releases/" >&2; exit 1; }
  ssh "$DEPLOY_HOST" "test -f $REMOTE/releases/$TO/_csp.caddy" || { echo "there is no release $TO" >&2; exit 1; }
  ssh "$DEPLOY_HOST" "docker image inspect $IMAGE:$TO >/dev/null 2>&1" || echo "note: $TO has no API image of its own, only the site goes back" >&2
  switch "$TO" && check && { ssh "$DEPLOY_HOST" "echo $NOW > $REMOTE/releases/$LINK.prev"; echo "rolled back $TARGET: $NOW -> $TO"; exit 0; }
  echo "rollback to $TO FAILED, returning to $NOW" >&2
  switch "$NOW"; exit 1
fi

REL=$(date -u +%Y%m%d%H%M%S)
if [ "${SKIP_BUILD:-0}" != 1 ]; then
  pnpm build
  pnpm api:build
fi
node_modules/.bin/astro preview --port 4329 >/dev/null 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null || true' EXIT
for _ in $(seq 30); do curl -fs -o /dev/null http://localhost:4329/ && break; sleep 0.5; done
node scripts/pdf.mjs http://localhost:4329
kill $SRV 2>/dev/null || true
node scripts/csp.mjs dist > dist/_csp.caddy
node scripts/precompress.mjs dist

ssh "$DEPLOY_HOST" "mkdir -p $REMOTE/releases $REMOTE/data $REMOTE/data-staging $REMOTE/backups $REMOTE/api/dist"
# Both hostnames must resolve to some release for Caddy to start; use a placeholder until the first real deploy.
ssh "$DEPLOY_HOST" "cd $REMOTE/releases && if [ ! -d placeholder ]; then mkdir placeholder && printf '<!doctype html><meta charset=utf-8><title>kpi.nekudev.com</title><p>Скоро.' > placeholder/index.html && cp placeholder/index.html placeholder/404.html && printf 'header X-Robots-Tag noindex\\n' > placeholder/_csp.caddy; fi; [ -e current ] || ln -s placeholder current; [ -e staging ] || ln -s placeholder staging"
PREV=$(ssh "$DEPLOY_HOST" "readlink $REMOTE/releases/$LINK || true")
# Before the first deploy with per-environment tags: the running image (:latest) becomes the image of both current releases.
ssh "$DEPLOY_HOST" "cd $REMOTE; if docker image inspect $IMAGE:latest >/dev/null 2>&1; then
    for t in production staging; do docker image inspect $IMAGE:\$t >/dev/null 2>&1 || docker tag $IMAGE:latest $IMAGE:\$t; done; fi
  if docker image inspect $IMAGE:$TARGET >/dev/null 2>&1 && ! docker image inspect $IMAGE:$PREV >/dev/null 2>&1; then docker tag $IMAGE:$TARGET $IMAGE:$PREV; fi"

# Keep the server config of the last deploy, so a rollback restores it too.
CONFIG="compose.yml api.Dockerfile backup.sh health.sh caddy"
ssh "$DEPLOY_HOST" "cd $REMOTE && rm -rf config-prev && mkdir config-prev && for f in $CONFIG; do [ ! -e \$f ] || cp -a \$f config-prev/; done"
restore() { ssh "$DEPLOY_HOST" "cd $REMOTE && cp -a config-prev/. ./"; }

rsync -az --delete deploy/ "$DEPLOY_HOST:$REMOTE/" --exclude '*.env' --exclude 'cloudflared/credentials.json' --exclude releases --exclude data --exclude data-staging --exclude backups --exclude api --exclude config-prev --exclude health.log
rsync -az api/dist/server.mjs "$DEPLOY_HOST:$REMOTE/api/dist/"
# Secrets: merge .env.production (if present) into the API env files on the server. Values are never printed.
if [ -f .env.production ]; then
  for pair in "api.env https://kpi.nekudev.com" "api-staging.env https://kpi-staging.nekudev.com"; do
    set -- $pair
    filter='^(GOOGLE|GITHUB)_[A-Z_]+=.+'
    { echo "ORIGIN=$2"; echo "TRUST_PROXY=1"; grep -E "$filter" .env.production; } | ssh "$DEPLOY_HOST" "umask 077; cat > $REMOTE/$1"
  done
fi
# Fresh dates: the clean-up below goes by age and must never touch files of this build.
find dist/_astro -type f -exec touch {} +
# Reuse unchanged files from the previous release to keep uploads small.
LINKDEST=""
[ -n "$PREV" ] && LINKDEST="--link-dest=../$PREV"
rsync -az $LINKDEST dist/ "$DEPLOY_HOST:$REMOTE/releases/$REL/"
# Pages opened before the deploy still load the old chunks: keep the previous release's hashed files for a month.
ssh "$DEPLOY_HOST" "cd $REMOTE/releases && if [ -d $PREV/_astro ]; then cp -rln $PREV/_astro/. $REL/_astro/ 2>/dev/null || true; find $REL/_astro -type f -mtime +30 -delete; fi
  cd .. && docker build -q -t $IMAGE:$REL -f api.Dockerfile . >/dev/null
  # On a new server the other environment has no image yet, and compose needs one to start.
  for t in production staging; do docker image inspect $IMAGE:\$t >/dev/null 2>&1 || docker tag $IMAGE:$REL $IMAGE:\$t; done"

if switch "$REL" && check; then
  echo "deployed $REL to $TARGET ($URL), previous release: $PREV"
  ssh "$DEPLOY_HOST" "echo $PREV > $REMOTE/releases/$LINK.prev"
  ssh "$DEPLOY_HOST" "cd $REMOTE/releases && ls -1d 20* | sort | head -n -6 | while read d; do ! { readlink current staging; cat *.prev; } 2>/dev/null | grep -qFx \"\$d\" && rm -rf \"\$d\" && docker rmi $IMAGE:\$d >/dev/null 2>&1; done; true"
else
  echo "deploy of $REL FAILED, rolling back to ${PREV:-nothing}" >&2
  restore
  [ -n "$PREV" ] && switch "$PREV" && check && echo "rollback done" >&2
  exit 1
fi
