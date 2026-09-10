<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

> Note (verified 2026-07): `node_modules/next/dist/docs/` does not exist in this repo and the installed Next.js is a standard ^15.5.x. Follow the conventions already used in the codebase (see below).

# Personal Dashboard — Project Guide

Single-user personal dashboard. Next.js 15 (App Router) + TypeScript + Tailwind CSS v4 + Recharts + lucide-react. Supabase (Postgres) for all data; no user accounts — a single shared password gates writes. Windows machine, repo lives at `Desktop/Claude Porjects`.

## Commands

- `npm run dev` — dev server on port 3000 (`.claude/launch.json` has `autoPort: true`)
- `node_modules/.bin/tsc.cmd --noEmit` — typecheck (run after changes). Use this rather than `npx`, which hits a PowerShell execution-policy error on this machine.
- `npm run build` / `npm run lint`

**⚠ Run only ONE dev server at a time.** Two Next servers sharing `.next` corrupt the cache (symptoms: "missing required error components", 404s on real routes, charts/interactivity dead). Fix: kill all dev servers, delete `.next`, start one fresh.

## Apps & routes

| Route | Feature | Component |
|---|---|---|
| `/` | Hub — app cards from `src/lib/apps.ts`, blob background | `src/app/page.tsx` |
| `/dashboard` | Finance dashboard: net worth, income/expense charts, breakdown donuts, month slicer (`?month=YYYY-MM`), privacy toggle | `src/components/dashboard/*` |
| `/dashboard/transactions` | Full transaction table: search + type/category/asset filters, filtered stat cards, sortable sticky headers, scrollable body (only the table scrolls, all rows, no pagination). "Sync from Sheet" button re-imports from Google Sheets | `src/components/dashboard/transactions-table.tsx` |
| `/dashboard/land` | Land payment tracker (fixed 17-payment schedule: ₱300k down + 16×₱50k) | `src/components/land/land-payments.tsx` |
| `/dashboard/pitc-payroll` | PITC Payroll — invoice submission/payment tracker | `src/components/payroll/payroll-tracker.tsx` |
| `/invoice` | Invoice generator — semi-monthly PDF via jsPDF | `src/components/invoice/invoice-generator.tsx` |
| `/tasks` | Daily Tasks — month grid of recurring habits (daily/weekly/monthly) + one-off list with deadlines, consistency stats | `src/components/tasks/*` |
| `/games/wheel-of-topics` | Speaking practice wheel (Web Audio, no files). No hub card — reached from its Daily Task, which passes `?from=/tasks` so the back link returns there | `src/components/wheel/*` |
| `/ideas` | Idea board kanban | `src/components/ideas/idea-board.tsx` |
| `/itinerary` | Trip planner — days derived from the trip's start/end dates; items tagged Activity, Food or Shopping, tickable, editable in place, with an area chip and a location that opens in Google Maps. Three tabs — Itinerary (the day board), Food, Shopping — plus a ¥ ⇄ ₱ converter beside them. Undated items wait in Unscheduled (activities) or the Food view | `src/components/itinerary/itinerary-board.tsx` |
| `/login` | Shared-password sign-in; `?next=` returns you where you came from | `src/components/auth/login-form.tsx` |

Sidebar nav for `/dashboard/*` pages: `src/lib/nav.ts`. Hub cards: `src/lib/apps.ts` (add an entry to add a card).

## Data layer

- `src/lib/supabase.ts` — **server-only** Supabase client using the service-role key (bypasses RLS). Never import from a `"use client"` component. Reads happen in server components / GET routes; writes go through `/api/*` routes gated by `src/middleware.ts`.
- `src/lib/session.ts` — shared-password gate for writes (`DASHBOARD_PASSWORD` + HMAC-signed cookie). Reads are open app-wide; `src/middleware.ts` requires a session for any non-GET/HEAD `/api/*` request. Sign in at `/login`.
- `supabase/migrations/*.sql` — schema, version-controlled. Run in the Supabase SQL editor (the service-role key can't do DDL).
- **Live tables:** `transactions`, `idea_board_items`, `idea_board_tags`, `land_payment_status`, `land_expenses`, `payroll_entries`, `tasks`, `task_completions`, `task_subtasks`, `subtask_completions`, `trips`, `itinerary_items`, `app_settings`.
- `src/lib/transactions.ts` — reads `transactions` from Supabase. **Pages through results** — PostgREST caps a response at 1000 rows, and silently truncating here would corrupt every dashboard figure.
- `src/lib/ideas.ts` / `land.ts` / `payroll.ts` / `tasks.ts` — per-feature domain types, Postgres row mapping, and calculations.
- `src/lib/settings.ts` — `useSyncedSetting` hook for small scalars (`invoice-settings`, `income-goal`, `wheel-used-topics`, `hide-amounts`, `sidebar-collapsed`), stored in `app_settings`. localStorage is a **cache, not the source of truth**: the page paints from it instantly then reconciles with the server, because reading the server alone flashes the wrong state on load — for `hide-amounts` that flash shows real balances before the mask applies. `src/lib/settings-keys.ts` holds the key whitelist as a **separate module with no `"use client"`**, because the route handler imports it and a client module cannot be called from the server (a boundary TypeScript does not check).
- `src/lib/sheets.ts` — Google Sheets fetch (service account `credentials.json`). **No longer read at request time.** Transactions live in Supabase; the Sheet is still where they're entered, and `/api/transactions/sync` re-imports on demand. `scripts/import-transactions.mjs` did the one-time import.
- `src/lib/finance.ts` — domain logic: `getNetWorth`, `getSpendingByCategory` (with subcategory `subs`), `getIncomeByCategory`, `getNetWorthOverTime`, etc. `parseTransactions` is now only used by the Sheet import path.
- `src/lib/format.ts` — PHP currency formatters (`formatCurrency` = ₱, no decimals; `formatCurrencyPrecise` = ₱ with 2 decimals for individual transaction amounts).
- `src/lib/fx.ts` — yen ⇄ peso helpers (`FALLBACK_RATE`, `isPlausibleRate`, `parseAmount`, plain formatters) shared by `GET /api/fx` and the itinerary converter. Deliberately no `"use client"`, because the route handler imports it.
- `src/lib/invoice.ts` — invoice domain: billing periods, weekday hours, USD formatters, PDF filename, settings persistence. PDF rendering uses `jspdf` (client-side, dynamically imported in the generator).
- `src/lib/payroll.ts` — payroll tracker: entries, seed data, days-to-pay, payment estimates.

## Key patterns

- **All state lives in Supabase** (migration completed 2026-08-17), so it syncs across devices. Old localStorage keys are left in place as dormant fallback copies — don't read or clear them.
- **Feature components** fetch from `/api/*` on mount, update optimistically, and re-sync from the server on any failed write so the UI can't drift. Text inputs debounce their PATCH (~600ms) instead of firing per keystroke. A 401 surfaces a "Sign in" link rather than failing silently.
- **PostgREST caps every response at 1000 rows, and says nothing when it truncates.** **Every read in this app now goes through `selectAll()`** (`src/lib/supabase.ts`) — pass a callback that builds your query and calls `.range(from, to)`, and it pages to exhaustion keeping Supabase's `{ data, error }` shape. There are deliberately no exceptions, including tables that are small today: "it can't get that big" is what kept the earlier truncations invisible. A plain `select` is also not a row count — use a `count=exact` HEAD request. **Order by something unique** (`id` as a tiebreaker): `created_at`, `period_start`, `sort_order`, `date` and `day` all tie freely, and paging over a non-deterministic order can hand back one row twice while skipping another, corrupting totals with no error anywhere. This class caused real bugs five times — the transactions import, `getTransactions`, the tasks GET, the itinerary GET, and worst, the cadence re-key, which read ≤1000 completions and then deleted *all* of them.
- **The cadence re-key lives in Postgres, not the route.** `rekey_task_cadence(task_id, cadence)` (migration 0016) locks the task, rebuilds its completions *and its subtasks' completions*, and applies the cadence — all in one transaction, so it either all commits or none of it does. `PATCH /api/tasks` calls it via `supabase.rpc` and then **deletes `cadence` from its own update map**, because the function already applied it; writing it again would reopen the gap between "history rebuilt" and "cadence changed" that the function exists to close. `task_period_start()` mirrors `periodStartFor()` in `src/lib/tasks.ts` — **if you change one, change the other**, or ticks land in buckets the grid never reads. It converts to `Asia/Manila` before any date maths, and `date_trunc('week')` returns Monday, matching `startOfWeek()`.
- **Subtask completions are re-keyed with their parent.** 0008 keys `subtask_completions` by the parent task's period, so a cadence change that re-keyed only the task left every subtask's history on keys nothing would look up again. The function handles both; anything that re-keys one must re-key the other.
- **Never delete a row that carries history.** Archive instead (`tasks.archived`, and there is deliberately no DELETE on `/api/tasks`). Deleting a task cascades its completions away and silently rewrites past consistency figures.
- **Destructive routes validate before destroying.** `/api/transactions/sync` parses the Sheet and refuses on zero rows *before* touching the table, so a failed fetch cannot leave you wiped.
- **Re-inserting rows re-applies column defaults.** Omitting `completed_at` or `created_at` on a re-insert silently stamps historical rows with the current time. Carry them explicitly.
- **The app declares itself light-only** — `color-scheme: only light` in `:root` (`globals.css`), plus `viewport.colorScheme: "only light"` and a light `themeColor` in `src/app/layout.tsx`. Without it, Chrome on Android and Samsung Internet force-darken the whole app whenever the phone is in dark mode, which is why it once looked dark on the phone and fine on desktop. Plain `light` is not enough: it only states a preference the browser may still override, and `only` is the spec's opt-out from forced darkening. Don't remove it; if a real dark theme is ever added, switch to `light dark` with actual dark tokens instead.
- **Client components** carry `"use client"`; pages are server components exporting `metadata` (the root layout also exports `viewport`).
- **Dates:** always parse `yyyy-mm-dd` as LOCAL dates (`new Date(y, m-1, d)`), never `new Date(string)` — avoids UTC off-by-one. Helpers exist in `src/lib/payroll.ts` (`parseIsoDate`/`toIsoDate`).
- **Recharts in small containers:** tooltips need `allowEscapeViewBox={{ x: true, y: true }}` and `wrapperStyle={{ zIndex: 30 }}` or they clamp/underlap absolutely-positioned overlays.
- Imports use the `@/` alias for `src/`.

## Design system

- Light theme, navy sidebar, white rounded cards (`rounded-2xl`), frosted glass (`bg-white/80 backdrop-blur`).
- CSS variables in `src/app/globals.css`: `--text-primary/secondary/muted`, `--border-hairline(-strong)`, `--surface-page/card`, `--shadow-card(-hover)`, `--sidebar-*`, `--series-1..8`, `--status-*`, `--hero-card-gradient`.
- Currency: PHP (₱) everywhere except invoices/payroll which are USD ($), and the itinerary's converter, which shows JPY (¥) beside PHP.
- Privacy toggle: wrap money values in `class="amount"` — dashboard's privacy mode masks them as `****`.
- Reusable `Card/CardHeader/CardTitle/CardContent` in `src/components/ui/card.tsx`; `cn()` from `src/lib/utils.ts`.

## Invoice domain rules (billing for The Tech Academy VA work)

- **Billing periods, twice a month:** 1st invoice of a month = last day of previous month → the 14th; 2nd = the 15th → last day of month − 1. (Jun 30–Jul 14, Jul 15–Jul 30, Jul 31–Aug 14, …)
- **Invoice date** = period end. **Hours** default = weekdays in period × 8. **Total** = hours × rate. Rate prefills from the last downloaded invoice (localStorage), 0 if none saved. Invoice number is always entered manually.
- **PDF filename:** `Invoice_{MonD}-{MonD}_CharlieJeffPlacido.pdf` (e.g. `Invoice_Jul15-Jul30_...`). Layout matches the sample the client already receives — plain document, bold labels, USD amounts like `$880.00`, foreign-contractor disclaimer at the bottom. Don't redesign it.
- After download, the generator offers to add the invoice to the PITC Payroll tracker (upserts by payroll-week label, so regenerating a week updates instead of duplicating).

## Payroll tracker rules

- Stats: Total received (paid), Receivable (unpaid), Total pay (sum), Avg days to get paid.
- **Estimated pay date** for unpaid invoices = invoice date + rolling average of the **4 most recent** paid invoices' days-to-pay, always **excluding the first two ever paid** (they were outliers). No estimate until at least one eligible payment.
- Invoice PDFs are archived at `Desktop/ROMTech Files/Invoice/` — the Link column stores `file:///` URLs there (browsers can't open them from the page, hence copy-path buttons).

## Daily Tasks rules (`/tasks`)

- **Two tables, never a `done` flag.** `tasks` holds definitions; `task_completions` holds one row per task per period, keyed by `period_start` with `UNIQUE (task_id, period_start)`. So the nightly reset is automatic (tomorrow is a different key with no row), double-ticking is impossible, and the history analytics needs already exists.
- **Period keys:** daily → that date; weekly → that week's **Monday** (weeks run Mon–Sun); monthly → the 1st; one-off → the day it was done, and it counts as done whenever any row exists.
- **The day boundary is pinned to `Asia/Manila`** (`todayInAppZone`), not the device clock, so a phone and laptop can't disagree about which day a tick belongs to. The period key is computed **client-side and sent to the API** — deriving it server-side would use Vercel's UTC clock and mis-file every tick made before 08:00 PH time.
- **Clickable ≠ counted.** Future cells are inert. Every past cell is tickable, including days before the task was created, so history predating the app can be backfilled. But a **blank** only counts as missed once the task existed (`isEligiblePeriod` vs `isFuturePeriod`) — a task added mid-month must not read as having missed the first half.
- **Changing cadence re-keys the completions** (`PATCH { cadence }`), bucketing on `completed_at` and deduping, since several daily ticks in one week legitimately collapse to one weekly tick. Lossy in one direction by nature.
- **Renaming keeps the id**, so the streak survives; archiving and re-adding starts from zero.
- **One-offs are not a grid** — no period to repeat. They get optional deadlines (`tasks.due_date`), sort soonest-first, disappear from the list when ticked (recoverable under "Completed"), and colour red when overdue or due today, orange when due tomorrow.
- **The activity/best-day figures bucket on `completed_at`, not `period_start`** — a weekly task ticked on Thursday carries a Monday key, and counting that would mark Monday active when nothing happened.
- **Changing cadence goes through Postgres, not the route.** `rekey_task_cadence()` (0016) locks the task, rebuilds its completions and its subtasks' completions, and applies the cadence in one transaction. It replaced a read / delete-all / insert sequence that could empty a task's history on a dropped connection, silently drop everything past 1000 completions, and leave the cadence disagreeing with the history it implies. Re-keying is still lossy in one direction by nature — several daily ticks in a week legitimately collapse into one weekly tick, and nothing can split them back apart.

## Itinerary rules (`/itinerary`)

- **Days are derived, never stored.** A trip's days come from its start/end dates, so moving a trip a week later doesn't rewrite a day table. An activity carries the date it happens on.
- **Trips archive, never delete** (`trips.archived`) — deleting one cascades its whole itinerary away. Activities *are* deletable; they carry no history worth keeping.
- **`done` is a plain boolean here, unlike Daily Tasks.** Tasks recur, so "done" is only meaningful per period and needs `task_completions`. An itinerary item happens once — there is no second occurrence to key on. `done_at` is stamped on tick and cleared on untick, so it never describes a row that isn't done.
- **Carry-over is a display rule, not a write.** An unfinished item whose day has passed is shown under "Carried over" on the first day that hasn't passed, and hidden from its original day so it isn't double-counted. The stored `day` never changes — a timezone slip can therefore mis-*display* an item but can't corrupt a real date. Ticking it done returns it to the day it was actually planned for. A trip entirely in the past gathers its leftovers on its last day rather than dropping them.
- **The day boundary is `Asia/Manila`** (`todayKey()`, reusing `todayInAppZone` from tasks), not the device clock — same reason as Daily Tasks.
- **Start times are three controls** — hour, minute, AM/PM — so each changes on its own, like `<input type="time">`. Only the MINUTE is constrained, to `:00`/`:30`. `step="1800"` would not do it: step only moves the spinner, and a typed `14:07` still passes. `minuteOptionsFor()` keeps an existing off-grid minute in the list for that row, so opening the editor can't silently round someone's 9:20.
- **`day` is nullable, and that is a feature.** A place you want to eat at is not yet a plan to eat there on the 14th. Undated activities collect in an Unscheduled bucket under the days; undated food collects in the Food view. Setting a day moves the item into that day, clearing it brings it back — both via an inline dropdown, and both are plain `day` writes. **`patch.day === null` must be handled before the ISO-string check** in the route, or clearing a date silently no-ops; the POST likewise must not require a day.
- **`location` (the place name) and `map_url` (the pasted link) are separate fields.** They used to share one column, so you could never have both — pasting a link lost the readable name and the button ended up labelled "maps.app.goo.gl". `itemMapLink()` resolves the pair: the link wins when there is one because it points at the exact pin, otherwise the name is searched. **A link whose scheme is not http(s) is discarded, not trusted** — it falls back to searching the name, and with no name the item simply gets no button, so a `javascript:` URL can never reach an href.
- **The shopping list is a third `tag` on the same table, and carries no new columns.** That is the only reason sharing `itinerary_items` is cheap: a shopping item is a title, a `done` tick, and the optional `notes`/`area`/`location`/`map_url` that already exist. It deliberately does NOT use `day`, `start_time` or `meal_kind` — "buy a rice cooker in Akihabara" is not a plan to do it at 2:30 on the 23rd — and the form hides those three controls for this tag.
- **Adding the tag meant converting negative filters to positive ones.** `unscheduled` in the board tested `tag !== "food"`, which silently meant "everything that isn't food"; left alone it would have dumped the whole shopping list into the Unscheduled bucket on the Itinerary tab, with no code change and no type error to point at it. It now tests `tag === "activity"`. Anywhere you filter by tag, name the tags you want.
- **Shopping is excluded from the day board by tag, not by having no day.** An item retagged to Shopping keeps whatever day it used to have, so `planDays` filters it out rather than the route clearing the date. That keeps retagging reversible — tag it back and it returns to the day it was planned for — and means a timezone slip can never destroy a real date.
- **The trip header's "x/y done" excludes shopping** (`plannedItems`). It sits beside "5 nights" and reads as progress through the itinerary; folding purchases in makes the number mean neither. The Shopping view carries its own "x of y bought".
- **The shopping list has no group-by control, unlike Food.** It has exactly one question — bought or not — so that *is* the grouping: "To buy" on top, "Bought" below. Bought items sort down rather than disappearing, and an empty group is dropped rather than rendered as an empty heading.
- **A shopping item's places live in `shops` (jsonb), not `location`/`map_url`.** Up to three `{ name, url }` entries in the order you would try them, so when the first shop is out of stock the next is a tap away. `shopLink()` delegates straight to `itemMapLink()`, because a shop is the same name/link pair an activity already has — the pasted link wins when there is one, otherwise the name is searched, and a non-http(s) scheme is discarded rather than reaching an href. Not numbered: the left-to-right order carries the priority, and number badges read as clutter on a phone.
- **`parseShops()` is the only gate into that column, and both write paths use it.** Postgres can check that `shops` is an array of at most three and nothing else, so the route drops non-objects and blank entries, trims names, and caps the list. It is also used on the way *out* in `rowToItem`, because a hand-written row could contain anything and one malformed entry should cost a button, not the page.
- **Retagging carries the first place across rather than binning it.** `ItemForm.changeTag` moves `location`/`map_url` into shop 1 when an item becomes Shopping, and shop 1 back out when it stops being Shopping, so tagging a restaurant Shopping and back still knows the restaurant. Shops 2 and 3 are inherently lost going to a tag that holds only one place — the same way `meal_kind` is dropped when an item stops being food. The route enforces the invariant regardless: `tag !== "shopping"` clears `shops`, deliberately *after* the `patch.shops` handling so the tag wins.
- **The form keeps a fixed-length shop list; the database never sees the blanks.** `ItemDraft.shops` is always `MAX_SHOPS` long so each row edits independently without the array shifting underneath it, and `filledShops()` strips empties and collapses holes on save. Only the next empty row is shown, so the common case is one field and it grows only if you want alternatives.
- **`area` is a free-text geo tag** ("Tokyo", "Shinjuku"), distinct from both: area is the neighbourhood you group by. Free text rather than an enum, with the trip's existing areas offered as a datalist — the suggestions are what keep the spelling consistent, not a constraint.
- **Unscheduled activities and the shopping list are grouped by area**, via the shared `AreaGroups` component and `groupByArea()`. Both answer the same on-the-ground question — what do I still need while I'm in Shinjuku — and undated ideas pile up over a trip, so a flat list stops being findable. Areas sort alphabetically with `NO_AREA` last, the same way `NO_DATE` sorts last.
- **Area headings disappear when nothing has an area.** On a trip where nobody has tagged anything, every item lands in one untagged bucket and a lone "No area" band above the whole list says nothing. One *real* area still gets its heading, because naming it is the useful part.
- **A row under an area heading drops its area chip.** `AreaGroups` passes `headed` to `renderItem`, which the callers turn into `showArea={!headed}` — otherwise every row repeats the heading directly above it. Pass `renderRow` through an arrow, never straight to `Array.map`: map supplies the index as the second argument, which lands in `headed` and strips the chip off every row but the first. TypeScript catches that one, but only because `headed` is a boolean.
- **Shopping groups by area *within* "To buy" only.** "Bought" stays a flat list — it is a record of what you already have, not something you go looking through by neighbourhood.
- **The ¥ ⇄ ₱ converter is a panel, not a fourth tab** (`YenConverter`, toggled by the ¥ button beside the tabs, icon-only below `sm` so it fits on the tab row at 375px). It stays open across tab switches so it can sit over the shopping list — you convert a price tag while looking at what you came to buy. Only the field being typed in holds raw text; the other is always derived from it, so the two can never fight over the value.
- **The rate comes from `GET /api/fx`, never straight from the phone.** It asks exchangerate-api.com, then the ECB via frankfurter.dev, and only then returns `FALLBACK_RATE` — with `fallback: true`, so the converter says the rate is stale instead of passing it off as today's. Each upstream response sits in Next's data cache for six hours (both publish daily) behind a 5s timeout. `isPlausibleRate()` rejects anything outside 0.1–2 pesos per yen, which catches a rate read the wrong way round (~2.5). The phone keeps the last live rate in localStorage (`fx-jpy-php`) because a converter is most needed in a shop with no signal — an offline cache, not a source of truth.
- **Items dated outside the trip's range must still render.** Shortening a trip strands its items on days the board no longer draws; they stay in the API response and in the header count, so without somewhere to go they are invisible and impossible to re-date. Non-food strays fall into the Unscheduled bucket labelled with their date; stray food stays reachable under its date in the Food view.
- **Everything is editable in place** via `ItemForm`, shared by the add and edit paths so both write the same shape (`itemBody`). Trips are editable too (name and dates).
- **Row actions must not be hover-only.** There is no hover on a phone, so edit and delete are always visible below `sm` and only hover-revealed above it.
- **`tag` is a fixed vocabulary** (`activity` | `food` | `shopping`) with a DB check constraint, not free text — the Food view filters on it, and a typo'd tag would silently drop a restaurant out of that view. `meal_kind` is just `meal` | `snack` (breakfast/lunch/dinner were collapsed into `meal` in 0013 — more precision than a trip needs); it is only set on food, cleared when an item is retagged, and constrained both in the route and in the database. The route drops an unrecognised kind to null rather than passing it through, so a stale value can't reach the check constraint.

## Removed features

- The Daily Digest (`/news`, `src/app/api/news`, GNews API, `.news-cache/`) was deleted 2026-07 — don't resurrect references to it. `.env.example` had its `GNEWS_API_KEY`/`ANTHROPIC_API_KEY` section removed as part of this; if `GNEWS_API_KEY` is still set in your own `.env.local`, it's unused and safe to delete.
- The Developer Roadmap (`/roadmap`, `src/components/roadmap/*`, `src/lib/roadmap/*`, hub card in `src/lib/apps.ts`) was deleted 2026-08 — the user no longer wants it in the app. Don't resurrect references to it. The `developer-roadmap` localStorage key is now unused and safe to ignore/clear.
