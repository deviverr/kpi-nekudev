#!/bin/sh
# Nightly SQLite backup (consistent snapshot via VACUUM INTO), keeps 14 days. Cron: 17 3 * * *
set -eu
umask 077
cd "$(dirname "$0")"
mkdir -p backups
STAMP=$(date +%Y%m%d)
docker compose exec -T api node -e "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync('/data/kpi.db');d.exec(\"VACUUM INTO '/data/backup-$STAMP.db'\");"
mv "data/backup-$STAMP.db" "backups/kpi-$STAMP.db"
find backups -name 'kpi-*.db' -mtime +14 -delete
