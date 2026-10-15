import "server-only";
import { getSupabase, selectAll } from "@/lib/supabase";
import { DEFAULT_PAID } from "@/lib/land";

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
