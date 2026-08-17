import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { getTransactions } from "@/lib/transactions";
import type { Transaction } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { TransactionsTable } from "@/components/dashboard/transactions-table";
import { SyncTransactionsButton } from "@/components/dashboard/sync-transactions-button";

export const metadata: Metadata = {
  title: "Transactions",
  description: "All income, expenses, and transfers from your spreadsheet",
};

export const revalidate = 60;

export default async function TransactionsPage() {
  let transactions: Transaction[] = [];
  let loadError: string | null = null;

  try {
    transactions = await getTransactions();
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Failed to load transactions.";
  }

  return (
    <div className="mx-auto flex h-screen max-w-[1440px] flex-col px-5 py-4 sm:px-7">
      <header className="mb-4 flex shrink-0 flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">Transactions</h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            View all your income, expenses, and transfers — entered in your Google Sheet, synced here.
          </p>
        </div>
        <SyncTransactionsButton />
      </header>

      {loadError ? (
        <Card>
          <CardContent className="flex items-start gap-3 pt-5">
            <AlertCircle size={18} className="mt-0.5 shrink-0 text-[var(--status-warning)]" />
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">Couldn&apos;t load transactions</p>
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
