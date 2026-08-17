<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

> Note (verified 2026-07): `node_modules/next/dist/docs/` does not exist in this repo and the installed Next.js is a standard ^15.5.x. Follow the conventions already used in the codebase (see below).

# Personal Dashboard — Project Guide

Single-user personal dashboard. Next.js 15 (App Router) + TypeScript + Tailwind CSS v4 + Recharts + lucide-react. No database, no auth. Windows machine, repo lives at `Desktop/Claude Porjects`.

## Commands

- `npm run dev` — dev server on port 3000 (`.claude/launch.json` has `autoPort: true`)
- `npx tsc --noEmit` — typecheck (run after changes)
- `npm run build` / `npm run lint`

**⚠ Run only ONE dev server at a time.** Two Next servers sharing `.next` corrupt the cache (symptoms: "missing required error components", 404s on real routes, charts/interactivity dead). Fix: kill all dev servers, delete `.next`, start one fresh.

## Apps & routes

| Route | Feature | Component |
|---|---|---|
| `/` | Hub — app cards from `src/lib/apps.ts`, blob background | `src/app/page.tsx` |
| `/dashboard` | Finance dashboard: net worth, income/expense charts, breakdown donuts, month slicer (`?month=YYYY-MM`), privacy toggle | `src/components/dashboard/*` |
| `/dashboard/transactions` | Full transaction table (live from sheet): search + type/category/asset filters, filtered stat cards, sortable sticky headers, scrollable body (only the table scrolls, all rows, no pagination) | `src/components/dashboard/transactions-table.tsx` |
| `/dashboard/land` | Land payment tracker (fixed 17-payment schedule: ₱300k down + 16×₱50k) | `src/components/land/land-payments.tsx` |
| `/dashboard/pitc-payroll` | PITC Payroll — invoice submission/payment tracker | `src/components/payroll/payroll-tracker.tsx` |
| `/invoice` | Invoice generator — semi-monthly PDF via jsPDF | `src/components/invoice/invoice-generator.tsx` |
| `/games/wheel-of-topics` | Speaking practice wheel (Web Audio, no files) | `src/components/wheel/*` |
| `/ideas` | Idea board kanban | `src/components/ideas/idea-board.tsx` |


Sidebar nav for `/dashboard/*` pages: `src/lib/nav.ts`. Hub cards: `src/lib/apps.ts` (add an entry to add a card).

## Data layer

- `src/lib/supabase.ts` — **server-only** Supabase client using the service-role key (bypasses RLS). Never import from a `"use client"` component. Reads happen in server components / GET routes; writes go through `/api/*` routes gated by `src/middleware.ts`.
- `src/lib/session.ts` — shared-password gate for writes (`DASHBOARD_PASSWORD` + HMAC-signed cookie). Reads are open app-wide; `src/middleware.ts` requires a session for any non-GET/HEAD `/api/*` request. Sign in at `/login`.
- `supabase/migrations/*.sql` — schema, version-controlled. Run in the Supabase SQL editor (the service-role key can't do DDL).
- `src/lib/ideas.ts` — Idea Board domain types + Postgres row mapping (first feature migrated off localStorage).
- `src/lib/sheets.ts` — Google Sheets fetch (service account `credentials.json`), server-side, 60s TTL cache. Being migrated to Supabase; still the source of truth for transactions until that step lands.
- `src/lib/finance.ts` — domain logic: `parseTransactions`, `getNetWorth`, `getSpendingByCategory` (with subcategory `subs`), `getIncomeByCategory`, `getNetWorthOverTime`, etc.
- `src/lib/format.ts` — PHP currency formatters (`formatCurrency` = ₱, no decimals; `formatCurrencyPrecise` = ₱ with 2 decimals for individual transaction amounts).
- `src/lib/invoice.ts` — invoice domain: billing periods, weekday hours, USD formatters, PDF filename, settings persistence. PDF rendering uses `jspdf` (client-side, dynamically imported in the generator).
- `src/lib/payroll.ts` — payroll tracker: entries, seed data, days-to-pay, payment estimates.

## Key patterns

- **Client state is migrating from localStorage → Supabase** (all of it, so it syncs across devices). Not-yet-migrated features still use the old pattern: loaded in a `useEffect` with a `loaded` flag, validated before use, saved in a second `useEffect`. Remaining keys: `land-paid`, `land-expenses`, `invoice-settings`, `pitc-payroll`, `wheel-used-topics`, `income-goal`, `hide-amounts` (privacy toggle), `sidebar-collapsed`.
- **Migrated features** (Idea Board so far) fetch from `/api/*` on mount, update optimistically, and re-sync from the server on any failed write so the UI can't drift. Text inputs debounce their PATCH (~600ms) instead of firing per keystroke. A 401 surfaces a "Sign in" link rather than failing silently.
- **Migration safety:** when a feature moves, its old localStorage data is offered as an explicit one-time import (only when the server side is empty, so it can't duplicate) and the localStorage copy is **left in place** as a fallback. Don't auto-migrate, and don't clear the old key.
- **Client components** carry `"use client"`; pages are server components exporting `metadata`.
- **Dates:** always parse `yyyy-mm-dd` as LOCAL dates (`new Date(y, m-1, d)`), never `new Date(string)` — avoids UTC off-by-one. Helpers exist in `src/lib/payroll.ts` (`parseIsoDate`/`toIsoDate`).
- **Recharts in small containers:** tooltips need `allowEscapeViewBox={{ x: true, y: true }}` and `wrapperStyle={{ zIndex: 30 }}` or they clamp/underlap absolutely-positioned overlays.
- Imports use the `@/` alias for `src/`.

## Design system

- Light theme, navy sidebar, white rounded cards (`rounded-2xl`), frosted glass (`bg-white/80 backdrop-blur`).
- CSS variables in `src/app/globals.css`: `--text-primary/secondary/muted`, `--border-hairline(-strong)`, `--surface-page/card`, `--shadow-card(-hover)`, `--sidebar-*`, `--series-1..8`, `--status-*`, `--hero-card-gradient`.
- Currency: PHP (₱) everywhere except invoices/payroll which are USD ($).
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

## Removed features

- The Daily Digest (`/news`, `src/app/api/news`, GNews API, `.news-cache/`) was deleted 2026-07 — don't resurrect references to it. `.env.example` had its `GNEWS_API_KEY`/`ANTHROPIC_API_KEY` section removed as part of this; if `GNEWS_API_KEY` is still set in your own `.env.local`, it's unused and safe to delete.
- The Developer Roadmap (`/roadmap`, `src/components/roadmap/*`, `src/lib/roadmap/*`, hub card in `src/lib/apps.ts`) was deleted 2026-08 — the user no longer wants it in the app. Don't resurrect references to it. The `developer-roadmap` localStorage key is now unused and safe to ignore/clear.
