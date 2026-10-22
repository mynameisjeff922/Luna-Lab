import type { Transaction } from "@/lib/types";
import type { SheetCellEdit, SheetTransaction } from "@/lib/sheets";

/**
 * Editing transactions that already exist. Pure — no Sheets or Supabase
 * calls — so the rules can be read (and tested) on their own; the PATCH route
 * does the reading and writing around it.
 *
 * Nothing in the app records which Sheet row a transaction came from, and
 * the Sheet can change under it anyway (a row typed in, one deleted), so an
 * edit finds its row by content: the row whose values are exactly what the
 * app showed you when you started editing. No such row means the Sheet moved
 * on since the last sync, and the edit is refused rather than written to the
 * wrong place. Two identical rows are interchangeable — editing either gives
 * the same Sheet — so each edit just takes the next unclaimed match.
 */

/** A transaction as the grid shows it, and as an edit names the row to change. Dates are "yyyy-mm-dd". */
export interface TransactionSnapshot {
  date: string | null;
  paidDate: string | null;
  type: string;
  asset: string;
  category: string;
  subCategory: string;
  description: string;
  amount: number;
}

export interface TransactionEdit {
  original: TransactionSnapshot;
  next: SheetTransaction;
}

const iso = (d: Date | null) =>
  d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : null;

export function snapshotOf(t: Transaction): TransactionSnapshot {
  return {
    date: iso(t.date),
    paidDate: iso(t.paidDate),
    type: t.type,
    asset: t.asset,
    category: t.category,
    subCategory: t.subCategory,
    description: t.description,
    amount: Math.abs(t.amount),
  };
}

/**
 * Amounts agree to the centavo. A tolerance rather than rounding both sides:
 * the Sheet holds unrounded values (3402.515) that the database stores as
 * 3402.52, and rounding 3402.515 in floating point can land either way.
 */
const sameAmount = (a: number, b: number) => Math.abs(Math.abs(a) - Math.abs(b)) < 0.006;
const sameText = (a: string, b: string) => a.trim() === b.trim();

export function matchesSnapshot(t: Transaction, s: TransactionSnapshot): boolean {
  return (
    iso(t.date) === s.date &&
    iso(t.paidDate) === s.paidDate &&
    t.type === s.type &&
    sameText(t.asset, s.asset) &&
    sameText(t.category, s.category) &&
    sameText(t.subCategory, s.subCategory) &&
    sameText(t.description, s.description) &&
    sameAmount(t.amount, s.amount)
  );
}

/** The cells an edit changes, and nothing else. */
export function changedCells(row: number, original: TransactionSnapshot, next: SheetTransaction): SheetCellEdit[] {
  const cells: SheetCellEdit[] = [];
  // A paid date equal to the purchase date says nothing a blank doesn't.
  const paidDate = next.paidDate && next.paidDate !== next.date ? next.paidDate : null;
  if (next.date !== original.date) cells.push({ row, field: "date", value: next.date });
  if (paidDate !== original.paidDate) cells.push({ row, field: "paidDate", value: paidDate });
  if (next.type !== original.type) cells.push({ row, field: "type", value: next.type });
  if (!sameText(next.asset, original.asset)) cells.push({ row, field: "asset", value: next.asset });
  if (!sameText(next.category, original.category)) cells.push({ row, field: "category", value: next.category });
  if (!sameText(next.subCategory, original.subCategory)) cells.push({ row, field: "subCategory", value: next.subCategory });
  if (!sameText(next.description, original.description)) cells.push({ row, field: "description", value: next.description });
  if (!sameAmount(next.amount, original.amount)) cells.push({ row, field: "amount", value: next.amount });
  return cells;
}

export type EditPlan =
  | { ok: true; cells: SheetCellEdit[]; changedRows: number }
  | { ok: false; missing: TransactionSnapshot[] };

/**
 * Match every edit to a Sheet row and list the cells to write. All or
 * nothing: if any edit's row can't be found, none are written, so a batch
 * is never left half-applied.
 */
export function planEdits(rows: { sheetRow: number; transaction: Transaction }[], edits: TransactionEdit[]): EditPlan {
  const claimed = new Set<number>();
  const missing: TransactionSnapshot[] = [];
  const cells: SheetCellEdit[] = [];
  let changedRows = 0;
  for (const edit of edits) {
    const match = rows.find((r) => !claimed.has(r.sheetRow) && matchesSnapshot(r.transaction, edit.original));
    if (!match) {
      missing.push(edit.original);
      continue;
    }
    claimed.add(match.sheetRow);
    const rowCells = changedCells(match.sheetRow, edit.original, edit.next);
    if (rowCells.length > 0) changedRows++;
    cells.push(...rowCells);
  }
  return missing.length > 0 ? { ok: false, missing } : { ok: true, cells, changedRows };
}
