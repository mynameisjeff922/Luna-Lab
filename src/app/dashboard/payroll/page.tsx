import type { Metadata } from "next";
import { PayrollTabs, type PayrollTab } from "@/components/payroll/payroll-tabs";
import { readPayrollEntries } from "@/lib/payroll-server";
import { getTransactions } from "@/lib/transactions";
import { twinHomeBuyerPayments, type Payment } from "@/lib/payroll-chart";
import { readUsdPhpRates } from "@/lib/usd-php-server";
import { logError } from "@/lib/log";

export const metadata: Metadata = {
  title: "Payroll",
  description: "Track submitted invoices, payments received, and receivables",
};

// Reads Supabase on every request, so the page arrives with its data instead
// of fetching it after it loads.
export const dynamic = "force-dynamic";

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const initialTab: PayrollTab = tab === "twin-home-buyer" ? "twin-home-buyer" : "pitc";

  // A failed read still renders the page; the PITC tracker then loads from
  // the API itself and shows the error there if that fails too.
  const [payroll, twinHomeBuyer] = await Promise.all([
    readPayrollEntries(),
    getTransactions().then(
      (rows): Payment[] | null => twinHomeBuyerPayments(rows),
      (error: unknown) => {
        logError("page /dashboard/payroll transactions", error);
        return null;
      },
    ),
  ]);
  if (payroll.error) logError("page /dashboard/payroll", payroll.error);

  // Rates from the first invoice on (or this year, if the read failed), for the PITC tab's peso view.
  const firstInvoice = payroll.data?.[0]?.invoiceDate ?? `${new Date().getFullYear()}-01-01`;
  const rates = await readUsdPhpRates(firstInvoice);

  return (
    <div className="mx-auto max-w-[1440px] px-5 py-4 sm:px-7">
      <header className="mb-3">
        <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">Payroll</h1>
        <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
          Track submitted invoices, payments received, and what&apos;s still owed
        </p>
      </header>
      <PayrollTabs initialTab={initialTab} entries={payroll.data} twinHomeBuyer={twinHomeBuyer} rates={rates} />
    </div>
  );
}
