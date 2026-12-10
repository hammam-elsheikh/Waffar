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

### Waste & counts (Phase 3)

All endpoints need a session; `?branch_id=` scopes the read the same way
as inventory (owner/admin may pass `all`; anyone else asking for another
branch — or `all` — gets 403). Kitchen staff receive no prices/costs
anywhere (`unit_cost`, `gross_value`, `total_value` are stripped
server-side).

Waste is logged by anyone (kitchen staff record it too) — the unit cost is
always derived server-side from FEFO batches, the request never carries a
price. Gross waste at or below **500 EGP** auto-approves at log time and
deducts stock right away; above 500 EGP it stays `pending` until an owner
or branch manager approves (`waste.review` gate) or rejects it. A rejected
record deducts nothing. Stock is deducted FEFO, one movement row per batch.

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/waste-reasons` | The 5 reasons: expired, damaged, overproduction, prep_error, customer_return |
| GET | `/api/waste?branch_id=&status=&reason_id=&ingredient_id=` | List + `records_count` + `total_value` (seeded: 19 records, 14,090 EGP) |
| POST | `/api/waste` | Log waste; auto-approves ≤ 500 EGP, otherwise `pending` |
| GET | `/api/waste/{id}` | |
| POST | `/api/waste/{id}/approve` | Owner/manager only; deducts the stock |
| POST | `/api/waste/{id}/reject` | Owner/manager only; deducts nothing |

A stock count is a draft until it is submitted, then it waits for an
owner/manager approval (`count.approve` gate). Drafts and pending counts
never touch stock. Approval adjusts each item to the counted quantity —
a shortage deducts FEFO, a surplus opens an adjustment batch at the
default cost — and stores one `variance_snapshots` row per item
(theoretical stock, counted qty, difference, whether it exceeds the 3%
tolerance). Before approval the same variance is shown as a live preview.

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/stock-counts?branch_id=&status=` | List with items + preview/final variance |
| POST | `/api/stock-counts` | Draft with items; number auto-assigned (`SC-##`) |
| GET | `/api/stock-counts/{id}` | |
| PUT | `/api/stock-counts/{id}` | Draft only — items are replaced wholesale |
| DELETE | `/api/stock-counts/{id}` | Draft only |
| POST | `/api/stock-counts/{id}/submit` | draft → pending_approval |
| POST | `/api/stock-counts/{id}/approve` | Owner/manager only; adjusts stock + writes snapshots |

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

Every endpoint has feature tests (see `tests/Feature/Auth/`,
`tests/Feature/Inventory/` and `tests/Feature/Waste/`); every pure rule
has a unit test (`tests/Unit/StockServiceTest.php`,
`tests/Unit/WasteApprovalTest.php`, `tests/Unit/VarianceCalculationTest.php`).
A change without its test is unfinished.

## Structure (clean code)

- **Thin controllers** (`app/Http/Controllers/Api/`) — HTTP only.
- **Services** (`app/Services/`) — business rules (`AuthService`,
  `AuditLogger`, `StockService` (FEFO, expiry, par levels),
  `InventoryService` (catalog, purchase orders, receipts),
  `WasteService` (log/approve/reject, 500 EGP auto-approve rule),
  `CountService` (counts, submit/approve, variance snapshots),
  `BranchScope`).
- **Form Requests** (`app/Http/Requests/Auth/`, `.../Inventory/`,
  `.../Waste/`, `.../Counts/`) —
  validation, Arabic messages; writes authorize via the
  `inventory.manage` gate (everyone except kitchen staff) and review
  actions via `waste.review` / `count.approve` (owner + branch manager).
- **API Resources** (`app/Http/Resources/`) — response shapes; money fields
  are stripped for kitchen staff here, server-side.
- **Enums** `App\Enums\UserRole` (role capabilities), `PurchaseOrderStatus`,
  `MovementType`, `WasteStatus`, `CountStatus` — single sources of truth.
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
- [x] **Phase 3 — Waste & counts**: waste reasons/records, stock counts +
  count items, variance snapshots; 500 EGP auto-approve rule with
  manager/owner review (approve/reject); counts draft → submit → approve,
  approval adjusts stock (FEFO shortage / adjustment-batch surplus) and
  stores variance snapshots at 3% tolerance; branch scope on every query;
  kitchen gets no prices/costs server-side; seeders mirror the frontend
  mock (19 waste records, 14,090 EGP, w-07 pending; 3 counts SC-86/87/88).
  126 tests pass (480 assertions), verified live against MySQL.
- [ ] Phase 4 — Sales, recipes, reports
- [ ] Phase 5 — AI, admin, launch

Full plan: `workspace/goals/waffar-inventory-and-waste-platform/files/waffar-backend-plan.md`.
