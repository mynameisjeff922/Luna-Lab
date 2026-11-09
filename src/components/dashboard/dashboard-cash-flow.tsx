"use client";

import { useDeferredValue, useMemo } from "react";
import { useBusySignal } from "@/components/layout/pending";
import type { Transaction } from "@/lib/types";
import { getCategoryTotals, isInPeriod, periodLabel } from "@/lib/finance";
import { CashFlowSankey } from "./cash-flow-sankey";
import { PeriodFilter, useFlowPeriod } from "./period-filter";

interface DashboardCashFlowProps {
  /** Income and expense rows only — the period filter is applied here. */
  transactions: Transaction[];
  months: { value: string; label: string }[];
  initialMonth: string;
}

/** The dashboard's Sankey with its own period filter. */
export function DashboardCashFlow({ transactions, months, initialMonth }: DashboardCashFlowProps) {
  const { period: chosen, setPeriod, lastMonth } = useFlowPeriod(initialMonth);
  // The filter shows the new period at once; the diagram redraws from a
  // deferred copy, with a spinner by the filter until it has.
  const period = useDeferredValue(chosen);
  useBusySignal(period !== chosen);

  const { income, expenses } = useMemo(() => {
    const now = new Date();
    const rows = transactions.filter((t) => isInPeriod(t, period, now));
    return { income: getCategoryTotals(rows, "Income"), expenses: getCategoryTotals(rows, "Expense") };
  }, [transactions, period]);

  // Insights only takes a single month, so the links carry one when there is one.
  const monthQuery = period.kind === "month" ? `&month=${period.month}` : "";

  return (
    <CashFlowSankey
      income={income}
      expenses={expenses}
      periodLabel={periodLabel(period)}
      controls={<PeriodFilter value={chosen} onChange={setPeriod} months={months} lastMonth={lastMonth} pending={period !== chosen} />}
      detailsHrefs={{
        income: `/dashboard/insights?view=income${monthQuery}`,
        expense: `/dashboard/insights?view=expense${monthQuery}`,
      }}
    />
  );
}
