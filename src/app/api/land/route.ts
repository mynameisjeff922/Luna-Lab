import { NextResponse } from "next/server";
import { getSupabase, selectAll } from "@/lib/supabase";
import { isValidExpense, isValidPaidMap, type OtherExpense } from "@/lib/land";

/**
 * Land Payments persistence. GET is public; writes are gated by
 * src/middleware.ts (shared-password session cookie).
 */

export const dynamic = "force-dynamic";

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

export async function GET() {
  const supabase = getSupabase();

  // land_payment_status is bounded at 17 rows by the payment schedule, but it
  // pages like everything else rather than relying on that staying true.
  // Expenses are open-ended and genuinely can grow past 1000.
  const [status, expenses] = await Promise.all([
    selectAll<{ payment_id: string; paid: boolean }>((from, to) =>
      supabase.from("land_payment_status").select("payment_id, paid").order("payment_id").range(from, to),
    ),
    selectAll<ExpenseRow>((from, to) =>
      supabase
        .from("land_expenses")
        .select("id, date, description, amount")
        .order("date", { ascending: true })
        .order("id")
        .range(from, to),
    ),
  ]);

  if (status.error) return NextResponse.json({ error: status.error.message }, { status: 500 });
  if (expenses.error) return NextResponse.json({ error: expenses.error.message }, { status: 500 });

  const paid: Record<string, boolean> = {};
  for (const row of status.data) {
    paid[row.payment_id] = row.paid;
  }

  return NextResponse.json({
    paid,
    expenses: expenses.data.map(rowToExpense),
  });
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
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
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

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, count: incoming.length });
}

export async function DELETE(req: Request) {
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : null;
  if (!id) return NextResponse.json({ error: "Expected { id }." }, { status: 400 });

  const { error } = await getSupabase().from("land_expenses").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
