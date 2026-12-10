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

### Menu, sales, reports, notifications (Phase 4)

Menu items are the 6 dishes from the frontend mock (chicken burger 120,
beef burger 150, shawarma 110, alfredo 95, caesar 70, fries 45 EGP).
Recipes are **versioned**: creating a new version deactivates the old one;
old versions stay readable with their own items. The dish cost comes from
the active recipe's ingredients at their FEFO batch costs in that branch
(`StockService::fefoUnitCost`); when a branch holds no stock of an
ingredient, the ingredient's default cost is used and the line is marked
`source: "default"`. Chicken burger costs 41.35 EGP in Tanta (0.2 kg
chicken @180 + 1 bun @4 + 0.05 tomato @18 + 0.03 onion @15).

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/menu-items` | Owner/manager/kitchen (kitchen: names only, no `price`) |
| POST | `/api/menu-items` | Owner/manager; id auto-generated (`d-` + slug) |
| GET | `/api/menu-items/{id}` | |
| PUT | `/api/menu-items/{id}` | Owner/manager |
| DELETE | `/api/menu-items/{id}` | Refused (422) while the dish has sales |
| GET | `/api/menu-items/{id}/dish-cost?branch_id=` | Owner/manager; price + cost + margin + lines |
| GET | `/api/menu-items/{id}/recipes` | All versions, newest first |
| POST | `/api/menu-items/{id}/recipes` | New version supersedes the old one |

**Sales do NOT deduct stock.** A sale records the menu item, qty, branch
and date with a server-side price/cost snapshot (cost from the active
recipe at sale time); the variance report then compares theoretical
consumption (sales × recipes) against actual stock movements. This is a
deliberate Phase 4 boundary — consumption-based deduction is a Phase 5
decision.

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/sales?branch_id=&menu_item_id=&from=&to=` | Owner/manager; `records_count` + `total_revenue` + `total_cost` |
| POST | `/api/sales` | Manager only; duplicate (same branch + dish + date + qty) → 422 |
| GET | `/api/sales/{id}` | Owner/manager |
| POST | `/api/sales/import/preview` | Manager only; CSV `menu_item_id,qty,sold_on` → valid / invalid / duplicates |
| POST | `/api/sales/import` | Manager only; stores the valid rows, skips duplicates + invalid, reports the counts |

CSV import parses with native PHP (no new dependency). A duplicate is the
same branch + menu item + date + qty as an existing record — or repeated
inside the file. Import is idempotent: re-importing the same file imports
0 rows and reports them all as duplicates.

Reports are branch-scoped (owner/admin may pass `all`; anyone else asking
for another branch — or `all` — gets 403) and readable by
owner/manager/keeper — **kitchen staff get 403 on every report**. Each
report takes `?format=json` (default), `csv` (download, UTF-8 BOM) or
`pdf` (rendered with barryvdh/laravel-dompdf). `?from=&to=` (default 30
days) and `?days=` (expiry window, 1–90) apply where relevant.

| Report | Endpoint | What it shows |
|---|---|---|
| Inventory | `GET /api/reports/inventory` | Same summary as `GET /inventory` (materials, batches, value, below-par, expiring) |
| Waste | `GET /api/reports/waste` | Approved waste in the period + totals + breakdown by reason |
| Expiry | `GET /api/reports/expiry?days=14` | Batches expiring within the window, soonest first |
| Variance | `GET /api/reports/variance` | Per material: opening + receipts − theoretical consumption − waste = theoretical stock vs actual stock, variance, % and whether it exceeds 3% |
| Dish cost | `GET /api/reports/dish-cost` | Every dish: price, cost, margin, recipe version |
| Suppliers | `GET /api/reports/suppliers` | Per supplier: orders, received qty, spend, last order |
| Branches | `GET /api/reports/branches` | Per branch: inventory value, sales revenue/cost/margin, waste value, below-par count |

Notifications mirror the frontend mock bell (6 seeded: expiry, waste
review, count, low stock, receipt, expiry). They are branch-scoped and
role-aware — review/count notices go to owner + branch managers only,
the rest to owner + managers + keepers; kitchen staff see none.

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/notifications?branch_id=` | `notifications` + `unread_count` (newest first) |
| POST | `/api/notifications/read` | `{"id": ...}` marks one read, `{"all": true}` marks all visible read |

### Dashboards, dish waste & notification triggers (2026-12-10)

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/dashboard?branch_id=` | One call, role-resolved and branch-scoped: owner/admin get inventory value, 30-day waste, waste by reason, top wasted materials, pending reviews/counts/receipts, low stock, expiring batches, branch comparison and computed highlights; manager gets expiring batches, pending receipts, counts to approve, below-par items; keeper gets pending receipts, low stock and FEFO expiring batches; **kitchen gets only today's waste quantities, expiring-soon and menu names — no money fields** |
| GET | `/api/search?q=&branch_id=` | Global search over materials (name or category, with live on-hand stock for the resolved branch), suppliers (name) and menu items (name or category). `q` is required, 2–100 chars. Permissions mirror the list endpoints — keeper and admin get no menu items, kitchen gets menu names with no `price` key. |

Global search reads the real tables (`SearchService`): anything created, edited
or deleted through the app shows up immediately — the frontend mock only ever
mirrored the seed. The top-bar search box calls it through
`searchAll` in `dashboardService.js` when `VITE_API_URL` is set (mock is the
fallback, as with the dashboards).

Computed highlights (max 3, from real data — **not AI**): top waste reason in
the last 30 days, batches expiring within 3 days, and (all-branches view only)
the branch wasting the most.

Dish-level waste: `POST /api/waste` with `type: "dish"`, `menu_item_id` and a
whole-number quantity prices every recipe line at FEFO batch costs, checks
stock for every ingredient first (422 if any is short), applies the
auto-approve limit to the **total** (dish cost × qty), and creates one waste
record per recipe line sharing a `group_id` — approve/reject acts on the
whole group at once.

Notifications are now also created live: waste (or dish waste) over the
auto-approve limit → owner + branch manager; count submitted → owner +
branch manager; count approved → the keeper who submitted it. Small
auto-approved waste creates no notification.

Seeded demo data (dates relative to "now"): 6 menu items + v1 recipes,
5 days × 6 dishes × 2 branches = 60 sales records, 6 notifications.
Spec §13 demo scenario (verified by `tests/Feature/Reports/Spec13DemoTest.php`
and live): seeded Tanta chicken 30 kg → receive a 100 kg PO → 130 kg →
sell 500 chicken burgers (100 kg theoretical) → spoil 7 kg (1,260 EGP,
pending until manager approval) → count chicken at 18 kg and approve →
variance report: theoretical 23 kg, actual 18 kg, **variance −5 kg**.

Auth is a Sanctum cookie session: the frontend first calls
`GET /sanctum/csrf-cookie`, then sends the `X-XSRF-TOKEN` header with
mutations. Sessions last 8 hours, or 7 days with "remember me".
Reset links are valid 1 hour, one use; invitations 7 days, one use.
In dev, mail uses the `log` driver — the reset link is in
`storage/logs/laravel.log`.

### Admin (Phase 5)

Writes are owner + system admin only (`admin.manage` gate). Reads are
owner + admin + branch manager (`admin.view` gate), branch-scoped for
managers; keeper and kitchen get 403 on every `/admin/*` route.

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/admin/users` | Paginated; filter by `role` / `branch_id` |
| GET | `/api/admin/users/:id` | |
| POST | `/api/admin/users` | `full_name`, `email`, `password` (+ confirmation), `role`, `branch_id` for branch roles |
| PUT | `/api/admin/users/:id` | Role, branch, name, email, password (optional, confirmed) |
| DELETE | `/api/admin/users/:id` | Soft delete |
| GET | `/api/admin/branches` | Soft-deleted branches are excluded |
| POST | `/api/admin/branches` | `id` (`br-<slug>`), `name` |
| PUT | `/api/admin/branches/:id` | Rename only — the id is immutable |
| DELETE | `/api/admin/branches/:id` | Soft delete; 422 while the branch still has users, stock batches, or open purchase orders |
| GET | `/api/admin/settings` | All known settings with value, type, label, source (`stored`/`default`) |
| PUT | `/api/admin/settings` | Subset of known keys; unknown keys → 422 |
| GET | `/api/admin/audit-log` | Paginated; filter by `user_id` / `branch_id` (actor's branch) / `action` / `date_from` / `date_to` |

User rules: only the owner can create or assign the owner role; an admin
manages non-owner users; nobody can delete or demote themselves; the last
owner can never be deleted or demoted. Passwords are hashed by the User
model's `hashed` cast. A soft-deleted account keeps its email reserved
(the users table has a plain unique index on email).

Settings (stored in the `settings` table, constants stay the defaults):

| Key | Default | Effect |
|---|---|---|
| `waste_auto_approve_limit` | 500 (EGP) | Waste at or below this auto-approves at log time |
| `variance_tolerance` | 0.03 (3%) | Count variance flag threshold |
| `session_lifetime_minutes` | 480 | Session lifetime (applied from the setting at boot) |
| `low_stock_threshold` | 5.0 | Default par level suggested when creating an ingredient without one (every ingredient currently requires a par level, so this is a create-form default, not a live fallback) |

### Hardening (Phase 5)

- **Rate limits** (`bootstrap/app.php`): `throttle:auth` — 10 attempts/minute
  per IP on login / register / forgot-password / reset-password (1000/min in
  tests); `throttle:api` — 120 requests/minute per authenticated user on all
  data endpoints (10000/min in tests). Exceeding either returns the standard
  `429 {"message": "Too Many Attempts."}`.
- **Queued mail**: `QUEUE_CONNECTION=database` (jobs table is migrated).
  The password-reset notification implements `ShouldQueue`, so reset mail is
  dispatched as a job — run `php artisan queue:work --sleep=3 --tries=3` as
  a supervised process (see `DEPLOY.md`). Mail stays on the `log` driver
  until real SMTP credentials exist. Invitations send no mail — the invite
  link is returned by the API.
- **Backups**: `php artisan waffar:backup` writes a database dump plus a
  tarball of the uploads disk (`storage/app`) into `storage/backups/` with
  timestamped names; `--prune` keeps the newest 7 sets. Scheduled daily at
  02:00 in `routes/console.php` (needs `schedule:run` from cron or
  `schedule:work`). Restore: `mysql -u <user> -p <db> < waffar-<stamp>.sql`.
  MySQL dumps use a temporary defaults file (0600) — credentials never
  appear on a command line or in output. SQLite databases are copied as
  files (`:memory:` cannot be backed up).

## Tests

```bash
php artisan test            # feature + unit tests, sqlite :memory:
```

Every endpoint has feature tests (see `tests/Feature/Auth/`,
`tests/Feature/Inventory/`, `tests/Feature/Waste/`, `tests/Feature/Menu/`,
`tests/Feature/Sales/`, `tests/Feature/Reports/` and `tests/Feature/Admin/`);
every pure rule has a unit test (`tests/Unit/StockServiceTest.php`,
`tests/Unit/WasteApprovalTest.php`, `tests/Unit/VarianceCalculationTest.php`,
`tests/Unit/DishCostTest.php`, `tests/Unit/CsvImportTest.php`,
`tests/Unit/SettingServiceTest.php`, `tests/Unit/BackupPruneTest.php`).
A change without its test is unfinished.

## Structure (clean code)

- **Thin controllers** (`app/Http/Controllers/Api/`) — HTTP only.
- **Services** (`app/Services/`) — business rules (`AuthService`,
  `AuditLogger`, `StockService` (FEFO, expiry, par levels),
  `InventoryService` (catalog, purchase orders, receipts),
  `WasteService` (log/approve/reject, 500 EGP auto-approve rule),
  `CountService` (counts, submit/approve, variance snapshots),
  `RecipeService` (dish cost from FEFO, recipe versioning),
  `SalesService` (sale snapshots, CSV parse/preview/commit),
  `ReportService` (all seven reports + CSV export),
  `NotificationService` (role-aware list, mark read),
  `AdminService` (users, branches, audit-log reads),
  `SettingService` (settings store with code constants as defaults),
  `BranchScope`).
- **Form Requests** (`app/Http/Requests/Auth/`, `.../Inventory/`,
  `.../Waste/`, `.../Counts/`, `.../Menu/`, `.../Sales/`,
  `.../Reports/`, `.../Notifications/`, `.../Admin/`) —
  validation, Arabic messages; writes authorize via the
  `inventory.manage` gate (everyone except kitchen staff) and review
  actions via `waste.review` / `count.approve` (owner + branch manager);
  menu writes via `menu.manage` (owner + manager), sales entry via
  `sales.manage` (manager only), reports via `reports.view`
  (owner + manager + keeper), admin routes via `admin.manage`
  (owner + admin).
- **API Resources** (`app/Http/Resources/`) — response shapes; money fields
  are stripped for kitchen staff here, server-side.
- **Enums** `App\Enums\UserRole` (role capabilities), `PurchaseOrderStatus`,
  `MovementType`, `WasteStatus`, `CountStatus`, `NotificationType` — single sources of truth.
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
- [x] **Phase 4 — Sales, recipes, reports, notifications**: menu items +
  versioned recipes (new version supersedes, old stays readable), dish
  cost from active recipe × FEFO batch costs (chicken burger 41.35 EGP in
  Tanta); manual sales with price/cost snapshots + CSV import
  (preview/commit, duplicates skipped, idempotent); seven reports
  (inventory, waste, expiry, variance, dish-cost, suppliers, branches) in
  JSON + CSV + PDF; role-aware notifications mirroring the frontend mock
  bell (6 seeded). **Sales do NOT deduct stock** — the variance report
  compares theoretical consumption (sales × recipes) against actual stock.
  Spec §13 demo verified end to end: 100 kg chicken PO, 500 burgers,
  7 kg spoiled, **−5 kg variance**. 181 tests pass (722 assertions),
  verified live against MySQL.
- [x] **Phase 5 — Admin, hardening, launch prep (no AI)**: admin users /
  branches / settings / audit-log endpoints (owner + admin only, last-owner
  and self-delete/self-demote guards, branch-delete blockers); settings
  store wiring the waste auto-approve limit (500 EGP) and variance tolerance
  (3%) through the admin page with the class constants as defaults; rate
  limits (10/min auth, 120/min data); queued password-reset mail (database
  queue); `waffar:backup` command + daily schedule (7 sets kept); deploy
  guide (`DEPLOY.md`) + `.env.production.example`. 248 tests pass
  (1100 assertions), verified live against MySQL. **AI insights engine NOT
  started** — it is explicitly out of scope until the user asks for it.
  **Sales still do NOT deduct stock** — consumption-based deduction remains
  the open Phase 5 decision for the user.

## Production-readiness checklist

- [x] Admin endpoints, rate limits, queued mail, backups, deploy guide.
- [ ] Hosting decision (Forge/VPS vs Railway) — see `DEPLOY.md`.
- [ ] Domain + HTTPS for the API and the SPA; `SANCTUM_STATEFUL_DOMAINS`
  must match the real SPA host.
- [ ] SMTP credentials (mail is on the `log` driver until then).
- [ ] Queue worker running supervised (`queue:work`) + scheduler
  (`schedule:run`) so the nightly backup fires.
- [ ] Backup storage location (local `storage/backups/` works; off-site
  copies are a later step).
- [ ] Change or delete the demo accounts (`Waffer@123`) before real use.
- [ ] Decide: should sales deduct stock? (Currently they don't — see above.)
- [ ] AI insights engine — NOT built; needs ~4 weeks of real data first.

Full plan: `workspace/goals/waffar-inventory-and-waste-platform/files/waffar-backend-plan.md`.
