import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { serverError } from "@/lib/api-errors";
import { BUDGET_PLAN_KEY, MAX_BUDGET, MONTH_KEY, editableMonths, monthKey, withChange } from "@/lib/budget";
import type { BudgetChange } from "@/lib/budget";
import { readBudgetPlan } from "@/lib/budget-server";
import { getSupabase } from "@/lib/supabase";
import { todayInAppZone } from "@/lib/tasks";
import { badRequest, readBody } from "@/lib/validate";

/**
 * Scheduled budget changes. Only months still to come can be changed, so a
 * month's budget can't move under what was already spent against it. Both
 * writes are gated by src/middleware.ts.
 */

export const dynamic = "force-dynamic";

const month = z.string().regex(MONTH_KEY);
const amount = z.number().min(0).max(MAX_BUDGET);

const budgetPut = z.object({ from: month, necessity: amount, personal: amount, investment: amount });
const budgetDelete = z.object({ from: month });

/** The Manila month, not the server's: the 1st starts at 08:00 on Vercel's clock otherwise. */
const isEditable = (from: string) => editableMonths(monthKey(todayInAppZone())).includes(from);

async function savePlan(plan: BudgetChange[], operation: string) {
  const { error } = await getSupabase()
    .from("app_settings")
    .upsert({ key: BUDGET_PLAN_KEY, value: plan, updated_at: new Date().toISOString() });
  if (error) return serverError(operation, error);

  // The dashboard declares `revalidate = 60`; a save shouldn't wait on that.
  revalidatePath("/dashboard");
  return NextResponse.json({ plan });
}

export async function PUT(req: Request) {
  const body = await readBody(req, budgetPut, "Enter an amount for each budget.");
  if (!body.ok) return body.response;
  if (!isEditable(body.data.from)) return badRequest("Only future months can be changed.");

  const { data: plan, error } = await readBudgetPlan();
  if (error) return serverError("PUT /api/budget", error);
  return savePlan(withChange(plan, body.data), "PUT /api/budget");
}

export async function DELETE(req: Request) {
  const body = await readBody(req, budgetDelete, "Pick a month.");
  if (!body.ok) return body.response;
  if (!isEditable(body.data.from)) return badRequest("Only future months can be changed.");

  const { data: plan, error } = await readBudgetPlan();
  if (error) return serverError("DELETE /api/budget", error);
  return savePlan(plan.filter((c) => c.from !== body.data.from), "DELETE /api/budget");
}
