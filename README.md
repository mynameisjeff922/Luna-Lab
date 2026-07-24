# Finance Dashboard

A personal finance dashboard that reads live data from a Google Sheet — no
database, no auth, single user.

## Setup

1. **Google Sheet.** Your sheet needs a tab named exactly `Income Expense`
   with columns (in order): `Index, Yea-month, Date, Transaction, Assets,
   Category, Sub Category, Description, Amount, Status`. `Transaction` must
   be one of `Income`, `Expense`, `Transfer In`, `Transfer Out`.

2. **Service account.** In Google Cloud Console, enable the Google Sheets
   API, create a service account, and download a JSON key. Share your Sheet
   with the service account's email (`...@...iam.gserviceaccount.com`) —
   Viewer access is enough.

3. **Env vars.** Copy `.env.example` to `.env.local` and fill in:
   - `GOOGLE_SHEET_ID` — the ID from your Sheet's URL.
   - Either drop the downloaded key file at `./credentials.json` (default
     path, already gitignored), or set `GOOGLE_SERVICE_ACCOUNT_KEY` to the
     key file's JSON contents as a single-line string (useful for
     deployment platforms without persistent disk, e.g. Vercel).

4. **Run it:**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000). Until the Sheet is
   connected, the dashboard shows a setup notice instead of failing.

## Notes

- Sheet data is fetched fresh on each request but cached server-side for 60
  seconds (`unstable_cache` in [`src/lib/sheets.ts`](src/lib/sheets.ts)) —
  no database.
- Asset balances, net worth, and totals are all derived dynamically from
  transaction history in [`src/lib/finance.ts`](src/lib/finance.ts); nothing
  is stored.
- The income goal (default $100,000) is editable from the dashboard and
  persisted in `localStorage`.
- My Name is Jeff
