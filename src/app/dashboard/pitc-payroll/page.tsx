import type { Metadata } from "next";
import { PayrollTracker } from "@/components/payroll/payroll-tracker";

export const metadata: Metadata = {
  title: "PITC Payroll",
  description: "Track submitted invoices, payments received, and receivables",
};

export default function PitcPayrollPage() {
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
      <PayrollTracker />
      <footer className="mt-4 pb-1 text-center text-xs text-[var(--text-muted)]">
        All amounts are in US Dollars (USD) · Estimates use the rolling average of your last 4 payments
      </footer>
    </div>
  );
}
