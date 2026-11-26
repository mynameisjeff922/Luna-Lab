"use client";

import { useState } from "react";
import type { PayrollEntry } from "@/lib/payroll";
import type { Payment } from "@/lib/payroll-chart";
import { PESO_MARGIN, type Currency, type UsdPhpRates } from "@/lib/usd-php";
import { cn } from "@/lib/utils";
import { PayrollTracker } from "./payroll-tracker";
import { TwinHomeBuyer } from "./twin-home-buyer";

export type PayrollTab = "pitc" | "twin-home-buyer";

const TABS: { value: PayrollTab; label: string }[] = [
  { value: "pitc", label: "PITC" },
  { value: "twin-home-buyer", label: "Twin Home Buyer" },
];

/**
 * One tab per employer. The switch is client state, kept in the URL with
 * replaceState (`?tab=twin-home-buyer`) so a refresh lands on the same tab
 * without a server round trip — both tabs' data is already here.
 */
export function PayrollTabs({
  initialTab,
  entries,
  twinHomeBuyer,
  rates,
}: {
  initialTab: PayrollTab;
  entries: PayrollEntry[] | null;
  twinHomeBuyer: Payment[] | null;
  rates: UsdPhpRates | null;
}) {
  const [tab, setTab] = useState<PayrollTab>(initialTab);
  const [currency, setCurrency] = useState<Currency>("usd");

  const choose = (next: PayrollTab) => {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === "pitc") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(window.history.state, "", url);
  };

  return (
    <>
      <div className="mb-4 flex items-end justify-between gap-3 border-b border-[var(--border-hairline)]">
      <div role="tablist" aria-label="Employer" className="flex gap-1">
        {TABS.map((t) => (
          <button
            key={t.value}
            role="tab"
            type="button"
            aria-selected={tab === t.value}
            onClick={() => choose(t.value)}
            // Inline: globals.css's unlayered `* { border-color }` outranks Tailwind's border colours.
            style={{ borderBottomColor: tab === t.value ? "var(--series-1)" : "transparent" }}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-semibold transition-colors",
              tab === t.value
                ? "text-[var(--text-primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
        {/* The PITC tab's currency, here so it sits level with the tabs instead of above the cards. */}
        {tab === "pitc" && (
          <div role="group" aria-label="Currency" className="mb-1.5 flex rounded-lg bg-white/80 p-0.5 ring-1 ring-[var(--border-hairline)]">
            {(["usd", "php"] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={currency === c}
                disabled={c === "php" && rates === null}
                title={
                  c === "php"
                    ? rates === null
                      ? "Exchange rates couldn't be loaded"
                      : `Each payment at that day's rate less ₱${PESO_MARGIN} · still owed at today's ₱${(rates.latest.rate - PESO_MARGIN).toFixed(2)}`
                    : undefined
                }
                onClick={() => setCurrency(c)}
                className={cn(
                  "rounded-md px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50",
                  currency === c
                    ? "bg-[var(--series-1)] text-white shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                )}
              >
                {c === "usd" ? "$ USD" : "₱ PHP"}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === "pitc" ? <PayrollTracker initial={entries} rates={rates} currency={currency} /> : <TwinHomeBuyer payments={twinHomeBuyer} />}

      <footer className="mt-4 pb-1 text-center text-xs text-[var(--text-muted)]">
        {tab === "pitc"
          ? "Invoices are billed in US Dollars; the peso view uses the ECB rate on each pay day less ₱2 · Estimates use the rolling average of your last 4 payments"
          : "Amounts in Philippine Pesos (PHP), as received · read from your transactions"}
      </footer>
    </>
  );
}
