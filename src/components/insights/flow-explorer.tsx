"use client";

import { useMemo } from "react";
import type { Transaction } from "@/lib/types";
import { getCategoryTotals, isInPeriod, periodLabel, type MonthlyFlowPoint } from "@/lib/finance";
import { CashFlowSankey } from "@/components/dashboard/cash-flow-sankey";
import { PeriodFilter, useFlowPeriod } from "@/components/dashboard/period-filter";
import { PeriodTransactionsTable } from "./period-transactions-table";
import { TrendChartCard } from "./trend-chart-card";
import type { Range } from "./range-toggle";

interface FlowExplorerProps {
  /** Income and expense rows only. */
  transactions: Transaction[];
  view: "income" | "expense";
  months: { value: string; label: string }[];
  initialMonth: string;
  /** Monthly series for the trend card beside the Sankey. */
  trendSeries: Record<Range, MonthlyFlowPoint[]>;
}

/**
 * The Insights page body: the Sankey and a line-by-line table under it, both
 * driven by the one period filter so the table always lists what the diagram sums.
 */
export function FlowExplorer({ transactions, view, months, initialMonth, trendSeries }: FlowExplorerProps) {
  const { period, setPeriod, lastMonth } = useFlowPeriod(initialMonth);
  const label = periodLabel(period);

  const inPeriod = useMemo(() => {
    const now = new Date();
    return transactions.filter((t) => isInPeriod(t, period, now));
  }, [transactions, period]);

  const income = useMemo(() => getCategoryTotals(inPeriod, "Income"), [inPeriod]);
  const expenses = useMemo(() => getCategoryTotals(inPeriod, "Expense"), [inPeriod]);
  const tableRows = useMemo(
    () => inPeriod.filter((t) => t.type === (view === "income" ? "Income" : "Expense")),
    [inPeriod, view],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {view === "income" ? (
          <TrendChartCard title="Income Trend" metric="income" color="var(--series-1)" series={trendSeries} />
        ) : (
          <TrendChartCard title="Expense Trend" metric="expense" color="var(--series-6)" series={trendSeries} />
        )}
        <div className="min-w-0 lg:col-span-2">
          <CashFlowSankey
            income={income}
            expenses={expenses}
            periodLabel={label}
            controls={<PeriodFilter value={period} onChange={setPeriod} months={months} lastMonth={lastMonth} />}
          />
        </div>
      </div>
      {/* Keyed on the view so switching Income ↔ Expense starts with clean filters. */}
      <PeriodTransactionsTable key={view} transactions={tableRows} kind={view} periodLabel={label} />
    </div>
  );
}
