import { NextResponse } from "next/server";
import { getSupabase, selectAll } from "@/lib/supabase";
import { entryToRow, isValidEntry, rowToEntry, withRateDefaults, type PayrollEntry, type PayrollRow } from "@/lib/payroll";

/**
 * PITC Payroll persistence. GET is public; writes are gated by
 * src/middleware.ts (shared-password session cookie).
 */

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = getSupabase();

  // Two invoices a month will not reach 1000 rows this decade, but this pages
  // anyway: "it can't get that big" is exactly the assumption that made the
  // other four truncations invisible until they happened.
  const { data, error } = await selectAll<PayrollRow>((from, to) =>
    supabase
      .from("payroll_entries")
      .select("id, number, invoice_date, week, link, amount, rate, hours_per_day, paid, date_paid")
      .order("invoice_date", { ascending: true })
      .order("id")
      .range(from, to),
  );

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ entries: data.map(rowToEntry) });
}

/**
 * Create/replace entries. Accepts a full entry (or a bulk array, for the
 * one-time import), keyed on the primary key.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const incoming = Array.isArray(body?.entries) ? body.entries : [body?.entry];

  if (incoming.length === 0 || !incoming.every(isValidEntry)) {
    return NextResponse.json({ error: "Invalid payroll payload." }, { status: 400 });
  }

  const rows = (incoming as PayrollEntry[]).map((e) => entryToRow(withRateDefaults(e)));
  const { error } = await getSupabase().from("payroll_entries").upsert(rows);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, count: rows.length });
}

/**
 * Upsert by payroll week — used by the invoice generator, where regenerating
 * a week must update that week's row rather than add a duplicate. Relies on
 * the UNIQUE constraint on `week` so the conflict is resolved by the database
 * instead of a read-then-write race in application code.
 */
export async function PUT(req: Request) {
  const body = await req.json().catch(() => null);
  const entry = body?.entry as Partial<PayrollEntry> | undefined;

  if (
    !entry ||
    typeof entry.number !== "string" ||
    typeof entry.invoiceDate !== "string" ||
    typeof entry.week !== "string" ||
    typeof entry.amount !== "number"
  ) {
    return NextResponse.json({ error: "Invalid invoice payload." }, { status: 400 });
  }

  const supabase = getSupabase();

  // Preserve payment status if this week is already tracked — regenerating an
  // invoice PDF must never silently mark a paid invoice unpaid.
  const existing = await supabase.from("payroll_entries").select("id, paid, date_paid").eq("week", entry.week).maybeSingle();
  if (existing.error) return NextResponse.json({ error: existing.error.message }, { status: 500 });

  const row = {
    id: existing.data?.id ?? crypto.randomUUID(),
    number: entry.number,
    invoice_date: entry.invoiceDate,
    week: entry.week,
    link: entry.link ?? "",
    amount: entry.amount,
    rate: typeof entry.rate === "number" ? entry.rate : 0,
    hours_per_day: typeof entry.hoursPerDay === "number" ? entry.hoursPerDay : 0,
    paid: existing.data?.paid ?? false,
    date_paid: existing.data?.date_paid ?? null,
  };

  const { error } = await supabase.from("payroll_entries").upsert(row, { onConflict: "week" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, updated: existing.data !== null });
}

/** Partial update of a single entry. */
export async function PATCH(req: Request) {
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : null;
  if (!id || typeof body?.patch !== "object" || body.patch === null) {
    return NextResponse.json({ error: "Expected { id, patch }." }, { status: 400 });
  }

  // Whitelist mutable columns so a stray client field can't touch id/week.
  const patch = body.patch as Record<string, unknown>;
  const update: Record<string, unknown> = {};
  if (typeof patch.link === "string") update.link = patch.link;
  if (typeof patch.amount === "number") update.amount = patch.amount;
  if (typeof patch.rate === "number") update.rate = patch.rate;
  if (typeof patch.hoursPerDay === "number") update.hours_per_day = patch.hoursPerDay;
  if (typeof patch.paid === "boolean") update.paid = patch.paid;
  if (patch.datePaid === null || typeof patch.datePaid === "string") {
    update.date_paid = patch.datePaid || null;
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "No updatable fields in patch." }, { status: 400 });
  }

  const { error } = await getSupabase().from("payroll_entries").update(update).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : null;
  if (!id) return NextResponse.json({ error: "Expected { id }." }, { status: 400 });

  const { error } = await getSupabase().from("payroll_entries").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
