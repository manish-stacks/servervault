# ServerVault — production deployment

## 1. Requirements
Linux host with Docker + Compose, a DNS name pointing at it, ports 80/443 open.

## 2. Configuration
Create two files next to `docker-compose.prod.yml`.

`.env.deploy` (read by Compose for interpolation):
```
DOMAIN=panel.example.com
MONGO_ROOT_PASSWORD=<random>
MONGO_APP_PASSWORD=<random>
REDIS_PASSWORD=<random>
```
`.env` (read by the containers):
| Variable | Purpose |
|---|---|
| `MONGODB_URI` | `mongodb://sv:<MONGO_APP_PASSWORD>@mongo:27017/servervault?authSource=servervault` |
| `REDIS_URL` | `redis://:<REDIS_PASSWORD>@redis:6379` |
| `MASTER_KEY` | 32 random bytes, base64 (`openssl rand -base64 32`). Encrypts every stored secret. **Never store it in MongoDB or in the same backup as the database.** |
| `JWT_SECRET` | `openssl rand -base64 48` |
| `APP_ORIGIN` | `https://panel.example.com` (CSRF + WebSocket origin allow-list) |
| `SMTP_URL`, `MAIL_FROM` | optional email alerts; `NOTIFY_SUCCESS_EMAIL=true` for success mails |
| `WORKER_CONCURRENCY` | parallel backup jobs (default 2) |
| `TERMINAL_IDLE_MIN` | terminal idle timeout in minutes (default 15) |
| `TERMINAL_PORT` | gateway port (default 4001, internal) |

Start with `docker compose --env-file .env.deploy -f docker-compose.prod.yml`.

## 3. TLS (Let's Encrypt)
1. Temporarily comment out the 443 server block, or start only nginx on port 80:
   `docker compose --env-file .env.deploy -f docker-compose.prod.yml up -d nginx`
2. Issue the certificate:
   ```
   docker run --rm -v $PWD/certbot/conf:/etc/letsencrypt -v $PWD/certbot/www:/var/www/certbot certbot/certbot certonly --webroot -w /var/www/certbot -d panel.example.com --agree-tos -m you@example.com
   ```
3. Start everything: `docker compose --env-file .env.deploy -f docker-compose.prod.yml up -d --build`
4. Renew with the same `certbot renew` image from cron, then `docker compose exec nginx nginx -s reload`.

## 4. First run
Open `https://DOMAIN/login`, register (the first account becomes the owner), enable 2FA under Security, add a storage provider, then servers.
There are no SQL-style migrations: Mongoose creates collections and indexes on first use.

## 5. Updating
`git pull && docker compose --env-file .env.deploy -f docker-compose.prod.yml up -d --build`. The worker finishes by retrying interrupted jobs (BullMQ stalled-job handling).

## 6. Backing up and recovering ServerVault itself
Two things are needed to recover, and they must be stored **separately**:
1. **MongoDB dump** (`scripts/backup-self.sh`, run daily from cron; ship the files off-host). Secrets inside are encrypted.
2. **`MASTER_KEY`** — keep copies in a password manager/secrets manager and one offline (printed or on an encrypted USB). Without it, stored credentials *and all backup archives* cannot be decrypted. There is no recovery path if every copy is lost.

Restore: deploy a fresh stack with the same `MASTER_KEY`, then
`docker compose exec -T mongo mongorestore -u root -p <pw> --authenticationDatabase admin --archive --gzip --nsInclude 'servervault.*' < self-backups/<file>`.

Rotate the key: stop web/worker/terminal, back up MongoDB, run
`OLD_MASTER_KEY=… NEW_MASTER_KEY=… npm run rotate-key` (re-wraps data keys; ciphertext is untouched), set the new `MASTER_KEY`, restart.

Locked-out owner (lost authenticator): `npm run reset-2fa -- owner@example.com`.

## 7. Hardening checklist
- Firewall: expose only 80/443; keep Mongo, Redis and 4001 internal (compose does not publish them).
- Use a dedicated least-privilege IAM user / R2 token for storage, and read-only IAM for AWS discovery.
- Create SSH keys per server with limited users; the app pins host keys on first connect.
- Require 2FA for owners/admins; remove members who leave.
- Review Activity Logs regularly. Set the storage quota so "storage almost full" alerts work.

## 8. Operational Notes & First-Deployment Trial Checklist
- **2FA recovery**: ServerVault does not issue backup codes. Recovery is through an organization admin reset under **Team & Access** (`Reset 2FA`), or via the CLI (`npm run reset-2fa -- <email>`).
- **Sign-in**: An account belongs to one organization (the first organization found for that user).
- **Terminal & monitoring**: A removed user's already-open terminal session ends at its idle timeout (`TERMINAL_IDLE_MIN`, default 15 min) or the 8-hour hard limit. Monitoring is SSH-based (agentless) rather than agent-based.
- **First deployment trial**: Before pointing production DNS/servers, do a trial deployment on a throwaway server because Docker + Nginx have not been exercised against a live host yet. In particular, verify:
  1. **Web Terminal over `wss://`**: Open `/dashboard/terminal`, confirm `wss://<DOMAIN>/ws/terminal` connects (`101 Switching Protocols`), resizes, and times out cleanly.
  2. **Large file uploads through Nginx**: Upload a >100 MB file in `/dashboard/files` (`PUT /api/servers/:id/files`) and confirm `client_max_body_size 0` and `proxy_request_buffering off` stream without `413` or timeout errors.
