import type { SheetCell } from "@/lib/sheets";
import type { Transaction, TransactionType } from "@/lib/types";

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
  return rows
    .filter((row) => row.length > 0 && cellToString(row[3]))
    .map((row): Transaction | null => {
      const typeRaw = cellToString(row[3]);
      if (!isTransactionType(typeRaw)) return null;

      return {
        index: cellToString(row[0]),
        yearMonth: cellToString(row[1]),
        rawDate: cellToString(row[2]),
        date: parseDate(row[2]),
        type: typeRaw,
        asset: cellToString(row[4]),
        category: cellToString(row[5]),
        subCategory: cellToString(row[6]),
        description: cellToString(row[7]),
        amount: parseAmount(row[8]),
        status: parseStatus(row[9]),
      };
    })
    .filter((t): t is Transaction => t !== null);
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

export interface AssetBalance {
  asset: string;
  balance: number;
}

/** Asset balances, computed dynamically from full transaction history. */
export function getAssetBalances(transactions: Transaction[]): AssetBalance[] {
  const balances = new Map<string, number>();
  for (const t of transactions) {
    if (!t.asset) continue;
    balances.set(t.asset, (balances.get(t.asset) ?? 0) + signedAmount(t));
  }
  return Array.from(balances.entries())
    .map(([asset, balance]) => ({ asset, balance }))
    .sort((a, b) => b.balance - a.balance);
}

export function getNetWorth(transactions: Transaction[]): number {
  return transactions.reduce((sum, t) => sum + signedAmount(t), 0);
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

function categoryTotalsForMonth(
  transactions: Transaction[],
  reference: Date,
  type: TransactionType,
): CategorySpending[] {
  const totals = new Map<string, { amount: number; subs: Map<string, number> }>();
  for (const t of transactions) {
    if (t.type !== type || !isSameMonth(t.date, reference)) continue;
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

export function getSpendingByCategory(
  transactions: Transaction[],
  reference = new Date(),
): CategorySpending[] {
  return categoryTotalsForMonth(transactions, reference, "Expense");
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

export interface NetWorthPoint {
  label: string;
  netWorth: number;
  goal?: number;
}

export function monthLabel(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

/** Cumulative net worth at each month's end, from the first transaction month to now. */
export function getNetWorthOverTime(transactions: Transaction[], reference = new Date()): NetWorthPoint[] {
  const dated = transactions
    .filter((t): t is Transaction & { date: Date } => t.date !== null)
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
      running += signedAmount(dated[i]);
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

/** Net worth as of a given moment (inclusive). Undated transactions are excluded. */
export function getNetWorthAsOf(transactions: Transaction[], date: Date): number {
  return transactions
    .filter((t) => t.date !== null && t.date <= date)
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

/** Income by category for the reference month (mirrors getSpendingByCategory). */
export function getIncomeByCategory(
  transactions: Transaction[],
  reference = new Date(),
): CategorySpending[] {
  return categoryTotalsForMonth(transactions, reference, "Income");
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

export interface CategoryOverTime {
  category: string;
  /** One point per month in the window, oldest first, 0 for months with no activity. */
  points: MonthlyCategoryPoint[];
}

interface MonthlyCategoryPoint {
  label: string;
  amount: number;
}

/**
 * Per-category monthly totals across a trailing window — the base calculation
 * behind stability, growth, and "what's changed" analysis. Generalizes
 * categoryTotalsForMonth (a single month) across time.
 */
export function getCategoryOverTime(
  transactions: Transaction[],
  type: TransactionType,
  months: number,
  reference = new Date(),
): CategoryOverTime[] {
  const monthKeys: { key: string; label: string }[] = [];
  for (let offset = months - 1; offset >= 0; offset--) {
    const d = new Date(reference.getFullYear(), reference.getMonth() - offset, 1);
    monthKeys.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: monthLabel(d.getFullYear(), d.getMonth()) });
  }
  const indexByKey = new Map(monthKeys.map((k, i) => [k.key, i]));

  const byCategory = new Map<string, number[]>();
  for (const t of transactions) {
    if (t.type !== type || !t.date) continue;
    const idx = indexByKey.get(`${t.date.getFullYear()}-${t.date.getMonth()}`);
    if (idx === undefined) continue;
    const category = t.category || "Uncategorized";
    const amounts = byCategory.get(category) ?? new Array(monthKeys.length).fill(0);
    amounts[idx] += Math.abs(t.amount);
    byCategory.set(category, amounts);
  }

  return Array.from(byCategory.entries()).map(([category, amounts]) => ({
    category,
    points: amounts.map((amount, i) => ({ label: monthKeys[i].label, amount })),
  }));
}

export type StabilityLabel = "Stable" | "Moderate" | "Variable" | "Low" | "Not enough history";

export interface CategoryStability {
  category: string;
  label: StabilityLabel;
  /** 0-100 consistency score for the meter; null when there isn't enough history to judge. */
  score: number | null;
}

const STABILITY_MIN_ACTIVE_MONTHS = 3;

/** stddev ÷ mean; null when there's too little data to mean anything. */
function coefficientOfVariation(values: number[]): number | null {
  if (values.filter((v) => v > 0).length < STABILITY_MIN_ACTIVE_MONTHS) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (mean === 0) return null;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance) / mean;
}

/**
 * Classifies each category's month-to-month consistency by coefficient of
 * variation over the trailing window — not an arbitrary per-category guess.
 * Thresholds are deliberately simple and easy to retune later:
 *   CV <= 0.15 -> Stable, <= 0.35 -> Moderate, <= 0.65 -> Variable, else Low.
 * Fewer than 3 active months in the window reports "Not enough history"
 * rather than forcing a label onto too little data.
 */
export function getCategoryStability(
  transactions: Transaction[],
  type: TransactionType,
  months = 6,
  reference = new Date(),
): CategoryStability[] {
  return getCategoryOverTime(transactions, type, months, reference)
    .map(({ category, points }): CategoryStability => {
      const cv = coefficientOfVariation(points.map((p) => p.amount));
      if (cv === null) return { category, label: "Not enough history", score: null };
      const score = Math.round(Math.max(0, Math.min(100, 100 - cv * 100)));
      const label: StabilityLabel = cv <= 0.15 ? "Stable" : cv <= 0.35 ? "Moderate" : cv <= 0.65 ? "Variable" : "Low";
      return { category, label, score };
    })
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
}

/**
 * How many consecutive months (working backward from the most recent) kept
 * moving in `direction`. 0 if the latest month didn't continue the trend.
 * Reused for both "income growing" streaks and "spending increasing" streaks.
 */
export function getConsecutiveTrendMonths(values: number[], direction: "up" | "down" = "up"): number {
  let count = 0;
  for (let i = values.length - 1; i > 0; i--) {
    const matches = direction === "up" ? values[i] > values[i - 1] : values[i] < values[i - 1];
    if (!matches) break;
    count++;
  }
  return count;
}

export interface Insight {
  text: string;
  tone: "positive" | "neutral" | "warning";
}

/** First-to-last % change for each category over the window (e.g. 4 points = 3-month change). */
function categoryChanges(series: CategoryOverTime[]): { category: string; pct: number | null; current: number }[] {
  return series.map(({ category, points }) => {
    const first = points[0]?.amount ?? 0;
    const last = points[points.length - 1]?.amount ?? 0;
    return { category, pct: pctChange(last, first), current: last };
  });
}

/** Dynamic, data-derived observations about where income is coming from and how it's moving. */
export function getIncomeInsights(transactions: Transaction[], reference = new Date()): Insight[] {
  const insights: Insight[] = [];
  const categories = getIncomeByCategory(transactions, reference);
  const total = categories.reduce((sum, c) => sum + c.amount, 0);

  if (categories.length > 0 && total > 0) {
    const share = Math.round((categories[0].amount / total) * 100);
    insights.push({ text: `${categories[0].category} represents ${share}% of total income.`, tone: "neutral" });
  }
  if (categories.length > 1) {
    insights.push({ text: `${categories[1].category} is your second largest income source.`, tone: "neutral" });
  }

  const changes = categoryChanges(getCategoryOverTime(transactions, "Income", 4, reference));
  const fastest = changes.filter((c) => c.pct !== null && c.pct > 0).sort((a, b) => (b.pct as number) - (a.pct as number))[0];
  if (fastest) {
    insights.push({
      text: `${fastest.category} income increased ${Math.round(fastest.pct as number)}% over the last 3 months.`,
      tone: "positive",
    });
  }

  const growingCount = changes.filter((c) => c.pct !== null && c.pct > 0).length;
  if (growingCount > 0) {
    insights.push({
      text: `${growingCount} income source${growingCount === 1 ? "" : "s"} ${growingCount === 1 ? "is" : "are"} growing.`,
      tone: "positive",
    });
  }

  return insights.slice(0, 3);
}

/** Actionable, data-derived suggestions — never generic advice, always tied to this user's own numbers. */
export function getIncomeOpportunities(transactions: Transaction[], reference = new Date()): Insight[] {
  const opportunities: Insight[] = [];
  const categories = getIncomeByCategory(transactions, reference);
  const total = categories.reduce((sum, c) => sum + c.amount, 0);
  const changes = categoryChanges(getCategoryOverTime(transactions, "Income", 4, reference));

  const fastestGrowing = changes.filter((c) => c.pct !== null && c.pct > 0).sort((a, b) => (b.pct as number) - (a.pct as number))[0];
  if (fastestGrowing) {
    opportunities.push({
      text: `Focus on growing ${fastestGrowing.category} — your fastest-growing source, up ${Math.round(fastestGrowing.pct as number)}% over 3 months.`,
      tone: "positive",
    });
  }

  if (categories.length > 0 && total > 0) {
    const share = categories[0].amount / total;
    if (share > 0.6) {
      opportunities.push({
        text: `Diversify your income — ${categories[0].category} makes up ${Math.round(share * 100)}% of the total.`,
        tone: "warning",
      });
    }
  }

  const declining = changes.filter((c) => c.pct !== null && c.pct < 0).sort((a, b) => (a.pct as number) - (b.pct as number))[0];
  if (declining) {
    opportunities.push({
      text: `${declining.category} income is declining — down ${Math.round(Math.abs(declining.pct as number))}% over 3 months.`,
      tone: "warning",
    });
  }

  return opportunities.slice(0, 3);
}

export interface CategoryChange {
  category: string;
  /** % change from the start to the end of the window (a 4-month window = 3-month change). */
  pct: number | null;
  current: number;
}

/** Public, reusable version of the first-to-last category change calc (income insights use it too). */
export function getCategoryChanges(
  transactions: Transaction[],
  type: TransactionType,
  months = 4,
  reference = new Date(),
): CategoryChange[] {
  return categoryChanges(getCategoryOverTime(transactions, type, months, reference));
}

export type ExpenseNature = "essential" | "discretionary";

/**
 * Essential vs. discretionary, by category. A flat, editable map rather than
 * a formula — "essential" is ultimately a judgment call only the user can
 * make, so this is the one place to change if priorities shift. Any category
 * not listed here (including "Unknown") defaults to discretionary — safer to
 * flag an uncategorized expense for review than to silently wave it through
 * as unavoidable.
 */
export const EXPENSE_NATURE: Record<string, ExpenseNature> = {
  Housing: "essential",
  Transportation: "essential",
  Food: "essential",
  Health: "essential",
  Education: "essential",
  "Savings & Investments": "essential",
  Investment: "essential",
  Travel: "discretionary",
  Entertainment: "discretionary",
  Shopping: "discretionary",
  "Gifts & Donations": "discretionary",
  Miscellaneous: "discretionary",
};

export function classifyExpense(category: string): ExpenseNature {
  return EXPENSE_NATURE[category] ?? "discretionary";
}

export interface NatureSplit {
  essential: number;
  discretionary: number;
}

export function getEssentialDiscretionarySplit(categories: CategorySpending[]): NatureSplit {
  return categories.reduce(
    (acc, c) => {
      acc[classifyExpense(c.category)] += c.amount;
      return acc;
    },
    { essential: 0, discretionary: 0 } as NatureSplit,
  );
}

/** Monthly discretionary-only totals across the window — used only for streak detection. */
function getDiscretionarySeries(transactions: Transaction[], months: number, reference: Date): number[] {
  const byCategory = getCategoryOverTime(transactions, "Expense", months, reference);
  const totals = new Array(months).fill(0);
  for (const { category, points } of byCategory) {
    if (classifyExpense(category) !== "discretionary") continue;
    points.forEach((p, i) => {
      totals[i] += p.amount;
    });
  }
  return totals;
}

export interface SavingsOpportunity {
  category: string;
  currentAmount: number;
  averageAmount: number;
  potentialSavings: number;
}

/**
 * Categories currently spending above their OWN trailing average — never a
 * generic "you should spend X" rule. Average is computed over the months
 * preceding the current one (so "current vs average" isn't comparing a month
 * to itself); only categories currently above that average are surfaced.
 */
export function getSavingsOpportunities(transactions: Transaction[], reference = new Date()): SavingsOpportunity[] {
  const series = getCategoryOverTime(transactions, "Expense", 6, reference);
  return series
    .map(({ category, points }): SavingsOpportunity => {
      const priorPoints = points.slice(0, -1);
      const current = points[points.length - 1]?.amount ?? 0;
      const average = priorPoints.length > 0 ? priorPoints.reduce((sum, p) => sum + p.amount, 0) / priorPoints.length : 0;
      return { category, currentAmount: current, averageAmount: average, potentialSavings: current - average };
    })
    .filter((o) => o.potentialSavings > 0 && o.averageAmount > 0)
    .sort((a, b) => b.potentialSavings - a.potentialSavings)
    .slice(0, 4);
}

/** Dynamic, data-derived observations about where spending is concentrated and how it's moving. */
export function getExpenseInsights(transactions: Transaction[], reference = new Date()): Insight[] {
  const insights: Insight[] = [];
  const categories = getSpendingByCategory(transactions, reference);
  const total = categories.reduce((sum, c) => sum + c.amount, 0);

  if (categories.length > 0 && total > 0) {
    const share = Math.round((categories[0].amount / total) * 100);
    insights.push({ text: `${categories[0].category} represents ${share}% of your expenses.`, tone: "neutral" });
  }

  const [topOpportunity] = getSavingsOpportunities(transactions, reference);
  if (topOpportunity) {
    const pctAbove = Math.round((topOpportunity.potentialSavings / topOpportunity.averageAmount) * 100);
    insights.push({ text: `${topOpportunity.category} is ${pctAbove}% above your 6-month average.`, tone: "warning" });
  }

  const streak = getConsecutiveTrendMonths(getDiscretionarySeries(transactions, 6, reference), "up");
  if (streak >= 2) {
    insights.push({ text: `Discretionary spending increased for ${streak} consecutive months.`, tone: "warning" });
  }

  return insights.slice(0, 3);
}
