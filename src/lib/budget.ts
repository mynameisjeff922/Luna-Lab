import type { Transaction } from "@/lib/types";

/**
 * The monthly budgets on the dashboard: fixed amounts for necessities and
 * personal spending, plus the investment transfer into RCBC Joint.
 *
 * Plain functions over rows, with type-only imports, so this runs under plain
 * Node for testing. `today` is always passed in — the Manila day, not the
 * server's clock.
 */

export type BudgetKind = "necessity" | "personal";

/** The first month budgeted, "YYYY-MM". Nothing before it counts. */
export const BUDGET_START = "2026-11";

export const BUDGETS: Record<BudgetKind, number> = {
  necessity: 20_000,
  personal: 30_000,
};

export const INVESTMENT_TARGET = 15_000;
export const INVESTMENT_ASSET = "RCBC Joint";

/** Money put away, not spent. It answers to the investment target instead. */
const INVESTMENT_CATEGORIES = new Set(["Investments", "Savings & Investments"]);
const NECESSITY_CATEGORIES = new Set(["Housing", "Transportation"]);
const NECESSITY_SUBS = new Set([
  "Groceries",
  "Fuel",
  "Maintenance/Repairs",
  "Utilities",
  "Home Supplies",
  "Insurance",
  "Medical Expense",
  "Fees/Charges",
]);
/** Necessities filed under a personal-looking category: the Claude subscription and mobile data. */
const NECESSITY_DESCRIPTIONS = /claude|anthropic|globe|mobile data/i;

/**
 * Which budget an expense answers to, or null when it's in neither. Anything
 * unrecognised is personal, so a new category can't slip out of the budgets.
 * Travel is personal whatever its sub category: groceries on a trip are the trip.
 */
export function budgetKind(t: Transaction): BudgetKind | null {
  if (t.type !== "Expense" || INVESTMENT_CATEGORIES.has(t.category)) return null;
  if (t.category === "Travel") return "personal";
  if (NECESSITY_DESCRIPTIONS.test(t.description)) return "necessity";
  if (NECESSITY_CATEGORIES.has(t.category) || NECESSITY_SUBS.has(t.subCategory)) return "necessity";
  return "personal";
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** Every month from the budgets' start through `month`, oldest first. */
function budgetMonths(month: string): string[] {
  const months: string[] = [];
  const [y, m] = BUDGET_START.split("-").map(Number);
  for (let d = new Date(y, m - 1, 1); monthKey(d) <= month; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    months.push(monthKey(d));
  }
  return months;
}

/**
 * Transfers into RCBC Joint from another account of the user's. A transfer is
 * two rows with nothing linking them, so each is paired with a Transfer Out by
 * same date and amount; a deposit with no such row is someone else's money
 * (another account holder pays into it too) and doesn't count.
 */
function investmentTransfers(transactions: Transaction[]): Transaction[] {
  const outs = transactions.filter((t) => t.type === "Transfer Out" && t.asset !== INVESTMENT_ASSET);
  return transactions.filter((t) => {
    if (t.type !== "Transfer In" || t.asset !== INVESTMENT_ASSET || !t.date) return false;
    const pair = outs.findIndex(
      (o) => o.date?.getTime() === t.date?.getTime() && Math.abs(Math.abs(o.amount) - Math.abs(t.amount)) < 0.005,
    );
    if (pair === -1) return false;
    outs.splice(pair, 1);
    return true;
  });
}

export interface BudgetLine {
  kind: BudgetKind;
  budget: number;
  spent: number;
  /** Negative once the month is over budget. */
  left: number;
  /** Saved (+) or overspent (-) since the budgets began; see getBudgetSummary. */
  running: number;
}

export interface BudgetSummary {
  lines: BudgetLine[];
  /** All budgets' running totals together. */
  running: number;
  investment: {
    target: number;
    /** Moved into RCBC Joint this month. */
    moved: number;
    /** Moved since the budgets began, and what that should have reached by now. */
    total: number;
    totalTarget: number;
  };
}

/**
 * One month's budgets, or null for a month before they start.
 *
 * Spending buckets on the purchase date, like every other spending figure, so
 * a card bill paid this month for a purchase before the budgets began costs
 * nothing here.
 *
 * The running total only counts what has really happened: a finished month
 * adds whatever it saved or overspent, while the month in progress adds only
 * an overspend. Otherwise the 1st of a month would read as a month's budget saved.
 */
export function getBudgetSummary(transactions: Transaction[], month: string, today: Date): BudgetSummary | null {
  if (month < BUDGET_START) return null;
  const months = budgetMonths(month);
  const thisMonth = monthKey(today);

  const spentIn = (kind: BudgetKind, key: string) =>
    transactions
      .filter((t) => t.date !== null && monthKey(t.date) === key && budgetKind(t) === kind)
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);

  const lines = (Object.keys(BUDGETS) as BudgetKind[]).map((kind): BudgetLine => {
    const budget = BUDGETS[kind];
    const running = months.reduce((sum, key) => {
      const left = budget - spentIn(kind, key);
      return sum + (key < thisMonth ? left : Math.min(left, 0));
    }, 0);
    const spent = spentIn(kind, month);
    return { kind, budget, spent, left: budget - spent, running };
  });

  const transfers = investmentTransfers(transactions).filter((t) => t.date !== null && monthKey(t.date) >= BUDGET_START);
  const movedIn = (rows: Transaction[]) => rows.reduce((sum, t) => sum + Math.abs(t.amount), 0);

  return {
    lines,
    running: lines.reduce((sum, line) => sum + line.running, 0),
    investment: {
      target: INVESTMENT_TARGET,
      moved: movedIn(transfers.filter((t) => t.date !== null && monthKey(t.date) === month)),
      total: movedIn(transfers.filter((t) => t.date !== null && monthKey(t.date) <= month)),
      totalTarget: INVESTMENT_TARGET * months.length,
    },
  };
}
