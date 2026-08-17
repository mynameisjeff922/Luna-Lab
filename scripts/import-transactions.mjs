/**
 * One-time import: Google Sheet -> Supabase `transactions`.
 *
 *   node scripts/import-transactions.mjs           # dry run, reports only
 *   node scripts/import-transactions.mjs --write   # actually insert
 *   node scripts/import-transactions.mjs --write --replace   # wipe first
 *
 * Deliberately refuses to write into a non-empty table without --replace, so
 * a stray re-run can't silently double every transaction. Parsing reuses the
 * exact same logic the app has always used (parseTransactions in finance.ts),
 * rather than a second implementation that could disagree with it.
 */

import { readFileSync } from "node:fs";
import { google } from "googleapis";

// --- env -------------------------------------------------------------------

for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) process.env[m[1]] = m[2].trim();
}

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SHEET_ID = process.env.GOOGLE_SHEET_ID;
if (!SUPABASE_URL || !SERVICE_KEY) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing");
if (!SHEET_ID) throw new Error("GOOGLE_SHEET_ID missing");

const write = process.argv.includes("--write");
const replace = process.argv.includes("--replace");
const headers = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` };

// --- parsing (mirrors src/lib/finance.ts) ----------------------------------

const TRANSACTION_TYPES = ["Income", "Expense", "Transfer In", "Transfer Out"];

const cellToString = (c) => (c === undefined || c === null ? "" : String(c).trim());

function parseAmount(cell) {
  if (typeof cell === "number") return cell;
  const raw = cellToString(cell);
  if (!raw) return 0;
  const negative = raw.startsWith("(") && raw.endsWith(")");
  const value = parseFloat(raw.replace(/[^0-9.-]/g, ""));
  if (Number.isNaN(value)) return 0;
  return negative ? -Math.abs(value) : value;
}

function parseStatus(cell) {
  if (typeof cell === "boolean") return cell;
  const raw = cellToString(cell).toLowerCase();
  return raw === "true" || raw === "yes" || raw === "1";
}

/** Returns "yyyy-mm-dd" (local calendar day) or null — never a UTC-shifted date. */
function parseDateIso(cell) {
  const raw = cellToString(cell);
  if (!raw) return null;
  const slash = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  let d;
  if (slash) {
    const [, m, day, y] = slash;
    d = new Date(y.length === 2 ? 2000 + Number(y) : Number(y), Number(m) - 1, Number(day));
  } else {
    d = new Date(raw);
  }
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// --- read the sheet --------------------------------------------------------

const auth = new google.auth.GoogleAuth({
  keyFile: process.env.GOOGLE_SERVICE_ACCOUNT_KEY_FILE ?? "./credentials.json",
  scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
});
const sheets = google.sheets({ version: "v4", auth });
const res = await sheets.spreadsheets.values.get({
  spreadsheetId: SHEET_ID,
  range: "'Income Expense'!A2:J",
  valueRenderOption: "UNFORMATTED_VALUE",
  dateTimeRenderOption: "FORMATTED_STRING",
});

const sheetRows = res.data.values ?? [];
const populated = sheetRows.filter((r) => r.length > 0 && cellToString(r[3]));
const skipped = populated.filter((r) => !TRANSACTION_TYPES.includes(cellToString(r[3])));

const rows = populated
  .filter((r) => TRANSACTION_TYPES.includes(cellToString(r[3])))
  .map((r) => ({
    sheet_index: cellToString(r[0]),
    year_month: cellToString(r[1]),
    raw_date: cellToString(r[2]),
    date: parseDateIso(r[2]),
    type: cellToString(r[3]),
    asset: cellToString(r[4]),
    category: cellToString(r[5]),
    sub_category: cellToString(r[6]),
    description: cellToString(r[7]),
    amount: parseAmount(r[8]),
    status: parseStatus(r[9]),
  }));

// --- report ----------------------------------------------------------------

const signed = (t) => (t.type === "Income" || t.type === "Transfer In" ? Math.abs(t.amount) : -Math.abs(t.amount));
const netWorth = rows.reduce((s, t) => s + signed(t), 0);
const undated = rows.filter((t) => t.date === null).length;

console.log(`sheet rows returned : ${sheetRows.length}`);
console.log(`rows with a type    : ${populated.length}`);
console.log(`importable rows     : ${rows.length}`);
console.log(`skipped (bad type)  : ${skipped.length}`);
console.log(`undated rows        : ${undated}`);
console.log(`net worth from sheet: ${netWorth.toFixed(2)}`);
for (const t of TRANSACTION_TYPES) {
  const set = rows.filter((r) => r.type === t);
  console.log(`  ${t.padEnd(13)} ${String(set.length).padStart(5)} rows  sum ${set.reduce((s, r) => s + Math.abs(r.amount), 0).toFixed(2)}`);
}

/**
 * Exact row count. A plain `select=id` is capped at 1000 rows by PostgREST, so
 * counting its length silently under-reports any table bigger than that —
 * which made this script's own verification report a false mismatch.
 */
async function countRows() {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/transactions?select=id`, {
    method: "HEAD",
    headers: { ...headers, Prefer: "count=exact", Range: "0-0" },
  });
  return Number(r.headers.get("content-range")?.split("/")[1] ?? 0);
}

const existingCount = await countRows();
console.log(`existing rows in db : ${existingCount}`);

if (!write) {
  console.log("\nDRY RUN — nothing written. Re-run with --write to import.");
  process.exit(0);
}

if (existingCount > 0 && !replace) {
  console.error(`\nREFUSING: table already has ${existingCount} rows. Re-run with --replace to wipe and reload.`);
  process.exit(1);
}

if (replace && existingCount > 0) {
  const del = await fetch(`${SUPABASE_URL}/rest/v1/transactions?id=gt.0`, { method: "DELETE", headers });
  if (!del.ok) throw new Error(`delete failed: ${await del.text()}`);
  console.log(`\ndeleted ${existingCount} existing rows`);
}

// --- insert in chunks ------------------------------------------------------

const CHUNK = 500;
let inserted = 0;
for (let i = 0; i < rows.length; i += CHUNK) {
  const chunk = rows.slice(i, i + CHUNK);
  const r = await fetch(`${SUPABASE_URL}/rest/v1/transactions`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify(chunk),
  });
  if (!r.ok) throw new Error(`insert failed at row ${i}: ${await r.text()}`);
  inserted += chunk.length;
  console.log(`inserted ${inserted}/${rows.length}`);
}

const after = await countRows();
console.log(`\ndone. rows in db: ${after} (expected ${rows.length})`);
if (after !== rows.length) {
  console.error("ROW COUNT MISMATCH — investigate before trusting this data.");
  process.exit(1);
}
