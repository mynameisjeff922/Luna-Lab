import type { Metadata } from "next";
import { LandPayments } from "@/components/land/land-payments";

export const metadata: Metadata = {
  title: "Land Payment Summary",
  description: "Track your land payments and other related expenses",
};

export default function LandPaymentsPage() {
  return (
    <div className="mx-auto max-w-[1440px] px-5 py-4 sm:px-7">
      <header className="mb-4">
        <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">
          Land Payment Summary
        </h1>
        <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
          Track your land payments and other related expenses
        </p>
      </header>
      <LandPayments />
      <footer className="mt-4 pb-1 text-center text-xs text-[var(--text-muted)]">
        All amounts are in Philippine Peso (PHP) · Progress is calculated from the payments you check off
      </footer>
    </div>
  );
}
