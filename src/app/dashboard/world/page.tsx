import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { getTransactions } from "@/lib/transactions";
import type { Transaction } from "@/lib/types";
import { getAssetBalances, getAvailableMonths } from "@/lib/finance";
import { DEFAULT_PAID } from "@/lib/land";
import { getLandPaidMap } from "@/lib/land-server";
import { Card, CardContent } from "@/components/ui/card";
import { PrivacyProvider } from "@/components/dashboard/privacy";
import { MoneyTown } from "@/components/world/money-town";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Money Town",
  description: "Your finances as a little 3D neighbourhood",
};

function Notice({ title, message }: { title: string; message: string }) {
  return (
    <Card className="mb-4">
      <CardContent className="flex items-start gap-3 pt-5">
        <AlertCircle size={18} className="mt-0.5 shrink-0 text-[var(--status-warning)]" />
        <div>
          <p className="text-sm font-medium text-[var(--text-primary)]">{title}</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{message}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export default async function WorldPage() {
  let transactions: Transaction[] = [];
  let loadError: string | null = null;
  let landPaid: Record<string, boolean> = DEFAULT_PAID;
  let landError: string | null = null;

  const [txResult, landResult] = await Promise.allSettled([getTransactions(), getLandPaidMap()]);
  if (txResult.status === "fulfilled") transactions = txResult.value;
  else loadError = txResult.reason instanceof Error ? txResult.reason.message : "Failed to load transactions.";
  // The land plot isn't worth failing the page over: show the default
  // schedule, and say so, rather than pretend it's the saved state.
  if (landResult.status === "fulfilled") landPaid = landResult.value;
  else landError = landResult.reason instanceof Error ? landResult.reason.message : "Failed to load land payments.";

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
        {loadError && <Notice title="Couldn't load transactions" message={loadError} />}
        {landError && (
          <Notice title="Couldn't load land payments" message={`${landError} The land plot shows the default schedule.`} />
        )}
        <MoneyTown
          transactions={transactions}
          assets={getAssetBalances(transactions)}
          months={months}
          initialMonth={currentMonthValue}
          landPaid={landPaid}
        />
      </div>
    </PrivacyProvider>
  );
}
