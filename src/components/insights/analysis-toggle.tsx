"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

export type AnalysisView = "income" | "expense";

/**
 * The page's central mode switch. Colors mirror the pairing already used
 * elsewhere in the app (the Sankey's blue/red category palettes, the
 * Income/Expense trend line colors) so Income and Expense mode feel like
 * variations of one page rather than a third color language.
 */
export function AnalysisToggle({ view }: { view: AnalysisView }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const setView = (next: AnalysisView) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("view", next);
    router.push(`${pathname}?${params.toString()}`);
  };

  return (
    <div
      role="tablist"
      aria-label="Analysis mode"
      className="flex overflow-hidden rounded-2xl border border-[var(--border-hairline)] shadow-[var(--shadow-card)]"
    >
      <button
        role="tab"
        aria-selected={view === "income"}
        onClick={() => setView("income")}
        className={cn(
          "flex flex-1 items-center justify-center gap-2 px-5 py-3.5 text-sm font-semibold transition-colors duration-200",
          view === "income"
            ? "bg-[var(--series-1)] text-white"
            : "bg-[var(--surface-card)] text-[var(--text-secondary)] hover:bg-[var(--gridline)]",
        )}
      >
        <TrendingUp size={16} strokeWidth={2.25} />
        Income Analysis
      </button>
      <button
        role="tab"
        aria-selected={view === "expense"}
        onClick={() => setView("expense")}
        className={cn(
          "flex flex-1 items-center justify-center gap-2 px-5 py-3.5 text-sm font-semibold transition-colors duration-200",
          view === "expense"
            ? "bg-[var(--series-6)] text-white"
            : "bg-[var(--surface-card)] text-[var(--text-secondary)] hover:bg-[var(--gridline)]",
        )}
      >
        <TrendingDown size={16} strokeWidth={2.25} />
        Expense Analysis
      </button>
    </div>
  );
}
