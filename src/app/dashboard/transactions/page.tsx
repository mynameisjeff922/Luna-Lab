import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { getIncomeExpenseRows } from "@/lib/sheets";
import { parseTransactions } from "@/lib/finance";
import { Card, CardContent } from "@/components/ui/card";
import { TransactionsTable } from "@/components/dashboard/transactions-table";

export const metadata: Metadata = {
  title: "Transactions",
  description: "All income, expenses, and transfers from your spreadsheet",
};

export const revalidate = 60;

export default async function TransactionsPage() {
  let rows: Awaited<ReturnType<typeof getIncomeExpenseRows>> = [];
  let loadError: string | null = null;

  try {
    rows = await getIncomeExpenseRows();
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Failed to load the Google Sheet.";
  }

  const transactions = parseTransactions(rows);

  return (
    <div className="mx-auto flex h-screen max-w-[1440px] flex-col px-5 py-4 sm:px-7">
      <header className="mb-4 shrink-0">
        <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">Transactions</h1>
        <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
          View all your income, expenses, and transfers — live from your Google Sheet.
        </p>
      </header>

      {loadError ? (
        <Card>
          <CardContent className="flex items-start gap-3 pt-5">
            <AlertCircle size={18} className="mt-0.5 shrink-0 text-[var(--status-warning)]" />
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">Google Sheet not connected yet</p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">{loadError}</p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <TransactionsTable transactions={transactions} />
      )}
    </div>
  );
}
