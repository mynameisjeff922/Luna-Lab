import { NextResponse } from "next/server";
import { z } from "zod";
import { isoDate, readBody } from "@/lib/validate";
import { fetchIncomeExpenseRowsUncached, updateTransactionCells, writeTransactionsToSheet } from "@/lib/sheets";
import { parseTransactionRows } from "@/lib/finance";
import { planEdits } from "@/lib/transactions-edit";
import { syncTransactionsFromSheet } from "@/lib/transactions-sync";
import { logError } from "@/lib/log";

/**
 * POST saves new transactions; PATCH edits existing ones (below).
 *
 * Save new transactions — typed into the Add transactions grid, or read off a
 * bank statement there. They are written into the Google Sheet, the same rows
 * you'd otherwise type them into, and then the usual sync replaces the
 * transactions table from the Sheet. Writing to Supabase directly would leave
 * rows the Sheet doesn't have, and the next "Sync from Sheet" would wipe them.
 *
 * Gated by src/middleware.ts (shared-password session).
 */

export const dynamic = "force-dynamic";

const OPERATION = "POST /api/transactions";
/** One statement is ~60 lines; this is far above any real save and keeps a runaway paste bounded. */
const MAX_ROWS = 500;

const label = z.string().trim().max(200);

const row = z.object({
  date: isoDate,
  paidDate: isoDate.nullable().optional(),
  type: z.enum(["Income", "Expense", "Transfer In", "Transfer Out"]),
  asset: label.min(1, { error: "Every row needs an account." }),
  category: label.default(""),
  subCategory: label.default(""),
  description: z.string().trim().max(500).default(""),
  amount: z.number().finite().positive({ error: "Every amount must be more than zero." }),
}).refine(
  // Same rule as needsCategory() in transaction-entry.ts: income and expenses
  // are what the charts group by category; transfers never carry one.
  (r) => !(r.type === "Income" || r.type === "Expense") || (r.category !== "" && r.subCategory !== ""),
  { error: "Every income and expense needs a category and sub category." },
);

const body = z.object({
  rows: z.array(row).min(1, { error: "Add at least one transaction." }).max(MAX_ROWS),
});

export async function POST(req: Request) {
  const parsed = await readBody(req, body);
  if (!parsed.ok) return parsed.response;
  const { rows } = parsed.data;

  let written;
  try {
    written = await writeTransactionsToSheet(
      rows.map((r) => ({
        ...r,
        // A paid date equal to the purchase date says nothing a blank doesn't.
        paidDate: r.paidDate && r.paidDate !== r.date ? r.paidDate : null,
        amount: Math.round(r.amount * 100) / 100,
      })),
    );
  } catch (error) {
    logError(OPERATION, error, { step: "write-sheet", rows: rows.length });
    const status = (error as { status?: number }).status ?? (error as { code?: number }).code;
    const hint =
      status === 403
        ? " The service account needs Editor access to the Sheet (Share → add it as Editor)."
        : "";
    const message = error instanceof Error ? error.message : "Failed to write to the Google Sheet.";
    return NextResponse.json({ error: `Couldn't write to the Sheet: ${message}${hint}` }, { status: 502 });
  }

  // The rows are in the Sheet now, whatever happens next. A failed sync must
  // not read as a failed save, or a retry would write them a second time.
  const sync = await syncTransactionsFromSheet(OPERATION);
  return NextResponse.json({
    ok: true,
    written: rows.length,
    firstRow: written.firstRow,
    lastRow: written.lastRow,
    synced: sync.ok,
    syncError: sync.ok ? null : sync.error,
  });
}

/**
 * The row an edit names — what the app showed before the edit. Lenient where
 * history is: old rows can be undated or uncategorised, and must still be
 * findable so they can be fixed.
 */
const snapshot = z.object({
  date: isoDate.nullable(),
  paidDate: isoDate.nullable(),
  type: z.string(),
  asset: z.string(),
  category: z.string(),
  subCategory: z.string(),
  description: z.string(),
  amount: z.number().finite(),
});

const editBody = z.object({
  edits: z
    .array(z.object({ original: snapshot, next: row }))
    .min(1, { error: "Nothing to change." })
    .max(MAX_ROWS),
});

const EDIT_OPERATION = "PATCH /api/transactions";

/**
 * Edit existing transactions in the Sheet, then sync. Each edit finds its row
 * by content (see src/lib/transactions-edit.ts) and only the changed cells are
 * written. If any row can't be found — the Sheet changed since the last sync —
 * nothing is written and the response says to sync first.
 */
export async function PATCH(req: Request) {
  const parsed = await readBody(req, editBody);
  if (!parsed.ok) return parsed.response;
  const edits = parsed.data.edits.map((e) => ({
    original: e.original,
    next: { ...e.next, paidDate: e.next.paidDate ?? null, amount: Math.round(e.next.amount * 100) / 100 },
  }));

  let plan;
  try {
    plan = planEdits(parseTransactionRows(await fetchIncomeExpenseRowsUncached()), edits);
  } catch (error) {
    logError(EDIT_OPERATION, error, { step: "read-sheet" });
    const message = error instanceof Error ? error.message : "Failed to read the Google Sheet.";
    return NextResponse.json({ error: `Couldn't read the Sheet: ${message}` }, { status: 502 });
  }
  if (!plan.ok) {
    return NextResponse.json(
      {
        error: `${plan.missing.length} of these rows ${plan.missing.length === 1 ? "isn't" : "aren't"} in the Sheet as shown here — it has changed since the last sync. Nothing was saved. Press Sync from Sheet, then make the edit again.`,
        missing: plan.missing,
      },
      { status: 409 },
    );
  }

  if (plan.cells.length > 0) {
    try {
      await updateTransactionCells(plan.cells);
    } catch (error) {
      logError(EDIT_OPERATION, error, { step: "write-sheet", cells: plan.cells.length });
      const message = error instanceof Error ? error.message : "Failed to write to the Google Sheet.";
      return NextResponse.json({ error: `Couldn't write to the Sheet: ${message}` }, { status: 502 });
    }
  }

  // Written, whatever the sync does next — same rule as POST.
  const sync = plan.cells.length > 0 ? await syncTransactionsFromSheet(EDIT_OPERATION) : { ok: true as const };
  return NextResponse.json({
    ok: true,
    changedRows: plan.changedRows,
    changedCells: plan.cells.length,
    synced: sync.ok,
    syncError: sync.ok ? null : sync.error,
  });
}
