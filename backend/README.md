# Waffar Backend — Laravel API

Laravel 13 · PHP 8.3 · MySQL 8 · Sanctum cookie sessions. REST API for the
Waffar frontend (React/Vite, `../src`). The frontend already speaks this API
(see `../src/services/apiAuthService.js`); the backend implements that
contract exactly.

## Setup

Requirements: PHP 8.3 (+ mbstring, xml, curl, zip, sqlite3, mysql, bcmath,
intl), Composer, MySQL 8.

```bash
# 1. Database (once)
mysql -u root -e "CREATE DATABASE waffar CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -e "CREATE USER 'waffar'@'127.0.0.1' IDENTIFIED BY 'waffar_dev'; GRANT ALL PRIVILEGES ON waffar.* TO 'waffar'@'127.0.0.1';"

# 2. Install + configure
composer install
cp .env.example .env
php artisan key:generate

# 3. Migrate + seed (5 demo accounts, 2 branches, 2 demo invitations)
php artisan migrate:fresh --seed
```

## Run

```bash
php artisan serve            # API on http://localhost:8000
```

In the frontend (`..`): create `.env.local` with
`VITE_API_URL=http://localhost:8000`, then `npm run dev`. Without
`VITE_API_URL` the frontend keeps using its mock service.

## Demo accounts (password `Waffer@123`)

| Email | Role | Branch |
|---|---|---|
| owner@waffer.test | owner | — |
| admin@waffer.test | admin | — |
| manager@waffer.test | branch_manager | فرع طنطا |
| keeper@waffer.test | store_keeper | فرع طنطا |
| kitchen@waffer.test | kitchen_staff | فرع طنطا |

Demo invitations (7 days, one use): `invite-owner-demo` → owner2@waffer.test,
`invite-admin-demo` → admin2@waffer.test
(`/accept-invite?token=invite-owner-demo`).

## Endpoints

| Method | Endpoint | Auth |
|---|---|---|
| POST | `/api/auth/login` | public (throttled 5/min) |
| POST | `/api/auth/register` | public (manager/keeper/kitchen only) |
| POST | `/api/auth/logout` | session |
| GET | `/api/auth/me` | session |
| GET | `/api/branches` | public |
| POST | `/api/auth/forgot-password` | public (throttled 5/min, always 200) |
| GET | `/api/auth/password-reset/{token}` | public (404 unknown, 410 expired) |
| POST | `/api/auth/reset-password` | public |
| GET | `/api/auth/invitations/{token}` | public (404 unknown, 410 used/expired) |
| POST | `/api/auth/invitations/{token}/accept` | public |
| PUT | `/api/auth/profile` | session |
| PUT | `/api/auth/password` | session |

Auth is a Sanctum cookie session: the frontend first calls
`GET /sanctum/csrf-cookie`, then sends the `X-XSRF-TOKEN` header with
mutations. Sessions last 8 hours, or 7 days with "remember me".
Reset links are valid 1 hour, one use; invitations 7 days, one use.
In dev, mail uses the `log` driver — the reset link is in
`storage/logs/laravel.log`.

## Tests

```bash
php artisan test            # 33 feature tests, sqlite :memory:
```

Every endpoint has feature tests (see `tests/Feature/Auth/`). A change
without its test is unfinished.

## Structure (clean code)

- **Thin controllers** (`app/Http/Controllers/Api/`) — HTTP only.
- **Services** (`app/Services/`) — business rules (`AuthService`,
  `AuditLogger`).
- **Form Requests** (`app/Http/Requests/Auth/`) — validation, Arabic messages.
- **API Resources** (`app/Http/Resources/`) — response shapes.
- **Enum** `App\Enums\UserRole` — the single source of truth for role
  capabilities (mirrors the frontend `utils/roles.js`).
- **Models** — data + relations only. No queries in controllers.
- Standing rules: SOLID, small single-responsibility units, meaningful
  names, no magic numbers, no duplication, PSR-12, no dead code
  (see `../TODO.md` §E rules 13–16).

## Status

- [x] **Phase 1 — Foundation & Auth** (this README): migrations, auth
  endpoints, seeders, tests, verified live against MySQL.
- [ ] Phase 2 — Inventory core
- [ ] Phase 3 — Waste & counts
- [ ] Phase 4 — Sales, recipes, reports
- [ ] Phase 5 — AI, admin, launch

Full plan: `workspace/goals/waffar-inventory-and-waste-platform/files/waffar-backend-plan.md`.
