import "server-only";
import { BUDGET_PLAN_KEY, parseBudgetPlan, type BudgetChange } from "@/lib/budget";
import { getSupabase, selectAll, type ReadResult } from "@/lib/supabase";

/**
 * The scheduled budget changes, shared by the dashboard and /api/budget.
 * Server-only: it goes through the service-role client. Never saved reads as
 * an empty list, which means the default amounts.
 */
export async function readBudgetPlan(): Promise<ReadResult<BudgetChange[]>> {
  const supabase = getSupabase();
  const { data, error } = await selectAll<{ value: unknown }>((from, to) =>
    supabase.from("app_settings").select("value").eq("key", BUDGET_PLAN_KEY).order("key").range(from, to),
  );
  if (error) return { data: null, error };
  return { data: parseBudgetPlan(data[0]?.value), error: null };
}
