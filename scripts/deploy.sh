#!/usr/bin/env bash
# Build locally, upload a new release, switch it live, health-check, roll back on failure.
# Usage: scripts/deploy.sh staging|production     deploy the current checkout
#        scripts/deploy.sh rollback staging|production [release]   go back to the previous (or the named) release
# Needs: rsync, ssh, and DEPLOY_HOST (ssh target, e.g. user@host) in the environment or .env.deploy (git-ignored).
# The server half (switch, checks, return on failure) is deploy/release.sh.
set -euo pipefail
ROLLBACK=0
if [ "${1:-}" = rollback ]; then ROLLBACK=1; shift; fi
TARGET=${1:?staging|production}
cd "$(dirname "$0")/.."
[ -f .env.deploy ] && . ./.env.deploy
: "${DEPLOY_HOST:?set DEPLOY_HOST}"
REMOTE=${DEPLOY_DIR:-kpi-nekudev}
case $TARGET in
  staging) URL=https://kpi-staging.nekudev.com ;;
  production) URL=https://kpi.nekudev.com ;;
  *) echo "unknown target"; exit 2 ;;
esac
SSH="ssh -o ConnectTimeout=10 -o ServerAliveInterval=10 -o ServerAliveCountMax=6"
on() { $SSH "$DEPLOY_HOST" "$@"; }
# The switch keeps running on the server even if this connection drops; its output stays in release.log there.
server() { on "cd $REMOTE && { nohup sh release.sh $* > release.log 2>&1 < /dev/null & wait \$!; code=\$?; cat release.log; exit \$code; }"; }
public() {
  [ "${SKIP_PUBLIC_CHECK:-0}" = 1 ] && return 0
  for _ in 1 2 3 4 5 6; do curl -fsS --max-time 10 "$URL/api/health" >/dev/null && return 0; sleep 5; done
  return 1
}

on "mkdir -p $REMOTE && cat > $REMOTE/release.sh.new && mv $REMOTE/release.sh.new $REMOTE/release.sh" < deploy/release.sh
if [ $ROLLBACK = 1 ]; then
  server rollback "$TARGET" "${2:-}"
  public || { echo "the server is healthy, but $URL does not answer: check the tunnel" >&2; exit 1; }
  exit 0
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

PREV=$(on "sh $REMOTE/release.sh prepare $TARGET")
# Everything goes to folders of the new release; the live config and files change only in the switch at the end.
rsync -az -e "$SSH" deploy/ "$DEPLOY_HOST:$REMOTE/configs/$REL/" --exclude '*.env' --exclude 'cloudflared/credentials.json' --exclude release.sh
on "mkdir -p $REMOTE/configs/$REL/api/dist"
rsync -az -e "$SSH" api/dist/server.mjs "$DEPLOY_HOST:$REMOTE/configs/$REL/api/dist/"
# Fresh dates: the clean-up of old chunks goes by age and must never touch files of this build.
find dist/_astro -type f -exec touch {} +
# Reuse unchanged files from the previous release to keep uploads small.
rsync -az -e "$SSH" ${PREV:+--link-dest=../$PREV} dist/ "$DEPLOY_HOST:$REMOTE/releases/$REL/"
on "sh $REMOTE/release.sh build $TARGET $REL"
# Secrets: merge .env.production (if present) into the API env files on the server. Values are never printed.
# The last line shows that the whole file arrived; without it the old file stays.
if [ -f .env.production ]; then
  for pair in "api.env https://kpi.nekudev.com" "api-staging.env https://kpi-staging.nekudev.com"; do
    set -- $pair
    { echo "ORIGIN=$2"; echo "TRUST_PROXY=1"; grep -E '^(GOOGLE|GITHUB)_[A-Z_]+=.+' .env.production || true; echo "# end"; } |
      on "umask 077; cat > $REMOTE/$1.new && tail -n 1 $REMOTE/$1.new | grep -qx '# end' && mv $REMOTE/$1.new $REMOTE/$1"
  done
fi

code=0; server go "$TARGET" "$REL" new || code=$?
if [ $code = 255 ]; then # ssh itself failed: the server finishes the switch (or the return) without us
  echo "connection lost during the switch to $REL; the server finishes it alone, see $REMOTE/release.log there" >&2; exit 1
elif [ $code != 0 ]; then echo "deploy of $REL FAILED (see above)" >&2; exit 1; fi
if ! public; then
  echo "$URL does not answer, going back to $PREV" >&2
  server go "$TARGET" "$PREV"
  exit 1
fi
echo "deployed $REL to $TARGET ($URL), previous release: $PREV"
