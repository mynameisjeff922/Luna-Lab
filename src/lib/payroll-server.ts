import "server-only";
import { getSupabase, selectAll } from "@/lib/supabase";
import { rowToEntry, type PayrollEntry, type PayrollRow } from "@/lib/payroll";

/**
 * Reads of payroll_entries, shared by GET /api/payroll and the Money Town
 * page. Server-only: it goes through the service-role client.
 *
 * Two invoices a month will not reach 1000 rows this decade, but this pages
 * anyway: "it can't get that big" is exactly the assumption that made the
 * other truncations invisible until they happened. invoice_date ties, so id
 * breaks the tie and paging can't skip or repeat a row.
 */
export async function readPayrollEntries(): Promise<
  { data: PayrollEntry[]; error: null } | { data: null; error: { message: string } }
> {
  const supabase = getSupabase();
  const result = await selectAll<PayrollRow>((from, to) =>
    supabase
      .from("payroll_entries")
      .select("id, number, invoice_date, week, link, amount, rate, hours_per_day, paid, date_paid")
      .order("invoice_date", { ascending: true })
      .order("id")
      .range(from, to),
  );
  if (result.error) return { data: null, error: result.error };
  return { data: result.data.map(rowToEntry), error: null };
}
