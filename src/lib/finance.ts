import type { SheetCell } from "@/lib/sheets";
import type { Transaction, TransactionType } from "@/lib/types";
import { todayInAppZone } from "@/lib/tasks";

const TRANSACTION_TYPES: TransactionType[] = ["Income", "Expense", "Transfer In", "Transfer Out"];

function cellToString(cell: SheetCell | undefined): string {
  if (cell === undefined || cell === null) return "";
  return String(cell).trim();
}

function parseAmount(cell: SheetCell | undefined): number {
  if (typeof cell === "number") return cell;
  const raw = cellToString(cell);
  if (!raw) return 0;
  const negative = raw.startsWith("(") && raw.endsWith(")");
  const cleaned = raw.replace(/[^0-9.-]/g, "");
  const value = parseFloat(cleaned);
  if (Number.isNaN(value)) return 0;
  return negative ? -Math.abs(value) : value;
}

function parseStatus(cell: SheetCell | undefined): boolean {
  if (typeof cell === "boolean") return cell;
  const raw = cellToString(cell).toLowerCase();
  return raw === "true" || raw === "yes" || raw === "1";
}

function parseDate(cell: SheetCell | undefined): Date | null {
  const raw = cellToString(cell);
  if (!raw) return null;

  // M/D/YYYY or MM/DD/YYYY (Sheets' default US locale format)
  const slash = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (slash) {
    const [, m, d, y] = slash;
    const year = y.length === 2 ? 2000 + Number(y) : Number(y);
    const date = new Date(year, Number(m) - 1, Number(d));
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isTransactionType(value: string): value is TransactionType {
  return (TRANSACTION_TYPES as string[]).includes(value);
}

export function parseTransactions(rows: SheetCell[][]): Transaction[] {
  return parseTransactionRows(rows).map((r) => r.transaction);
}

/**
 * The same parse, keeping each transaction's row number in the Sheet — what
 * an edit needs to write back to the right place. `rows` must start at row 2
 * (the range `A2:K`); the API returns empty rows in the middle as `[]`, so an
 * array index is always a row offset.
 */
export function parseTransactionRows(rows: SheetCell[][]): { sheetRow: number; transaction: Transaction }[] {
  return rows.flatMap((row, i) => {
    if (row.length === 0) return [];
    const typeRaw = cellToString(row[3]);
    if (!isTransactionType(typeRaw)) return [];
    return [
      {
        sheetRow: i + 2,
        transaction: {
          index: cellToString(row[0]),
          yearMonth: cellToString(row[1]),
          rawDate: cellToString(row[2]),
          date: parseDate(row[2]),
          // Column K, "Paid Date". Blank means the same day as the purchase.
          paidDate: parseDate(row[10]),
          type: typeRaw,
          asset: cellToString(row[4]),
          category: cellToString(row[5]),
          subCategory: cellToString(row[6]),
          description: cellToString(row[7]),
          amount: parseAmount(row[8]),
          status: parseStatus(row[9]),
        },
      },
    ];
  });
}

/** Signed effect of a transaction on the balance of the asset it names. */
function signedAmount(t: Transaction): number {
  switch (t.type) {
    case "Income":
    case "Transfer In":
      return Math.abs(t.amount);
    case "Expense":
    case "Transfer Out":
      return -Math.abs(t.amount);
  }
}

/**
 * The day a transaction moves its account's balance: when it was paid, or,
 * with no paid date, when it happened.
 *
 * Two dates, two questions. Spending ("what did I buy in September?") buckets
 * on `date`, the purchase; balances ("what was in RCBC at the end of
 * September?") bucket on this. A card purchase paid next month, or converted
 * into three installments, is one month's spending and several months' payments.
 */
export function balanceDate(t: Transaction): Date | null {
  return t.paidDate ?? t.date;
}

/**
 * Whether a transaction has reached its account by the end of the Manila day
 * `today`. Undated rows always count, as they always have; a payment dated
 * later than today (the next installments) doesn't count until that day comes.
 */
function hasSettled(t: Transaction, today: Date): boolean {
  const d = balanceDate(t);
  return d === null || d <= today;
}

/** Settled by the end of `date` — the "as of" figures. Undated rows can't be placed in time, so they're left out. */
function settledBy(t: Transaction, date: Date): boolean {
  const d = balanceDate(t);
  return d !== null && d <= date;
}

export interface AssetBalance {
  asset: string;
  balance: number;
}

function sumByAsset(transactions: Transaction[]): AssetBalance[] {
  const balances = new Map<string, number>();
  for (const t of transactions) {
    if (!t.asset) continue;
    balances.set(t.asset, (balances.get(t.asset) ?? 0) + signedAmount(t));
  }
  return Array.from(balances.entries())
    .map(([asset, balance]) => ({ asset, balance }))
    .sort((a, b) => b.balance - a.balance);
}

/** Asset balances today: everything paid so far, from the full transaction history. */
export function getAssetBalances(transactions: Transaction[], today = todayInAppZone()): AssetBalance[] {
  return sumByAsset(transactions.filter((t) => hasSettled(t, today)));
}

/**
 * Asset balances at the end of `date` — the time-lapse's homes. Undated rows
 * are left out, as getNetWorthAsOf does, since they can't be placed in time.
 */
export function getAssetBalancesAsOf(transactions: Transaction[], date: Date): AssetBalance[] {
  return sumByAsset(transactions.filter((t) => settledBy(t, date)));
}

/** Net worth today: everything paid so far. */
export function getNetWorth(transactions: Transaction[], today = todayInAppZone()): number {
  return transactions.filter((t) => hasSettled(t, today)).reduce((sum, t) => sum + signedAmount(t), 0);
}

/**
 * Money already spent but not yet paid — the installments and card bills
 * whose paid date is still ahead. Today's net worth leaves it out (the money
 * is still in the account), so it is shown beside it instead.
 */
export function getScheduledPayments(transactions: Transaction[], today = todayInAppZone()): number {
  return transactions
    .filter((t) => !hasSettled(t, today))
    .reduce((sum, t) => sum - signedAmount(t), 0);
}

function isSameMonth(date: Date | null, reference: Date): boolean {
  if (!date) return false;
  return date.getFullYear() === reference.getFullYear() && date.getMonth() === reference.getMonth();
}

export function getMonthlyIncome(transactions: Transaction[], reference = new Date()): number {
  return transactions
    .filter((t) => t.type === "Income" && isSameMonth(t.date, reference))
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);
}

export function getMonthlySpending(transactions: Transaction[], reference = new Date()): number {
  return transactions
    .filter((t) => t.type === "Expense" && isSameMonth(t.date, reference))
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);
}

export interface SubCategoryAmount {
  name: string;
  amount: number;
}

export interface CategorySpending {
  category: string;
  amount: number;
  subs: SubCategoryAmount[];
}

/** Category totals (with subcategory breakdown) of one type, largest first. */
export function getCategoryTotals(transactions: Transaction[], type: TransactionType): CategorySpending[] {
  const totals = new Map<string, { amount: number; subs: Map<string, number> }>();
  for (const t of transactions) {
    if (t.type !== type) continue;
    const category = t.category || "Uncategorized";
    const sub = t.subCategory || "General";
    const entry = totals.get(category) ?? { amount: 0, subs: new Map<string, number>() };
    entry.amount += Math.abs(t.amount);
    entry.subs.set(sub, (entry.subs.get(sub) ?? 0) + Math.abs(t.amount));
    totals.set(category, entry);
  }
  return Array.from(totals.entries())
    .map(([category, { amount, subs }]) => ({
      category,
      amount,
      subs: Array.from(subs.entries())
        .map(([name, subAmount]) => ({ name, amount: subAmount }))
        .sort((a, b) => b.amount - a.amount),
    }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * Keep the `max - 1` largest categories and fold the rest into one "Other",
 * whose subs are the folded categories. Expects largest-first input.
 */
export function condenseCategories(data: CategorySpending[], max: number): CategorySpending[] {
  if (data.length <= max) return data;
  const head = data.slice(0, max - 1);
  const tail = data.slice(max - 1);
  return [
    ...head,
    {
      category: "Other",
      amount: tail.reduce((sum, c) => sum + c.amount, 0),
      subs: tail.map((c) => ({ name: c.category, amount: c.amount })),
    },
  ];
}

/** Months (newest first) from the first dated transaction through the reference month. */
export function getAvailableMonths(
  transactions: Transaction[],
  reference = new Date(),
): { value: string; label: string }[] {
  const dated = transactions.filter((t): t is Transaction & { date: Date } => t.date !== null);
  if (dated.length === 0) return [];

  const first = dated.reduce((min, t) => (t.date < min ? t.date : min), dated[0].date);
  const months: { value: string; label: string }[] = [];
  let year = first.getFullYear();
  let month = first.getMonth();
  const endYear = reference.getFullYear();
  const endMonth = reference.getMonth();

  while (year < endYear || (year === endYear && month <= endMonth)) {
    months.push({
      value: `${year}-${String(month + 1).padStart(2, "0")}`,
      label: new Date(year, month, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" }),
    });
    month++;
    if (month === 12) {
      month = 0;
      year++;
    }
  }

  return months.reverse();
}

/**
 * The month one step before (-1) or after (+1) `current` in a month list, or
 * null at either end. Works on the "YYYY-MM" values, which sort as dates, so
 * it doesn't care whether the list is newest- or oldest-first.
 */
export function adjacentMonth(
  months: { value: string }[],
  current: string,
  step: -1 | 1,
): string | null {
  const values = months.map((m) => m.value).sort();
  const i = values.indexOf(current);
  if (i === -1) return null;
  return values[i + step] ?? null;
}

export interface NetWorthPoint {
  label: string;
  netWorth: number;
  goal?: number;
}

export function monthLabel(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

/**
 * Cumulative net worth at each month's end, from the first transaction month
 * to now. Placed by paid date (`balanceDate`), so each point is what the
 * accounts actually held.
 */
export function getNetWorthOverTime(transactions: Transaction[], reference = new Date()): NetWorthPoint[] {
  const dated = transactions
    .map((t) => ({ t, date: balanceDate(t) }))
    .filter((d): d is { t: Transaction; date: Date } => d.date !== null)
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  if (dated.length === 0) return [];

  const first = dated[0].date;
  const points: NetWorthPoint[] = [];
  let running = 0;
  let i = 0;

  let year = first.getFullYear();
  let month = first.getMonth();
  const endYear = reference.getFullYear();
  const endMonth = reference.getMonth();

  while (year < endYear || (year === endYear && month <= endMonth)) {
    const monthEnd = new Date(year, month + 1, 0, 23, 59, 59, 999);
    while (i < dated.length && dated[i].date <= monthEnd) {
      running += signedAmount(dated[i].t);
      i++;
    }
    points.push({ label: monthLabel(year, month), netWorth: running });
    month++;
    if (month === 12) {
      month = 0;
      year++;
    }
  }

  return points;
}

const GOAL_START_YEAR = 2026;
const GOAL_START_MONTH = 5; // June (0-indexed)
const GOAL_STARTING_BUFFER = 10_000;
const GOAL_MONTHLY_INCREASE = 30_000;

/**
 * Net worth goal line: starts at the June 2026 point (that month's actual net
 * worth + ₱10,000), then grows by ₱30,000 every following month. Earlier
 * months are left without a `goal` value so the chart doesn't draw a line
 * before the goal existed.
 */
export function withNetWorthGoal(points: NetWorthPoint[]): NetWorthPoint[] {
  const startLabel = monthLabel(GOAL_START_YEAR, GOAL_START_MONTH);
  const startIndex = points.findIndex((p) => p.label === startLabel);
  if (startIndex === -1) return points;

  let goal = points[startIndex].netWorth + GOAL_STARTING_BUFFER;
  return points.map((point, i) => {
    if (i < startIndex) return point;
    if (i > startIndex) goal += GOAL_MONTHLY_INCREASE;
    return { ...point, goal };
  });
}

/** Net worth as of a given moment (inclusive), by paid date. Undated transactions are excluded. */
export function getNetWorthAsOf(transactions: Transaction[], date: Date): number {
  return transactions
    .filter((t) => settledBy(t, date))
    .reduce((sum, t) => sum + signedAmount(t), 0);
}

/** Percent change between two values; null when the previous value is 0 (undefined change). */
export function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export interface MonthlyFlowPoint {
  label: string;
  income: number;
  expense: number;
}

/** Income and expense totals per month for the last `months` months (inclusive of the current one). */
export function getMonthlyIncomeExpense(
  transactions: Transaction[],
  months = 12,
  reference = new Date(),
): MonthlyFlowPoint[] {
  const points: MonthlyFlowPoint[] = [];
  const index = new Map<string, MonthlyFlowPoint>();

  for (let offset = months - 1; offset >= 0; offset--) {
    const d = new Date(reference.getFullYear(), reference.getMonth() - offset, 1);
    const point = { label: monthLabel(d.getFullYear(), d.getMonth()), income: 0, expense: 0 };
    points.push(point);
    index.set(`${d.getFullYear()}-${d.getMonth()}`, point);
  }

  for (const t of transactions) {
    if (!t.date) continue;
    const point = index.get(`${t.date.getFullYear()}-${t.date.getMonth()}`);
    if (!point) continue;
    if (t.type === "Income") point.income += Math.abs(t.amount);
    else if (t.type === "Expense") point.expense += Math.abs(t.amount);
  }

  return points;
}

/** Income minus expense for a period. */
export function getNetSavings(income: number, expense: number): number {
  return income - expense;
}

/** Net savings as a % of income; null when income is 0 (undefined rate, not 0%). */
export function getSavingsRate(income: number, expense: number): number | null {
  if (income === 0) return null;
  return ((income - expense) / income) * 100;
}

export interface SavingsPoint {
  label: string;
  netSavings: number;
  savingsRate: number | null;
}

/** Derives net savings + savings rate per month from an existing income/expense series. */
export function getSavingsSeries(flow: MonthlyFlowPoint[]): SavingsPoint[] {
  return flow.map((p) => ({
    label: p.label,
    netSavings: getNetSavings(p.income, p.expense),
    savingsRate: getSavingsRate(p.income, p.expense),
  }));
}

/**
 * A reporting window for the cash-flow views: one month, this year to date,
 * last calendar year, or everything. YTD and LY are relative to `now`.
 */
export type FlowPeriod =
  | { kind: "month"; month: string } // "YYYY-MM"
  | { kind: "ytd" }
  | { kind: "ly" }
  | { kind: "all" };

/** Whether a transaction falls inside a period. Undated rows only count toward All time. */
export function isInPeriod(t: Transaction, period: FlowPeriod, now = new Date()): boolean {
  if (period.kind === "all") return true;
  if (!t.date) return false;
  const year = t.date.getFullYear();
  switch (period.kind) {
    case "month": {
      const [y, m] = period.month.split("-").map(Number);
      return year === y && t.date.getMonth() === m - 1;
    }
    case "ytd":
      return year === now.getFullYear() && t.date <= now;
    case "ly":
      return year === now.getFullYear() - 1;
  }
}

/** Income and expense totals over any set of rows. */
export function sumFlows(rows: Transaction[]): { income: number; expense: number } {
  let income = 0;
  let expense = 0;
  for (const t of rows) {
    if (t.type === "Income") income += Math.abs(t.amount);
    else if (t.type === "Expense") expense += Math.abs(t.amount);
  }
  return { income, expense };
}

/**
 * What a period is compared with: the month before; last year up to this
 * same day; the year before last. All time has nothing before it.
 */
export function previousPeriod(period: FlowPeriod, now = new Date()): { matches: (t: Transaction) => boolean; label: string } | null {
  const year = now.getFullYear();
  switch (period.kind) {
    case "month": {
      const [y, m] = period.month.split("-").map(Number);
      const d = new Date(y, m - 2, 1);
      const before: FlowPeriod = { kind: "month", month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` };
      return { matches: (t) => isInPeriod(t, before, now), label: periodLabel(before, now) };
    }
    case "ytd": {
      const cutoff = new Date(year - 1, now.getMonth(), now.getDate(), 23, 59, 59);
      return { matches: (t) => !!t.date && t.date.getFullYear() === year - 1 && t.date <= cutoff, label: `${year - 1} YTD` };
    }
    case "ly":
      return { matches: (t) => t.date?.getFullYear() === year - 2, label: String(year - 2) };
    case "all":
      return null;
  }
}

/**
 * The months a period spans; a single month reads as the 6 months up to it,
 * for some context. `span` sets how far back All time reaches, so a filtered
 * series keeps the same axis as the whole one.
 */
export function getPeriodSeries(
  transactions: Transaction[],
  period: FlowPeriod,
  now = new Date(),
  span = transactions,
): MonthlyFlowPoint[] {
  switch (period.kind) {
    case "month": {
      const [y, m] = period.month.split("-").map(Number);
      return getMonthlyIncomeExpense(transactions, 6, new Date(y, m - 1, 15));
    }
    case "ytd":
      return getMonthlyIncomeExpense(transactions.filter((t) => isInPeriod(t, period, now)), now.getMonth() + 1, now);
    case "ly":
      return getMonthlyIncomeExpense(transactions, 12, new Date(now.getFullYear() - 1, 11, 15));
    case "all":
      return getMonthlyIncomeExpense(transactions, getAvailableMonths(span, now).length || 1, now);
  }
}

/** Income and expense per day of one month ("YYYY-MM"). */
export function getDailyIncomeExpense(transactions: Transaction[], month: string): MonthlyFlowPoint[] {
  const [y, m] = month.split("-").map(Number);
  const short = new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short" });
  const points = Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => ({ label: `${short} ${i + 1}`, income: 0, expense: 0 }));
  for (const t of transactions) {
    if (!t.date || t.date.getFullYear() !== y || t.date.getMonth() !== m - 1) continue;
    const point = points[t.date.getDate() - 1];
    if (t.type === "Income") point.income += Math.abs(t.amount);
    else if (t.type === "Expense") point.expense += Math.abs(t.amount);
  }
  return points;
}

export function periodLabel(period: FlowPeriod, now = new Date()): string {
  switch (period.kind) {
    case "month": {
      const [y, m] = period.month.split("-").map(Number);
      return monthLabel(y, m - 1);
    }
    case "ytd":
      return `${now.getFullYear()} YTD`;
    case "ly":
      return String(now.getFullYear() - 1);
    case "all":
      return "All time";
  }
}
