# TripSplit - Build Plan

Source: `TripSplit_PromptWarsPS_GDG.pdf` (GDG IIT Patna x Hack2Skill). Deadline: 8 Dec, 18:00 IST.

## Stack decision

| Layer | Choice | Why |
|---|---|---|
| App | Next.js (App Router) + TypeScript | One codebase for UI and API routes, deploys to Vercel in one step |
| Styling | Tailwind CSS v4 | Fast consistent design system (tokens for colour, type, spacing) |
| Database | PostgreSQL (Neon in prod, Docker locally) via `pg` | Transactions + row versions give safe concurrent edits |
| Charts | Recharts | Category donut, day-wise bars, paid-vs-consumed bars |
| Map | Leaflet + OpenStreetMap tiles, Nominatim geocoding | Free, no API key |
| AI (optional) | Gemini REST API (`GEMINI_API_KEY`) | Stop suggestions only, never money; app works without it |
| Tests | Vitest | Money logic is pure functions, tested against every Section 5 edge case |

## Step 1 - Scaffold and infrastructure
- `create-next-app` with TS, Tailwind, ESLint, `src/` dir.
- `docker-compose.yml` with Postgres 16 for local dev; `.env.example` with `DATABASE_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL`.
- `src/lib/db.ts`: pooled `pg` client, `tx()` helper (BEGIN/COMMIT/ROLLBACK), SSL auto-enabled for hosted DBs.
- `db/schema.sql` + idempotent `migrate()` run lazily on first request (so a fresh Neon DB needs no manual step).

## Step 2 - Data model
- `trips`: id, name, description, start/end date, base currency, timezone, join_code, status (active/closed), closed_at, budget, `rev` (bumped on every write, drives sync).
- `members`: id, trip_id, name, role (admin/member), secret token, claimed flag, joined_at, left_at, colour, version.
- `stops`: id, trip_id, name, position (fractional, so inserting between two stops touches one row), lat/lng, arrive_at, depart_at, stay_minutes, notes, version.
- `legs`: (from_stop_id, to_stop_id) -> mode, notes. Keyed by the pair, so a mode belongs to exactly that journey; inserting a stop creates two new legs that inherit the old mode.
- `expenses`: title, amount + currency + fx_rate, base_amount (minor units), category, occurred_at, paid_by, split_type (equal/exact/shares/percent), is_fixed (planned cost), stop_id, notes, version, soft delete.
- `expense_splits`: expense_id, member_id, weight (input), share (base minor units, computed).
- `payments`: recorded settle-up transfers.
- `activity`: who did what, for the feed.

## Step 3 - Money engine (`src/lib/money/*`, pure + deterministic)
- All money in integer minor units (paise). Never floats for totals.
- `allocate(total, weights)`: largest-remainder method in BigInt; ties broken by member order. Sum of shares always equals total exactly. Equal = weights 1; Exact = weights are the amounts (must sum to total); Shares and Percent are extras.
- Foreign currency: amount converted to base once (round half up), then allocated, so base shares still sum exactly.
- `isActiveAt(member, t)`: `joined_at <= t < left_at`. Default participants of an expense = members active at its time. Including an inactive member requires Admin (server-enforced). Fixed costs list payers explicitly.
- `balances(asOf?)`: paid - consumed + payments sent - payments received. Payer's own share cancels out automatically.
- `settle(balances)`: minimum transactions. Exact for up to 18 non-zero people via bitmask DP (max number of zero-sum subgroups, each settled with k-1 transfers); greedy fallback above that. Circular debts collapse to zero.
- Vitest suite covering every row of Section 5 plus the sample Rajasthan scenario.

## Step 4 - API (route handlers, token auth)
- Identity without passwords: creating or joining a trip returns a secret member token kept in localStorage; requests send `x-member-token`. Admin checks server-side.
- Trips: create, get full state, update settings, close/reopen, `GET /rev` for cheap polling.
- Join: preview by code, join as new person (joined_at = now), claim an admin-added placeholder.
- Members: add (admin), edit role / joined_at / left_at (admin), mark left.
- Stops/legs: create (at index), update, delete, move (fractional position), set leg mode.
- Expenses: create/update/delete with optimistic version check -> `409` with fresh data on conflict.
- Payments: record/delete.
- Demo: `POST /api/demo` creates a fresh copy of the sample Rajasthan trip so each evaluator gets their own sandbox.
- Extras: AI suggestions per stop, CSV export.

## Step 5 - Sync and concurrency
- Every write runs in one transaction and bumps `trips.rev`.
- Clients poll `/rev` every 3 s (and on tab focus) and refetch only when it changed: near real-time without websockets (works on serverless).
- Row-level updates + `version` checks: two people editing different things never clobber each other; editing the same thing returns a conflict message instead of silently overwriting.

## Step 6 - Frontend
- Design system: one accent colour, neutral greys, 4/8 px spacing, Inter/Geist type, rounded cards; mobile first with bottom tab bar, desktop two-column.
- Pages: landing (create trip / try demo / join code), `/join/[code]`, `/trip/[id]` with tabs: Overview, Route, Expenses, Balances, People, Summary.
- Route: ordered list with leg mode chips between stops, "+ insert stop here" between every pair, drag/arrow reordering, inline edit, map with polyline, distance and estimated time per leg.
- Expenses: quick-add sheet (amount, title, payer, category, split defaults to active members) in a few taps; filters; edit/delete.
- Balances: running net per person, "as of" day slider, suggested settlement, record payment.
- Summary (enabled on close, previewable any time): totals, per-person spend, category donut, day-wise trend, paid vs consumed, minimised settlement, share/export.
- Loading skeletons, empty states, toast errors everywhere.

## Step 7 - Extra features (listed in README)
Map + distance/time estimates per leg; Gemini stop suggestions (places, food, travel tips) with graceful fallback; multi-currency expenses with live FX lookup (Frankfurter, no key) and manual override; shares and percent splits; trip budget with progress; record settle-up payments; balances as of any day; activity feed; QR code + WhatsApp share for invites; CSV export; share settlement text; one-click demo sandbox with identity switcher.

## Step 8 - Verification
- `vitest` money suite green; `next build` passes; end-to-end walk-through of the sample scenario in a browser (Playwright) including two identities editing at once.

## Step 9 - Docs and deployment
- README: overview, features, stack, setup, env vars, late-joiner and settlement logic, extras list, screenshots.
- Git repo, push to GitHub, deploy to Vercel with a Neon Postgres `DATABASE_URL`.
