# Waffar — Deploy guide (Phase 5, launch preparation)

Chosen host: Railway for the API + worker + MySQL, Vercel for the frontend.
Domain and credentials are the owner's decisions.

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

## Option B — Railway (chosen host)

Railway runs the API + worker + MySQL. The Free plan allows 3 services per
project, which is exactly these three — so the frontend lives on Vercel
(free static hosting), not as a fourth Railway service. The trial gives
$5 credit for 30 days; after that the Free plan gives $1/month, which does
not keep the app running 24/7 — see the cost note in the README.

### Services (one Railway project, from the GitHub repo)

| Service | Root directory | Start command |
| --- | --- | --- |
| MySQL | — (Railway template) | — |
| API | `backend/` | from `backend/railway.json`: `php artisan migrate --force && php artisan serve --host=0.0.0.0 --port=$PORT` |
| Worker | `backend/` | override in the service settings → Custom Start Command: `php artisan queue:work --sleep=3 --tries=3` |

`backend/railway.json` is committed in the repo, so the API service picks
it up automatically. The worker shares the same root and the same file, so
its start command **must** be overridden in its own service settings, or it
would run the API server a second time. (`php artisan serve` is the
single-threaded dev server; a FrankenPHP/Octane image is the production
upgrade, not done here.)

### Environment variables (API service and worker — same values)

Set these in Railway (Service → Variables). Database values come from the
MySQL service via Railway variable references:

| Variable | Value |
| --- | --- |
| `APP_NAME` | `Waffar` |
| `APP_ENV` | `production` |
| `APP_DEBUG` | `false` |
| `APP_KEY` | Fresh key from `php artisan key:generate --show` (never reuse the dev key) |
| `APP_URL` | The API service's public Railway domain, e.g. `https://waffar-api.up.railway.app` |
| `FRONTEND_URL` | The Vercel frontend URL, e.g. `https://waffar.vercel.app` |
| `DB_CONNECTION` | `mysql` |
| `DB_HOST` | `${{MySQL.MYSQLHOST}}` |
| `DB_PORT` | `${{MySQL.MYSQLPORT}}` |
| `DB_DATABASE` | `${{MySQL.MYSQLDATABASE}}` |
| `DB_USERNAME` | `${{MySQL.MYSQLUSER}}` |
| `DB_PASSWORD` | `${{MySQL.MYSQLPASSWORD}}` |
| `SESSION_DRIVER` | `database` |
| `SESSION_LIFETIME` | `480` |
| `SESSION_SAME_SITE` | `none` |
| `SESSION_SECURE_COOKIE` | `true` |
| `SANCTUM_STATEFUL_DOMAINS` | The frontend host without scheme, e.g. `waffar.vercel.app` |
| `QUEUE_CONNECTION` | `database` |
| `MAIL_MAILER` | `log` |

`SESSION_SAME_SITE=none` + `SESSION_SECURE_COOKIE=true` are required because
the frontend (Vercel) and the API (Railway) are different origins — with the
default `lax` the browser would not send the session cookie and login would
fail with 419. CORS already allows `FRONTEND_URL` with credentials
(`config/cors.php`); do not change it to `*`.

### First deploy — seed the fresh database

The start command runs `migrate --force` (safe on every redeploy), but it
does **not** seed. On a fresh database, run once, from the Railway CLI
(authenticated to the project):

```bash
railway run --service API php artisan migrate:fresh --seed
```

This wipes data — only ever on a fresh database. On a live database use
`migrate --force` only (the start command already does that).

### Cron / nightly backup

Add a Railway Cron job running `php artisan schedule:run` every minute so
the nightly `waffar:backup` (02:00) fires. Cron is available on the trial
only — on the Free plan after the trial it stops, and backups must be run
manually (`railway run --service API php artisan waffar:backup`).

### Frontend — Vercel

New Vercel project from the same GitHub repo, root directory = repo root,
framework Vite, build command `npm run build`, output directory `dist`,
environment variable `VITE_API_URL` = the frontend's own origin
(`https://waffar-pink.vercel.app`). The API is reached through the
`vercel.json` rewrites (`/api/*` and `/sanctum/*` proxy to the Railway API),
so from the browser's view the API is same-origin — that is what makes
Sanctum's cookie auth work.

Why the proxy: Sanctum's CSRF token travels as the `XSRF-TOKEN` cookie, and
the frontend's HTTP client reads it from `document.cookie` to send the
`X-XSRF-TOKEN` header. A page on `*.vercel.app` cannot read a cookie set by
`*.up.railway.app`, so calling the Railway API directly from the browser
always failed login with 419 (curl worked only because the token was set by
hand). With the proxy the cookies are set on the Vercel origin itself, the
page can read the token, and login works. Do not point `VITE_API_URL` back
at the Railway domain — the 419 comes back with it. After the Vercel URL is
known, set `FRONTEND_URL` and `SANCTUM_STATEFUL_DOMAINS` in Railway to
match it and redeploy the API service.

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
