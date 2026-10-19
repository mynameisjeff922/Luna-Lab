import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { fetchIncomeExpenseRowsUncached } from "@/lib/sheets";
import { parseTransactions } from "@/lib/finance";
import { toIsoDate } from "@/lib/payroll";
import { logError } from "@/lib/log";
import { serverError } from "@/lib/api-errors";

/**
 * Manual "Sync from Sheet": re-reads the Google Sheet and replaces the
 * transactions table with what it finds.
 *
 * The Sheet remains where transactions are actually entered; Supabase is the
 * read layer the dashboard queries. This is a full replace rather than a merge
 * because the Sheet is the source of truth for this data and rows there have
 * no stable key to diff against — a merge would guess.
 *
 * Replace is only safe while nothing edits transactions inside the app. If
 * in-app editing is ever added, this must become a real reconciliation or it
 * will silently discard those edits.
 *
 * Gated by src/middleware.ts (shared-password session).
 */

export const dynamic = "force-dynamic";

const OPERATION = "POST /api/transactions/sync";
const COUNT_TIMEOUT_MS = 10_000;

/**
 * Exact count — a plain select is capped at 1000 rows by PostgREST.
 *
 * Throws rather than returning 0 on a failed request: a missing
 * content-range used to read as "0 transactions", which made the empty-Sheet
 * refusal name the wrong number and the post-sync check blame a mismatch for
 * what was really a failed request.
 */
async function countRows(): Promise<number> {
  const url = `${process.env.SUPABASE_URL}/rest/v1/transactions?select=id`;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY as string;
  const res = await fetch(url, {
    method: "HEAD",
    headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: "count=exact", Range: "0-0" },
    cache: "no-store",
    signal: AbortSignal.timeout(COUNT_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Counting transactions failed: HTTP ${res.status}`);

  const total = Number(res.headers.get("content-range")?.split("/")[1]);
  if (!Number.isInteger(total)) throw new Error("Counting transactions failed: no row count in the response");
  return total;
}

export async function POST() {
  const supabase = getSupabase();

  // 1. Read and parse the Sheet BEFORE touching the table, so a failed or
  //    empty fetch can't leave the transactions wiped.
  let parsed;
  try {
    parsed = parseTransactions(await fetchIncomeExpenseRowsUncached());
  } catch (error) {
    logError(OPERATION, error, { step: "read-sheet" });
    const message = error instanceof Error ? error.message : "Failed to read the Google Sheet.";
    return NextResponse.json({ error: `Couldn't read the Sheet: ${message}` }, { status: 502 });
  }

  let before: number;
  try {
    before = await countRows();
  } catch (error) {
    return serverError(OPERATION, error as Error);
  }

  // 2. Refuse to replace real data with nothing. An empty read means a broken
  //    credential, a renamed tab, or a permissions change — never a legitimate
  //    instruction to delete every transaction.
  if (parsed.length === 0) {
    logError(OPERATION, new Error("Sheet returned 0 usable rows"), { step: "validate", before });
    return NextResponse.json(
      { error: `The Sheet returned 0 usable rows — refusing to wipe ${before} existing transactions.` },
      { status: 422 },
    );
  }

  const rows = parsed.map((t) => ({
    sheet_index: t.index,
    year_month: t.yearMonth,
    raw_date: t.rawDate,
    date: t.date ? toIsoDate(t.date) : null,
    type: t.type,
    asset: t.asset,
    category: t.category,
    sub_category: t.subCategory,
    description: t.description,
    amount: t.amount,
    status: t.status,
  }));

  // 3. Replace, in one transaction (replace_transactions, migration 0017).
  //    This used to be a DELETE followed by 500-row INSERT chunks, each its own
  //    request — so a failure on any chunk after the first left the table
  //    holding part of the history. Now either every row lands or none of the
  //    old ones are touched.
  const { data: inserted, error } = await supabase.rpc("replace_transactions", { p_rows: rows });
  if (error) {
    // PGRST202: the function doesn't exist yet — the migration hasn't been run.
    const hint = error.code === "PGRST202" ? " Run supabase/migrations/0017 in the Supabase SQL editor." : "";
    logError(OPERATION, error, { step: "replace", rows: rows.length });
    return NextResponse.json(
      { error: `Sync failed, existing transactions left unchanged: ${error.message}${hint}` },
      { status: 500 },
    );
  }

  let after: number;
  try {
    after = await countRows();
  } catch (error) {
    // The replace committed; only the confirmation read failed.
    logError(OPERATION, error, { step: "verify", inserted: Number(inserted) });
    return NextResponse.json({ ok: true, before, after: Number(inserted), added: Number(inserted) - before });
  }

  if (after !== rows.length) {
    logError(OPERATION, new Error("Row count mismatch after sync"), { step: "verify", expected: rows.length, after });
    return NextResponse.json(
      { error: `Row count mismatch after sync: expected ${rows.length}, found ${after}.` },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, before, after, added: after - before });
}
