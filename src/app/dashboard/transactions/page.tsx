import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { getTransactions } from "@/lib/transactions";
import type { Transaction } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { TransactionsTable, type TableParams } from "@/components/dashboard/transactions-table";
import { SyncTransactionsButton } from "@/components/dashboard/sync-transactions-button";
import { AddTransactions } from "@/components/transactions/add-transactions";
import { buildVocabulary, recentForDuplicateCheck } from "@/lib/transaction-entry";

export const metadata: Metadata = {
  title: "Transactions",
  description: "All income, expenses, and transfers from your spreadsheet",
};

export const revalidate = 60;

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let transactions: Transaction[] = [];
  let loadError: string | null = null;

  try {
    transactions = await getTransactions();
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Failed to load transactions.";
  }

  // Dropdown choices for both adding and editing.
  const vocab = buildVocabulary(transactions);

  return (
    // One screen tall, so only the table scrolls: under lg that screen is what's
    // left below the top bar, and on a screen too short for it (a phone on its
    // side) the page is allowed to run on and scroll.
    <div className="mx-auto flex h-[calc(100dvh-57px)] min-h-[36rem] max-w-[1440px] flex-col px-4 py-3 sm:px-7 lg:h-screen lg:py-4">
      <header className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2 lg:mb-4 lg:items-start lg:gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">Transactions</h1>
          <p className="mt-0.5 hidden text-sm text-[var(--text-secondary)] sm:block">
            View all your income, expenses, and transfers — kept in your Google Sheet, synced here.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <SyncTransactionsButton />
          {!loadError && <AddTransactions vocab={vocab} existing={recentForDuplicateCheck(transactions)} />}
        </div>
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
        <TransactionsTable transactions={transactions} params={tableParams(await searchParams)} vocab={vocab} />
      )}
    </div>
  );
}

/** The table's filters from the URL; the table validates them. */
function tableParams(sp: Record<string, string | string[] | undefined>): TableParams {
  const one = (key: string) => {
    const v = sp[key];
    return Array.isArray(v) ? v[0] : v;
  };
  // The multi-select filters repeat their key, one per chosen value.
  const all = (key: string) => {
    const v = sp[key];
    return v === undefined ? undefined : Array.isArray(v) ? v : [v];
  };
  return {
    q: one("q"),
    type: all("type"),
    category: all("category"),
    asset: all("asset"),
    sort: one("sort"),
    dir: one("dir"),
  };
}
