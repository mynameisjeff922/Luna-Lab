import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { getTransactions } from "@/lib/transactions";
import type { Transaction } from "@/lib/types";
import { getAssetBalances, getAvailableMonths } from "@/lib/finance";
import { Card, CardContent } from "@/components/ui/card";
import { PrivacyProvider } from "@/components/dashboard/privacy";
import { MoneyIsland } from "@/components/world/money-island";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Money Island",
  description: "Your finances as a little 3D floating town",
};

export default async function WorldPage() {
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
  const months =
    availableMonths.length > 0
      ? availableMonths
      : [{ value: currentMonthValue, label: now.toLocaleDateString("en-US", { month: "long", year: "numeric" }) }];

  return (
    <PrivacyProvider>
      <div className="mx-auto max-w-[1440px] px-5 py-4 sm:px-7">
        {loadError && (
          <Card className="mb-4">
            <CardContent className="flex items-start gap-3 pt-5">
              <AlertCircle size={18} className="mt-0.5 shrink-0 text-[var(--status-warning)]" />
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">Couldn&apos;t load transactions</p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">{loadError}</p>
              </div>
            </CardContent>
          </Card>
        )}
        <MoneyIsland
          transactions={transactions}
          assets={getAssetBalances(transactions)}
          months={months}
          initialMonth={currentMonthValue}
        />
      </div>
    </PrivacyProvider>
  );
}
