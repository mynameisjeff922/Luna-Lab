import type { Metadata } from "next";
import { PayrollTracker } from "@/components/payroll/payroll-tracker";
import { readPayrollEntries } from "@/lib/payroll-server";
import { logError } from "@/lib/log";

export const metadata: Metadata = {
  title: "PITC Payroll",
  description: "Track submitted invoices, payments received, and receivables",
};

// Reads Supabase on every request, so the page arrives with its data instead
// of fetching it after it loads.
export const dynamic = "force-dynamic";

export default async function PitcPayrollPage() {
  // A failed read still renders the page; the component then loads from the
  // API itself and shows the error there if that fails too.
  const { data, error } = await readPayrollEntries();
  if (error) logError("page /dashboard/pitc-payroll", error);

  return (
    <div className="mx-auto max-w-[1440px] px-5 py-4 sm:px-7">
      <header className="mb-4">
        <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">
          PITC Payroll
        </h1>
        <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
          Track submitted invoices, payments received, and what&apos;s still owed
        </p>
      </header>
      <PayrollTracker initial={data} />
      <footer className="mt-4 pb-1 text-center text-xs text-[var(--text-muted)]">
        All amounts are in US Dollars (USD) · Estimates use the rolling average of your last 4 payments
      </footer>
    </div>
  );
}
