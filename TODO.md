# Waffer (وَفِّر) — Frontend Roadmap & Progress Tracker

> **Rule:** this is the single roadmap for the whole frontend. When a page or feature is added, update THIS file (tick boxes, update "Current Implementation" and "Project Structure"). Never create a second roadmap.

## A. Project Overview

**Waffer (وَفِّر)** is a full-stack system for restaurant inventory and waste management: it tracks the material cycle (supplier → purchase order → receiving/batches → stock → sales/consumption → count → waste → variance → reports → AI insights → action) and shows where money is lost to waste.

**Frontend architecture**
- React 19 + Vite, JavaScript (no TypeScript), React Router DOM, plain CSS with design tokens, Lucide icons.
- UI is **Arabic, RTL** (`<html lang="ar" dir="rtl">`), font **IBM Plex Sans Arabic** (700 headings, 400/500/600 text; Cairo kept as fallback) since 2026-12-10 (was Readex Pro briefly, before that Cairo), controls ≥ 44px.
- Brand tokens (from the identity sheet): primary `#0F7A55`, accent `#C6F432`, background `#F2F8F4`, text `#0F2A22`, warning `#FDF0D5`, error `#C8402F`.
- Layered: `pages` (screens) → `components` (UI) → `hooks`/`context` (state) → `services` (data access, swappable for the Laravel API) → `utils` (pure rules: roles, permissions, validators).
- Backend will be Laravel. **Frontend role checks are UX only; the backend enforces authorization and returns 403.**

## B. Current Implementation (Phases 1–2)

- Login page: email, password, show/hide password, remember me, forgot-password link (UI only), link to Register.
- Register page: full name, email, role selection (cards), branch select (shown only for branch-scoped roles), password + confirmation, terms checkbox (link is UI only), link to Login.
- Role selection limited to public roles (Branch Manager, Store Keeper, Kitchen Staff). Owner and Admin are invitation / admin-only and never offered.
- Form validation: required fields, email format, name length, password rules (8+ chars, letters + digits), confirmation match, role, branch, terms. Errors show on blur / first submit and focus moves to the first invalid field.
- Loading + error states, duplicate-submit protection, server errors mapped to fields.
- Mock authentication behind `authService` (login, register, logout, getSession, getBranches); session in `sessionStorage` or `localStorage` (remember me) with expiry.
- Routing: `/login`, `/register`, `/` → `/login`, `GuestRoute`, `ProtectedRoute` (with `allowedRoles`), 404 page.
- Centralized roles (`roles.js`) and permission matrix (`permissions.js`, from spec §3.2).
- Reusable components: Button, TextField, PasswordField, SelectField, Checkbox, Alert, FieldError, Logo, AuthHeader, RoleSelector, AuthLayout.
- Temporary page `/app` (`SessionPlaceholder`) — shows the signed-in user and logout. **Not a dashboard; delete when the real layout lands.**

Mock accounts (dev only, password `Waffer@123`): `owner@`, `manager@`, `keeper@`, `kitchen@`, `admin@waffer.test`.

## B5. Backend — Phase 1: Foundation & Auth (2026-12-10 — done, verified live)

- Laravel 13 (PHP 8.3) + MySQL 8 + Sanctum cookie sessions, in `backend/` (monorepo). Full setup/run in `backend/README.md`; full plan in `workspace/goals/waffar-inventory-and-waste-platform/files/waffar-backend-plan.md`.
- Implements the frontend API contract exactly (`src/services/apiAuthService.js`): login, register, logout, me, branches, forgot/reset password (1h, one use), invitations (7d, one use, hashed tokens), profile, change password. Sessions 8h, 7d with remember-me. Reset links emailed (log driver in dev — link in `storage/logs/laravel.log`).
- Clean-code structure: thin controllers → `AuthService`/`AuditLogger` → models; validation in Form Requests (Arabic messages); responses via API Resources; `UserRole` enum is the single source of truth for role capabilities; audit log on every auth event. Standing clean-code rules: §E 13–16.
- 33 feature tests (`php artisan test`, sqlite :memory:) + a 17-step live curl check against MySQL (CSRF cookie → login → me → branches → register → forgot/reset → invite accept → profile/password → logout → 401). All pass.
- Demo accounts/seeds mirror the frontend mock (same 5 accounts, `Waffer@123`; same 2 branches; same demo invite tokens `invite-owner-demo` / `invite-admin-demo`).
- Pushed to GitHub 2026-12-10 (commit `9043a40c`, master) — 98 files, backend only; the unapproved Phase 3 Inventory slice was deliberately left out.

## B5b. Backend — Phase 2: Inventory core (2026-12-10 — done, verified live)

- Migrations: categories, units, unit_conversions, ingredients (string ids matching the mock), suppliers, purchase_orders + items, receipts + items, inventory_batches, inventory_movements (append-only).
- `StockService`: FEFO deduction (transactional, 422 on insufficient stock), expiry tracking (expired/critical ≤3d/soon ≤14d/ok — same thresholds as the frontend), par-level checks; stock always computed from batches, never stored. `InventoryService`: catalog CRUD, PO create/send (draft-only edit/delete), receipts (one batch per item + movements; linked POs → partially_received/received). `BranchScope` on every query (403 cross-branch); `inventory.manage` gate (everyone except kitchen); kitchen gets no `unit_cost`/`value`/`total_value` anywhere (stripped in Resources, server-side).
- Endpoints: CRUD ingredients/units/suppliers/purchase orders (+ `/send`), `POST /receipts` (+ list/show), `GET /inventory`, `/inventory/batches`, `/inventory/expiring`, `/inventory/movements`, `GET /categories`, `/unit-conversions`.
- Seeders mirror the frontend mock (12 materials, 21 batches, 4 suppliers, 4 POs — Tanta 18,610 EGP, all branches 29,692 EGP). Menu items NOT seeded (Phase 4).
- Tests: feature tests per endpoint (`tests/Feature/Inventory/`) + unit tests (`tests/Unit/StockServiceTest.php`); the 33 Phase 1 tests still pass.
- Pushed to GitHub 2026-12-10 (backend Phase 2, commit `69690064`). The frontend Inventory page is now wired to the real API (2026-12-10): `services/inventoryService.js` calls `GET /api/inventory?branch_id=` when `VITE_API_URL` is set and maps the snake_case response to the page's shape; mock remains the fallback. Live check: keeper login 200, Tanta 12 materials / 13 batches / 18,610 EGP, matching the mock. The Inventory page + wiring were pushed 2026-12-10 (commit `f56ddd67`).

## B5c. Backend — Phase 3: Waste & counts (2026-12-10 — done, verified live, pushed commit `c819a028`)

- Migrations: `waste_reasons`, `waste_records`, `stock_counts` + `stock_count_items`, `variance_snapshots` (append-only, no soft deletes/updates). Money `decimal(10,2)`, quantities `decimal(10,3)`; soft deletes everywhere except movements/snapshots.
- `WasteService`: log (unit cost derived server-side from FEFO batches — the request never carries a price, so kitchen staff can log waste too), gross ≤ 500 EGP auto-approves and deducts at log time (`WasteRecord::AUTO_APPROVE_LIMIT`), above 500 stays `pending` until an owner/branch manager approves or rejects (`waste.review` gate); rejected records deduct nothing. Deduction is FEFO via `StockService::deductFefo`, one movement row per batch, reference `waste`.
- `CountService`: draft → submit → approve. Drafts and pending counts never touch stock. Approval adjusts each item to the counted quantity — shortage deducts FEFO, surplus opens an adjustment batch at the ingredient's default cost — and stores a `variance_snapshots` row per item (theoretical, counted, difference, pct, `exceeds_tolerance` at 3% — `VarianceSnapshot::calculate`, pure and unit-tested). Before approval the Resource shows the same variance as a live preview (`variance_final: false`).
- Gates: `waste.review` and `count.approve` (owner + branch_manager via `UserRole::canReview()`); `inventory.manage` for count create/update/submit/delete. BranchScope on every query (403 cross-branch incl. `branch_id=all` from a branch-scoped user); kitchen gets no `unit_cost`/`gross_value`/`total_value` anywhere (stripped in Resources, server-side).
- Endpoints: `GET /waste-reasons`, `GET/POST /waste` (+ show, `/approve`, `/reject`), `GET/POST/PUT/DELETE /stock-counts` (+ `/submit`, `/approve`). Waste list returns `records_count` + `total_value` and filters by status/reason/ingredient/branch.
- Seeders mirror the frontend mock (19 waste records, 14,090 EGP, w-07 pending; 3 counts SC-86/87/88 with total diffs −3.2/−1.1/+0.8 kg; SC-87 approved with stored snapshots). Seeded approved records/counts carry no movements — the seeded batches already hold the post-adjustment stock.
- Bug found live and fixed in this phase: `audit_logs.subject_id` was an integer column, but subjects can have string ids (`m-chicken`, `w-20`, `sc-89`) — SQLite never complained (typeless) while MySQL rejected every such audit write with a 500. Fixed by making the column a string in the original migration + an alter migration (`2026_12_10_000205`) for DBs that already ran it. Also fixed the same latent bug in the sequence generators (`nextWasteId`, `nextCountNumber`, Phase 2's `nextOrderNumber`): they now count soft-deleted rows so a deleted document's number is never reused (was a unique-constraint crash).
- Tests: feature tests per endpoint (`tests/Feature/Waste/`) + unit tests for the pure rules (`tests/Unit/WasteApprovalTest.php`, `tests/Unit/VarianceCalculationTest.php`); the 93 Phase 1+2 tests still pass — 126 passed, 480 assertions.
- NOT pushed to GitHub — local only, awaiting the user's go-ahead.

## B5d. Backend — Phase 4: Sales, recipes, reports, notifications (2026-12-10 — done, verified live, pushed commit `84528b0e`)

- Migrations: `menu_items` (string ids `d-...`, price `decimal(10,2)`), `recipes` + `recipe_items` (versioned — a new version deactivates the old one, old versions stay readable), `sales_records` (unique `branch + menu item + sold_on + qty`), `notifications` (type enum, audience JSON, `read_at`).
- `RecipeService`: dish cost from the active recipe × FEFO batch costs in that branch (default-cost fallback per line when a branch holds no stock, marked `source: "default"`); `createVersion` supersedes the old version. Chicken burger costs 41.35 EGP in Tanta (0.2 kg chicken @180 + 1 bun @4 + 0.05 tomato @18 + 0.03 onion @15).
- `SalesService`: manual sale with server-side price/cost snapshot (duplicate → 422); CSV import (native PHP parse, header `menu_item_id,qty,sold_on`) with preview split into valid/invalid/duplicates and a commit that stores the valid rows and reports imported/skipped-duplicates/invalid — re-importing the same file imports 0 (idempotent).
- `ReportService`: 7 reports (inventory, waste, expiry, variance, dish-cost, suppliers, branches) in JSON + CSV (UTF-8 BOM) + PDF (barryvdh/laravel-dompdf ^3.1, installed cleanly — `composer.json`/`composer.lock` changed, include them in the push). Variance compares opening + receipts − theoretical consumption (sales × recipes) − waste against actual stock, flags > 3% tolerance. `NotificationService`: role-aware, branch-scoped list + mark one/all read.
- **Boundary: sales do NOT deduct stock.** A sale records a price/cost snapshot only; the variance report compares theoretical consumption against actual stock. Consumption-based deduction is a Phase 5 decision.
- Gates: `menu.manage` (owner/manager), `menu.view` (owner/manager/kitchen — kitchen sees names only, no prices), `sales.manage` (manager only), `sales.view` (owner/manager), `reports.view` (owner/manager/keeper — kitchen gets 403 on every report). BranchScope on every query (403 cross-branch incl. `branch_id=all` from a branch-scoped user); kitchen gets no money fields anywhere (stripped in Resources, server-side).
- Endpoints: CRUD `/menu-items` (+ `/dish-cost`, `/recipes` list/create), `GET/POST /sales` (+ show, `/sales/import/preview`, `/sales/import`), `GET /reports/{inventory|waste|expiry|variance|dish-cost|suppliers|branches}?format=json|csv|pdf`, `GET /notifications`, `POST /notifications/read`.
- **2026-12-10 — perf fix:** `GET /menu-items` accepts `branch_id` (resolved via `BranchScope::resolveForRead`, cross-branch still 403) and inlines a `dish_costs` map (same shape as the single `/dish-cost` endpoint) for roles that see financials — kitchen gets no `dish_costs` key at all. The Menu page now loads in 1 request instead of 7 (list + 6 per-dish costs). The single `/dish-cost` endpoint stays for `SaleForm`'s cost preview. `StockService::inventorySummary` loads all in-scope batches in one query (was one query per material); totals unchanged (Tanta 18,610 EGP, all branches 29,692 EGP). Tests: 4 new menu-list tests; full suite 228 passed, 918 assertions.
- Seeders mirror the frontend mock: 6 menu items (chicken burger 120, beef burger 150, shawarma 110, alfredo 95, caesar 70, fries 45 EGP) + v1 recipes (chicken burger uses 0.2 kg chicken), 60 sales records (5 days × 6 dishes × 2 branches), 6 notifications matching `MOCK_NOTIFICATIONS`.
- Spec §13 demo verified end to end (feature test `tests/Feature/Reports/Spec13DemoTest.php` + live curl flow): seeded Tanta chicken 30 kg → receive a 100 kg PO → 130 kg → sell 500 chicken burgers (revenue 60,000, cost 20,675) → spoil 7 kg (1,260 EGP, pending until manager approval) → count chicken at 18 kg and approve → variance report: theoretical 23 kg, actual 18 kg, **variance −5 kg** (flagged).
- Tests: 55 new tests (181 total, 722 assertions) — new unit tests `tests/Unit/DishCostTest.php`, `tests/Unit/CsvImportTest.php`; new feature tests `tests/Feature/Menu/`, `tests/Feature/Sales/`, `tests/Feature/Reports/`, `tests/Feature/Notifications/`; the 126 Phase 1–3 tests still pass.
- Pushed to GitHub 2026-12-10 (commit `84528b0e`, 70 files incl. the Menu/Sales/Reports frontend pages).

## B5e. Backend — Phase 5: Admin, hardening, launch prep, NO AI (2026-12-10 — done, verified live, NOT pushed)

- **AI insights engine explicitly NOT built** — no `insights` table, no detectors, no `/insights` endpoints. It stays out of scope until the user asks for it (it also needs ~4 weeks of real data before it says anything useful).
- Migrations: `settings` (key/value store) + `deleted_at` on `branches` (soft delete, like users).
- `SettingService`: known keys with code constants as defaults — `waste_auto_approve_limit` (500 EGP, `WasteRecord::AUTO_APPROVE_LIMIT`), `variance_tolerance` (0.03, `VarianceSnapshot::TOLERANCE`), `session_lifetime_minutes` (480, `config('session.lifetime')` — applied at boot), `low_stock_threshold` (5.0, default par level suggested when creating an ingredient; every ingredient currently requires a par level, so this is a create-form default, not a live fallback). `WasteRecord::requiresReview(?float $limit)` and `VarianceSnapshot::calculate(..., ?float $tolerance)` take the effective value as a parameter; `WasteService`/`CountService`/`ReportService`/`StockCountResource` pass the setting in. Verified live: limit 100 makes a 360 EGP waste log stay pending; tolerance 0.10 unflags a −9.09% count variance.
- `AdminService`: users (owner-only owner-role assignment, admin manages non-owner users, no self-delete/self-demote, last owner can never be deleted or demoted; passwords hashed by the model cast; soft-deleted emails stay reserved — plain unique index), branches (create `br-<slug>` + rename; delete refused with 422 while the branch has users, stock batches, or open POs), audit-log reads (paginated, filters by user / actor's branch / action / date).
- Gates: `admin.manage` (owner + admin, writes only) and `admin.view` (owner + admin + branch manager, reads). Manager reads are branch-scoped via `BranchScope::resolveForRead` — users list, branches list and audit log show only their own branch; an explicit request for another branch or `all` is a 403, as is opening a user/branch outside their branch. Resolved 2026-12-10 per the user's call (manager read access, not matrix removal): 224 tests pass, live check confirms manager sees 3 Tanta users, settings GET 200, other-branch 403, create-user/settings PUT 403. The frontend routes match: the 4 read routes allow owner/admin/manager, the new/edit form routes stay owner/admin, and the Users/Branches pages hide their create/edit/delete buttons for managers via the matrix (Settings already rendered read-only for VIEW roles).
- Endpoints: CRUD `/admin/users`, CRUD `/admin/branches`, `GET/PUT /admin/settings`, `GET /admin/audit-log`.
- Hardening: rate limits — `throttle:auth` 10/min per IP on login/register/forgot/reset, `throttle:api` 120/min per authenticated user on data endpoints (1000/10000 in tests); standard 429 shape. Queued mail — password-reset notification implements `ShouldQueue` (database queue); invitations send no mail (links only). Backups — `waffar:backup` (mysqldump via a temp defaults file, never on a command line; SQLite copied as a file) + uploads tarball into `storage/backups/`, `--prune` keeps the newest 7 sets, scheduled daily 02:00 in `routes/console.php`.
- Launch prep (prepare only, nothing deployed): `DEPLOY.md` (Forge/VPS + Railway steps, env vars, queue worker supervision, scheduler cron) + `.env.production.example` (placeholders only) + production-readiness checklist in `backend/README.md`. Deploying to Railway since 2026-12-10 (user decision): `backend/railway.json` (Nixpacks build + migrate-and-serve start command), Railway env table in `DEPLOY.md`, frontend on Vercel — Railway Free fits exactly MySQL + API + worker (3 services). Deployed 2026-12-10: Railway project "brilliant-blessing" (API https://waffar-production-66da7b05.up.railway.app) + Vercel https://waffar-pink.vercel.app. 419 fix 2026-12-10: login failed with 419 in browsers because the SPA cannot read the cross-site XSRF cookie — the API is now reached through `vercel.json` rewrites (`/api/*`, `/sanctum/*` → Railway) and `VITE_API_URL` is the Vercel origin itself; never point it back at the Railway domain.
- **Boundary (unchanged): sales do NOT deduct stock.** Consumption-based deduction is still the open Phase 5 decision for the user — not decided here.
- Tests (Phase 5, at the time): 36 new tests (217 total, 868 assertions) — feature `tests/Feature/Admin/` (users, branches, settings incl. live limit/tolerance behavior, audit log, rate limit 429, queued mail, backup command) + unit `tests/Unit/SettingServiceTest.php`, `tests/Unit/BackupPruneTest.php`; the 181 Phase 1–4 tests still pass. `vendor/bin/pint --test` passes on the new/modified files. Current totals are in §B5f (248 tests, 1100 assertions).
- Bugs found and fixed during verification: settings JSON floats decode as ints (test casts); `assertContainsOnly` misuse on plain values; email-uniqueness validation ignored soft-deleted rows while the DB unique index does not (validation now matches the index — reuse is a 422); backup test's file-based SQLite broke RefreshDatabase's static migrated-state (test restructured to migrate a temp file itself); count test assumed tomato stock 21 (seeded stock is 22 — the Phase 3 number came after a prior waste log).
- NOT pushed to GitHub — local only, awaiting the user's go-ahead.

## B5f. Backend — Dashboards + notification triggers + dish waste (2026-12-10 — done, verified live, NOT pushed)

- `GET /api/dashboard` (role-resolved server-side, branch-scoped via `BranchScope::resolveForRead`, kitchen gets no money fields): `DashboardService` + `DashboardController`, one call returns everything the four dashboards display — inventory value/materials/batches, waste cost/records (rolling 30 days, pending + approved, rejected excluded), `waste_by_reason`, `top_wasted`, `pending_reviews` + list, `recent_waste`, `pending_counts`, `counts_to_approve` (live preview: counted − current stock), `pending_receipts` (sent + partially_received only — drafts excluded, unlike the mock which counted draft PO-1038), `low_stock`, `expiring` (14d), `branch_comparison` (owner/admin only), `insights` (owner/admin only, max 3 computed facts — top waste reason this month, batches expiring ≤3d, most-wasting branch in all-branches view; fallback "مفيش هدر مسجّل آخر ٣٠ يوم" — no AI). Kitchen payload: only `today_waste` (created today, no money keys at all), `expiring_soon` (7d), `menu_items` (id/name/category). Admin gets the owner-shaped payload.
- Notification triggers (`NotificationService::notifyWasteReview`, `notifyDishWasteReview`, `notifyCountSubmitted`, `notifyCountApproved`, called inside the write transactions in `WasteService`/`CountService`): (a) waste over the auto-approve limit → owner + branch manager, title "هدر جسيم محتاج مراجعة", link `/waste`; (b) dish waste over the limit → same audience, title "هدر طبق محتاج مراجعة", body "N × dish — reason, value"; (c) count submitted → owner + branch manager, title "جرد SC-89 مستني اعتمادك", link `/stock-counts`; (d) count approved → the keeper who submitted it, title "تم اعتماد الجرد SC-88". Small auto-approved waste creates nothing. No count-reject notification exists — there is no count-reject endpoint (counts only go submitted → approved).
- Dish waste: migration `2026_12_10_000500` adds nullable `menu_item_id` (FK, restrictOnDelete), `dish_qty`, `group_id` (indexed) to `waste_records`. `POST /waste` accepts `type: 'dish'` + `menu_item_id` + whole-number qty ≥ 1 (no active recipe → 422; insufficient stock in any ingredient → 422, nothing deducted). `WasteService::logDishWaste` prices every line with `fefoUnitCost`; total = dish cost × qty; the auto-approve limit applies to the TOTAL, not per line; creates one record per recipe line sharing group id `wg-##` + `menu_item_id` + `dish_qty`, deducts FEFO per line only when auto-approved. Approve/reject are group-aware (acting on one line reviews the whole group). Controller returns the first line as `waste` plus a `waste_group` object (group_id, dish, qty, status, total_value — null for kitchen — and the line records). `WasteResource` exposes `menu_item_id`/`menu_item_name`/`dish_qty`/`group_id`; kitchen still gets no money fields.
- Tests: 20 new tests, 182 assertions — `tests/Feature/Dashboard/DashboardTest.php` (8: owner all/single-branch, manager + cross-branch 403, keeper, kitchen zero-money, admin owner-shaped, unauth 401), `tests/Feature/Notifications/NotificationTriggersTest.php` (4), `tests/Feature/Waste/DishWasteTest.php` (8: FEFO deduction per line + line gross values, group approve/reject, insufficient stock 422, no-active-recipe 422, kitchen zero money, cross-branch 403, fractional qty validation). Full suite: **248 passed, 1100 assertions** (was 228/918). `vendor/bin/pint --test` passes on the 13 touched PHP files.
- Frontend wiring (same change, NOT pushed): `services/dashboardService.js` rewritten — `getOwnerDashboard`/`getManagerDashboard`/`getKeeperDashboard`/`getKitchenDashboard` and `getNotifications`/`markNotificationRead`/`markAllNotificationsRead` call `GET /api/dashboard`, `GET /api/notifications`, `POST /notifications/read` when `VITE_API_URL` is set, mock fallback otherwise (mock functions renamed `*Mock`, bodies unchanged; `searchAll` stayed mock-only at that point — it was wired to the real API later, see §B5g). The bell needs no code change — it already imports those service functions. The owner dashboard's 3 hardcoded `MOCK_INSIGHTS` are gone from the live path (mock fallback keeps them); the two stale hints were fixed (manager: Phase 3 pages exist; kitchen: recipes/dish costs are in Phase 4).
- Frontend dish waste (same change, NOT pushed): `services/wasteService.js` — `logWaste` sends `type: 'dish'` + `menu_item_id` and maps the `waste_group` response; mock dish path prices from `MOCK_RECIPES` (active v1) + material unit costs with group-aware review; new exported `groupWasteRows(records)` collapses lines sharing a `group_id` into one display row. `pages/app/WasteForm.jsx` — type toggle (خامة / طبق), dish picker lists menu items with an active recipe (names only for kitchen), dish qty must be a whole number ≥ 1, result screen renders "N × dish" + total + line breakdown. `pages/app/Waste.jsx` — list grouped with `groupWasteRows`, grouped pending/records counts on the stat cards, search matches dish names, review buttons act on `firstLineId` so a group is approved/rejected at once.
- Dashboard dish-waste grouping FIXED locally 2026-12-18 (NOT pushed): `DashboardService::groupWasteEvents` collapses dish lines into one event BEFORE counting/taking five, so `pending_reviews` counts events, `pending_reviews_list`/`recent_waste` show one "N × dish" row with summed `gross_value` + `lines_count`, and kitchen `today_waste` groups too (still zero money). Frontend `mapWasteRow` now reads the kitchen nested `material` shape (names rendered blank before), carries `displayName`/`grossValue`; Manager/Kitchen dashboards render them. 2 new DashboardTest cases; full suite **265 passed (1191 assertions)**; `npm run build` passes. Awaiting user's go-ahead to push.
- Verified live 2026-12-10 (local seeded DB): owner dashboard 29,692 EGP / 14,090 waste / 3 insights; manager Tanta 18,610 / 9 expiring / 2 pending receipts / SC-88 −3.2 kg; kitchen zero money keys, 6 menu names; manager cross-branch 403; notifications 6 → mark one read 5 → mark all 0; waste over limit (5 kg beef) created the review notification; count SC-89 submit created its notification; dish waste 2 burgers auto-approved 82.70 EGP (4 lines), 20 burgers pending 827 EGP, group approve applied; dashboard waste total then 16,599.70 EGP (14,090 + 1,600 + 82.70 + 827). `npm run build` passes; preview 200 on `/`, `/login`, all four dashboard routes, `/waste`, `/waste/new`. Dev DB re-seeded clean afterwards (29,692 / 14,090, 6 notifications).
- NOT pushed to GitHub — local only, awaiting the user's go-ahead.

## B5g. Backend — Global search on real data (2026-12-10 — done, verified live, pushed 7ffea336)

- `GET /api/search?q=&branch_id=` (`SearchService` + `SearchController::index`, `SearchRequest` validates `q` required 2–100 chars): materials by name or category with live on-hand stock for the resolved branch (via `StockService::stockForIngredient`, summed across branches for owner/admin `all`), suppliers by name, menu items by name or category. Response is exactly `{ materials, suppliers, menuItems }` with snake_case fields (`base_unit`, `par_level`, `stock`, `phone`, `price`). Permissions mirror the list endpoints — ingredients/suppliers for every role, menu items only when `menu.view` allows (owner/manager/kitchen; keeper and admin get `[]`); kitchen receives no `price` key. Branch scope via `BranchScope::resolveForRead` (manager cross-branch or `all` → 403).
- Tests: 9 new tests, 46 assertions — `tests/Feature/Search/SearchTest.php` (owner all-branches live stock 46 kg / single-branch 30 kg, category + supplier matches, manager scoped + cross-branch 403, kitchen menu names with no price key, keeper/admin no menu items, short/missing query 422, no matches → three empty arrays, records created through the API show up in search). Full suite: **257 passed, 1146 assertions** (was 248/1100). `vendor/bin/pint --test` passes on the 5 touched PHP files.
- Frontend wiring (same change): `services/dashboardService.js` — `searchAll` now calls `GET /api/search` when `VITE_API_URL` is set (snake_case → camelCase mapping; `price` mapped only when the server sends it), mock renamed `searchAllMock` and kept as fallback. `components/layout/GlobalSearch.jsx` needed no changes — the API shape matches what it renders.
- Verified live 2026-12-10 (local seeded DB, 19 checks): owner دجاج → chicken 46 kg all branches / 30 kg Tanta; النيل → شركة النيل للتوريدات; خضار → 3 materials; manager cross-branch and `all` → 403; kitchen برجر → 2 dishes, no `price` key; keeper `menuItems` empty; 1-char query → 422; no-match query → three empty arrays; a newly created ingredient (كزبرة خضراء, via `POST /ingredients`) appeared in search with stock 0 and was deleted again — dev DB left clean (12 ingredients, 0 trashed). `npm run build` passes; preview 200 on `/` and `/login`.

## B5h. Backend — Guest 401 fix (2026-12-11)

- Bug: unauthenticated requests to protected routes returned 500 `{"message":"Server Error"}` instead of the designed Arabic 401 — but only for requests **without** `Accept: application/json` (browser-like fetches). The SPA always sends that header, so real app use was unaffected; the fault looked intermittent because JSON-Accept checks passed while browser-like checks 500'd (found 2026-12-11, twice in one day).
- Cause: Laravel's `Authenticate` middleware builds the guest redirect with `route('login')` for non-JSON requests; this API-only backend has no `login` route, so it threw `RouteNotFoundException` before the `AuthenticationException` (and its Arabic 401 handler in `bootstrap/app.php`) was ever reached.
- Fix: `$middleware->redirectGuestsTo(fn (Request $request) => null)` in `backend/bootstrap/app.php` — no guest redirect, every unauthenticated API request gets the Arabic 401 JSON.
- Regression test: `test_protected_routes_return_401_for_guests_without_json_accept_header` in `tests/Feature/Auth/BranchAndSessionTest.php` (plain `get()`, no JSON Accept — the old guest test used `getJson()`, which is why it never caught this). Verified the test fails with 500 when the fix line is removed and passes with it.
- Found while fixing: that test file held two classes (`BranchTest` + `SessionTest`), neither matching the file name, so PHPUnit silently skipped the whole file — those 5 tests had never run in any suite. Merged into one `BranchAndSessionTest` class; the logout test needed a real login flow + explicit `assertGuest('web')` + `forgetGuards()` (auth:sanctum switches the default guard; the Sanctum guard caches its user in-process). Full suite now **263 passed (1168 assertions)** — the 257 before plus the 6 from this file.

- Inventory page (`/inventory`, replaces `ComingSoon` for that route; all roles can view it — INVENTORY is VIEW+ for every role in the permission matrix):
  - `services/inventoryService.js` (`getInventory(branchId, role)`): materials that have batches in the active branch, stock vs par level, batches in FEFO order with expiry status (`batchStatus` / `BATCH_STATUS_META` from `utils/dashboard.js`), total value. Kitchen: `unitCost` stripped from materials and batches and no money totals — same pattern as `getKitchenDashboard()`. Since 2026-12-10 it calls the real API (`GET /api/inventory?branch_id=`, snake_case → camelCase mapping) when `VITE_API_URL` is set; mock is the fallback when it is not.
  - `pages/app/Inventory.jsx`: stat cards (value / below-par / expiring-soon / counts — value card hidden for kitchen), search by name/category, filter chips (الكل / تحت الحد الأدنى / قرب ينتهي), per-material card with its batches (qty, expiry text, status pill, branch name when viewing "كل الفروع"). Branch-aware via `BranchContext`.
  - `styles/app.css`: inventory toolbar/filter-chip/grid styles, plus the missing `.dash-card` base rule (the class `DashboardCard` already rendered, but no base style existed — Phase 2 dashboards get a proper card surface too).
- Waste + Count pages (2026-12-10 — code done, browser test pass pending):
  - `services/wasteService.js` (`getWaste(filters, role)`, `getWasteReasons()`, `logWaste`, `approveWaste`, `rejectWaste`): calls the real API (`GET /waste` with branch/status/reason filters, `POST /waste`, `POST /waste/:id/approve|reject`, `GET /waste-reasons`) when `VITE_API_URL` is set; mock (localStorage-backed, seeded from `MOCK_WASTE_RECORDS`) is the fallback. The request never carries a price — the server derives the unit cost from FEFO. Kitchen: `unitCost`/`grossValue` stripped and no money totals. Since 2026-12-10: dish waste — `logWaste` sends `type: 'dish'` + `menu_item_id` (whole-number qty), maps the `waste_group` response; mock prices dish waste from the active recipe; `groupWasteRows(records)` collapses a dish group into one "N × dish" row (see §B5f).
  - `services/countService.js` (`getCounts`, `getCount`, `createCount`, `updateCount`, `deleteCount`, `submitCount`, `approveCount`): same API-or-mock pattern (`/stock-counts` + `/submit` + `/approve`). Variance is kg-only, no money anywhere. Mock detail items are derived deterministically from the seed summaries (branch stock ± a share of the seed total diff, so the item diffs add up to it).
  - `pages/app/Waste.jsx` (`/waste`): stat cards (value / pending review / records — value card hidden for kitchen), status filter chips, reason select, search by material or dish name, per-record card with status pill + approve/reject buttons for owner/manager on pending records. Since 2026-12-10 (perf fix): one `getWaste` call per load — list and stat cards share it, status/reason/search filter client-side (was 2 waste calls). Since 2026-12-10 (dish waste): dish lines are grouped into one "N × dish" row with a line breakdown, and review acts on the whole group.
  - `pages/app/WasteForm.jsx` (`/waste/new`): log-waste form (material with stock, reason, qty, notes) explaining the 500 EGP auto-approve rule; result panel shows the record's status (auto-approved vs pending review). Since 2026-12-10: type toggle (خامة / طبق) — dish picker lists menu items with an active recipe (names only for kitchen), dish qty must be a whole number, result panel renders "N × dish" + total + line breakdown.
  - `pages/app/StockCounts.jsx` (`/stock-counts`): counts list (number, branch, date, status, items count, total diff kg) with an inline detail view (per-item theoretical vs counted, difference + %, "خارج الحد" flag) and submit (keeper, drafts) / approve (manager, pending) buttons. `utils/navigation.js` gained a sidebar "الجرد" item; the manager dashboard's "مراجعة" link now points at `/stock-counts` instead of `/stock-count/new`.
  - `pages/app/StockCountForm.jsx` (`/stock-count/new`, keeper only): create form (branch + dynamic item rows with counted quantities, no duplicate materials), saves as a draft, then offers "ابعت للاعتماد" right on the result panel.
  - Routes carry `ProtectedRoute allowedRoles` matching the permission matrix (waste: owner/manager/keeper/kitchen; log form: manager/keeper/kitchen; counts list: owner/manager/keeper; count form: keeper only). `updateCount`/`deleteCount` exist in the service for API parity but no role has UI access to them in the matrix, so no page renders those buttons.
- Purchasing + Receiving pages (2026-12-10 — code done, browser test pass pending):
  - `services/purchaseOrderService.js` (`getPurchaseOrders(filters, role)`, `getPurchaseOrder`, `createPurchaseOrder`, `updatePurchaseOrder`, `deletePurchaseOrder`, `sendPurchaseOrder`): calls the real API (`GET/POST/PUT/DELETE /purchase-orders`, `POST /purchase-orders/:id/send`) when `VITE_API_URL` is set; mock (localStorage-backed, seeded from `MOCK_PURCHASE_ORDERS`) is the fallback. PO-1040 is partially received in the seed. Edit/delete are draft-only (server enforces it, mock mirrors it).
  - `services/catalogService.js` (`getSuppliers`, `createSupplier`, `updateSupplier`, `deleteSupplier` + `getIngredients`): supplier API (`GET/POST/PUT/DELETE /suppliers`) with the same mock fallback; mock delete refuses a supplier with orders or receipts, like the server.
  - `services/receiptService.js` (`getReceipts`, `getReceipt`, `createReceipt`): calls the real API (`GET /receipts`, `POST /receipts`) when set; mock fallback updates the linked order's received quantities and status (partially_received/received) via `applyReceiptToMockOrder`, like the server.
  - `pages/app/Purchases.jsx` (`/purchases`): PO list with status filter chips, supplier/number search, stat cards (orders value / open / fully received — value card hidden for kitchen), per-order card with received progress, detail expand, send (manager, drafts), edit/delete (manager, drafts), receive link (sent/partially-received orders), plus a suppliers section (list + inline add/edit form, delete with confirm — delete refused for suppliers with orders/receipts). Since 2026-12-10 (perf fix): one `getPurchaseOrders` call per load — list and stat cards share it, status filter applies client-side (was 2 PO calls).
  - `pages/app/PurchaseOrderForm.jsx` (`/purchases/new` and `/purchases/:id/edit`, manager only): supplier picker, branch, expected date, notes, dynamic item rows (material + qty + unit cost, no duplicate materials, price defaults from the material); saves as draft, then offers "ابعت للمورّد" on the result panel. Edit mode pre-fills a draft and replaces its items on save; a sent order shows a locked message instead of the form.
  - `pages/app/Receiving.jsx` (`/receiving`): receipts list (order number or "استلام مباشر", supplier, received by, date, items with expiry), search by PO number/supplier, stat cards (value / linked / count — value hidden for kitchen).
  - `pages/app/ReceiveForm.jsx` (`/receiving/new`, manager/keeper): pick a sent/partially-received order (remaining quantities pre-filled) or a direct receipt (supplier + free items); per-item received qty + unit cost + expiry date; "استلم كل المتبقي" fills every remaining quantity (receive-as-is), rows can be removed for partial receiving of a subset, and a linked order moves to partially_received/received on save. Kitchen staff never see prices anywhere on these pages (server strips them; services keep the same stripping as a UX layer).
- `npm run build` passes; `vite preview` smoke test passes (200 on `/`, `/inventory`, `/waste`, `/waste/new`, `/stock-counts`, `/stock-count/new`). Mock path verified at runtime (17 checks: waste list/totals, kitchen money stripping, log → auto-approve/pending → approve/reject, count create → submit → approve, SC-88 item diffs sum to −3.2 kg). Live API check: keeper login 200, `GET /waste` Tanta 16 records / 12,200 EGP with w-07 the only pending, `GET /stock-counts` SC-88 pending_approval 5 items −3.2 kg — shapes match the mappers.

## B3. App shell & dashboards (2026-12-06 — code done, browser test pass pending)

- App shell (`layouts/AppLayout.jsx`): green sidebar on desktop (nav from permissions via `utils/navigation.js`, user card + logout at the bottom), top bar (global search, branch selector / branch chip, notifications bell, profile menu), bottom nav on mobile (home, inventory, purchases, centre "+" quick-actions sheet, "المزيد" sheet with the rest + profile + logout). Fixed 2026-12-10: the "+" used to sit in a 4-column grid with 5 children so it crowded the purchases tab (and "المزيد" wrapped out of view) — the bar is now 5 equal columns with the "+" pinned to the centre column and "المزيد" to the last one. Fixed 2026-12-10: the sidebar nav list could be taller than a short screen and had no scroll, so the bottom items (e.g. الإعدادات) and the user card/logout were cut off and unreachable — `.sidebar__nav` now scrolls inside the sidebar (`min-height: 0; overflow-y: auto`) with the logo and footer pinned. Fixed 2026-12-11: buttons looked oversized at the 18px root — `.btn` now uses a `--font-size-button: 0.9rem` token (≈16px) while all small text (hints, labels, bottom nav) keeps its size.
- Branch context (`context/BranchContext.jsx`): owner/admin switch branches or "كل الفروع" (persisted in localStorage); everyone else is locked to their own branch. Dashboards and notifications filter by the active branch.
- Global search (`components/layout/GlobalSearch.jsx`): overlay search across materials (with on-hand stock + below-par flag), suppliers (phone), menu items (price hidden for kitchen staff). Debounced, min 2 chars. Since 2026-12-10 it calls the real API (`GET /api/search` via `searchAll` in `dashboardService.js`) when `VITE_API_URL` is set; mock is the fallback (see §B5g).
- Notifications bell (`components/layout/NotificationBell.jsx`): unread badge, dropdown list, click marks read + navigates, "mark all read". Since 2026-12-10 it calls the real API (`GET /api/notifications`, `POST /notifications/read`) via `dashboardService.js` when `VITE_API_URL` is set; mock (localStorage read state, seeded from `MOCK_NOTIFICATIONS`) is the fallback. New notifications are created by backend triggers (see §B5f): waste over the limit, dish waste over the limit, count submitted, count approved.
- Dashboards (mock data in `services/mockDashboardData.js`, access via `services/dashboardService.js` — same swap-for-API pattern as auth; dates are relative to "now" so the demo always looks alive):
  - Owner (`/dashboard/owner`): inventory value, waste this month, pending gross-waste reviews, counts awaiting approval, waste by reason (computed from records: expired 51% / damaged 28% / prep error 22%), top 5 wasted materials, branch comparison table, computed highlights (top waste reason, batches expiring ≤3d, most-wasting branch — real data, not AI). Since 2026-12-10 the dashboards call `GET /api/dashboard` via `dashboardService.js` when `VITE_API_URL` is set; mock is the fallback (see §B5f).
  - Branch manager (`/dashboard/manager`): "needed from me today" (expiring batches ≤14d, pending receipts, counts to approve, below-par items), quick actions (receive / log waste / start count), recent waste.
  - Store keeper (`/dashboard/keeper`): pending receipts, below-par items, expiring batches (FEFO order).
  - Kitchen (`/dashboard/kitchen`): today's waste (quantities only — **no prices/costs, per spec §3.2**; the service strips `unitCost` and money totals), expiring-soon batches for prep planning, menu (names only, no prices).
- Per-role home paths (`getHomePath`): owner/admin → `/dashboard/owner`, manager → `/dashboard/manager`, keeper → `/dashboard/keeper`, kitchen → `/dashboard/kitchen`. `SessionPlaceholder` and the `/app` route are deleted.
- Phase 3+ routes (`/inventory`, `/purchases`, `/menu`, `/waste`, `/settings`, `/receiving`, `/waste/new`, `/stock-count/new`) render a `ComingSoon` page so sidebar/quick-action links never dead-end; the real pages replace it when their phase lands.
- `ProtectedRoute` now also renders `children` (role-gated dashboard pages) instead of only `<Outlet />`.
- Mock seed (Tanta + Mahalla): 12 materials, 21 batches, 4 suppliers, 6 menu items, 4 purchase orders, 3 stock counts, 19 waste records (total 14,090 ج), 6 notifications, 3 sample insights. Tanta inventory value 18,610 ج, Mahalla 11,082 ج.

## B2. Auth completion (2026-12-06 — code done, browser test pass pending)

- Forgot password page (`/forgot-password`): email form, always-"succeeds" (never reveals whether the email exists), success state. Mock returns the reset token and shows the reset link in DEV only; the real API emails it.
- Reset password page (`/reset-password?token=…`): token verified on load, invalid/expired states with a link to request a new one, new password + confirmation, success → login. Reset links are valid 1 hour, one use only.
- Accept-invitation page (`/accept-invite?token=…`): shows the invited name/email/role/branch, set password + confirmation, success → login. Invites are valid 7 days, one use only. Mock seeds two demo invites (`invite-owner-demo`, `invite-admin-demo`).
- 403 page (`/403`): signed-in users with the wrong role are redirected here by `ProtectedRoute` (was: redirect home). Shows the current role and a button back home.
- Session expiry handling: `AuthContext` arms a timer at the session's `expiresAt` and auto-logs-out mid-use; Login shows a one-time "انتهت جلستك" notice afterwards. A 401 from the API fires `waffer:unauthorized` and also logs out. `getSession()` now returns `{ user, expiresAt }`.
- Profile page (`/profile`, protected): shows email/role/branch, edit full name, change password (current + new + confirm). Linked from the temporary `/app` page.
- Laravel API adapter: `axios` added; `services/api/client.js` (Axios instance, `withCredentials`, Sanctum CSRF cookie fetch with one 419 retry, error mapping to `AuthError`) and `services/apiAuthService.js` (same contract as the mock: login/register/logout/getSession/getBranches/reset/invite/profile/password). `services/authService.js` is now a facade: when `VITE_API_URL` is set it uses the API, otherwise the mock. The old mock moved to `services/mockAuthService.js` unchanged in behavior. `VITE_SESSION_TTL_MS` is a dev-only override for testing expiry.
- Login's "forgot password" is now a real link to `/forgot-password` (was a dead button).

## C. Project Structure

```
src/
  assets/                 static images (logo file goes here when exported)
  components/
    common/               generic UI: Button, TextField, PasswordField, SelectField,
                          Checkbox, Alert, FieldError, Logo
    auth/                 auth-only UI: AuthHeader, RoleSelector
  context/AuthContext.jsx session state (user, login, register, logout,
                          updateProfile, changePassword) + session-expiry
                          timer + `waffer:unauthorized` listener
  context/BranchContext.jsx active branch (owner/admin can switch or pick
                          "all"; others locked to their branch)
  hooks/                  useAuth, useForm (validation + submit), useBranches
  layouts/AuthLayout.jsx  split screen brand panel + page
  layouts/AppLayout.jsx   sidebar + top bar + mobile bottom nav + sheets
  pages/
    auth/                 Login.jsx, Register.jsx, ForgotPassword.jsx,
                          ResetPassword.jsx, AcceptInvite.jsx
    app/Profile.jsx, Inventory.jsx (Phase 3)
    dashboard/            OwnerDashboard.jsx, ManagerDashboard.jsx,
                          KeeperDashboard.jsx, KitchenDashboard.jsx
    ComingSoon.jsx        placeholder for Phase 3+ routes
    Forbidden.jsx         403 page
    NotFound.jsx
  routes/                 AppRoutes, ProtectedRoute (wrong role → /403,
                          also renders children), GuestRoute
  services/               authService (FACADE: API when VITE_API_URL is set,
                          mock otherwise), mockAuthService (MOCK incl. reset
                          tokens + invites + profile), apiAuthService (Laravel
                          API), api/client.js (axios + Sanctum CSRF),
                          authErrors, mockData, mockDashboardData (MOCK
                          materials/batches/orders/waste/notifications),
                          dashboardService (MOCK dashboards/search) ← replace
                          mocks with API
                          inventoryService (MOCK inventory page: materials,
                          FEFO batches, branch filter, kitchen strips costs)
  styles/                 tokens.css (brand), base.css, components.css, auth.css
                          (incl. invite-card, profile-divider, forbidden-icon),
                          app.css (shell, sidebar, top bar, bottom nav,
                          sheets, search, notifications, dashboards)
  utils/                  roles.js, permissions.js, validators.js,
                          dashboard.js (pure rules: batch status, par level,
                          waste by reason, EGP/time formatting),
                          navigation.js (sidebar/bottom-nav/quick actions from
                          permissions)
  App.jsx, main.jsx
```

## D. Remaining Tasks

Status legend: `[x]` done · `[ ]` pending. Spec references are to `Waffer_Final_Complete_Spec.docx`.

### Authentication & Authorization
- [x] Login page
- [x] Register page + role/branch selection
- [x] Mock auth service, session, logout function
- [x] Centralized roles and permission matrix
- [x] Forgot password page (reset link valid 1 hour)
- [x] Reset password page
- [x] Accept-invitation page (set password from emailed link) — Owner/Admin/user invites
- [x] 403 "no permission" page and redirect for wrong role
- [x] Session expiry handling + auto logout
- [x] Replace mock `authService` with Laravel API (Sanctum cookie session, CSRF)
- [x] Profile page

### Main Layout & Navigation
- [x] App shell: sidebar (desktop), bottom nav + "+" quick actions sheet (mobile), top bar
- [x] Sidebar built from permissions per role
- [x] Branch selector in top bar (Owner only; fixed branch name for others)
- [x] Global search, notifications bell
- [x] Per-role home path (replace `getHomePath`), remove `SessionPlaceholder`

### Owner Dashboard
- [x] Waste cost, inventory value, waste by reason, branch comparison, AI highlights

### Branch Manager Dashboard
- [x] "Needed from me today" cards (near-expiry batches, pending receipts, counts to approve)
- [x] Quick actions: receive goods, log waste, start count

### Store Keeper & Kitchen Dashboards (needed as per-role home pages)
- [x] Keeper: pending receipts, below-par items, expiring batches (FEFO)
- [x] Kitchen: today's waste (quantities only, no prices/costs), expiring-soon batches, menu (no prices)

### Inventory Management
- [ ] Materials & units (conversions)
- [x] Stock list with status (enough / below par / near expiry) — Inventory page (2026-12-09)
- [x] Batches (FEFO) — Inventory page (2026-12-09)
- [ ] Expiry page (3/7/14 days, colour coded)
- [ ] Stock movements log (append-only)

### Suppliers Management
- [ ] Suppliers list, details, create/edit form

### Purchase Orders
- [x] Orders list with filters, create/edit form, statuses — Purchases pages (2026-12-10, see §G)

### Receiving Management
- [x] Receive from order, partial receiving, direct receiving — Receiving pages (2026-12-10, see §G). "Receive as-is" is the prefilled remaining-quantity form.

### Sales & Recipes
- [x] Menu items, recipes (versioned), dish cost — Menu + MenuItemForm pages (2026-12-10, see §G)
- [x] Sales entry (manual + CSV with preview and duplicate handling) — Sales + SaleForm + SalesImport pages (2026-12-10, see §G)

### Waste Management
- [ ] Quick waste form (max 3 taps), waste records with filters
- [ ] Gross-waste review (approve / reject)

### Stock Count
- [ ] Daily cycle count, optional blind count, manager approval

### Reports & Analytics
- [x] Inventory, waste, expiry, variance, dish cost, suppliers, branch comparison; PDF/CSV export — Reports page (2026-12-10, see §G)

### AI Insights
- [ ] Insights list with reasons, numbers and confidence; recommendation → action buttons

### User & Branch Management
- [ ] Users list, invite user, disable user
- [ ] Branches list, details, create form
- [ ] Settings and audit log pages

### Cross-cutting
- [ ] Empty / loading (skeleton) / error states per page
- [ ] Unsaved-changes confirmation and form autosave
- [ ] Self-host the Cairo font (currently loaded from Google Fonts)
- [ ] Lint + formatting setup, automated tests (validators, permissions, auth flow)

## E. Development Rules

1. Functional components and hooks only; keep components small, one responsibility each.
2. Pages compose components; no business rules inside JSX. Rules live in `utils/`, data access in `services/`.
3. Pages never call storage or the API directly — only through `services/`, consumed via hooks/context.
4. Roles and permissions come only from `utils/roles.js` and `utils/permissions.js`. Never hardcode role strings in components.
5. Frontend permissions only hide/show UI. Never treat them as security; the backend decides.
6. Styling: use the CSS variables in `styles/tokens.css`; no hardcoded brand colours in components. Controls ≥ 44px. Visible focus states.
7. UI text is Arabic (simple, Egyptian tone). Buttons say what they do. Errors say what went wrong and how to fix it.
8. Every screen must work on mobile, tablet and desktop, in RTL.
9. Kitchen staff must never see prices or costs — use `canSeeFinancials`, and the API must not send them.
10. Add a dependency only with a clear reason.
11. New pages/features: add the route in `routes/AppRoutes.jsx`, update this file in the same change.
12. Remove `mockData.js` and mock logic once the real API is connected.
13. **Clean code, everywhere (standing rule):** SOLID; one responsibility per class/function; small functions that do one thing; meaningful names; no magic numbers — named constants; no duplicated logic, extract it; no dead code, no commented-out code.
14. **Backend structure:** thin controllers (HTTP only) → service layer for business rules → Eloquent models for data. Validation in Form Requests, responses via API Resources, authorization in Policies/Gates. No queries or business rules in controllers, no business rules in JSX (frontend rule 2 still applies).
15. **Tests are part of done:** every endpoint gets a feature test, every pure rule a unit test. A change without its test is unfinished.
16. **Consistency:** PSR-12 (PHP), same patterns as the existing code unless there's a reason to change them — and then change them everywhere, not in one file.

## F. Progress Tracking

**Phase 1 — Authentication (Login & Register)**
- [x] Project scaffold (Vite + React + Router)
- [x] Brand tokens and base styles
- [x] Reusable form components
- [x] Login page
- [x] Register page
- [x] Role selection + branch selection
- [x] Validation + loading/error states
- [x] Mock auth service + session + logout
- [x] Routing + guest/protected routes
- [x] TODO.md
- [ ] Manual browser test pass (run `npm install && npm run dev`, check console)
  - Blocked 2026-12-06: the cloud browser cannot reach `localhost` (loopback
    blocked), and tunnels from this machine fail (localtunnel hangs,
    cloudflared quick tunnel fails TLS). `npm run build` passes and the
    preview server serves `/`, `/login` (200, JS bundle loads). Full
    click-through (register → login → profile → forgot/reset → invite →
    403 → 60s session expiry) still needs a browser on the same machine as
    the dev server — run it locally, or re-run the pass once the dev server
    is reachable. **Update 2026-12-06 (Phase 2):** the wrong-role → `/403`
    redirect is now testable end-to-end — role-restricted routes exist
    (e.g. log in as kitchen and open `/dashboard/owner`).

**Phase 2 — App shell & dashboards**
- [x] App shell (sidebar, top bar, mobile bottom nav + quick-actions sheet)
- [x] Sidebar / bottom nav / quick actions from the permission matrix
- [x] Branch selector (owner) / fixed branch chip (others)
- [x] Global search (materials, suppliers, menu items)
- [x] Notifications bell (unread badge, mark read / mark all read)
- [x] Owner dashboard
- [x] Branch manager dashboard ("needed today" + quick actions)
- [x] Store keeper dashboard
- [x] Kitchen dashboard (no prices/costs, per spec §3.2)
- [x] Per-role home paths; `SessionPlaceholder` deleted
- [x] `ComingSoon` pages for Phase 3+ routes
- [ ] Manual browser test pass (same blocker as Phase 1 — needs a browser on
  the same machine as the dev server): log in as each of the 5 mock roles
  and check the right dashboard + sidebar items; owner switches branch and
  the numbers change; search "دجاج" shows stock; bell marks a notification
  read; kitchen dashboard shows no EGP anywhere; kitchen opening
  `/dashboard/owner` lands on `/403`.

## G. Progress Log

- **2026-12-10 — Phase 5 frontend: Admin pages.** `adminService.js` (users, branches, settings, audit log — real API when `VITE_API_URL` is set, localStorage-backed mock fallback otherwise; mock enforces the server safety rules: owner-only owner role, no self-delete/self-demote, last-owner protection, used-branch delete refusal, reserved emails) + `utils/admin.js` (setting explanations, audit action labels, `br-<slug>` helper); `AdminUsers.jsx` (`/admin/users`: search + role filter, pagination, delete confirm, self/last-owner delete disabled with the reason shown), `AdminUserForm.jsx` (`/admin/users/new`, `/admin/users/:id/edit`: name/email/password/role/branch, owner role hidden for admin actors, role locked for self + last owner), `AdminBranches.jsx` (`/admin/branches`: list, delete confirm, server 422 shown), `AdminBranchForm.jsx` (`/admin/branches/new`, `/admin/branches/:id/edit`: `br-<slug>` id with Arabic-name transliteration suggest, id immutable in edit), `AdminSettings.jsx` (`/admin/settings`: the 4 settings with stored/default source + Arabic explanation each, read-only rendering when the role only has VIEW), `AdminAuditLog.jsx` (`/admin/audit-log`: filters by user/branch/action/date, paginated, read-only). Mock `MOCK_SETTINGS` (4 defaults) + `MOCK_AUDIT_LOG` (12 rows) added. Routes wired in `AppRoutes.jsx` (owner/admin for writes, manager read-only per the matrix — backend `admin.view` gate added 2026-12-10, see §B5e); `/settings` now redirects to `/admin/settings`; nav entries for users/branches/audit-log, settings points at `/admin/settings`. Also added the missing `.btn--secondary` / `.btn--danger` styles (used by many existing pages but never defined). `npm run build` passes; preview smoke test 200 on `/`, `/admin/users`, `/admin/users/new`, `/admin/branches`, `/admin/settings`, `/admin/audit-log`, `/inventory`. Live API check (owner/manager/keeper): users list 5 accounts, settings 4 defaults, audit log rows, settings round-trip (limit 500 → 100 → 500), keeper 403 on every admin route, manager 403 on settings save (reads now allowed, see §B5e). Mock harness checks pass (incl. self-delete, last-owner, used-branch, admin-cannot-create-owner refusals in mock mode). Local only — not committed or pushed. DB re-seeded after verification (clean).
- **2026-12-10 — Phase 4 frontend: Menu, Sales + Reports pages.** `menuService.js` (menu CRUD, dish cost, recipes — versioned, new version supersedes the old; since 2026-12-10 perf fix, `getMenuItems` takes a branch id and the dish costs ride along with the list response, so the Menu page makes 1 request instead of 7), `salesService.js` (sales list/get/create, CSV import preview/commit with the same valid/invalid/duplicate split as the server), `reportService.js` (the 7 reports as `{title, columns, rows, totals}` + CSV/PDF download) — real API when `VITE_API_URL` is set, localStorage-backed mock fallback otherwise; `Menu.jsx` (`/menu`: search + category filter, price/cost/margin, expandable recipe versions, kitchen sees names only), `MenuItemForm.jsx` (`/menu/new`, `/menu/:id/edit`: item fields + recipe rows, changed recipe saves as a new version), `Sales.jsx` (`/sales`: date range + dish filters, revenue/dishes/cost/margin cards), `SaleForm.jsx` (`/sales/new`, manager only: dish/qty/date/branch, live expected revenue/cost, server snapshot shown after save), `SalesImport.jsx` (`/sales/import`, manager only: file picker + CSV template, preview counts/tables, commit summary), `Reports.jsx` (`/reports`: 7 report chips, date range/days filters, generic table, flagged variance rows highlighted, CSV + PDF export). `utils/reports.js` (report catalogue, CSV builder, yes/no cell tones); mock `MOCK_RECIPES` (v1 recipes, chicken burger 0.2 kg chicken) + `MOCK_SALES` (60 records, revenue 108,805 EGP, generated like the backend seeder). Routes wired in `AppRoutes.jsx` with the permission matrix (menu: owner/manager/kitchen names-only — keeper has NONE in the matrix and the API 403s them, so no keeper route; sales: owner/manager, create/import manager only; reports: owner/manager/keeper; kitchen gets no reports). Nav entries for sales + reports, sales quick action. `npm run build` passes; preview smoke test 200 on `/`, `/menu`, `/menu/new`, `/sales`, `/sales/new`, `/reports`, `/inventory`. Live API check (manager/keeper/kitchen): menu 6 items with prices, chicken burger dish cost 41.35 EGP; Tanta sales 30 records / 68,190 EGP; CSV preview 1 valid / 1 duplicate / 1 invalid then commit imported 1; inventory report JSON 12 rows + CSV download (UTF-8 BOM) + dish-cost PDF download; keeper reads reports; kitchen menu has zero price fields and gets 403 on reports. Mock harness 40 checks pass (incl. kitchen zero money fields, duplicate refusal, idempotent re-import, recipe supersede, variance flagged tone). Local only — not committed or pushed. DB re-seeded after verification (clean: 6 menu items, 60 sales, 4 POs, 0 receipts).
- **2026-12-10 — Phase 3 last slice: Purchasing + Receiving pages.** `purchaseOrderService.js` + `receiptService.js` + `catalogService.js` (suppliers/ingredients lookups) — real API when `VITE_API_URL` is set, localStorage-backed mock fallback otherwise; `Purchases.jsx` (status filter chips, search by number/supplier, expandable item detail with received progress, Send action for drafts, deep link `?po=` from receipts), `PurchaseOrderForm.jsx` (supplier, expected date, item rows with qty + unit cost prefilled from the material's default cost, live total, save-as-draft + send), `Receiving.jsx` (receipts list, expandable items with batch + expiry), `ReceiveForm.jsx` (receive from an open PO with remaining quantities prefilled, or direct receipt with supplier + items + expiry date per item). `PO_STATUS_META` in `utils/dashboard.js`; mock POs extended with unit costs + received quantities matching the backend seed, plus a seeded `MOCK_RECEIPTS` (PO-1040 partial receipt, 510 ج). Routes wired in `AppRoutes.jsx` with the permission matrix (purchases: owner/manager/keeper/admin; create/send: manager; receiving: owner/manager/keeper; receive: manager/keeper; kitchen sees neither — no prices anywhere for kitchen, server strips + mapper strips). `npm run build` passes; preview smoke test 200 on `/`, `/login`, `/purchases`, `/purchases/new`, `/receiving`, `/receiving/new`, `/inventory`, `/waste`. Live API check (keeper/owner/manager/kitchen): Tanta 3 POs / 12,095 ج (PO-1041 10,200, PO-1040 1,095, PO-1038 800), all branches 4 POs / 14,615 ج, status filter works; mock harness 18 checks pass (incl. create → send → receive → PO received); live mutation as manager: created PO-1042 (flour 5 kg × 22 = 110 ج) → sent → received in full → PO `received`, receipt #1, flour stock 28 → 33 kg. Kitchen payload carries zero money fields (server + mapper). Local only — not committed or pushed. The live test's PO-1042 + receipt were removed afterwards (DB re-seeded; clean state: 4 POs, 0 receipts, flour 28 kg).
- **2026-12-09 — Phase 3 first slice: Inventory page.** `getInventory()` service
  (branch-filtered materials, FEFO batches, kitchen cost-stripping per spec
  §3.2) + `Inventory.jsx` (search, below-par/expiring filters, stat cards) +
  inventory CSS and the missing `.dash-card` base rule. `/inventory` route
  wired; other Phase 3+ routes still `ComingSoon`. `npm run build` passes;
  preview smoke test passes (200 on `/`, `/inventory`). Kitchen no-prices
  check verified by node (no `unitCost`, no `value`, no `totalValue` in the
  kitchen payload). Local only — not committed or pushed.
- **2026-12-06 — Phase 2: app shell & dashboards.** Built the full shell
  (permission-based sidebar, top bar with search/branch selector/notifications,
  mobile bottom nav + "+" quick-actions sheet), branch context (owner switches
  branches, others locked), and 4 per-role dashboards on mock data
  (owner/manager/keeper/kitchen). Kitchen dashboard shows no prices/costs
  (spec §3.2) — the service strips them, and search hides dish prices for
  kitchen too. `SessionPlaceholder` deleted; Phase 3+ routes render
  `ComingSoon` until their phase lands. `npm run build` passes; `vite
  preview` smoke test passes (200 on `/`, `/login`, `/dashboard/owner`).
  Dashboard math verified by node (waste by reason, inventory values,
  below-par items). Two bugs found and fixed in review: waste-reason labels
  showed raw ids, and 7 of 13 Tanta materials were below par. Browser test
  pass blocked, see above.

**Phase 2 — App shell & dashboards:** [x] done
**Phase 3 — Core cycle (inventory, purchasing, receiving, waste, count):** [ ] pending
- [x] Inventory page (`/inventory`: materials, stock vs par, FEFO batches, search + below-par/expiring filters, branch-aware, kitchen sees no prices) — 2026-12-09, code done, browser test pass pending
- [x] Purchases + receiving pages (`/purchases`, `/purchases/new`, `/receiving`, `/receiving/new`: PO list with status filter + search, expandable detail, create form, send action; receipts list, receive-from-order with prefilled remaining quantities or direct receipt with expiry date per item; wired to the real API with mock fallback) — 2026-12-10, code done, verified live, browser test pass pending
- [x] Waste + stock count pages (`/waste`, `/waste/new`, `/stock-counts`, `/stock-count/new`) — 2026-12-10, done and pushed (commit `c819a028`), browser test pass pending
**Phase 4 — Sales, recipes, reports, AI insights:** [ ] pending
- [x] Menu page (`/menu`: dishes, search + category filter, price + dish cost + margin, expandable versioned recipes; kitchen sees names only) — 2026-12-10, code done, verified live, browser test pass pending
- [x] Menu item form (`/menu/new`, `/menu/:id/edit`: name/category/price + recipe rows; saving a changed recipe creates a new version) — 2026-12-10, code done, verified live, browser test pass pending
- [x] Sales pages (`/sales`: list with date range + dish filters, revenue/cost/margin stat cards; `/sales/new`: manual entry with server snapshot + expected revenue/cost preview; `/sales/import`: CSV file → preview valid/invalid/duplicates → commit) — 2026-12-10, code done, verified live, browser test pass pending
- [x] Reports page (`/reports`: all 7 reports, generic table from the report's own columns, flagged variance rows highlighted, CSV + PDF download) — 2026-12-10, code done, verified live, browser test pass pending
**Phase 5 — Admin, polish, API integration:** [ ] pending
- [x] Admin users pages (`/admin/users`, `/admin/users/new`, `/admin/users/:id/edit`: list with search + role filter, create/edit form with role + branch pickers; owner-only owner-role assignment, no self-delete/self-demote, last-owner protection, reserved-email 422) — 2026-12-10, code done, verified live, browser test pass pending
- [x] Admin branches pages (`/admin/branches`, `/admin/branches/new`, `/admin/branches/:id/edit`: list, create with `br-<slug>` id, rename only; delete refused 422 while the branch is used) — 2026-12-10, code done, verified live, browser test pass pending
- [x] Admin settings page (`/admin/settings`: the 4 settings with stored/default source, Arabic explanation of each; save for owner/admin) — 2026-12-10, code done, verified live, browser test pass pending
- [x] Admin audit log page (`/admin/audit-log`: paginated, filters by user/branch/action/date, read-only) — 2026-12-10, code done, verified live, browser test pass pending
- [x] One-click demo logins on the login page (all 5 seeded roles, visible in production — Waffar is a portfolio project, visitors try every dashboard in one tap) — 2026-12-26, code done, build passes, NOT pushed yet
- [ ] AI insights page (Phase 5 — NOT started, user excluded it)

## How to run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
```
