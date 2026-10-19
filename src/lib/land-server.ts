import "server-only";
import { getSupabase, selectAll, type ReadResult } from "@/lib/supabase";
import { DEFAULT_PAID, type OtherExpense } from "@/lib/land";

/**
 * Reads of land_payment_status, shared by GET /api/land and the Money Town
 * page. Server-only: it goes through the service-role client.
 */

/**
 * The stored paid map exactly as saved — empty when nothing has been saved.
 * The land route returns this as-is: its client tells "never saved" apart
 * from a real map (to offer the one-time localStorage import), so the
 * DEFAULT_PAID fallback must not be applied here.
 */
export async function readLandPaid(): Promise<
  { data: Record<string, boolean>; error: null } | { data: null; error: { message: string } }
> {
  const supabase = getSupabase();
  // Bounded at 17 rows by the schedule, but it pages like everything else
  // rather than relying on that staying true. payment_id is the primary key,
  // so the order is unique and paging can't skip or repeat a row.
  const status = await selectAll<{ payment_id: string; paid: boolean }>((from, to) =>
    supabase.from("land_payment_status").select("payment_id, paid").order("payment_id").range(from, to),
  );
  if (status.error) return { data: null, error: status.error };

  const paid: Record<string, boolean> = {};
  for (const row of status.data) paid[row.payment_id] = row.paid;
  return { data: paid, error: null };
}

/**
 * The paid map to display: the stored one, or DEFAULT_PAID when no rows
 * exist yet — the same rule the Land Payments page applies to the route's
 * response, so both pages agree on an unsaved board.
 */
export async function getLandPaidMap(): Promise<Record<string, boolean>> {
  const { data, error } = await readLandPaid();
  if (error) throw new Error(error.message);
  return Object.keys(data).length > 0 ? data : DEFAULT_PAID;
}

interface ExpenseRow {
  id: string;
  date: string;
  description: string;
  amount: string | number;
}

function rowToExpense(row: ExpenseRow): OtherExpense {
  return {
    id: row.id,
    // Postgres `date` comes back as "yyyy-mm-dd" — kept as a string so the UI
    // parses it as a LOCAL date rather than going through UTC.
    date: row.date,
    description: row.description,
    // numeric arrives as a string from PostgREST; coerce so the UI can sum it.
    amount: Number(row.amount),
  };
}

export interface LandBoardData {
  /** As stored — empty when never saved; see readLandPaid. */
  paid: Record<string, boolean>;
  expenses: OtherExpense[];
}

/**
 * The Land Payments page's data, shared by GET /api/land and the page itself,
 * which renders it on the server so the board arrives filled in.
 */
export async function readLandBoard(): Promise<ReadResult<LandBoardData>> {
  const supabase = getSupabase();

  // The paid map comes back exactly as stored (empty if never saved) — the
  // client applies DEFAULT_PAID itself. Expenses are open-ended and
  // genuinely can grow past 1000.
  const [status, expenses] = await Promise.all([
    readLandPaid(),
    selectAll<ExpenseRow>((from, to) =>
      supabase
        .from("land_expenses")
        .select("id, date, description, amount")
        .order("date", { ascending: true })
        .order("id")
        .range(from, to),
    ),
  ]);

  if (status.error) return { data: null, error: status.error };
  if (expenses.error) return { data: null, error: expenses.error };

  return { data: { paid: status.data, expenses: expenses.data.map(rowToExpense) }, error: null };
}
