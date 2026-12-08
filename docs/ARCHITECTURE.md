# Architecture

TripSplit is one Next.js application: React pages for the UI and route handlers for the JSON API, backed by
PostgreSQL. This page explains how the pieces fit and why they were chosen. The README covers features and setup.

## Layers

```
Browser                         Server (Vercel function)                 PostgreSQL (Neon)
-------                         ------------------------                 -----------------
app/*/page.tsx                  app/api/**/route.ts   (1-3 lines each)
components/trip/<feature>/      lib/server/http.ts    parse, validate, auth, rate limit, errors
lib/client/useTrip.ts  --3s-->  lib/server/<domain>.ts  business rules   --> trips, members, stops, legs,
  (polls /rev, refetches)       lib/money/*            pure money engine       expenses, expense_splits,
                                                                                payments, activity
```

- **Route handlers stay thin.** Each one names a zod schema and a domain function; `mutateWith` in
  `lib/server/http.ts` reads the capped body, validates it, resolves the member token and runs the domain function
  inside `writeTx`.
- **`writeTx`** (`lib/server/repo.ts`) opens a transaction, locks the trip row (`SELECT ... FOR UPDATE`), checks the
  member's role and that the trip is open, runs the change, bumps `trips.rev` and writes an activity entry. All writes
  to one trip are therefore serialised, and readers can tell that something changed from one integer.
- **Domain modules** (`trips`, `members`, `stops`, `expenses`, `payments`, `suggest`) hold the rules and SQL for one
  concept each. `services.ts` re-exports them for the routes.
- **The money engine** (`lib/money/*`) is pure TypeScript with no I/O: allocation, splits, eligibility, balances,
  settlement and the trip summary. The server uses it to store shares; the client uses the same code for live previews,
  so what you see in the form is exactly what gets saved.

## Data model

| Table | Notes |
|---|---|
| `trips` | dates, base currency, time zone, join code, status, budget, `rev` (bumped on every write) |
| `members` | role, `joined_at`, `left_at`, `token_hash` (SHA-256 of the member token; the token itself is never stored) |
| `stops` | fractional `position`, so inserting between two stops writes one row; arrival, departure, coordinates |
| `legs` | keyed by `(from_stop_id, to_stop_id)`: a travel mode belongs to exactly one journey |
| `expenses` | amount in the paid currency, FX rate, `base_amount` in paise, split type, fixed-cost flag, `version` |
| `expense_splits` | per member: the weight as entered and the computed share in base paise |
| `payments`, `activity` | settle-up transfers and the activity feed |

The schema (`lib/server/schema.ts`) is idempotent and applied on the first request of a process, only when the stored
schema version is behind, so a fresh database needs no manual migration and warm databases take no DDL locks.

## Consistency and sync

- Every write runs in one transaction with the trip row locked, so concurrent inserts (two people adding a stop at the
  same moment) are ordered rather than lost.
- Expenses and stops carry a `version`. An edit based on an old version gets `409` and the latest data, instead of
  silently overwriting someone else's change.
- Clients poll `GET /api/trips/:id/rev` every 3 seconds (one indexed query) and refetch the trip only when `rev`
  changed. Tabs on the same device also notify each other through `BroadcastChannel`.

## Identity and security

There are no accounts. Creating or joining a trip returns a random member token, stored in the browser and sent as
`x-member-token`. The server stores only its SHA-256 hash. Request bodies are capped at 64 KB and validated with zod,
route ids are checked before any query, sensitive endpoints are rate limited per IP, and responses carry a strict CSP and
`Cache-Control: no-store`. Unexpected errors are logged on the server and returned as a generic message.

## Front end

- `components/ui/` holds the design-system primitives (buttons, fields, sheet, toasts, amount). Screens never use raw
  colours: every colour is a CSS variable from `app/globals.css`, with a light and a dark set.
- `components/trip/<feature>/` has one folder per tab (`overview`, `route`, `expenses`, `balances`, `people`, `summary`)
  plus `shell/` for the header and navigation. Logic that does not need React (form rules, route legs, member stats,
  CSV) lives in plain `.ts` files next to the components and is unit tested.
- `TripApp` loads the trip with `useTrip`, builds the context with `createTripCtx` and renders the open tab.

## Code conventions

- Pure logic lives in plain `.ts` modules (money engine, form rules, view models) and is unit-tested; React
  components render and wire events; hooks hold state and side effects.
- Server domain functions take a `WriteCtx` (client, trip, acting member, activity logger) and throw `HttpError`
  for anything the user should see; everything else becomes a generic 500.
- ESLint enforces complexity 15, depth 3, 5 parameters, 120 lines per function and 350 per file, no `any`.

## Testing

| Suite | Environment | What it covers |
|---|---|---|
| `tests/unit` | Node | money engine (including property tests), time zones, schemas, rate limiter, categoriser, form rules, CSV |
| `tests/components` | jsdom + Testing Library + axe-core | UI primitives, every tab, the expense and stop sheets, sync hook, accessibility checks |
| `tests/integration` | Node + real Postgres | every API route end to end, including the Section 5 edge cases and concurrency |
| `e2e` | Playwright, Chromium (phone and desktop) + Postgres | the production build: core flows, two browsers on one trip, axe WCAG 2.1 AA scans in both themes |

The integration suite uses its own `tripsplit_test` database and skips itself when no database is reachable (set
`REQUIRE_TEST_DB=1`, as CI does, to make that an error).
