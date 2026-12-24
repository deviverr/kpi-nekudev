#!/bin/sh
# Uptime check every 5 minutes (cron). Restarts the stack if the local health endpoint fails twice.
cd "$(dirname "$0")"
ok() { wget -qO- --timeout=5 --tries=1 http://127.0.0.1:8197/api/health >/dev/null 2>&1; }
if ok; then exit 0; fi
sleep 20
if ok; then exit 0; fi
echo "$(date -Is) health failed, restarting" >> health.log
# `up -d` alone does nothing for a container that runs but hangs, so restart it as well.
{ docker compose up -d && docker compose restart api web; } >> health.log 2>&1
