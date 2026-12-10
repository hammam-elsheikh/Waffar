# وَفِّر — Waffar

**اعرف فين بتضيع فلوسك قبل ما تضيع — مخزنك على إيدك.**

Waffar is a smart restaurant waste & inventory management system (Arabic, RTL)
that follows one full cycle:

**supplier → purchase order → receiving / batches (FEFO) → stock → menu & recipes →
sales → waste & stock counts → variance → reports → action.**

It is not a POS, an ERP, or a food-ordering app. It answers one question: where is
the restaurant's money leaking — expired stock, overproduction, prep errors,
theft — and how much is each leak worth.

- **Live app:** https://waffar-pink.vercel.app
- **Live API:** https://waffar-production-66da7b05.up.railway.app
- **Backend docs:** [`backend/README.md`](backend/README.md) (every endpoint)
- **Roadmap / status:** [`TODO.md`](TODO.md)
- **Full plan:** `workspace/goals/waffar-inventory-and-waste-platform/files/waffar-backend-plan.md`

## Features

### Inventory (FEFO, always computed — never stored)

- Materials, categories, units & unit conversions, suppliers.
- Purchase orders (draft → sent → partially received → received) and receiving
  that creates one batch per item, with expiry dates.
- Stock is **computed from batches**, so it can never drift. Consumption
  deducts FEFO — earliest expiry first — and writes one movement row per batch.
- Expiry tracking (expired / critical ≤ 3 days / soon ≤ 14 days), par levels,
  below-par and near-expiry alerts, full movement log.

### Waste & stock counts

- Waste is logged by anyone — kitchen staff too — because the unit cost is
  always derived server-side from FEFO batches; the request never carries a price.
- Waste at or below **500 EGP auto-approves** and deducts stock at once; above
  that it stays pending until an owner or branch manager approves or rejects it.
- **Dish-level waste:** log wasted dishes (e.g. 20 chicken burgers) — one record
  per recipe line sharing a group id, priced from the dish cost, approved or
  rejected as a whole.
- Stock counts go draft → submit → approve. Approval adjusts stock to the
  counted quantity (shortage deducts FEFO, surplus opens an adjustment batch)
  and stores a variance snapshot per item. Variance is **flagged above 3%**.

### Menu, recipes & sales

- Menu items with **versioned recipes** — a new version deactivates the old one,
  old versions stay readable.
- Dish cost = active recipe × FEFO batch costs in that branch
  (chicken burger: **41.35 EGP** in Tanta).
- Sales with server-side price/cost snapshots, duplicate protection, and CSV
  import (preview → commit, idempotent).
- **Sales do NOT deduct stock** (deliberate boundary): the variance report
  compares theoretical consumption (sales × recipes) against actual movements.

### Dashboards, reports & notifications

- One `GET /api/dashboard` call returns a role-resolved, branch-scoped dashboard
  for each role, with computed highlights (top waste reason, batches expiring
  soon, branch wasting the most) — these are computed from real data, **not AI**.
- Seven reports — inventory, waste, expiry, variance, dish-cost, suppliers,
  branches — as JSON, CSV (UTF-8 BOM) or PDF.
- Live notifications: waste over the limit, dish waste over the limit, count
  submitted, count approved. The bell reads/marks them through the API.

### Admin & hardening

- Users (owner/admin only for writes; last owner can never be deleted or
  demoted; no self-delete / self-demote), branches, settings
  (waste auto-approve limit, variance tolerance, session lifetime, low-stock
  threshold), audit log.
- Rate limits (10/min auth, 120/min data), queued password-reset mail,
  `waffar:backup` artisan command (daily 02:00, keeps 7 sets).

## Roles & permissions

| Module | Owner | Manager | Keeper | Kitchen | Admin |
|---|:-:|:-:|:-:|:-:|:-:|
| Menu items | FULL | FULL | — | VIEW (names only) | — |
| Sales | VIEW | FULL | — | — | — |
| Reports | VIEW | VIEW | VIEW | — | — |
| Branches | FULL | VIEW | — | — | FULL |
| Users | FULL | VIEW | — | — | FULL |
| Settings | FULL | VIEW | — | — | FULL |
| Audit log | VIEW | VIEW | — | — | FULL |

**Kitchen staff never see prices or costs** — enforced server-side (resources
strip money fields) as well as in the UI. Every query is branch-scoped;
cross-branch access returns 403.

## Tech stack

| | |
|---|---|
| Frontend | React 19, Vite 7, React Router 7, Axios, Lucide icons, plain CSS design tokens |
| Backend | Laravel 13, PHP 8.3, MySQL 8, Sanctum cookie sessions, REST |
| Font | IBM Plex Sans Arabic (Cairo fallback), base size 18px, Arabic RTL |
| Brand | Primary `#0F7A55`, accent `#C6F432`, background `#F2F8F4`, text `#0F2A22` |
| Hosting | Frontend on Vercel, API + MySQL on Railway (see [`backend/DEPLOY.md`](backend/DEPLOY.md)) |

## Run locally

### Prerequisites

- **PHP 8.3** (+ mbstring, xml, curl, zip, sqlite3, mysql, bcmath, intl),
  **Composer**, **MySQL 8**
- **Node.js 18+** and npm
- Git

### 1. Backend (API on http://localhost:8000)

```bash
# Database (once)
mysql -u root -e "CREATE DATABASE waffar CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -e "CREATE USER 'waffar'@'127.0.0.1' IDENTIFIED BY 'waffar_dev'; GRANT ALL PRIVILEGES ON waffar.* TO 'waffar'@'127.0.0.1';"

# Install + configure
cd backend
composer install
cp .env.example .env
php artisan key:generate

# Migrate + seed demo data (5 demo accounts, 2 branches, 12 materials,
# 21 batches, 4 suppliers, 4 purchase orders, 6 menu items, 60 sales,
# 19 waste records, 6 notifications)
php artisan migrate:fresh --seed

# Run the API
php artisan serve            # http://localhost:8000
```

Optional, in a second terminal — the queue worker (password-reset mail is
queued on the `database` driver):

```bash
cd backend
php artisan queue:work --sleep=3 --tries=3
```

> Never run `migrate:fresh --seed` against production — it wipes the database.

### 2. Frontend (app on http://localhost:5173)

```bash
# From the repo root, in a second terminal
npm install

# Point the frontend at the local API (create this file)
echo "VITE_API_URL=http://localhost:8000" > .env.local

npm run dev                  # http://localhost:5173
```

Without `VITE_API_URL` the frontend keeps working against its built-in mock
data (offline demo mode) — set the variable to use the real database.

### 3. Sign in

Open http://localhost:5173 and log in with a demo account
(password **`Waffer@123`** for all of them):

| Email | Role | Branch |
|---|---|---|
| owner@waffer.test | Owner | all branches |
| admin@waffer.test | Admin | — |
| manager@waffer.test | Branch manager | فرع طنطا |
| keeper@waffer.test | Store keeper | فرع طنطا |
| kitchen@waffer.test | Kitchen staff | فرع طنطا |

Demo invitations (7 days, one use): `invite-owner-demo` → owner2@waffer.test,
`invite-admin-demo` → admin2@waffer.test
(open `/accept-invite?token=invite-owner-demo`).

### Verify it works

```bash
# CSRF cookie (Sanctum) — expect 204
curl -i http://localhost:8000/sanctum/csrf-cookie -H "Origin: http://localhost:5173"

# Frontend — expect 200
curl -o /dev/null -w "%{http_code}\n" http://localhost:5173/
```

Sanctum auth is cookie-based: the browser first calls
`GET /sanctum/csrf-cookie`, then Axios sends the `X-XSRF-TOKEN` header.
Sessions last 8 hours (7 days with "remember me"). In dev, mail uses the
`log` driver — password-reset links land in `backend/storage/logs/laravel.log`.

### Useful commands

```bash
npm run build                # production frontend build (from the repo root)
npm run preview              # serve the built frontend locally
cd backend && php artisan test   # backend test suite (248 tests, 1100 assertions)
```

## Key business rules

- **FEFO everywhere.** Consumption, waste and counts deduct the earliest-expiring
  batch first; unit costs come from those batches.
- **Waste auto-approve limit: 500 EGP** (admin setting). At or below it, waste
  deducts stock immediately; above it, an owner/manager must review it.
- **Variance tolerance: 3%.** A count variance above 3% of theoretical stock is
  flagged; exactly 3% is not.
- **Sales do not deduct stock.** Variance compares theoretical consumption
  (sales × recipes) against actual stock movements.
- **Kitchen sees no money.** No prices, costs or totals — anywhere, server-side.
- **Branch scope on every query.** Owner/admin may read all branches; everyone
  else is locked to their own.

## Project structure

```
├── src/                    # React frontend (Vite)
│   ├── components/         # layout (Sidebar, TopBar, BottomNav, sheets), common
│   ├── context/            # BranchContext
│   ├── hooks/              # useAuth
│   ├── layouts/            # AppLayout (sidebar + top bar + mobile bottom nav)
│   ├── pages/              # auth, dashboards (per role), app pages, admin
│   ├── services/           # one service per domain; real API when VITE_API_URL
│   │                       # is set, mock data otherwise
│   ├── styles/             # tokens.css (brand tokens), base.css, app.css
│   └── utils/              # roles.js, permissions.js, navigation.js (single
│                           # source of truth for nav), formatters
├── backend/                # Laravel 13 API
│   ├── app/
│   │   ├── Http/Controllers/Api/   # thin controllers — HTTP only
│   │   ├── Http/Requests/          # Form Requests — validation + Arabic messages
│   │   ├── Http/Resources/         # API Resources — response shapes
│   │   ├── Services/               # business rules (Stock, Inventory, Waste,
│   │   │                           # Count, Recipe, Sales, Report, Admin…)
│   │   ├── Models/                 # data + relations only
│   │   └── Enums/                  # UserRole, statuses, movement/waste types
│   ├── database/migrations/        # schema (see backend/README.md §Status)
│   ├── database/seeders/           # demo data mirroring the frontend mock
│   ├── routes/                     # api.php, console.php (backup schedule)
│   ├── tests/                      # Feature + Unit — a change without its
│   │                               # test is unfinished
│   ├── DEPLOY.md                   # Railway / Forge / VPS deploy guide
│   └── README.md                   # full API reference
└── TODO.md                 # the single frontend roadmap + backend status (§B5)
```

## Clean-code rules (standing)

SOLID; one responsibility per class/function; small functions; meaningful names;
no magic numbers; no duplicated logic; no dead or commented-out code. Thin
controllers → service layer → Eloquent; validation in Form Requests; responses
via API Resources; authorization in Policies/Gates; no queries or business
rules in controllers; no business rules in JSX. Tests are part of "done".
See [`TODO.md`](TODO.md) §E rules 13–16.

## Status

- [x] **Phase 1 — Foundation & auth:** Sanctum sessions, branches, invitations,
      password reset, profile.
- [x] **Phase 2 — Inventory core:** catalog, purchase orders, receipts, batches,
      FEFO stock, expiry, par levels.
- [x] **Phase 3 — Waste & counts:** waste log/review, dish waste, stock counts,
      variance snapshots.
- [x] **Phase 4 — Sales, recipes, reports, notifications:** versioned recipes,
      dish cost, sales + CSV import, 7 reports (JSON/CSV/PDF), notifications.
- [x] **Phase 5 — Admin, hardening, launch prep (no AI):** admin users/branches/
      settings/audit-log, rate limits, queued mail, backups, deploy guide.
- [x] **Dashboards on real data + live notifications + dish waste** (2026-12-10):
      `GET /api/dashboard`, computed highlights, notification triggers.
- [x] **Deployed:** Vercel frontend + Railway API/MySQL, live and verified.

### Open decisions

- **Sales still do NOT deduct stock** — consumption-based deduction is a user
  decision, not yet made.
- **AI insights engine: NOT built** — explicitly out of scope until the user
  asks for it (it would need ~4 weeks of real data first).
- **Demo accounts** still use the public seeded password in production —
  change or delete them before real use.
- **Railway trial** (30 days / $5, no card) — hosting decision needed before
  it ends.
- Global search is still mock-backed; dashboard recent-waste lists show dish
  lines individually (only the Waste page groups them).

## Deployment notes

- The Vercel frontend proxies `/api/*` and `/sanctum/*` to the Railway API
  (`vercel.json`), so cookies are first-party. **`VITE_API_URL` must stay the
  Vercel origin itself** — pointing it at the Railway domain brings back the
  419 (Sanctum XSRF cookie is unreadable cross-origin).
- Production uses single-threaded `php artisan serve`; FrankenPHP/Octane is
  the documented upgrade (see `backend/DEPLOY.md`).
- Mail stays on the `log` driver until real SMTP credentials exist.
