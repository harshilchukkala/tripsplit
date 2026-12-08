# TripSplit

A collaborative group trip planner with multi-stop routes and fair, automatic expense settlement.
Built for the GDG IIT Patna x Hack2Skill Prompt Wars problem statement "TripSplit".

- **Live demo:** https://tripsplit-one-hazel.vercel.app (press **Open the sample trip** for your own pre-filled sandbox trip)
- **Stack:** Next.js 16 (App Router, TypeScript) · Tailwind CSS v4 · PostgreSQL (`pg`) · Recharts · Leaflet + OpenStreetMap · Vitest · Playwright
- **Quality:** [![CI](https://github.com/harshilchukkala/tripsplit/actions/workflows/ci.yml/badge.svg)](https://github.com/harshilchukkala/tripsplit/actions/workflows/ci.yml)
  360+ unit, component and API tests (about 95% line coverage, enforced), end-to-end tests in a real browser on phone and
  desktop sizes, and zero axe-core accessibility violations in light and dark mode. See [Testing](#testing) and
  [Accessibility](#accessibility).

![Overview](docs/screenshots/overview.png)

## What it does

A group plans a trip route with any number of stops and a travel mode for every leg, invites friends with a link or code
(people can join or leave mid-trip), logs shared expenses in a few taps, sees running balances at any time, and at the end
gets a full cost analysis with the fewest possible settlement payments.

## Chosen vertical

**Travel and group expenses: the TripSplit problem statement.** The persona is a group of friends on a multi-day,
multi-stop trip where people join late or leave early, and everyone needs a route they all see and a fair answer to
"who owes whom".

## Approach and logic

- **Context-driven decisions.** The app decides what is fair from the trip's own context rather than asking the user:
  each member's active interval `[joined_at, left_at)` decides who is included in an expense by default; the expense
  time picks the stop it belongs to; the title suggests a category; the role of whoever is editing decides whether they can override
  the late-joiner rule; the trip status decides whether edits are allowed.
- **Deterministic money engine.** All amounts are integer paise. Splits (equal, exact, shares, percent) use a
  largest-remainder allocation so shares always add up to the total. Balances are `paid - consumed + sent - received`,
  and the settlement plan finds the fewest transfers (exact search for small groups, greedy fallback). No LLM touches
  money; Gemini is used only for optional place and food suggestions per stop.
- **Shared state.** One Postgres database; every write is a transaction that locks the trip row and bumps a revision
  number. Clients poll the revision every 3 seconds and refetch only when it changed, so everyone sees the same data.

## How the solution works

1. Someone creates a trip (origin, destination, dates) and becomes the Trip Admin. They share an invite link or code.
2. The group builds the route: add or reorder stops anywhere, pick a travel mode per leg, see it on a map with distance
   and time estimates and per-stop suggestions.
3. Anyone logs expenses; the form previews each person's share live. Fixed costs (hotels, tickets) are marked as such.
4. Balances update immediately and can be viewed as of any day; transfers can be marked as settled.
5. The admin closes the trip, which locks it and shows the full analysis: totals, per-person, category and day-wise
   charts, paid vs consumed, and the minimal settlement plan.

## Assumptions

- No passwords: identity is a secret per-member token stored in the browser (only its hash is stored on the server).
  Losing the browser storage means re-joining via the invite link and claiming your name.
- A member is "on the trip" from the moment they join until they leave; an expense's date and time decide who was
  present. The admin can explicitly include someone outside that window.
- Each trip has one base currency; foreign expenses are converted at the rate entered (prefilled from a live rate).
- "Real-time" sync means changes appear for others within a few seconds (polling), which the problem statement allows.
- Time zones follow the trip's time zone (default Asia/Kolkata) for day grouping and day-wise charts.

## Features

### Core (Section 4 of the problem statement)

| Requirement | How it is covered |
|---|---|
| Create a trip (name, origin, destination, dates, base currency) | `/new`. Origin and destination become the first and last stops. |
| Invite via link or join code | Invite sheet: 6-character code, link, QR code, WhatsApp and native share. |
| Join an ongoing trip any time, join time recorded | `/join/CODE`. `joined_at` is stored; before the trip starts it is Day 1, after that it is the moment of joining. |
| Mark people as left from a point in time | People tab: "Mark left" / "Leave" stores `left_at`; admins can also edit join and leave times. |
| Roles: Trip Admin and Member | Admin manages people, roles, trip settings, closing/reopening and explicit inclusion of inactive people. Enforced on the server. |
| Multi-user shared data | All data lives in Postgres. Every client polls a tiny `rev` endpoint every 3 s (and on focus) and refetches only when something changed, so edits show up for everyone within seconds. Other tabs in the same browser update instantly via `BroadcastChannel`. |
| Route with origin, destination and any number of intermediate stops | Route tab. |
| Add, remove, edit, reorder, insert in the middle | "Insert stop" between every pair, "Add a stop before the start / at the end", per-stop menu with edit, move earlier/later, remove. |
| Travel mode per journey (car/cab, bus, train, flight, bike/two-wheeler, walking, plus ferry and metro) | A selector on every leg. Modes are stored per (from stop, to stop) pair. |
| Stop details: arrival/departure date-time, duration of stay, notes | Stop sheet; stay length and departure fill each other in. |
| Expenses: title, amount, category, date, payer, participants | Expense sheet (amount, title, payer default to you, date-time default to now, participants default to everyone present). |
| Split types: equal and exact | Plus shares and percent (extra). Live per-person preview. |
| Late joiner rule (and early leaver rule) | See [Late-joiner logic](#late-joiner-and-early-leaver-logic). |
| Fixed / planned costs entered up front with who must pay | "Fixed / planned cost" toggle (or "Add a booking"), badge in lists, own filter and Overview card. |
| Rounding always adds up | Largest-remainder allocation in integer paise. See [Rounding](#rounding). |
| Live balances at any point in the trip | Balances tab with "Now" and "End of Day N" time travel. Overview shows your balance and who you pay. |
| End-of-trip analysis | Summary tab (live preview while active, final once the admin closes the trip): total and per-person spend, category donut, day-wise bars, paid vs consumed chart and table, minimised settlement plan. |
| Modern responsive UI | Mobile-first with a bottom tab bar, bottom sheets and a floating Add expense button; desktop gets top tabs, side panels and a sticky map. Skeleton loading states, empty states and toasts for every error. |

### Edge cases (Section 5)

| Scenario | Behaviour | Where |
|---|---|---|
| Person joins mid-trip | Not included by default in expenses dated before `joined_at`; members cannot include them, the admin can explicitly | `eligibility.ts`, `expenses.ts:saveExpense` |
| Person leaves early | Not included by default in expenses dated at or after `left_at` | same |
| Split among only some people | Only their shares are created; nobody else's balance moves | `split.ts` |
| Payer is part of the split | Net balance is `paid - share`, so the payer's own share never counts as owed to themselves | `balances.ts` |
| Amounts that don't divide evenly | Largest remainder; shares always sum exactly to the total (100.00 / 3 = 33.34 + 33.33 + 33.33) | `allocate.ts` |
| Circular debts A -> B -> C -> A | Only net balances are settled, so cycles cancel to zero transfers | `settle.ts` |
| Two people editing at the same time | Every write is one transaction that locks the trip row; expenses and stops carry a `version`, and a stale edit gets `409` with the latest data instead of overwriting | `repo.ts:writeTx` |
| New stop added between two existing stops | Fractional positions: the new stop gets the midpoint, only one row changes, and the order is identical for everyone. Its two new legs inherit the old leg's mode | `stops.ts:insertStop` |
| Travel mode changed between two stops | Upserted on the `(from_stop, to_stop)` leg and shown on that journey for everyone | `legs/route.ts` |

All of these are covered by automated tests: the pure money logic in `tests/money.test.ts` and `tests/unit/`, and the
API behaviour (concurrent inserts, concurrent edits of the same expense, role checks, closed-trip checks, left members)
in `tests/integration/`, which runs the real route handlers against a Postgres test database.

### Extra features

1. **One-click demo sandbox** - every click on "Open the sample trip" creates a fresh copy of the sample scenario from the problem statement (Delhi -> Jaipur -> Ajmer -> Pushkar -> Udaipur, Neha joining on Day 4, 12 expenses), so evaluators never collide.
2. **Identity switcher** - in the demo you hold all four members and can switch between Aman (admin), Riya, Karan and Neha to test roles and multi-user edits in one browser.
3. **Route map** - Leaflet + OpenStreetMap with numbered pins and per-mode line styles; place search via OpenStreetMap Nominatim (no API key).
4. **Distance and travel-time estimates** per leg and for the whole route, based on the chosen mode.
5. **Places, food and tips per stop** - Google Gemini when `GEMINI_API_KEY` is set, otherwise a built-in guide for popular Indian destinations. Suggestions only; never involved in money. Cached per stop.
6. **Multi-currency expenses** - pay in USD, EUR, THB...; a live rate is fetched from Frankfurter (no key) and can be overridden; everything settles in the base currency.
7. **Shares and percentage splits** in addition to equal and exact.
8. **Settle up** - "Mark as paid" on any suggested transfer, partial or custom payments, payment history; balances and the settlement update immediately.
9. **Balances as of any day** of the trip.
10. **Trip budget** with a progress bar.
11. **Activity feed** of who changed what.
12. **CSV export** of all expenses with each person's share.
13. **Share the settlement / summary** to WhatsApp or the native share sheet.
14. **Auto category** from the expense title (e.g. "Dinner" -> Food) and auto-linking an expense to the stop you were at.
15. **Per-stop spend** and "Add expense here" from the route.
16. **Member detail** - tap anyone to see what they paid, consumed, settled, and their share per category.
17. **Light and dark mode** with a manual toggle that remembers your choice (falls back to the system setting).
18. **Installable** web app manifest.

### Design

The interface follows a calm, editorial direction rather than a dashboard look: a warm off-white canvas (charcoal in
dark mode), one muted olive accent, terracotta for money you owe and muted green for money owed to you. Headings and
large amounts use Newsreader (serif), everything else Geist, and all money uses tabular numerals. There are no cards
with shadows, gradients or blur: sections are separated by whitespace and 1px hairlines. All colours are design tokens
(`src/app/globals.css`); components never hardcode hex values. The chart category palette was checked for colour-blind
separation and contrast in both themes. Interactive elements have visible focus states and 44px tap targets, sheets
trap focus, and motion respects `prefers-reduced-motion`.

## Late-joiner and early-leaver logic

Each member has an active interval `[joined_at, left_at)`.

- `joined_at` is recorded when someone joins with the link. If they join before the trip starts, it is the start of Day 1
  (they are part of the trip from the beginning); once the trip is under way it is the exact moment of joining.
- `left_at` is set when someone leaves or an admin marks them as left.
- When an expense is added, the default participants are the people active at the expense's date and time
  (`joined_at <= occurred_at < left_at`). The expense form shows inactive people greyed out with the reason
  ("Joined after this expense", "Had left before this expense").
- Only a **Trip Admin** can tick an inactive person to include them explicitly. The server re-checks this on every write,
  so the rule cannot be bypassed from the API.
- Fixed costs have an explicit list of who must pay, chosen when they are entered.

In the demo, Neha joins on Day 4 at 09:00. The Jaipur hotel (Day 1) and the dinner (Day 2) are split between Aman, Riya and
Karan only, and the Day 4 scooter rental is split four ways.

## Rounding

All money is stored in integer minor units (paise). A split is computed with the largest-remainder method in `BigInt`:
everyone gets `floor(total * weight / sum_of_weights)`, and the few leftover paise go to the largest remainders, with ties broken by
the order people joined in. The shares therefore always add up exactly to the expense total, and the result is deterministic.
Foreign-currency expenses are converted to the base currency once, and then that base amount is split in the same way.

## Settlement (debt simplification)

1. Each person's net balance = paid - consumed + payments sent - payments received. Balances always sum to zero.
   Circular debts disappear here because only the net position matters.
2. The minimum number of transfers for `n` people with non-zero balances is `n - k`, where `k` is the largest number of
   disjoint groups whose balances each sum to zero. For up to 18 such people the app finds `k` exactly with a bitmask
   dynamic program, then settles each group with largest-debtor-pays-largest-creditor (a group of size `s` needs exactly `s - 1` transfers).
   Above 18 it falls back to the greedy method, which still needs at most `n - 1` transfers.
3. Everything is deterministic code (`src/lib/money/*`). No LLM is involved in any calculation.

## Tech stack and architecture

```
src/
  app/                      pages (/, /new, /join/[code], /trip/[id]) and API route handlers (/api/...)
  components/ui/            design-system primitives: Button, Field, Sheet (modal), Toast, Amount, Avatar ...
  components/trip/<tab>/    one folder per screen: overview, route, expenses, balances, people, summary, shell
  components/home/          trips list, sample trip, join with a code
  components/join/          invite page: preview, join as someone new, claim an added name
  components/new-trip/      new trip form and its validation rules
  components/shell/         page header, error and not-found pages
  lib/money/                pure, deterministic money engine: allocate, split, eligibility, balances, settle, summary
  lib/server/               HTTP helpers, transactions, domain modules (trips, members, stops, expenses, payments),
                            zod schemas, rate limiting, schema migration, demo seed, AI suggestions
  lib/client/               API client, device identity storage, live-sync hook, theme
tests/unit/                 money engine (incl. property tests), time zones, schemas, rate limiter, form rules, CSV
tests/components/           every screen and primitive in jsdom with Testing Library, plus axe-core checks
tests/integration/          every API route against a real Postgres test database (tripsplit_test)
e2e/                        Playwright: real browser flows, two-browser collaboration, axe scans in light and dark
docs/ARCHITECTURE.md        layers, data model, consistency, security and testing in more depth
```

- **Identity:** no passwords. Creating or joining a trip returns a random secret member token that is stored in the
  browser and sent as `x-member-token`. The admin can add people who don't have the app yet, and those people can claim
  their name later from the invite link.
- **Database:** the schema (`src/lib/server/schema.ts`) is created automatically on the first request, so a fresh
  Postgres database needs no manual migration.
- **Concurrency:** writes run in a transaction that takes `SELECT ... FOR UPDATE` on the trip row, bump `trips.rev` and
  append to the activity log. Optimistic `version` checks protect expenses and stops from lost updates.
- **Security:** member tokens are stored only as SHA-256 hashes; every request body is size-capped and validated with
  zod; route ids are checked before touching the database; per-IP rate limits on trip creation, joining, demo, geocode,
  FX and AI routes; strict security headers (CSP, `X-Frame-Options: DENY`, `nosniff`, HSTS in production); API
  responses are `no-store`, and unexpected errors return a generic message without stack traces or SQL. CSV export
  escapes spreadsheet formulas.
- **Efficiency:** expense splits and the demo seed use single batched inserts, trip state loads in parallel queries,
  the 3-second sync poll is one indexed query, and the schema migration is skipped once the database is current.
- **External APIs fail gracefully:** map search, exchange rates and AI suggestions all have timeouts and fallbacks.
  Everything else keeps working if they are down.

## Testing

```bash
npm test                 # all suites (integration skips itself if no Postgres is reachable)
npm run test:coverage    # with coverage thresholds (85% lines, statements and functions; 80% branches)
npm run check            # typecheck + lint + formatting + tests, as in CI
npm run test:e2e         # Playwright: builds the app, then drives it in Chromium (phone and desktop)
```

- **Unit (Node):** the money engine against every Section 5 edge case, property tests (random splits always sum to
  the total, settlements always zero every balance, never more than n - 1 transfers), time zones, validation schemas,
  rate limiter, category guessing, expense-form rules, CSV export and its formula escaping.
- **Components (jsdom):** each tab rendered with a sample trip: adding an expense with the live per-person preview,
  exact and foreign-currency splits, the late-joiner lock, editing with versions, settle-up, marking someone as left,
  route edits and place search, the home screen, the live-sync hook (polling, reconnect, 409 handling), and modal focus.
  Every screen also runs through **axe-core** for accessibility violations.
- **Integration (Postgres):** the real route handlers against a test database: roles, closed trips, late joiners,
  concurrent inserts, conflicting edits (409), oversized bodies (413), rate limits (429), invite codes and token checks.
- **End-to-end (Playwright):** the production build in Chromium at phone and desktop sizes against Postgres: adding an
  expense, settling up, closing the trip, two browsers on one trip (a late joiner sees changes live and is not charged
  for the earlier expense), the not-found page, and axe-core WCAG 2.1 AA scans of every tab in light and dark mode.
- **CI** (GitHub Actions) runs lint, formatting, typecheck, all three Vitest suites with coverage against a Postgres
  service, a production build, and the Playwright suite on every push.

## Code quality

- **Layered:** route handlers only parse, authorise and call a domain module (`lib/server/trips.ts`, `members.ts`,
  `stops.ts`, `expenses.ts`, `payments.ts`); domain modules own the SQL inside one transaction; the money engine
  (`lib/money`) is pure and has no I/O. UI components never compute money themselves.
- **Logic out of components:** every form keeps its rules in a pure, unit-tested module next to it
  (`expenses/formModel.ts`, `route/stopForm.ts`, `new-trip/tripForm.ts`) and its state in a hook (`useExpenseForm`,
  `useInvite`, `useFxRate`), so components only render.
- **Enforced limits (ESLint, fails CI):** cyclomatic complexity at most 15, nesting depth 3, 5 parameters, 120 lines
  per function and 350 per file; no `any`, no stray `console.log`, `===` only, type-only imports marked.
- **Strict TypeScript**, Prettier formatting checked in CI, shared types in `lib/types.ts`, zod schemas as the single
  source of truth for request shapes, and named constants for limits and tunables (body sizes, rate limits, sync).

## Accessibility

- Semantic landmarks and headings; every section is labelled by its heading; a skip link to the main content.
- All controls are reachable and usable by keyboard with a visible focus ring; tap targets are at least 44px.
- Confirmations (remove a stop, mark someone as left, close the trip, remove a payment) are in-app `alertdialog`s with
  focus on Cancel, not the browser's `confirm()` box.
- Sheets are real modal dialogs: the page behind is made `inert`, focus is trapped and returned on close, Escape
  closes them. Toasts stay announced while a sheet is open (`status` for success, `alert` for errors).
- Form fields have labels; hints and errors are linked with `aria-describedby` and invalid fields are marked.
- Money is never shown by colour alone: balances always say "you owe" or "you are owed". Animated figures expose only
  their final value to screen readers. Charts have a data table and a text summary next to them.
- Text colours meet WCAG AA contrast (4.5:1) in light and dark mode, checked with axe-core in the browser on every
  screen; motion is reduced when the system asks for it.

## Setup

Requirements: Node 20+ and a PostgreSQL database.

```bash
npm install
cp .env.example .env.local        # then set DATABASE_URL
# optional local database:
docker run -d --name tripsplit-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=tripsplit -p 54329:5432 postgres:16-alpine
npm run dev                       # http://localhost:3000
npm test                          # unit, component and integration tests
npm run check                     # typecheck, lint, formatting and tests
npm run build && npm start        # production
```

### Environment variables

| Name | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string (Neon, Supabase, Railway, local). SSL is enabled automatically for non-local hosts. |
| `GEMINI_API_KEY` | no | Enables Gemini-powered place/food suggestions per stop. Without it, the built-in guide is used. |
| `GEMINI_MODEL` | no | Override the Gemini model (default `gemini-2.5-flash`). |
| `PG_POOL_MAX` | no | Connections per server instance (default 5, suited to serverless + a pooled URL). |
| `RATE_LIMIT` | no | Set to `off` to disable the per-IP rate limits (they are always off in tests). |

No keys are committed; see `.env.example`.

### Deploying (Vercel + Neon)

1. Create a free Postgres database on [Neon](https://neon.tech) and copy the pooled connection string.
2. Import the GitHub repository in Vercel, set `DATABASE_URL` (and optionally `GEMINI_API_KEY`), and deploy.
   The tables are created on the first request.

## Screenshots

| | |
|---|---|
| ![Landing](docs/screenshots/landing.png) | ![Route](docs/screenshots/route.png) |
| ![Overview](docs/screenshots/overview.png) | ![Summary](docs/screenshots/summary.png) |

| Add expense | Expenses | Balances | Dark mode |
|---|---|---|---|
| <img src="docs/screenshots/add-expense.png" width="200" alt="Add expense" /> | <img src="docs/screenshots/mobile-expenses.png" width="200" alt="Expenses" /> | <img src="docs/screenshots/balances.png" width="200" alt="Balances" /> | <img src="docs/screenshots/dark-overview.png" width="200" alt="Dark mode" /> |

## Open-source libraries used

Next.js, React, Tailwind CSS, pg, zod, Recharts, Leaflet, react-leaflet, qrcode, lucide-react, Vitest. Map data by
OpenStreetMap contributors; exchange rates by Frankfurter (ECB data).
