import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { fetchIncomeExpenseRowsUncached } from "@/lib/sheets";
import { parseTransactions } from "@/lib/finance";
import { toIsoDate } from "@/lib/payroll";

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

/** Exact count — a plain select is capped at 1000 rows by PostgREST. */
async function countRows(): Promise<number> {
  const url = `${process.env.SUPABASE_URL}/rest/v1/transactions?select=id`;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY as string;
  const res = await fetch(url, {
    method: "HEAD",
    headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: "count=exact", Range: "0-0" },
  });
  return Number(res.headers.get("content-range")?.split("/")[1] ?? 0);
}

export async function POST() {
  const supabase = getSupabase();

  // 1. Read and parse the Sheet BEFORE touching the table, so a failed or
  //    empty fetch can't leave the transactions wiped.
  let parsed;
  try {
    parsed = parseTransactions(await fetchIncomeExpenseRowsUncached());
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to read the Google Sheet.";
    return NextResponse.json({ error: `Couldn't read the Sheet: ${message}` }, { status: 502 });
  }

  // 2. Refuse to replace real data with nothing. An empty read means a broken
  //    credential, a renamed tab, or a permissions change — never a legitimate
  //    instruction to delete every transaction.
  const before = await countRows();
  if (parsed.length === 0) {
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

  // 3. Replace.
  const { error: deleteError } = await supabase.from("transactions").delete().gt("id", 0);
  if (deleteError) return NextResponse.json({ error: deleteError.message }, { status: 500 });

  const CHUNK = 500;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await supabase.from("transactions").insert(rows.slice(i, i + CHUNK));
    if (error) {
      return NextResponse.json(
        { error: `Insert failed at row ${i} of ${rows.length}: ${error.message}` },
        { status: 500 },
      );
    }
  }

  const after = await countRows();
  if (after !== rows.length) {
    return NextResponse.json(
      { error: `Row count mismatch after sync: expected ${rows.length}, found ${after}.` },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, before, after, added: after - before });
}
