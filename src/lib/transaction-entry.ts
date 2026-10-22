import type { Transaction, TransactionType } from "@/lib/types";
import type { StatementLine } from "@/lib/statement-parser";

/**
 * The Add transactions grid — rows typed in by hand or read off a statement,
 * edited, then saved to the Sheet. Plain data and rules, no React.
 *
 * Every field is held as the text the input shows, so a half-typed amount or
 * a cleared date is just a draft that isn't valid yet, not a value that
 * silently became 0 or today.
 */

export const TRANSACTION_TYPES: TransactionType[] = ["Expense", "Income", "Transfer Out", "Transfer In"];

export interface EntryRow {
  /** Local key for React and for edits; never sent. */
  key: string;
  /** "yyyy-mm-dd" — when the purchase happened. */
  date: string;
  /** "yyyy-mm-dd", or "" for the same day as `date`. */
  paidDate: string;
  type: TransactionType | "";
  asset: string;
  category: string;
  subCategory: string;
  description: string;
  amount: string;
  /** What the statement printed, when the row came from one. */
  source: StatementLine | null;
}

/** What the server needs to tell a new row from one already recorded. */
export interface ExistingTransaction {
  date: string;
  /** "yyyy-mm-dd", or null when paid the same day. */
  paidDate: string | null;
  amount: number;
  description: string;
  asset: string;
}

/** Choices the grid offers, taken from the history so spelling stays consistent. */
export interface EntryVocabulary {
  assets: string[];
  /** Categories used with each type, most used first. */
  categories: Record<TransactionType, string[]>;
  /** Sub categories used under each category, most used first. */
  subCategories: Record<string, string[]>;
}

let counter = 0;
export const newKey = () => `r${Date.now().toString(36)}${(counter++).toString(36)}`;

export function blankRow(defaults: Partial<EntryRow> = {}): EntryRow {
  return {
    key: newKey(),
    date: "",
    paidDate: "",
    type: "",
    asset: "",
    category: "",
    subCategory: "",
    description: "",
    amount: "",
    source: null,
    ...defaults,
  };
}

/** A statement line as a row: only what the statement says — date, description, amount. */
export function rowFromStatement(line: StatementLine): EntryRow {
  return blankRow({
    date: line.date,
    description: line.description,
    amount: line.amount.toFixed(2),
    source: line,
  });
}

/** "1,234.50" → 1234.5; NaN for anything that isn't a plain amount. */
export function parseAmountText(text: string): number {
  const cleaned = text.replace(/[₱,\s]/g, "");
  if (!/^\d*\.?\d+$/.test(cleaned)) return NaN;
  return Number(cleaned);
}

/** "yyyy-mm-dd" plus `months`, the day clamped to the target month (Jan 31 + 1 → Feb 28). */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const first = new Date(y, m - 1 + months, 1);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const date = new Date(first.getFullYear(), first.getMonth(), Math.min(d, lastDay));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/**
 * One purchase as `count` monthly payments. Every part keeps the purchase
 * date — so the whole amount is that month's spending — and gets its own paid
 * date a month apart, so each balance drops only when that payment is made.
 * Amounts are split to the centavo; the last part takes the rounding, so the
 * parts always add back up to the original.
 */
export function splitInstallments(row: EntryRow, count: number, firstPaid: string): EntryRow[] {
  const total = parseAmountText(row.amount);
  if (!(total > 0) || count < 2 || !firstPaid) return [row];
  const cents = Math.round(total * 100);
  const each = Math.floor(cents / count);
  const base = row.description.trim();
  return Array.from({ length: count }, (_, i) => ({
    ...row,
    key: newKey(),
    paidDate: addMonths(firstPaid, i),
    amount: ((i === count - 1 ? cents - each * (count - 1) : each) / 100).toFixed(2),
    description: base ? `${base} (${i + 1}/${count})` : `Installment ${i + 1}/${count}`,
  }));
}

export type RowField = "date" | "paidDate" | "type" | "asset" | "amount";

/** The fields a row still needs before it can be saved. Empty when it's ready. */
export function rowProblems(row: EntryRow): RowField[] {
  const problems: RowField[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date)) problems.push("date");
  if (row.paidDate && !/^\d{4}-\d{2}-\d{2}$/.test(row.paidDate)) problems.push("paidDate");
  if (!row.type) problems.push("type");
  if (!row.asset.trim()) problems.push("asset");
  if (!(parseAmountText(row.amount) > 0)) problems.push("amount");
  return problems;
}

/** A row nothing has been typed into — skipped on save rather than blocking it. */
export function isEmptyRow(row: EntryRow): boolean {
  return (
    !row.date &&
    !row.paidDate &&
    !row.type &&
    !row.asset &&
    !row.category &&
    !row.subCategory &&
    !row.description.trim() &&
    !row.amount.trim()
  );
}

/** The body POST /api/transactions takes for one row. Call only on rows without problems. */
export function toPayload(row: EntryRow) {
  return {
    date: row.date,
    paidDate: row.paidDate || null,
    type: row.type as TransactionType,
    asset: row.asset.trim(),
    category: row.category.trim(),
    subCategory: row.subCategory.trim(),
    description: row.description.trim(),
    amount: Math.round(parseAmountText(row.amount) * 100) / 100,
  };
}

const DUPLICATE_WINDOW_DAYS = 3;
/**
 * A statement's "02/03" line is dated on its statement day, which can sit a
 * few weeks from the paid date you gave that installment when you split it.
 */
const INSTALLMENT_WINDOW_DAYS = 45;

function dayNumber(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round(new Date(y, m - 1, d).getTime() / 86_400_000);
}

/**
 * An existing transaction this row may already be — the same amount within a
 * few days of its purchase date, or, for a statement's installment line, of
 * the paid date of an installment you already split out. Only a hint: two
 * ₱500 fuel stops in one week are real, so nothing is removed automatically.
 */
export function findPossibleDuplicate(row: EntryRow, existing: ExistingTransaction[]): ExistingTransaction | null {
  const amount = parseAmountText(row.amount);
  if (!(amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) return null;
  const day = dayNumber(row.date);
  const cents = Math.round(amount * 100);
  const installment = Boolean(row.source?.installment);
  return (
    existing.find((t) => {
      if (Math.round(t.amount * 100) !== cents) return false;
      if (Math.abs(dayNumber(t.date) - day) <= DUPLICATE_WINDOW_DAYS) return true;
      return installment && t.paidDate !== null && Math.abs(dayNumber(t.paidDate) - day) <= INSTALLMENT_WINDOW_DAYS;
    }) ?? null
  );
}

/** Values in order of how often they're used, most first, ties alphabetical. */
function byUse(counts: Map<string, number>): string[] {
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([value]) => value);
}

function bump(map: Map<string, number>, value: string) {
  if (value) map.set(value, (map.get(value) ?? 0) + 1);
}

/** The grid's dropdown choices, from every transaction you've recorded. */
export function buildVocabulary(transactions: Transaction[]): EntryVocabulary {
  const assets = new Map<string, number>();
  const categories = Object.fromEntries(TRANSACTION_TYPES.map((t) => [t, new Map<string, number>()])) as Record<
    TransactionType,
    Map<string, number>
  >;
  const subs = new Map<string, Map<string, number>>();
  for (const t of transactions) {
    bump(assets, t.asset);
    bump(categories[t.type], t.category);
    if (t.category) {
      const forCategory = subs.get(t.category) ?? new Map<string, number>();
      bump(forCategory, t.subCategory);
      subs.set(t.category, forCategory);
    }
  }
  return {
    assets: byUse(assets),
    categories: Object.fromEntries(TRANSACTION_TYPES.map((t) => [t, byUse(categories[t])])) as Record<
      TransactionType,
      string[]
    >,
    subCategories: Object.fromEntries(Array.from(subs.entries()).map(([c, m]) => [c, byUse(m)])),
  };
}

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Recent transactions, trimmed to what the duplicate check reads. A statement
 * covers a month and installments run a few more, so a year back is plenty
 * and keeps the page's payload small.
 */
export function recentForDuplicateCheck(transactions: Transaction[], today = new Date()): ExistingTransaction[] {
  const since = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate());
  return transactions
    .filter((t): t is Transaction & { date: Date } => t.date !== null && t.date >= since)
    .map((t) => ({
      date: iso(t.date),
      paidDate: t.paidDate ? iso(t.paidDate) : null,
      amount: Math.abs(t.amount),
      description: t.description,
      asset: t.asset,
    }));
}
