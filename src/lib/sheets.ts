import "server-only";
import { google } from "googleapis";
import { unstable_cache } from "next/cache";
import { logError } from "@/lib/log";

const SCOPES = ["https://www.googleapis.com/auth/spreadsheets.readonly"];
// Writing new transactions needs the full scope, and the service account
// needs Editor access to the Sheet. Kept apart so reads never ask for it.
const WRITE_SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];
const TAB = "Income Expense";
const SHEET_RANGE = `'${TAB}'!A2:K`;
const CACHE_SECONDS = 60;

function getAuth(scopes = SCOPES) {
  const inlineKey = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (inlineKey) {
    const credentials = JSON.parse(inlineKey);
    return new google.auth.GoogleAuth({ credentials, scopes });
  }

  const keyFile = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_FILE ?? "./credentials.json";
  return new google.auth.GoogleAuth({ keyFile, scopes });
}

function getSpreadsheetId(): string {
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  if (!spreadsheetId) {
    throw new Error("GOOGLE_SHEET_ID is not set. Add it to your .env.local file.");
  }
  return spreadsheetId;
}

export type SheetCell = string | number | boolean;

/**
 * Uncached read, used by the manual "Sync from Sheet" action. The cached
 * wrapper below would happily serve a copy up to 60s old, which would make a
 * button the user just pressed silently report stale data as fresh.
 */
export async function fetchIncomeExpenseRowsUncached(): Promise<SheetCell[][]> {
  return fetchIncomeExpenseRows();
}

async function fetchIncomeExpenseRows(): Promise<SheetCell[][]> {
  const spreadsheetId = getSpreadsheetId();

  const auth = getAuth();
  const sheets = google.sheets({ version: "v4", auth });

  const res = await sheets.spreadsheets.values.get(
    {
      spreadsheetId,
      range: SHEET_RANGE,
      valueRenderOption: "UNFORMATTED_VALUE",
      dateTimeRenderOption: "FORMATTED_STRING",
    },
    {
      // A read, so safe to repeat. gaxios retries only 408/429/5xx and dropped
      // connections; a 403 (sharing removed) or 404 (wrong ID) fails at once.
      timeout: ATTEMPT_TIMEOUT_MS,
      retry: true,
      retryConfig: {
        retry: 2,
        noResponseRetries: 2,
        httpMethodsToRetry: ["GET"],
        totalTimeout: TOTAL_TIMEOUT_MS,
        retryBackoff: (err, defaultMs) => sleep(backoffMs(err.response?.headers, defaultMs)),
        onRetryAttempt: (err) =>
          logError("sheets.values.get", err, {
            retry: err.config.retryConfig?.currentRetryAttempt,
            status: err.response?.status,
          }),
      },
    },
  );

  return (res.data.values as SheetCell[][] | undefined) ?? [];
}

const ATTEMPT_TIMEOUT_MS = 15_000;
// The sync button is waiting on this; past half a minute, failing is more
// useful than spinning.
const TOTAL_TIMEOUT_MS = 30_000;
const MAX_RETRY_AFTER_MS = 10_000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * gaxios's exponential delay, jittered to 50–100% of it so retries don't
 * land in lockstep, unless the server said how
 * long to wait (Retry-After on a 429/503) — then that, capped so a long ask
 * fails fast instead of outliving the request.
 */
export function backoffMs(headers: Headers | undefined, defaultMs: number, random = Math.random): number {
  const retryAfter = headers?.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(ms) && ms >= 0) return Math.min(ms, MAX_RETRY_AFTER_MS);
  }
  return Math.round(defaultMs * (0.5 + random() * 0.5));
}

/**
 * Cached across requests for CACHE_SECONDS so the dashboard doesn't hit the
 * Sheets API on every render, while still reading "live" data without a DB.
 */
export const getIncomeExpenseRows = unstable_cache(
  fetchIncomeExpenseRows,
  ["income-expense-rows"],
  { revalidate: CACHE_SECONDS },
);

/** One new row for the Income Expense tab. Dates are "yyyy-mm-dd". */
export interface SheetTransaction {
  date: string;
  /** Null when it was paid the same day it happened. */
  paidDate: string | null;
  type: string;
  asset: string;
  category: string;
  subCategory: string;
  description: string;
  amount: number;
}

/** Column K, the paid date. Added to the tab the first time something is written. */
const PAID_DATE_COLUMN = 11;
const PAID_DATE_HEADER = "Paid Date";
const WRITE_TIMEOUT_MS = 20_000;

/** "2026-09-22" → "9/22/2026": what the tab's en_US locale reads as a date when USER_ENTERED. */
function sheetDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${m}/${d}/${y}`;
}

/**
 * Text as the Sheet will keep it. USER_ENTERED parses what it's given, so a
 * description starting with = + - or @ would become a formula or a number;
 * the leading apostrophe is Sheets' own "this is text" marker and isn't shown.
 */
function sheetText(value: string): string {
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}

/** A cell that holds something. Template rows carry `false` in Status, which isn't data. */
function isFilled(cell: unknown): boolean {
  return typeof cell === "string" ? cell.trim() !== "" : cell !== undefined && cell !== null && cell !== false;
}

/**
 * Write new transactions into the first empty rows of the Income Expense tab,
 * the rows you would otherwise type them into.
 *
 * The tab is pre-filled with Index (A) and Year-month (B) formulas far below
 * the last entry, so this is not a values.append — that would land after the
 * last formula row. It finds the last row with any data in C–I and writes
 * below it, re-writing A and B with the same formulas those rows already
 * hold, so rows past the pre-filled ones still get them.
 *
 * Not retried: a write that timed out may still have landed, and repeating it
 * would duplicate rows. The caller re-syncs, which shows what is really there.
 */
export async function writeTransactionsToSheet(
  rows: SheetTransaction[],
): Promise<{ firstRow: number; lastRow: number }> {
  if (rows.length === 0) throw new Error("Nothing to write.");

  const spreadsheetId = getSpreadsheetId();
  const sheets = google.sheets({ version: "v4", auth: getAuth(WRITE_SCOPES) });
  const options = { timeout: WRITE_TIMEOUT_MS, retry: false };

  const meta = await sheets.spreadsheets.get(
    { spreadsheetId, fields: "sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)))" },
    options,
  );
  const tab = meta.data.sheets?.find((s) => s.properties?.title === TAB)?.properties;
  if (tab?.sheetId == null) throw new Error(`The Sheet has no "${TAB}" tab.`);
  const sheetId = tab.sheetId;
  const rowCount = tab.gridProperties?.rowCount ?? 0;
  const columnCount = tab.gridProperties?.columnCount ?? 0;

  // Last row with anything in C–I. Trailing empty rows aren't returned, but a
  // gap in the middle is, so scan rather than trusting the length.
  const existing = await sheets.spreadsheets.values.get({ spreadsheetId, range: `'${TAB}'!C1:I` }, options);
  const values = existing.data.values ?? [];
  let lastFilled = 1; // the header row
  values.forEach((row, i) => {
    if (row.some(isFilled)) lastFilled = i + 1;
  });

  const firstRow = lastFilled + 1;
  const lastRow = firstRow + rows.length - 1;

  const requests = [];
  if (columnCount < PAID_DATE_COLUMN) {
    requests.push({
      appendDimension: { sheetId, dimension: "COLUMNS", length: PAID_DATE_COLUMN - columnCount },
    });
  }
  if (rowCount < lastRow) {
    requests.push({ appendDimension: { sheetId, dimension: "ROWS", length: lastRow - rowCount } });
  }
  if (columnCount < PAID_DATE_COLUMN) {
    // The new column shows dates the way column C does.
    requests.push({
      repeatCell: {
        range: { sheetId, startRowIndex: 1, startColumnIndex: PAID_DATE_COLUMN - 1, endColumnIndex: PAID_DATE_COLUMN },
        cell: { userEnteredFormat: { numberFormat: { type: "DATE", pattern: "M/d/yyyy" } } },
        fields: "userEnteredFormat.numberFormat",
      },
    });
  }
  if (requests.length > 0) {
    await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests } }, options);
  }

  const data = [
    {
      range: `'${TAB}'!K1`,
      values: [[PAID_DATE_HEADER]],
    },
    {
      range: `'${TAB}'!A${firstRow}:K${lastRow}`,
      values: rows.map((t, i) => {
        const r = firstRow + i;
        return [
          r === 2 ? 1 : `=IF(C${r}="","",A${r - 1}+1)`,
          `=IF(C${r}="","",TEXT(C${r}, "yyyy-mmm"))`,
          sheetDate(t.date),
          t.type,
          sheetText(t.asset),
          sheetText(t.category),
          sheetText(t.subCategory),
          sheetText(t.description),
          t.amount,
          true,
          t.paidDate ? sheetDate(t.paidDate) : "",
        ];
      }),
    },
  ];

  await sheets.spreadsheets.values.batchUpdate(
    { spreadsheetId, requestBody: { valueInputOption: "USER_ENTERED", data } },
    options,
  );

  return { firstRow, lastRow };
}

/** Where each editable field lives in the Income Expense tab. Status (J) is never edited. */
const EDIT_COLUMNS = {
  date: "C",
  type: "D",
  asset: "E",
  category: "F",
  subCategory: "G",
  description: "H",
  amount: "I",
  paidDate: "K",
} as const satisfies Record<keyof SheetTransaction, string>;

export type SheetCellEdit = {
  [K in keyof SheetTransaction]: { row: number; field: K; value: SheetTransaction[K] };
}[keyof SheetTransaction];

/**
 * Write individual cells of existing rows — only the ones an edit changed, so
 * a formula in a cell you didn't touch (an amount typed as `=94195+22312.96`)
 * survives. One request for the lot. Not retried, like every write here.
 */
export async function updateTransactionCells(edits: SheetCellEdit[]): Promise<void> {
  if (edits.length === 0) return;
  const spreadsheetId = getSpreadsheetId();
  const sheets = google.sheets({ version: "v4", auth: getAuth(WRITE_SCOPES) });

  const data = edits.map((e) => {
    let value: string | number;
    switch (e.field) {
      case "date":
        value = sheetDate(e.value);
        break;
      case "paidDate":
        value = e.value ? sheetDate(e.value) : "";
        break;
      case "amount":
        value = e.value;
        break;
      default:
        value = sheetText(e.value);
    }
    return { range: `'${TAB}'!${EDIT_COLUMNS[e.field]}${e.row}`, values: [[value]] };
  });

  await sheets.spreadsheets.values.batchUpdate(
    { spreadsheetId, requestBody: { valueInputOption: "USER_ENTERED", data } },
    { timeout: WRITE_TIMEOUT_MS, retry: false },
  );
}
