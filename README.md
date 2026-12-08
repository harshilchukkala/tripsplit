# TripSplit

A collaborative group trip planner with multi-stop routes and fair, automatic expense settlement.
Built for the GDG IIT Patna x Hack2Skill Prompt Wars problem statement "TripSplit".

- **Live demo:** `<deployed URL>` (press **Try the Rajasthan demo** for your own pre-filled sandbox trip)
- **Stack:** Next.js 16 (App Router, TypeScript) · Tailwind CSS v4 · PostgreSQL (`pg`) · Recharts · Leaflet + OpenStreetMap · Vitest

![Overview](docs/screenshots/overview.png)

## What it does

A group plans a trip route with any number of stops and a travel mode for every leg, invites friends with a link or code
(people can join or leave mid-trip), logs shared expenses in a few taps, sees running balances at any time, and at the end
gets a full cost analysis with the fewest possible settlement payments.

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
| Person joins mid-trip | Not included by default in expenses dated before `joined_at`; members cannot include them, the admin can explicitly | `eligibility.ts`, `services.ts:saveExpense` |
| Person leaves early | Not included by default in expenses dated at or after `left_at` | same |
| Split among only some people | Only their shares are created; nobody else's balance moves | `split.ts` |
| Payer is part of the split | Net balance is `paid - share`, so the payer's own share never counts as owed to themselves | `balances.ts` |
| Amounts that don't divide evenly | Largest remainder; shares always sum exactly to the total (100.00 / 3 = 33.34 + 33.33 + 33.33) | `allocate.ts` |
| Circular debts A -> B -> C -> A | Only net balances are settled, so cycles cancel to zero transfers | `settle.ts` |
| Two people editing at the same time | Every write is one transaction that locks the trip row; expenses and stops carry a `version`, and a stale edit gets `409` with the latest data instead of overwriting | `repo.ts:writeTx` |
| New stop added between two existing stops | Fractional positions: the new stop gets the midpoint, only one row changes, and the order is identical for everyone. Its two new legs inherit the old leg's mode | `services.ts:insertStop` |
| Travel mode changed between two stops | Upserted on the `(from_stop, to_stop)` leg and shown on that journey for everyone | `legs/route.ts` |

All of these are covered by `tests/money.test.ts` (pure logic) and were also exercised against the running API
(concurrent inserts, concurrent edits of the same expense, role checks, closed-trip checks).

### Extra features

1. **One-click demo sandbox** - every click on "Try the Rajasthan demo" creates a fresh copy of the sample scenario from the problem statement (Delhi -> Jaipur -> Ajmer -> Pushkar -> Udaipur, Neha joining on Day 4, 12 expenses), so evaluators never collide.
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
16. **Installable** web app manifest.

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
  app/                    pages (/, /new, /join/[code], /trip/[id]) and API route handlers (/api/...)
  components/trip/        trip UI: Overview, Route (+ map, stop sheet), Expenses (+ sheet), Balances, People, Summary
  lib/money/              pure, tested money logic: currency, allocate, split, eligibility, balances, settle, summary
  lib/server/             db pool + migrations, repository, services, validation (zod), demo seed, AI suggestions
  lib/client/             API client, local identity storage, live-sync hook
tests/money.test.ts       unit tests for every money edge case and the sample scenario
```

- **Identity:** no passwords. Creating or joining a trip returns a random secret member token that is stored in the
  browser and sent as `x-member-token`. The admin can add people who don't have the app yet, and those people can claim
  their name later from the invite link.
- **Database:** the schema (`src/lib/server/schema.ts`) is created automatically on the first request, so a fresh
  Postgres database needs no manual migration.
- **Concurrency:** writes run in a transaction that takes `SELECT ... FOR UPDATE` on the trip row, bump `trips.rev` and
  append to the activity log. Optimistic `version` checks protect expenses and stops from lost updates.
- **External APIs fail gracefully:** map search, exchange rates and AI suggestions all have timeouts and fallbacks.
  Everything else keeps working if they are down.

## Setup

Requirements: Node 20+ and a PostgreSQL database.

```bash
npm install
cp .env.example .env.local        # then set DATABASE_URL
# optional local database:
docker run -d --name tripsplit-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=tripsplit -p 54329:5432 postgres:16-alpine
npm run dev                       # http://localhost:3000
npm test                          # money logic tests
npm run build && npm start        # production
```

### Environment variables

| Name | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string (Neon, Supabase, Railway, local). SSL is enabled automatically for non-local hosts. |
| `GEMINI_API_KEY` | no | Enables Gemini-powered place/food suggestions per stop. Without it, the built-in guide is used. |
| `GEMINI_MODEL` | no | Override the Gemini model (default `gemini-2.5-flash`). |

No keys are committed; see `.env.example`.

### Deploying (Vercel + Neon)

1. Create a free Postgres database on [Neon](https://neon.tech) and copy the pooled connection string.
2. Import the GitHub repository in Vercel, set `DATABASE_URL` (and optionally `GEMINI_API_KEY`), and deploy.
   The tables are created on the first request.

## Screenshots

| | |
|---|---|
| ![Landing](docs/screenshots/landing.png) | ![Route](docs/screenshots/route.png) |
| ![Add expense](docs/screenshots/add-expense.png) | ![Summary](docs/screenshots/summary.png) |

<img src="docs/screenshots/mobile-expenses.png" width="300" alt="Mobile expenses" />

## Open-source libraries used

Next.js, React, Tailwind CSS, pg, zod, Recharts, Leaflet, react-leaflet, qrcode, lucide-react, Vitest. Map data by
OpenStreetMap contributors; exchange rates by Frankfurter (ECB data).
