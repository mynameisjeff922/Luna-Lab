import "server-only";
import { google } from "googleapis";
import { unstable_cache } from "next/cache";
import { logError } from "@/lib/log";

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
