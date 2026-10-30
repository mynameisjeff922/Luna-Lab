import type { Metadata } from "next";
import { AlertCircle, HandCoins, ShieldCheck, ShoppingBag } from "lucide-react";
import { getTransactions } from "@/lib/transactions";
import type { Transaction } from "@/lib/types";
import {
  getAssetBalances,
  getAvailableMonths,
  getMonthlyIncome,
  getMonthlyIncomeExpense,
  getMonthlySpending,
  getNetWorth,
  getNetWorthAsOf,
  getNetWorthOverTime,
  getScheduledPayments,
  pctChange,
  withNetWorthGoal,
} from "@/lib/finance";
import { getBudgetSummary, monthKey } from "@/lib/budget";
import { readBudgetPlan } from "@/lib/budget-server";
import { formatCurrency, formatFullDate, formatMonthYearShort } from "@/lib/format";
import { logError } from "@/lib/log";
import { todayInAppZone } from "@/lib/tasks";
import { BudgetPanel } from "@/components/dashboard/budget-panel";
import { NetWorthCard } from "@/components/dashboard/net-worth-card";
import { StatCard } from "@/components/dashboard/stat-card";
import { IncomeGoalCard } from "@/components/dashboard/income-goal-card";
import { NetWorthChart } from "@/components/dashboard/net-worth-chart";
import { IncomeExpenseTrend } from "@/components/dashboard/income-expense-trend";
import { DashboardCashFlow } from "@/components/dashboard/dashboard-cash-flow";
import { AssetsList } from "@/components/dashboard/assets-list";
import { MonthPicker } from "@/components/dashboard/month-picker";
import { Card, CardContent } from "@/components/ui/card";
import { PrivacyProvider } from "@/components/dashboard/privacy";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Net worth, income and spending at a glance",
};

export const revalidate = 60;

function SetupNotice({ message }: { message: string }) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 pt-5">
        <AlertCircle size={18} className="mt-0.5 shrink-0 text-[var(--status-warning)]" />
        <div>
          <p className="text-sm font-medium text-[var(--text-primary)]">Couldn&apos;t load transactions</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{message}</p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            Set <code className="rounded bg-[var(--gridline)] px-1 py-0.5">GOOGLE_SHEET_ID</code> and your
            service-account credentials in <code className="rounded bg-[var(--gridline)] px-1 py-0.5">.env.local</code>,
            then share the Sheet with the service account&apos;s email.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  let transactions: Transaction[] = [];
  let loadError: string | null = null;

  try {
    transactions = await getTransactions();
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Failed to load transactions.";
  }

  const now = new Date();
  const currentMonthValue = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const availableMonths = getAvailableMonths(transactions, now);

  // Resolve the ?month=YYYY-MM slicer; fall back to the current month.
  const { month: monthParam } = await searchParams;
  const validParam = monthParam && availableMonths.some((m) => m.value === monthParam) ? monthParam : null;
  const selectedValue = validParam ?? currentMonthValue;
  const isCurrentMonth = selectedValue === currentMonthValue;
  const [selYear, selMonth] = selectedValue.split("-").map(Number);
  const reference = isCurrentMonth ? now : new Date(selYear, selMonth - 1, 15);

  const prevMonth = new Date(selYear, selMonth - 2, 15);
  const endOfSelectedMonth = new Date(selYear, selMonth, 0, 23, 59, 59, 999);
  const endOfPrevMonth = new Date(selYear, selMonth - 1, 0, 23, 59, 59, 999);
  const prevMonthLabel = formatMonthYearShort(prevMonth);

  const netWorth = isCurrentMonth ? getNetWorth(transactions) : getNetWorthAsOf(transactions, endOfSelectedMonth);
  const netWorthPrev = getNetWorthAsOf(transactions, endOfPrevMonth);
  // Installments and card bills not yet paid; only meaningful for "now".
  const scheduledPayments = isCurrentMonth ? getScheduledPayments(transactions) : 0;
  const netWorthChange = pctChange(netWorth, netWorthPrev);

  const monthlyIncome = getMonthlyIncome(transactions, reference);
  const prevIncome = getMonthlyIncome(transactions, prevMonth);
  const incomeChange = pctChange(monthlyIncome, prevIncome);

  const monthlySpending = getMonthlySpending(transactions, reference);
  const prevSpending = getMonthlySpending(transactions, prevMonth);
  const spendingChange = pctChange(monthlySpending, prevSpending);

  // The Sankey filters its own period client-side, so it gets every income and
  // expense row — transfers would only be filtered out again.
  const flowTransactions = transactions.filter((t) => t.type === "Income" || t.type === "Expense");
  const netWorthHistory = withNetWorthGoal(getNetWorthOverTime(transactions, reference));
  // The whole history (at least a year), so the chart's slicer can zoom out
  // past the 12 months it opens on. Net worth history already starts at the
  // first transaction's month, so its length is that span.
  const monthlyFlow = getMonthlyIncomeExpense(transactions, Math.max(12, netWorthHistory.length), reference);
  const assetBalances = getAssetBalances(transactions);

  // The Manila day, not the server's clock: the 1st of a month in Manila is
  // still the last of the month before on Vercel until 08:00.
  const appToday = todayInAppZone();
  const currentBudgetMonth = monthKey(appToday);
  const budgetMonth = validParam ?? currentBudgetMonth;
  // A failed read shows a notice: measuring against the default amounts would
  // quietly report the wrong balances.
  const { data: budgetPlan, error: planReadError } = await readBudgetPlan();
  const planError = planReadError?.message ?? null;
  if (planReadError) logError("readBudgetPlan", planReadError);
  const budget = getBudgetSummary(transactions, budgetMonth, appToday, budgetPlan ?? []);

  const monthOptions =
    availableMonths.length > 0
      ? availableMonths
      : [{ value: currentMonthValue, label: now.toLocaleDateString("en-US", { month: "long", year: "numeric" }) }];

  return (
    <PrivacyProvider>
    <div className="mx-auto max-w-[1440px] px-5 py-4 sm:px-7">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">Dashboard</h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">Welcome back, Charlie Jeff! 👋</p>
        </div>
        <div className="flex items-center gap-3">
          <MonthPicker
            months={monthOptions}
            selected={selectedValue}
            currentMonth={currentMonthValue}
          />
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[linear-gradient(135deg,#3987e5,#4a3aa7)] text-sm font-semibold text-white">
            CJ
          </div>
        </div>
      </header>

      {loadError && (
        <div className="mb-5">
          <SetupNotice message={loadError} />
        </div>
      )}

      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-[1.25fr_1fr_1fr_1fr]">
          <NetWorthCard
            netWorth={netWorth}
            changePct={netWorthChange}
            prevMonthLabel={prevMonthLabel}
            scheduled={scheduledPayments}
          />
          <StatCard
            label="This month's income"
            value={formatCurrency(monthlyIncome)}
            icon={HandCoins}
            tone="good"
            changePct={incomeChange}
            prevMonthLabel={prevMonthLabel}
            upIsGood
          />
          <StatCard
            label="This month's expense"
            value={formatCurrency(monthlySpending)}
            icon={ShoppingBag}
            tone="critical"
            changePct={spendingChange}
            prevMonthLabel={prevMonthLabel}
            upIsGood={false}
          />
          <IncomeGoalCard currentIncome={monthlyIncome} />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <NetWorthChart data={netWorthHistory} />
          <IncomeExpenseTrend data={monthlyFlow} />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="min-w-0 lg:col-span-2">
            <DashboardCashFlow
              key={selectedValue}
              transactions={flowTransactions}
              months={monthOptions}
              initialMonth={selectedValue}
            />
          </div>
          <Card className="h-full min-w-0">
            <AssetsList assets={assetBalances} />
            {planError && (
              <p className="px-5 pb-4 text-sm text-[var(--text-secondary)]">Couldn&apos;t load your budgets: {planError}</p>
            )}
            {!loadError && !planError && (
              <BudgetPanel summary={budget} month={budgetMonth} currentMonth={currentBudgetMonth} plan={budgetPlan ?? []} />
            )}
          </Card>
        </div>
      </div>

      <footer className="mt-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 pb-1 text-center">
        <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <ShieldCheck size={13} />
          All data is calculated from your transactions. Transfers are excluded from income and expense.
        </p>
        <p className="text-xs text-[var(--text-muted)]">
          · Data as of {formatFullDate(now)} · All amounts in PHP
        </p>
      </footer>
    </div>
    </PrivacyProvider>
  );
}
