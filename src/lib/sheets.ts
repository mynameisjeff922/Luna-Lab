import "server-only";
import { google } from "googleapis";
import { unstable_cache } from "next/cache";

const SCOPES = ["https://www.googleapis.com/auth/spreadsheets.readonly"];
const SHEET_RANGE = "'Income Expense'!A2:J";
const CACHE_SECONDS = 60;

function getAuth() {
  const inlineKey = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (inlineKey) {
    const credentials = JSON.parse(inlineKey);
    return new google.auth.GoogleAuth({ credentials, scopes: SCOPES });
  }

  const keyFile = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_FILE ?? "./credentials.json";
  return new google.auth.GoogleAuth({ keyFile, scopes: SCOPES });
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
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  if (!spreadsheetId) {
    throw new Error("GOOGLE_SHEET_ID is not set. Add it to your .env.local file.");
  }

  const auth = getAuth();
  const sheets = google.sheets({ version: "v4", auth });

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: SHEET_RANGE,
    valueRenderOption: "UNFORMATTED_VALUE",
    dateTimeRenderOption: "FORMATTED_STRING",
  });

  return (res.data.values as SheetCell[][] | undefined) ?? [];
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
