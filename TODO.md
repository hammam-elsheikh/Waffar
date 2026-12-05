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

## C. Project Structure

```
src/
  assets/                 static images (logo file goes here when exported)
  components/
    common/               generic UI: Button, TextField, PasswordField, SelectField,
                          Checkbox, Alert, FieldError, Logo
    auth/                 auth-only UI: AuthHeader, RoleSelector
  context/AuthContext.jsx session state (user, login, register, logout)
  hooks/                  useAuth, useForm (validation + submit), useBranches
  layouts/AuthLayout.jsx  split screen brand panel + page
  pages/
    auth/                 Login.jsx, Register.jsx
    app/SessionPlaceholder.jsx   TEMPORARY
    NotFound.jsx
  routes/                 AppRoutes, ProtectedRoute, GuestRoute
  services/               authService (MOCK), authErrors, mockData  ← replace with API
  styles/                 tokens.css (brand), base.css, components.css, auth.css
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
- [ ] Forgot password page (reset link valid 1 hour)
- [ ] Reset password page
- [ ] Accept-invitation page (set password from emailed link) — Owner/Admin/user invites
- [ ] 403 "no permission" page and redirect for wrong role
- [ ] Session expiry handling + auto logout
- [ ] Replace mock `authService` with Laravel API (Sanctum cookie session, CSRF)
- [ ] Profile page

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
