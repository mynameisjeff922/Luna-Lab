import "server-only";
import { getSupabase, selectAll } from "@/lib/supabase";
import { parseIsoDate } from "@/lib/payroll";
import type { Transaction, TransactionType } from "@/lib/types";

/**
 * Transactions, read from Supabase. Replaces the Google Sheet fetch that used
 * to back the dashboard — `src/lib/sheets.ts` and `parseTransactions` are now
 * only used by the one-time import script, not at request time.
 */

export interface TransactionRow {
  sheet_index: string;
  year_month: string;
  raw_date: string;
  date: string | null;
  paid_date: string | null;
  type: TransactionType;
  asset: string;
  category: string;
  sub_category: string;
  description: string;
  amount: string | number;
  status: boolean;
}

export function rowToTransaction(row: TransactionRow): Transaction {
  return {
    index: row.sheet_index,
    yearMonth: row.year_month,
    rawDate: row.raw_date,
    // Postgres `date` returns "yyyy-mm-dd"; parsed as a LOCAL date so month
    // bucketing matches what the rest of the app expects (never new Date(str)).
    date: row.date ? parseIsoDate(row.date) : null,
    paidDate: row.paid_date ? parseIsoDate(row.paid_date) : null,
    type: row.type,
    asset: row.asset,
    category: row.category,
    subCategory: row.sub_category,
    description: row.description,
    // numeric arrives as a string from PostgREST.
    amount: Number(row.amount),
    status: row.status,
  };
}

const SELECT_COLUMNS =
  "sheet_index, year_month, raw_date, date, paid_date, type, asset, category, sub_category, description, amount, status";

/**
 * Full transaction history. Every consumer (dashboard, insights, transactions
 * table) computes over the whole set, so this deliberately returns everything
 * rather than paginating at the API level.
 */
export async function getTransactions(): Promise<Transaction[]> {
  const supabase = getSupabase();

  const { data, error } = await selectAll<TransactionRow>((from, to) =>
    supabase
      .from("transactions")
      .select(SELECT_COLUMNS)
      .order("date", { ascending: true, nullsFirst: true })
      // `date` is nowhere near unique — most days carry several transactions,
      // and some rows have no date at all. Paging over that alone can hand
      // back a row twice and skip another, which would quietly skew every
      // figure on the dashboard. `id` is the primary key, so it breaks every
      // tie deterministically.
      .order("id")
      .range(from, to),
  );

  if (error) throw new Error(error.message);
  return data.map(rowToTransaction);
}
