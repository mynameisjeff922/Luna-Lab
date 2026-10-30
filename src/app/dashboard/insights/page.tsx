import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { getTransactions } from "@/lib/transactions";
import type { Transaction } from "@/lib/types";
import { getAvailableMonths, type FlowPeriod } from "@/lib/finance";
import { Card, CardContent } from "@/components/ui/card";
import { PrivacyProvider } from "@/components/dashboard/privacy";
import type { AnalysisView } from "@/components/insights/analysis-toggle";
import { FlowExplorer } from "@/components/insights/flow-explorer";

export const metadata: Metadata = {
  title: "Financial Insights",
  description: "Where the money comes from and where it goes",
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
        </div>
      </CardContent>
    </Card>
  );
}

export default async function InsightsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; period?: string; view?: string }>;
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

  const { month: monthParam, period: periodParam, view: viewParam } = await searchParams;
  const view: AnalysisView = viewParam === "expense" ? "expense" : "income";
  const validMonth = monthParam && availableMonths.some((m) => m.value === monthParam) ? monthParam : null;
  const selectedMonth = validMonth ?? currentMonthValue;
  // ?month= is what the Dashboard's links send; ?period= holds the other three.
  const initialPeriod: FlowPeriod =
    periodParam === "ytd" || periodParam === "ly" || periodParam === "all"
      ? { kind: periodParam }
      : { kind: "month", month: selectedMonth };

  // The whole page filters its one period client-side.
  const flowTransactions = transactions.filter((t) => t.type === "Income" || t.type === "Expense");
  const monthOptions =
    availableMonths.length > 0
      ? availableMonths
      : [{ value: currentMonthValue, label: now.toLocaleDateString("en-US", { month: "long", year: "numeric" }) }];

  return (
    <PrivacyProvider>
      <div className="mx-auto max-w-[1440px] px-5 py-4 sm:px-7">
        <FlowExplorer
          transactions={flowTransactions}
          view={view}
          months={monthOptions}
          initialMonth={selectedMonth}
          initialPeriod={initialPeriod}
          notice={loadError ? <SetupNotice message={loadError} /> : undefined}
        />
      </div>
    </PrivacyProvider>
  );
}
