import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { entryToRow, withRateDefaults } from "@/lib/payroll";
import { readPayrollEntries } from "@/lib/payroll-server";
import { serverError } from "@/lib/api-errors";
import { idBody, lenient, patchBody, readBody } from "@/lib/validate";
import { z } from "zod";

/**
 * Payroll (PITC invoices) persistence. GET is public; writes are gated by
 * src/middleware.ts (shared-password session cookie).
 */

export const dynamic = "force-dynamic";

/**
 * A whole entry, as the bulk import sends it. rate/hoursPerDay are optional:
 * older entries predate them, and withRateDefaults fills in 0 ("unknown").
 */
const payrollEntry = z.object({
  id: z.string(),
  number: z.string(),
  invoiceDate: z.string(),
  week: z.string(),
  link: z.string(),
  amount: z.number(),
  paid: z.boolean(),
  datePaid: z.string().nullable(),
  rate: lenient(z.number()),
  hoursPerDay: lenient(z.number()),
});

/** `{ entry }`, or `{ entries: [...] }` for the one-time import. */
const entriesCreate = z.union([
  z.object({ entries: z.array(payrollEntry).min(1) }),
  z.object({ entry: payrollEntry }),
]);

/** What the invoice generator sends. Payment status is never taken from it. */
const invoiceUpsert = z.object({
  entry: z.object({
    number: z.string(),
    invoiceDate: z.string(),
    week: z.string(),
    amount: z.number(),
    link: lenient(z.string()),
    rate: lenient(z.number()),
    hoursPerDay: lenient(z.number()),
  }),
});

const entryPatch = z.object({
  link: lenient(z.string()),
  amount: lenient(z.number()),
  rate: lenient(z.number()),
  hoursPerDay: lenient(z.number()),
  paid: lenient(z.boolean()),
  datePaid: lenient(z.string().nullable()),
});

export async function GET() {
  // Shared with the Money Town page, which shows unpaid invoices as a queue.
  const { data, error } = await readPayrollEntries();
  if (error) return serverError("GET /api/payroll", error);
  return NextResponse.json({ entries: data });
}

/**
 * Create/replace entries. Accepts a full entry (or a bulk array, for the
 * one-time import), keyed on the primary key.
 */
export async function POST(req: Request) {
  const body = await readBody(req, entriesCreate, "Invalid payroll payload.");
  if (!body.ok) return body.response;
  const incoming = "entries" in body.data ? body.data.entries : [body.data.entry];

  const rows = incoming.map((e) => entryToRow(withRateDefaults(e)));
  const { error } = await getSupabase().from("payroll_entries").upsert(rows);

  if (error) return serverError("POST /api/payroll", error);
  return NextResponse.json({ ok: true, count: rows.length });
}

/**
 * Upsert by payroll week — used by the invoice generator, where regenerating
 * a week must update that week's row rather than add a duplicate. Relies on
 * the UNIQUE constraint on `week` so the conflict is resolved by the database
 * instead of a read-then-write race in application code.
 */
export async function PUT(req: Request) {
  const body = await readBody(req, invoiceUpsert, "Invalid invoice payload.");
  if (!body.ok) return body.response;
  const { entry } = body.data;

  const supabase = getSupabase();

  // Preserve payment status if this week is already tracked — regenerating an
  // invoice PDF must never silently mark a paid invoice unpaid.
  const existing = await supabase.from("payroll_entries").select("id, paid, date_paid").eq("week", entry.week).maybeSingle();
  if (existing.error) return serverError("PUT /api/payroll", existing.error);

  const row = {
    id: existing.data?.id ?? crypto.randomUUID(),
    number: entry.number,
    invoice_date: entry.invoiceDate,
    week: entry.week,
    link: entry.link ?? "",
    amount: entry.amount,
    rate: entry.rate ?? 0,
    hours_per_day: entry.hoursPerDay ?? 0,
    paid: existing.data?.paid ?? false,
    date_paid: existing.data?.date_paid ?? null,
  };

  const { error } = await supabase.from("payroll_entries").upsert(row, { onConflict: "week" });
  if (error) return serverError("PUT /api/payroll", error);
  return NextResponse.json({ ok: true, updated: existing.data !== null });
}

/** Partial update of a single entry. */
export async function PATCH(req: Request) {
  const body = await readBody(req, patchBody(entryPatch), "Expected { id, patch }.");
  if (!body.ok) return body.response;
  const { id, patch } = body.data;

  // The schema whitelists mutable columns, so a stray client field can't touch id/week.
  const update: Record<string, unknown> = {};
  if (patch.link !== undefined) update.link = patch.link;
  if (patch.amount !== undefined) update.amount = patch.amount;
  if (patch.rate !== undefined) update.rate = patch.rate;
  if (patch.hoursPerDay !== undefined) update.hours_per_day = patch.hoursPerDay;
  if (patch.paid !== undefined) update.paid = patch.paid;
  if (patch.datePaid !== undefined) update.date_paid = patch.datePaid || null;

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "No updatable fields in patch." }, { status: 400 });
  }

  const { error } = await getSupabase().from("payroll_entries").update(update).eq("id", id);
  if (error) return serverError("PATCH /api/payroll", error);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const body = await readBody(req, idBody, "Expected { id }.");
  if (!body.ok) return body.response;
  const { id } = body.data;

  const { error } = await getSupabase().from("payroll_entries").delete().eq("id", id);
  if (error) return serverError("DELETE /api/payroll", error);
  return NextResponse.json({ ok: true });
}
