import { AlertCircle, HandCoins, Percent, PiggyBank, ShoppingBag } from "lucide-react";
import { getIncomeExpenseRows } from "@/lib/sheets";
import {
  getAvailableMonths,
  getCategoryChanges,
  getCategoryStability,
  getConsecutiveTrendMonths,
  getEssentialDiscretionarySplit,
  getExpenseInsights,
  getIncomeByCategory,
  getIncomeInsights,
  getIncomeOpportunities,
  getMonthlyIncome,
  getMonthlyIncomeExpense,
  getMonthlySpending,
  getNetSavings,
  getSavingsOpportunities,
  getSavingsRate,
  getSavingsSeries,
  getSpendingByCategory,
  parseTransactions,
  pctChange,
} from "@/lib/finance";
import { formatCurrency, formatMonthYearShort } from "@/lib/format";
import { StatCard } from "@/components/dashboard/stat-card";
import { MonthPicker } from "@/components/dashboard/month-picker";
import { Card, CardContent } from "@/components/ui/card";
import { PrivacyProvider } from "@/components/dashboard/privacy";
import { AnalysisToggle, type AnalysisView } from "@/components/insights/analysis-toggle";
import { FadeSection } from "@/components/insights/fade-section";
import { IncomeAnalysis } from "@/components/insights/income-analysis";
import { ExpenseAnalysis } from "@/components/insights/expense-analysis";

export const revalidate = 60;

function SetupNotice({ message }: { message: string }) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 pt-5">
        <AlertCircle size={18} className="mt-0.5 shrink-0 text-[var(--status-warning)]" />
        <div>
          <p className="text-sm font-medium text-[var(--text-primary)]">Google Sheet not connected yet</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{message}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export default async function InsightsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; view?: string }>;
}) {
  let rows: Awaited<ReturnType<typeof getIncomeExpenseRows>> = [];
  let loadError: string | null = null;

  try {
    rows = await getIncomeExpenseRows();
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Failed to load the Google Sheet.";
  }

  const transactions = parseTransactions(rows);

  const now = new Date();
  const currentMonthValue = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const availableMonths = getAvailableMonths(transactions, now);

  // Same ?month= slicer as the Dashboard — this page never introduces a second
  // date-filter system, it just reads the one that already exists.
  const { month: monthParam, view: viewParam } = await searchParams;
  const view: AnalysisView = viewParam === "expense" ? "expense" : "income";
  const validParam = monthParam && availableMonths.some((m) => m.value === monthParam) ? monthParam : null;
  const selectedValue = validParam ?? currentMonthValue;
  const [selYear, selMonth] = selectedValue.split("-").map(Number);
  const reference = selectedValue === currentMonthValue ? now : new Date(selYear, selMonth - 1, 15);
  const prevMonth = new Date(selYear, selMonth - 2, 15);
  const prevMonthLabel = formatMonthYearShort(prevMonth);

  // --- KPI 1 & 2: income / expense, same calculations the Dashboard already uses.
  const monthlyIncome = getMonthlyIncome(transactions, reference);
  const prevIncome = getMonthlyIncome(transactions, prevMonth);
  const incomeChange = pctChange(monthlyIncome, prevIncome);

  const monthlySpending = getMonthlySpending(transactions, reference);
  const prevSpending = getMonthlySpending(transactions, prevMonth);
  const spendingChange = pctChange(monthlySpending, prevSpending);

  // --- KPI 3 & 4: net savings / savings rate — new derivations, trivial given the above.
  const netSavings = getNetSavings(monthlyIncome, monthlySpending);
  const prevNetSavings = getNetSavings(prevIncome, prevSpending);
  const netSavingsChange = pctChange(netSavings, prevNetSavings);

  const savingsRate = getSavingsRate(monthlyIncome, monthlySpending);
  const prevSavingsRate = getSavingsRate(prevIncome, prevSpending);
  const savingsRateChange = savingsRate !== null && prevSavingsRate !== null ? savingsRate - prevSavingsRate : null;

  // --- Sparklines: last 6 months, oldest first, ending at the selected period.
  const flow6 = getMonthlyIncomeExpense(transactions, 6, reference);
  const savings6 = getSavingsSeries(flow6);
  const incomeSparkline = flow6.map((p) => p.income);
  const expenseSparkline = flow6.map((p) => p.expense);
  const netSavingsSparkline = savings6.map((p) => p.netSavings);
  // Null months (no income) render as 0 on the sparkline only — a visual gap-fill,
  // never used for the actual displayed rate above.
  const savingsRateSparkline = savings6.map((p) => p.savingsRate ?? 0);

  // --- Income Analysis: trend series for each selectable range, plus source breakdown.
  const flow12 = getMonthlyIncomeExpense(transactions, 12, reference);
  const monthsThroughReference = getAvailableMonths(transactions, reference).length || 1;
  const flowAll = getMonthlyIncomeExpense(transactions, monthsThroughReference, reference);
  const trendSeries = { "6M": flow6, "12M": flow12, All: flowAll };
  const incomeCategories = getIncomeByCategory(transactions, reference);
  const incomeStability = getCategoryStability(transactions, "Income", 6, reference);
  const incomeGrowth = {
    changePct: incomeChange,
    prevMonthLabel,
    consecutiveMonths: getConsecutiveTrendMonths(flow6.map((p) => p.income), "up"),
    data: flow6.map((p) => ({ label: p.label, value: p.income })),
  };
  const incomeInsights = getIncomeInsights(transactions, reference);
  const incomeOpportunities = getIncomeOpportunities(transactions, reference);

  // --- Expense Analysis: mirrors Income Analysis, plus the essential/discretionary split.
  const spendingCategories = getSpendingByCategory(transactions, reference);
  const expenseChanges = getCategoryChanges(transactions, "Expense", 4, reference);
  const expenseSplit = getEssentialDiscretionarySplit(spendingCategories);
  const expenseInsights = getExpenseInsights(transactions, reference);
  const savingsOpportunities = getSavingsOpportunities(transactions, reference);

  return (
    <PrivacyProvider>
      <div className="mx-auto max-w-[1440px] px-5 py-4 sm:px-7">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">Financial Insights</h1>
            <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
              Understand your income and expense patterns to make better financial decisions.
            </p>
          </div>
          <MonthPicker
            months={
              availableMonths.length > 0
                ? availableMonths
                : [{ value: currentMonthValue, label: now.toLocaleDateString("en-US", { month: "long", year: "numeric" }) }]
            }
            selected={selectedValue}
            currentMonth={currentMonthValue}
          />
        </header>

        {loadError && (
          <div className="mb-5">
            <SetupNotice message={loadError} />
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total income"
            value={formatCurrency(monthlyIncome)}
            icon={HandCoins}
            tone="good"
            changePct={incomeChange}
            prevMonthLabel={prevMonthLabel}
            upIsGood
            sparkline={incomeSparkline}
          />
          <StatCard
            label="Total expenses"
            value={formatCurrency(monthlySpending)}
            icon={ShoppingBag}
            tone="critical"
            changePct={spendingChange}
            prevMonthLabel={prevMonthLabel}
            upIsGood={false}
            sparkline={expenseSparkline}
          />
          <StatCard
            label="Net savings"
            value={formatCurrency(netSavings)}
            icon={PiggyBank}
            tone="accent"
            changePct={netSavingsChange}
            prevMonthLabel={prevMonthLabel}
            upIsGood
            sparkline={netSavingsSparkline}
          />
          <StatCard
            label="Savings rate"
            value={savingsRate !== null ? `${savingsRate.toFixed(1)}%` : "—"}
            icon={Percent}
            tone="info"
            changePct={savingsRateChange}
            prevMonthLabel={prevMonthLabel}
            upIsGood
            deltaSuffix="pts"
            sparkline={savingsRateSparkline}
          />
        </div>

        <div className="mt-4 flex flex-col gap-4">
          <AnalysisToggle view={view} />
          <FadeSection viewKey={view}>
            {view === "income" ? (
              <IncomeAnalysis
                series={trendSeries}
                incomeCategories={incomeCategories}
                stability={incomeStability}
                growth={incomeGrowth}
                insights={incomeInsights}
                opportunities={incomeOpportunities}
              />
            ) : (
              <ExpenseAnalysis
                series={trendSeries}
                spendingCategories={spendingCategories}
                changes={expenseChanges}
                split={expenseSplit}
                insights={expenseInsights}
                opportunities={savingsOpportunities}
              />
            )}
          </FadeSection>
        </div>
      </div>
    </PrivacyProvider>
  );
}
