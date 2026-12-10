# Waffar — Deploy guide (Phase 5, launch preparation)

This document prepares the deploy; it does not execute one. Hosting choice,
domain, and credentials are the owner's decisions — nothing here picks a host
or deploys anything.

## What deploys

- Backend: this Laravel app (API only, no web pages).
- Frontend: the React/Vite SPA in `../` (built with `npm run build`).
- Database: MySQL 8. Queue: database driver. Mail: `log` until real SMTP
  credentials exist.

## Required environment variables

Copy `.env.production.example` to `.env` on the server and fill it in. Never
commit a real `.env`.

| Variable | Notes |
| --- | --- |
| `APP_KEY` | Generate with `php artisan key:generate` (never reuse the dev key). |
| `APP_URL` | The public API URL, e.g. `https://api.waffar.example`. |
| `FRONTEND_URL` | The public SPA URL, e.g. `https://app.waffar.example`. |
| `SANCTUM_STATEFUL_DOMAINS` | The SPA host **without scheme**, e.g. `app.waffar.example`. Must match the real domain or the browser will not send the session cookie. |
| `DB_*` | Production MySQL host, database, username, password. |
| `QUEUE_CONNECTION` | `database` (jobs table is migrated with the rest). |
| `MAIL_MAILER` | `log` until SMTP credentials exist; then `smtp` + `MAIL_HOST/PORT/USERNAME/PASSWORD/ENCRYPTION/FROM_ADDRESS`. |
| `SESSION_LIFETIME` | 480 (minutes). The admin settings page can override this later. |

## Deploy steps (same on any host)

```bash
git pull
composer install --no-dev --optimize-autoloader
php artisan migrate --force
php artisan config:cache
php artisan route:cache
php artisan queue:restart
```

Then restart the queue worker (below) and the web server. The frontend is
built separately (`npm run build`) and served as static files; it needs
`VITE_API_URL` set to the deployed API URL at build time.

## Option A — Laravel Forge / VPS

1. Create the server in Forge (Ubuntu 24.04, PHP 8.3, MySQL 8.0).
2. Add the site with the repo; set the web directory to `backend/public`.
3. In Forge: install the SSL certificate (Let's Encrypt) for the API domain,
   add the env vars above, and enable the deploy script with the steps above.
4. Queue worker: Forge → Daemons → add `php artisan queue:work --sleep=3 --tries=3`
   (one daemon, auto-restart on). Or a systemd unit:

```ini
[Unit]
Description=Waffar queue worker
After=network.target

[Service]
User=forge
WorkingDirectory=/home/forge/Waffar/backend
ExecStart=/usr/bin/php artisan queue:work --sleep=3 --tries=3
Restart=always

[Install]
WantedBy=multi-user.target
```

5. Scheduler (nightly backup): add a cron entry as the Forge user:

```cron
* * * * * cd /home/forge/Waffar/backend && php artisan schedule:run >> /dev/null 2>&1
```

## Option B — Railway

1. Create a project from the GitHub repo; add a MySQL service.
2. Add a service for the backend with root directory `backend/`,
   start command `php artisan serve --host=0.0.0.0 --port=$PORT`
   (or a FrankenPHP/Octane image for production use).
3. Set the env vars above from the MySQL service's connection values
   (`MYSQLHOST`, `MYSQLDATABASE`, `MYSQLUSER`, `MYSQLPASSWORD` map to
   `DB_HOST`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`).
4. Add a second service (same repo, root `backend/`) running
   `php artisan queue:work --sleep=3 --tries=3` as the worker.
5. Add a cron job (Railway Cron) running `php artisan schedule:run` every
   minute so the nightly backup fires.
6. Serve the frontend from a static hosting (or a third Railway service
   running `npm run build` + a static server) with `VITE_API_URL` pointing
   at the backend service's public domain.

## After the first deploy

1. `php artisan migrate:fresh --seed` **only on a fresh database** — this
   wipes data; on a live database use `migrate --force` only.
2. Change the demo accounts' passwords immediately (they are `Waffer@123`
   in the seeders). Better: delete the demo accounts and create real ones
   from the admin users page.
3. Confirm the SPA logs in against the deployed API (CSRF cookie + login),
   then check one admin page and one report.
4. Confirm `queue:work` is processing jobs (`jobs` table drains) and the
   nightly backup appears under `storage/backups/` (or its configured
   location — see README).
5. Rotate `APP_KEY` only before any real user logs in; rotating it later
   invalidates all sessions.

## What is NOT decided yet (owner's call)

- Hosting (Forge/VPS vs Railway).
- Domain + HTTPS certificate owner.
- SMTP credentials (mail stays on the `log` driver until then).
- Backup storage location (local `storage/backups/` works; off-site copies
  are a later step).
- Whether sales should deduct stock (see README — Phase 5 open decision).
