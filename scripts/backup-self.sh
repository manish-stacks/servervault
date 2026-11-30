#!/usr/bin/env bash
# Dumps ServerVault's own MongoDB (credentials stay encrypted). Run from cron; then ship ./self-backups off the host
# (e.g. add this host to ServerVault and back up the self-backups directory to R2/S3).
set -euo pipefail
mkdir -p self-backups && f="self-backups/servervault-$(date +%Y%m%d-%H%M%S).archive.gz"
docker compose -f docker-compose.prod.yml exec -T mongo mongodump -u root -p "$(grep ^MONGO_ROOT_PASSWORD .env.deploy | cut -d= -f2-)" --authenticationDatabase admin --db servervault --archive --gzip > "$f"
chmod 600 "$f"; find self-backups -name '*.archive.gz' -mtime +14 -delete; echo "wrote $f"
