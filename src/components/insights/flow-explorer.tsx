"use client";

import { memo, useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
import { HandCoins, Percent, PiggyBank, ShoppingBag } from "lucide-react";
import type { Transaction } from "@/lib/types";
import {
  getCategoryTotals,
  getDailyIncomeExpense,
  getNetSavings,
  getPeriodSeries,
  getSavingsRate,
  getSavingsSeries,
  isInPeriod,
  pctChange,
  periodLabel,
  previousPeriod,
  sumFlows,
  type FlowPeriod,
} from "@/lib/finance";
import { formatCurrency } from "@/lib/format";
import { useBusySignal } from "@/components/layout/pending";
import { CashFlowSankey } from "@/components/dashboard/cash-flow-sankey";
import { PeriodFilter, useFlowPeriod } from "@/components/dashboard/period-filter";
import { StatCard } from "@/components/dashboard/stat-card";
import { AnalysisToggle, type AnalysisView } from "./analysis-toggle";
import { EMPTY_FILTERS, PeriodTransactionsTable, matchesFilters } from "./period-transactions-table";
import { TrendChartCard } from "./trend-chart-card";

interface FlowExplorerProps {
  /** Income and expense rows only. */
  transactions: Transaction[];
  view: AnalysisView;
  months: { value: string; label: string }[];
  /** The month "Month" opens on. */
  initialMonth: string;
  /** The period the URL asked for. */
  initialPeriod: FlowPeriod;
  /** Shown under the header when the transactions couldn't load. */
  notice?: ReactNode;
}

/**
 * The whole Insights page, on one period filter: the KPIs, the Sankey, the
 * trend chart and the line-by-line table all read the same rows, so the table
 * always lists what the diagram sums and the cards add up to what's on screen.
 * The table's own filters narrow the table and the trend chart above it, the
 * two views of one side's rows; the cards and diagram keep the whole period.
 */
export function FlowExplorer({ transactions, view: initialView, months, initialMonth, initialPeriod, notice }: FlowExplorerProps) {
  const { period: chosenPeriod, setPeriod, lastMonth } = useFlowPeriod(initialMonth, initialPeriod);
  const [chosenView, setChosenView] = useState(initialView);
  const [now] = useState(() => new Date());

  // The buttons take the new period or view at once; every figure below
  // follows a deferred copy, rendered in the background. Until it catches up
  // the old figures stay up with a spinner by the filter, then the cards that
  // changed fade in one by one (BusyFrame), so a click visibly lands.
  const period = useDeferredValue(chosenPeriod);
  const view = useDeferredValue(chosenView);
  const stale = period !== chosenPeriod || view !== chosenView;
  useBusySignal(stale);
  const label = periodLabel(period);

  // Keep the period and view in the URL, so a refresh lands on the same page.
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("month");
    url.searchParams.delete("period");
    if (chosenPeriod.kind === "month") url.searchParams.set("month", chosenPeriod.month);
    else url.searchParams.set("period", chosenPeriod.kind);
    url.searchParams.set("view", chosenView);
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }, [chosenPeriod, chosenView]);

  // Income and Expense start with clean filters: their categories don't overlap.
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const switchView = (next: AnalysisView) => {
    if (next === chosenView) return;
    setChosenView(next);
    setFilters(EMPTY_FILTERS);
  };

  const inPeriod = useMemo(() => transactions.filter((t) => isInPeriod(t, period, now)), [transactions, period, now]);
  const income = useMemo(() => getCategoryTotals(inPeriod, "Income"), [inPeriod]);
  const expenses = useMemo(() => getCategoryTotals(inPeriod, "Expense"), [inPeriod]);
  const tableRows = useMemo(
    () => inPeriod.filter((t) => t.type === (view === "income" ? "Income" : "Expense")),
    [inPeriod, view],
  );

  const filtered = useMemo(() => tableRows.filter((t) => matchesFilters(t, filters)), [tableRows, filters]);
  const isFiltered = Object.values(filters).some((f) => f !== null);

  const current = useMemo(() => sumFlows(inPeriod), [inPeriod]);
  const previous = useMemo(() => previousPeriod(period, now), [period, now]);
  const before = useMemo(
    () => (previous ? sumFlows(transactions.filter(previous.matches)) : null),
    [transactions, previous],
  );

  // Sparklines follow the period's months; a single month shows the 6 up to it.
  const series = useMemo(() => getPeriodSeries(transactions, period, now), [transactions, period, now]);
  // The chart shows only what's in the period and through the table's filters,
  // so one month is plotted day by day.
  const trend = useMemo(
    () =>
      period.kind === "month"
        ? getDailyIncomeExpense(filtered, period.month)
        : getPeriodSeries(filtered, period, now, transactions),
    [period, filtered, now, transactions],
  );
  const trendTitle = `${view === "income" ? "Income" : "Expense"} trend · ${label}${isFiltered ? " · filtered" : ""}`;

  return (
    <>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">Financial Insights</h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Understand your income and expense patterns to make better financial decisions.
          </p>
        </div>
        <PeriodFilter value={chosenPeriod} onChange={setPeriod} months={months} lastMonth={lastMonth} pending={stale} />
      </header>

      {notice && <div className="mb-5">{notice}</div>}

      {/* The memoised parts skip the urgent re-render a click causes: their
          props only change once the deferred values have caught up. */}
      <Overview current={current} before={before} comparedTo={previous?.label ?? ""} series={series} />

      <div className="mt-4 flex flex-col gap-4">
        <SankeyCard income={income} expenses={expenses} label={label} />
        <AnalysisToggle view={chosenView} onChange={switchView} />
        <Detail
          view={view}
          trendTitle={trendTitle}
          trend={trend}
          tableRows={tableRows}
          label={label}
          filters={filters}
          onFiltersChange={setFilters}
        />
      </div>
    </>
  );
}

type Totals = ReturnType<typeof getCategoryTotals>;
type Flows = ReturnType<typeof sumFlows>;

const SankeyCard = memo(function SankeyCard({ income, expenses, label }: { income: Totals; expenses: Totals; label: string }) {
  return <CashFlowSankey income={income} expenses={expenses} periodLabel={label} />;
});

const Overview = memo(function Overview({
  current,
  before,
  comparedTo,
  series,
}: {
  current: Flows;
  before: Flows | null;
  comparedTo: string;
  series: ReturnType<typeof getPeriodSeries>;
}) {
  const savings = useMemo(() => getSavingsSeries(series), [series]);
  const netSavings = getNetSavings(current.income, current.expense);
  const savingsRate = getSavingsRate(current.income, current.expense);
  const beforeRate = before ? getSavingsRate(before.income, before.expense) : null;
  const rateChange = savingsRate !== null && beforeRate !== null ? savingsRate - beforeRate : null;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Total income"
        value={formatCurrency(current.income)}
        icon={HandCoins}
        tone="good"
        changePct={before ? pctChange(current.income, before.income) : null}
        prevMonthLabel={comparedTo}
        upIsGood
        sparkline={series.map((p) => p.income)}
      />
      <StatCard
        label="Total expenses"
        value={formatCurrency(current.expense)}
        icon={ShoppingBag}
        tone="critical"
        changePct={before ? pctChange(current.expense, before.expense) : null}
        prevMonthLabel={comparedTo}
        upIsGood={false}
        sparkline={series.map((p) => p.expense)}
      />
      <StatCard
        label="Net savings"
        value={formatCurrency(netSavings)}
        icon={PiggyBank}
        tone="accent"
        changePct={before ? pctChange(netSavings, getNetSavings(before.income, before.expense)) : null}
        prevMonthLabel={comparedTo}
        upIsGood
        sparkline={savings.map((p) => p.netSavings)}
      />
      <StatCard
        label="Savings rate"
        value={savingsRate !== null ? `${savingsRate.toFixed(1)}%` : "—"}
        icon={Percent}
        tone="info"
        changePct={rateChange}
        prevMonthLabel={comparedTo}
        upIsGood
        deltaSuffix="pts"
        // Null months (no income) render as 0 on the sparkline only — a visual
        // gap-fill, never used for the displayed rate above.
        sparkline={savings.map((p) => p.savingsRate ?? 0)}
      />
    </div>
  );
});

const Detail = memo(function Detail({
  view,
  trendTitle,
  trend,
  tableRows,
  label,
  filters,
  onFiltersChange,
}: {
  view: AnalysisView;
  trendTitle: string;
  trend: ReturnType<typeof getDailyIncomeExpense>;
  tableRows: Transaction[];
  label: string;
  filters: typeof EMPTY_FILTERS;
  onFiltersChange: (filters: typeof EMPTY_FILTERS) => void;
}) {
  // BusyFrame fades the changed cards in, one by one, when the view switches.
  return (
    <div className="flex flex-col gap-4">
        {view === "income" ? (
          <TrendChartCard title={trendTitle} metric="income" color="var(--series-1)" data={trend} />
        ) : (
          <TrendChartCard title={trendTitle} metric="expense" color="var(--series-6)" data={trend} />
        )}
        <PeriodTransactionsTable
          transactions={tableRows}
          kind={view}
          periodLabel={label}
          filters={filters}
          onFiltersChange={onFiltersChange}
        />
    </div>
  );
});
