import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { isValidExpense, isValidPaidMap, type OtherExpense } from "@/lib/land";
import { serverError } from "@/lib/api-errors";
import { readLandBoard } from "@/lib/land-server";

/**
 * Land Payments persistence. GET is public; writes are gated by
 * src/middleware.ts (shared-password session cookie).
 */

export const dynamic = "force-dynamic";

export async function GET() {
  const { data, error } = await readLandBoard();
  if (error) return serverError("GET /api/land", error);
  return NextResponse.json(data);
}

/** Replaces the whole paid map — the UI always holds the complete schedule state. */
export async function PUT(req: Request) {
  const body = await req.json().catch(() => null);
  if (!isValidPaidMap(body?.paid)) {
    return NextResponse.json({ error: "Expected { paid: Record<string, boolean> }." }, { status: 400 });
  }

  const rows = Object.entries(body.paid).map(([payment_id, paid]) => ({ payment_id, paid }));
  if (rows.length === 0) return NextResponse.json({ ok: true, count: 0 });

  const { error } = await getSupabase().from("land_payment_status").upsert(rows);
  if (error) return serverError("PUT /api/land", error);
  return NextResponse.json({ ok: true, count: rows.length });
}

/** Add one expense, or bulk-insert many (the one-time localStorage import). */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const incoming = Array.isArray(body?.expenses) ? body.expenses : [body?.expense];

  if (incoming.length === 0 || !incoming.every(isValidExpense)) {
    return NextResponse.json({ error: "Invalid expense payload." }, { status: 400 });
  }

  const { error } = await getSupabase()
    .from("land_expenses")
    .upsert(
      (incoming as OtherExpense[]).map((e) => ({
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
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : null;
  if (!id) return NextResponse.json({ error: "Expected { id }." }, { status: 400 });

  const { error } = await getSupabase().from("land_expenses").delete().eq("id", id);
  if (error) return serverError("DELETE /api/land", error);
  return NextResponse.json({ ok: true });
}
