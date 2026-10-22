import type { Transaction, TransactionType } from "@/lib/types";
import type { StatementLine } from "@/lib/statement-parser";
import { snapshotOf, type TransactionSnapshot } from "@/lib/transactions-edit";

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
  /**
   * Deleted from the grid but kept for review: shown in the Removed group
   * under it, restorable, and never saved. Optional so drafts saved before
   * it existed still load.
   */
  removed?: boolean;
  /** When editing an existing transaction: its values before the edit, which name its Sheet row. */
  original?: TransactionSnapshot;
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

/**
 * Choices the grid offers, taken from the history so spelling stays
 * consistent. Every list is complete — nothing you've used anywhere is out of
 * reach — but ordered so the likeliest choices for this row come first.
 */
export interface EntryVocabulary {
  assets: string[];
  /** Every category, those used with this type first (most used first), then the rest by overall use. */
  categories: Record<TransactionType, string[]>;
  /** Every category, by overall use. */
  allCategories: string[];
  /** Every sub category, those used under this category first (most used first), then the rest by overall use. */
  subCategories: Record<string, string[]>;
  /** Every sub category, by overall use — for a category that has no history yet. */
  allSubCategories: string[];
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

/** The account card bills are paid from, so a statement's rows start on it. */
export const STATEMENT_ACCOUNT = "RCBC";

/**
 * A statement line as a row: the statement's date, description and amount,
 * plus the usual case filled in — an Expense, paid from RCBC on the
 * statement's paid date. Lines that probably aren't expenses (payments,
 * refunds, installment conversions) are prefilled the same way and flagged
 * through `source.notExpense`, so you review them rather than lose them.
 */
export function rowFromStatement(line: StatementLine, paidDate = ""): EntryRow {
  return blankRow({
    date: line.date,
    paidDate,
    type: "Expense",
    asset: STATEMENT_ACCOUNT,
    description: line.description,
    amount: line.amount.toFixed(2),
    source: line,
  });
}

/** An existing transaction as a row to edit, remembering what it was. */
export function rowFromTransaction(t: Transaction): EntryRow {
  const original = snapshotOf(t);
  return blankRow({
    date: original.date ?? "",
    paidDate: original.paidDate ?? "",
    type: t.type,
    asset: t.asset,
    category: t.category,
    subCategory: t.subCategory,
    description: t.description,
    amount: original.amount.toFixed(2),
    original,
  });
}

/** Whether an edited row differs from what it was. Rows being added always count. */
export function isChanged(row: EntryRow): boolean {
  const o = row.original;
  if (!o) return true;
  const amount = parseAmountText(row.amount);
  return (
    row.date !== (o.date ?? "") ||
    (row.paidDate || null) !== o.paidDate ||
    row.type !== o.type ||
    row.asset.trim() !== o.asset.trim() ||
    row.category.trim() !== o.category.trim() ||
    row.subCategory.trim() !== o.subCategory.trim() ||
    row.description.trim() !== o.description.trim() ||
    !(Math.abs(amount - o.amount) < 0.006)
  );
}

/** "1,234.50" → 1234.5; NaN for anything that isn't a plain amount. */
export function parseAmountText(text: string): number {
  const cleaned = text.replace(/[₱,\s]/g, "");
  if (!/^\d*\.?\d+$/.test(cleaned)) return NaN;
  return Number(cleaned);
}

export type RowField = "date" | "paidDate" | "type" | "asset" | "category" | "subCategory" | "amount";

/**
 * Income and expenses must be categorised — the charts, the Sankey and Money
 * Town all group by it, and an empty one lands in "Uncategorized". Transfers
 * only move money between your own accounts, and have never carried one.
 * Mirrored by POST /api/transactions.
 */
export function needsCategory(type: EntryRow["type"]): boolean {
  return type === "Income" || type === "Expense";
}

/** The fields a row still needs before it can be saved. Empty when it's ready. */
export function rowProblems(row: EntryRow): RowField[] {
  const problems: RowField[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date)) problems.push("date");
  if (row.paidDate && !/^\d{4}-\d{2}-\d{2}$/.test(row.paidDate)) problems.push("paidDate");
  if (!row.type) problems.push("type");
  if (!row.asset.trim()) problems.push("asset");
  if (needsCategory(row.type) && !row.category.trim()) problems.push("category");
  if (needsCategory(row.type) && !row.subCategory.trim()) problems.push("subCategory");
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

/**
 * Spellings that differ only in case ("clothing", "Clothing") as one value,
 * written the way it's written most often — so the lists don't offer both.
 */
function canonicalSpellings(values: string[]): (value: string) => string {
  const spellings = new Map<string, Map<string, number>>();
  for (const v of values) {
    if (!v) continue;
    const key = v.toLowerCase();
    const forKey = spellings.get(key) ?? new Map<string, number>();
    bump(forKey, v);
    spellings.set(key, forKey);
  }
  const canonical = new Map(Array.from(spellings, ([key, counts]) => [key, byUse(counts)[0]]));
  return (value) => (value ? (canonical.get(value.toLowerCase()) ?? value) : value);
}

/** `first`, then everything in `all` that isn't already in it. */
function thenTheRest(first: string[], all: string[]): string[] {
  const seen = new Set(first);
  return [...first, ...all.filter((v) => !seen.has(v))];
}

/** The grid's dropdown choices, from every transaction you've recorded. */
export function buildVocabulary(transactions: Transaction[]): EntryVocabulary {
  const category = canonicalSpellings(transactions.map((t) => t.category));
  const sub = canonicalSpellings(transactions.map((t) => t.subCategory));

  const assets = new Map<string, number>();
  const allCategories = new Map<string, number>();
  const allSubs = new Map<string, number>();
  const byType = Object.fromEntries(TRANSACTION_TYPES.map((t) => [t, new Map<string, number>()])) as Record<
    TransactionType,
    Map<string, number>
  >;
  const byCategory = new Map<string, Map<string, number>>();
  for (const t of transactions) {
    const c = category(t.category);
    const s = sub(t.subCategory);
    bump(assets, t.asset);
    bump(allCategories, c);
    bump(allSubs, s);
    bump(byType[t.type], c);
    if (c) {
      const forCategory = byCategory.get(c) ?? new Map<string, number>();
      bump(forCategory, s);
      byCategory.set(c, forCategory);
    }
  }

  const everyCategory = byUse(allCategories);
  const everySub = byUse(allSubs);
  return {
    assets: byUse(assets),
    categories: Object.fromEntries(
      TRANSACTION_TYPES.map((t) => [t, thenTheRest(byUse(byType[t]), everyCategory)]),
    ) as Record<TransactionType, string[]>,
    allCategories: everyCategory,
    subCategories: Object.fromEntries(
      Array.from(byCategory, ([c, counts]) => [c, thenTheRest(byUse(counts), everySub)]),
    ),
    allSubCategories: everySub,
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
