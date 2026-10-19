import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import type { OtherExpense } from "@/lib/land";
import { serverError } from "@/lib/api-errors";
import { readLandBoard } from "@/lib/land-server";
import { idBody, readBody } from "@/lib/validate";
import { z } from "zod";

/**
 * Land Payments persistence. GET is public; writes are gated by
 * src/middleware.ts (shared-password session cookie).
 */

export const dynamic = "force-dynamic";

/** The whole paid map — the UI always holds the complete schedule state. */
const paidPut = z.object({ paid: z.record(z.string(), z.boolean()) });

const expense = z.object({
  id: z.string(),
  date: z.string(),
  description: z.string(),
  amount: z.number(),
}) satisfies z.ZodType<OtherExpense>;

/** `{ expense }`, or `{ expenses: [...] }` for the one-time import. */
const expensesCreate = z.union([
  z.object({ expenses: z.array(expense).min(1) }),
  z.object({ expense }),
]);

export async function GET() {
  const { data, error } = await readLandBoard();
  if (error) return serverError("GET /api/land", error);
  return NextResponse.json(data);
}

/** Replaces the whole paid map — the UI always holds the complete schedule state. */
export async function PUT(req: Request) {
  const body = await readBody(req, paidPut, "Expected { paid: Record<string, boolean> }.");
  if (!body.ok) return body.response;

  const rows = Object.entries(body.data.paid).map(([payment_id, paid]) => ({ payment_id, paid }));
  if (rows.length === 0) return NextResponse.json({ ok: true, count: 0 });

  const { error } = await getSupabase().from("land_payment_status").upsert(rows);
  if (error) return serverError("PUT /api/land", error);
  return NextResponse.json({ ok: true, count: rows.length });
}

/** Add one expense, or bulk-insert many (the one-time localStorage import). */
export async function POST(req: Request) {
  const body = await readBody(req, expensesCreate, "Invalid expense payload.");
  if (!body.ok) return body.response;
  const incoming = "expenses" in body.data ? body.data.expenses : [body.data.expense];

  const { error } = await getSupabase()
    .from("land_expenses")
    .upsert(
      incoming.map((e) => ({
        id: e.id,
        date: e.date,
        description: e.description,
        amount: e.amount,
      })),
    );

  if (error) return serverError("POST /api/land", error);
  return NextResponse.json({ ok: true, count: incoming.length });
}

export async function DELETE(req: Request) {
  const body = await readBody(req, idBody, "Expected { id }.");
  if (!body.ok) return body.response;
  const { id } = body.data;

  const { error } = await getSupabase().from("land_expenses").delete().eq("id", id);
  if (error) return serverError("DELETE /api/land", error);
  return NextResponse.json({ ok: true });
}
