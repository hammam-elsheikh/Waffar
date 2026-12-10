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

# 3. Migrate + seed (5 demo accounts, 2 branches, 2 demo invitations,
12 materials, 21 batches, 4 suppliers, 4 purchase orders)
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

### Inventory (Phase 2)

All inventory endpoints need a session. `?branch_id=` scopes the read
(owner/admin may pass `all` or a branch; everyone else is locked to their
own branch — any other branch returns 403). Kitchen staff receive no
prices/costs anywhere (`unit_cost`, `value`, `total_value` are stripped
server-side).

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/inventory?branch_id=` | Summary the Inventory page renders: materials with FEFO batches, stock vs par, totals (Tanta 18,610 EGP, all branches 29,692 EGP) |
| GET | `/api/inventory/batches?branch_id=` | Batches in FEFO order, optional `ingredient_id` |
| GET | `/api/inventory/expiring?branch_id=&days=14` | Batches expiring within the window |
| GET | `/api/inventory/movements?branch_id=` | Movement log, optional `ingredient_id`, `type` |
| GET | `/api/categories` | |
| GET | `/api/unit-conversions` | |
| GET/POST | `/api/ingredients` | CRUD; stock shown for the resolved branch |
| GET/PUT/DELETE | `/api/ingredients/{id}` | Delete refused while the material holds stock |
| GET/POST | `/api/units` | CRUD; delete refused while in use as a base unit |
| GET/PUT/DELETE | `/api/units/{id}` | |
| GET/POST | `/api/suppliers` | CRUD; delete refused with orders/receipts |
| GET/PUT/DELETE | `/api/suppliers/{id}` | |
| GET/POST | `/api/purchase-orders?branch_id=&status=` | Draft by default; number auto-assigned (`PO-####`) |
| GET/PUT/DELETE | `/api/purchase-orders/{id}` | Edit/delete draft only |
| POST | `/api/purchase-orders/{id}/send` | draft → sent |
| GET/POST | `/api/receipts?branch_id=` | Creates one batch per item + movements; linked orders move to partially_received / received |
| GET | `/api/receipts/{id}` | |

Writes need the `inventory.manage` ability (everyone except kitchen
staff). Stock is always computed from batches — no stored quantity exists
that could drift; consumption deducts FEFO (earliest expiry first) and
writes one movement row per batch touched.

Auth is a Sanctum cookie session: the frontend first calls
`GET /sanctum/csrf-cookie`, then sends the `X-XSRF-TOKEN` header with
mutations. Sessions last 8 hours, or 7 days with "remember me".
Reset links are valid 1 hour, one use; invitations 7 days, one use.
In dev, mail uses the `log` driver — the reset link is in
`storage/logs/laravel.log`.

## Tests

```bash
php artisan test            # feature + unit tests, sqlite :memory:
```

Every endpoint has feature tests (see `tests/Feature/Auth/` and
`tests/Feature/Inventory/`); every pure stock rule has a unit test
(`tests/Unit/StockServiceTest.php`). A change without its test is
unfinished.

## Structure (clean code)

- **Thin controllers** (`app/Http/Controllers/Api/`) — HTTP only.
- **Services** (`app/Services/`) — business rules (`AuthService`,
  `AuditLogger`, `StockService` (FEFO, expiry, par levels),
  `InventoryService` (catalog, purchase orders, receipts), `BranchScope`).
- **Form Requests** (`app/Http/Requests/Auth/`, `.../Inventory/`) —
  validation, Arabic messages; writes authorize via the
  `inventory.manage` gate (everyone except kitchen staff).
- **API Resources** (`app/Http/Resources/`) — response shapes; money fields
  are stripped for kitchen staff here, server-side.
- **Enums** `App\Enums\UserRole` (role capabilities), `PurchaseOrderStatus`,
  `MovementType` — single sources of truth.
- **Models** — data + relations only. No queries in controllers.
- Standing rules: SOLID, small single-responsibility units, meaningful
  names, no magic numbers, no duplication, PSR-12, no dead code
  (see `../TODO.md` §E rules 13–16).

## Status

- [x] **Phase 1 — Foundation & Auth** (this README): migrations, auth
  endpoints, seeders, tests, verified live against MySQL.
- [x] **Phase 2 — Inventory core**: categories, units, conversions,
  ingredients, suppliers, purchase orders (+ send), receipts, batches,
  movements; StockService (FEFO deduction, expiry tracking, par levels);
  branch scope on every query (403 cross-branch); kitchen gets no
  prices/costs server-side; seeders mirror the frontend mock (12 materials,
  21 batches, 4 suppliers, 4 POs — Tanta 18,610 EGP, all 29,692 EGP).
- [ ] Phase 3 — Waste & counts
- [ ] Phase 4 — Sales, recipes, reports
- [ ] Phase 5 — AI, admin, launch

Full plan: `workspace/goals/waffar-inventory-and-waste-platform/files/waffar-backend-plan.md`.
