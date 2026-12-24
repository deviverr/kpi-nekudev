#!/bin/sh
# Server half of scripts/deploy.sh. It runs on the server from start to end, so a dropped connection cannot stop a
# switch halfway: either the new release passes its checks, or everything returns to what was live before.
#   release.sh prepare <target>          folders, placeholder, image tags; prints the live release
#   release.sh build <target> <id>       build the API image of a release from configs/<id>
#   release.sh go <target> <id> [new]    switch to a release, check it, return on failure ("new" = just uploaded)
#   release.sh rollback <target> [id]    go to the release that was live before (or the named one)
# A release is releases/<id> (static files), configs/<id> (compose, Caddy) and the image kpi-nekudev-api:<id>.
set -u
IMAGE=kpi-nekudev-api
CONFIG="compose.yml api.Dockerfile backup.sh health.sh caddy cloudflared/config.yml"
say() { echo "$*" >&2; }

save_config() { # copy the live server config to $1
  rm -rf "$1.tmp" && mkdir -p "$1.tmp/cloudflared" || return 1
  for f in $CONFIG; do [ ! -e "$f" ] || cp -a "$f" "$1.tmp/$(dirname "$f")/" || return 1; done
  rm -rf "$1" && mv "$1.tmp" "$1"
}
put_config() { # copied into the existing folders: the containers have them mounted
  for f in $CONFIG; do
    if [ -d "$1/$f" ]; then mkdir -p "$f" && cp -a "$1/$f/." "$f/" || return 1
    elif [ -e "$1/$f" ]; then mkdir -p "$(dirname "$f")" && cp -a "$1/$f" "$f" || return 1; fi
  done
}
reload() { for _ in 1 2 3 4 5; do docker compose exec -T web caddy reload --config /etc/caddy/Caddyfile >/dev/null 2>&1 && return 0; sleep 1; done; say "Caddy did not accept its config"; return 1; }
point() { # static files and API image together
  if docker image inspect "$IMAGE:$1" >/dev/null 2>&1; then docker tag "$IMAGE:$1" "$IMAGE:$TARGET" || return 1; fi
  ln -sfn "$1" "releases/$LINK.tmp" && mv -Tf "releases/$LINK.tmp" "releases/$LINK" &&
    docker compose up -d --remove-orphans $SERVICES >/dev/null && reload
}
get() { wget -qO- --timeout=5 --tries=1 --header "Host: $HOSTHDR" "http://127.0.0.1:8197$1"; }
check() {
  for _ in 1 2 3 4 5 6; do
    if get /api/health >/dev/null 2>&1 && get / 2>/dev/null | grep -q '<html'; then return 0; fi
    sleep 5
  done
  return 1
}

prepare() {
  mkdir -p releases configs data data-staging backups || return 1
  # Both hostnames must resolve to some release for Caddy to start; use a placeholder until the first real deploy.
  if [ ! -f releases/placeholder/_csp.caddy ]; then
    mkdir -p releases/placeholder &&
      printf '<!doctype html><meta charset=utf-8><title>kpi.nekudev.com</title><p>Скоро.' > releases/placeholder/index.html &&
      cp releases/placeholder/index.html releases/placeholder/404.html &&
      printf 'header X-Robots-Tag noindex\n' > releases/placeholder/_csp.caddy || return 1
  fi
  for l in current staging; do [ -e "releases/$l" ] || ln -s placeholder "releases/$l" || return 1; done
  live=$(readlink "releases/$LINK")
  # Before the first deploy with one tag per environment: the running image (:latest) becomes the image of both.
  if docker image inspect "$IMAGE:latest" >/dev/null 2>&1; then
    for t in production staging; do docker image inspect "$IMAGE:$t" >/dev/null 2>&1 || docker tag "$IMAGE:latest" "$IMAGE:$t" || return 1; done
  fi
  if docker image inspect "$IMAGE:$TARGET" >/dev/null 2>&1 && ! docker image inspect "$IMAGE:$live" >/dev/null 2>&1; then docker tag "$IMAGE:$TARGET" "$IMAGE:$live" || return 1; fi
  echo "$live"
}

build() {
  docker build -q -t "$IMAGE:$1" -f "configs/$1/api.Dockerfile" "configs/$1" >/dev/null || return 1
  # On a new server the other environment has no image yet, and compose needs one to start.
  for t in production staging; do docker image inspect "$IMAGE:$t" >/dev/null 2>&1 || docker tag "$IMAGE:$1" "$IMAGE:$t" || return 1; done
  # Pages opened before the deploy still load the old chunks: keep the hashed files of the live release for a month.
  live=$(readlink "releases/$LINK")
  if [ -d "releases/$live/_astro" ]; then cp -rln "releases/$live/_astro/." "releases/$1/_astro/" 2>/dev/null || true; find "releases/$1/_astro" -type f -mtime +30 -delete; fi
}

go() {
  to=$1 now=$(readlink "releases/$LINK") before=$(cat "releases/$LINK.prev" 2>/dev/null || true)
  [ -f "releases/$to/_csp.caddy" ] || { say "there is no release $to"; return 1; }
  if ! docker image inspect "$IMAGE:$to" >/dev/null 2>&1; then
    [ "${2:-}" != new ] || { say "release $to has no API image, nothing was changed"; return 1; }
    say "note: $to has no API image of its own, only the site changes"
  fi
  save_config config-prev || { say "cannot save the server config, nothing was changed"; return 1; }
  [ -d "configs/$now" ] || cp -a config-prev "configs/$now" || { say "cannot save the server config, nothing was changed"; return 1; }
  # Written before the switch: if the server stops halfway, a later rollback still knows the last good release.
  { echo "$now" > "releases/$LINK.prev.tmp" && mv "releases/$LINK.prev.tmp" "releases/$LINK.prev"; } || { say "cannot write, nothing was changed"; return 1; }
  if put_config "configs/$to" && point "$to" && check; then clean; echo "$TARGET: $now -> $to"; return 0; fi
  say "$to FAILED, returning to $now"
  put_config config-prev
  if point "$now" && check; then say "returned to $now"; else say "RETURN TO $now FAILED: look at docker compose ps and logs on the server"; fi
  if [ -n "$before" ]; then echo "$before" > "releases/$LINK.prev"; else rm -f "releases/$LINK.prev"; fi
  return 1
}

# Keep the six newest releases and the ones in use.
clean() {
  used=$(readlink releases/current releases/staging; cat releases/*.prev 2>/dev/null)
  ls -1 releases | grep -E '^[0-9]{14}$' | sort | head -n -6 | while read -r d; do
    echo "$used" | grep -qFx "$d" && continue
    rm -rf "releases/$d" "configs/$d"; docker rmi "$IMAGE:$d" >/dev/null 2>&1
  done
  return 0
}

rollback() {
  now=$(readlink "releases/$LINK") to=${1:-$(cat "releases/$LINK.prev" 2>/dev/null)}
  if [ -z "$to" ] || [ "$to" = "$now" ]; then say "no earlier release than $now is recorded; name one from releases/"; return 1; fi
  # After a rollback the recorded release is the newer one that was just left: never go back to it by accident.
  if [ -z "${1:-}" ] && expr "$to" \> "$now" >/dev/null; then say "$to is newer than $now (you already rolled back); name a release: $(ls -1 releases | grep -E '^[0-9]{14}$' | tr '\n' ' ')"; return 1; fi
  go "$to"
}

main() {
  cd "$(dirname "$0")" || exit 1
  CMD=${1:?prepare|build|go|rollback} TARGET=${2:?staging|production}; shift 2
  case $TARGET in
    staging) LINK=staging HOSTHDR=kpi-staging.nekudev.com SERVICES="api-staging web tunnel" ;;
    production) LINK=current HOSTHDR=kpi.nekudev.com SERVICES= ;;
    *) say "unknown target"; exit 2 ;;
  esac
  case $CMD in prepare|build|go|rollback) "$CMD" "$@"; exit $? ;; *) say "unknown command"; exit 2 ;; esac
}
main "$@"
