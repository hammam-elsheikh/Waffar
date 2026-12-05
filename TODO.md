# Waffer (وَفِّر) — Frontend Roadmap & Progress Tracker

> **Rule:** this is the single roadmap for the whole frontend. When a page or feature is added, update THIS file (tick boxes, update "Current Implementation" and "Project Structure"). Never create a second roadmap.

## A. Project Overview

**Waffer (وَفِّر)** is a full-stack system for restaurant inventory and waste management: it tracks the material cycle (supplier → purchase order → receiving/batches → stock → sales/consumption → count → waste → variance → reports → AI insights → action) and shows where money is lost to waste.

**Frontend architecture**
- React 19 + Vite, JavaScript (no TypeScript), React Router DOM, plain CSS with design tokens, Lucide icons.
- UI is **Arabic, RTL** (`<html lang="ar" dir="rtl">`), font **Cairo** (800 headings, 400/600 text), controls ≥ 44px.
- Brand tokens (from the identity sheet): primary `#0F7A55`, accent `#C6F432`, background `#F2F8F4`, text `#0F2A22`, warning `#FDF0D5`, error `#C8402F`.
- Layered: `pages` (screens) → `components` (UI) → `hooks`/`context` (state) → `services` (data access, swappable for the Laravel API) → `utils` (pure rules: roles, permissions, validators).
- Backend will be Laravel. **Frontend role checks are UX only; the backend enforces authorization and returns 403.**

## B. Current Implementation (Phase 1 — Authentication)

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
  hooks/                  useAuth, useForm (validation + submit), useBranches
  layouts/AuthLayout.jsx  split screen brand panel + page
  pages/
    auth/                 Login.jsx, Register.jsx, ForgotPassword.jsx,
                          ResetPassword.jsx, AcceptInvite.jsx
    app/SessionPlaceholder.jsx   TEMPORARY
    app/Profile.jsx
    Forbidden.jsx         403 page
    NotFound.jsx
  routes/                 AppRoutes, ProtectedRoute (wrong role → /403), GuestRoute
  services/               authService (FACADE: API when VITE_API_URL is set,
                          mock otherwise), mockAuthService (MOCK incl. reset
                          tokens + invites + profile), apiAuthService (Laravel
                          API), api/client.js (axios + Sanctum CSRF),
                          authErrors, mockData  ← replace mock with API
  styles/                 tokens.css (brand), base.css, components.css, auth.css
                          (incl. invite-card, profile-divider, forbidden-icon)
  utils/                  roles.js, permissions.js, validators.js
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
- [ ] App shell: sidebar (desktop), bottom nav + "+" quick actions sheet (mobile), top bar
- [ ] Sidebar built from permissions per role
- [ ] Branch selector in top bar (Owner only; fixed branch name for others)
- [ ] Global search, notifications bell
- [ ] Per-role home path (replace `getHomePath`), remove `SessionPlaceholder`

### Owner Dashboard
- [ ] Waste cost, inventory value, waste by reason, branch comparison, AI highlights

### Branch Manager Dashboard
- [ ] "Needed from me today" cards (near-expiry batches, pending receipts, counts to approve)
- [ ] Quick actions: receive goods, log waste, start count

### Inventory Management
- [ ] Materials & units (conversions)
- [ ] Stock list with status (enough / below par / near expiry)
- [ ] Batches (FEFO)
- [ ] Expiry page (3/7/14 days, colour coded)
- [ ] Stock movements log (append-only)

### Suppliers Management
- [ ] Suppliers list, details, create/edit form

### Purchase Orders
- [ ] Orders list with filters, create/edit form, statuses

### Receiving Management
- [ ] Receive from order, "receive as-is" shortcut, partial receiving, direct receiving

### Sales & Recipes
- [ ] Menu items, recipes (versioned), dish cost
- [ ] Sales entry (manual + CSV with preview and duplicate handling)

### Waste Management
- [ ] Quick waste form (max 3 taps), waste records with filters
- [ ] Gross-waste review (approve / reject)

### Stock Count
- [ ] Daily cycle count, optional blind count, manager approval

### Reports & Analytics
- [ ] Inventory, waste, expiry, variance, dish cost, suppliers, branch comparison; PDF/CSV export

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
    is reachable. The wrong-role → `/403` redirect is verified by code
    review only: no role-restricted route exists yet to exercise it
    end-to-end (Phase 2 adds them).

## G. Progress Log

- **2026-12-06 — Auth completion.** Implemented all 7 open auth items
  (forgot/reset password, accept-invitation, 403 page + redirect, session
  expiry auto-logout, Laravel API adapter with `VITE_API_URL` switch, profile
  page). `npm run build` passes; `vite preview` smoke test passes (200 on
  `/` and `/login`, JS bundle loads). Browser test pass blocked, see above.
  Dev-only: `VITE_SESSION_TTL_MS` overrides the session lifetime for
  testing expiry; mock reset links are shown in DEV only.

**Phase 2 — App shell & dashboards:** [ ] pending
**Phase 3 — Core cycle (inventory, purchasing, receiving, waste, count):** [ ] pending
**Phase 4 — Sales, recipes, reports, AI insights:** [ ] pending
**Phase 5 — Admin, polish, API integration:** [ ] pending

## How to run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
```
