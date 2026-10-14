"use client";

import { useMemo, useState } from "react";
import { ArrowDownUp, ArrowDownWideNarrow, ArrowUpWideNarrow, X } from "lucide-react";
import type { Transaction } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrencyPrecise } from "@/lib/format";
import { cn } from "@/lib/utils";

type FilterKey = "asset" | "category" | "subCategory" | "description";
type SortKey = "date" | FilterKey | "amount";
type SortDir = "asc" | "desc";

const ALL = "__all__";

const FILTERS: { key: FilterKey; allLabel: string }[] = [
  { key: "asset", allLabel: "All assets" },
  { key: "category", allLabel: "All categories" },
  { key: "subCategory", allLabel: "All sub categories" },
  { key: "description", allLabel: "All descriptions" },
];

const COLUMNS: { key: SortKey; label: string; align?: "right" }[] = [
  { key: "date", label: "Date" },
  { key: "asset", label: "Asset" },
  { key: "category", label: "Category" },
  { key: "subCategory", label: "Sub Category" },
  { key: "description", label: "Description" },
  { key: "amount", label: "Amount", align: "right" },
];

const EMPTY_FILTERS: Record<FilterKey, string> = {
  asset: ALL,
  category: ALL,
  subCategory: ALL,
  description: ALL,
};

function formatDate(date: Date | null, raw: string): string {
  if (!date) return raw || "—";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function sortValue(t: Transaction, key: SortKey): number | string {
  if (key === "date") return t.date ? t.date.getTime() : -Infinity;
  if (key === "amount") return Math.abs(t.amount);
  return t[key].toLowerCase();
}

interface PeriodTransactionsTableProps {
  /** Rows already narrowed to the period and to the view's type. */
  transactions: Transaction[];
  kind: "income" | "expense";
  periodLabel: string;
}

/** Line-by-line income or expenses for the selected period, with dropdown filters. */
export function PeriodTransactionsTable({ transactions, kind, periodLabel }: PeriodTransactionsTableProps) {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const matches = (t: Transaction, skip?: FilterKey) =>
    FILTERS.every(({ key }) => key === skip || filters[key] === ALL || t[key] === filters[key]);

  // Each dropdown offers what the *other* filters leave, so picking a category
  // narrows the sub categories and descriptions to ones that can still match.
  // The current choice always stays listed, so it never vanishes from its own select.
  const options = useMemo(() => {
    const result = {} as Record<FilterKey, string[]>;
    for (const { key } of FILTERS) {
      const values = new Set(transactions.filter((t) => matches(t, key)).map((t) => t[key]).filter(Boolean));
      if (filters[key] !== ALL) values.add(filters[key]);
      result[key] = Array.from(values).sort((a, b) => a.localeCompare(b));
    }
    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, filters]);

  const rows = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return transactions
      .filter((t) => matches(t))
      .sort((a, b) => {
        const av = sortValue(a, sortKey);
        const bv = sortValue(b, sortKey);
        if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
        return String(av).localeCompare(String(bv)) * dir;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, filters, sortKey, sortDir]);

  const total = rows.reduce((sum, t) => sum + Math.abs(t.amount), 0);
  const filtered = FILTERS.some(({ key }) => filters[key] !== ALL);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "date" || key === "amount" ? "desc" : "asc");
    }
  };

  const noun = kind === "income" ? "Income" : "Expenses";

  return (
    <Card>
      <CardHeader className="flex-wrap">
        <CardTitle>
          {noun} · {periodLabel}
        </CardTitle>
        <p className="text-xs text-[var(--text-secondary)]">
          {rows.length} transaction{rows.length === 1 ? "" : "s"} ·{" "}
          <span
            className={cn(
              "amount font-semibold tabular-nums",
              kind === "income" ? "text-emerald-700/80" : "text-red-700/80",
            )}
          >
            {formatCurrencyPrecise(total)}
          </span>
        </p>
      </CardHeader>
      <CardContent>
        <div className="mb-3 grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center">
          {FILTERS.map(({ key, allLabel }) => (
            <select
              key={key}
              value={filters[key]}
              onChange={(e) => setFilters((f) => ({ ...f, [key]: e.target.value }))}
              aria-label={allLabel.replace("All ", "Filter by ")}
              className={cn(
                "h-9 min-w-0 rounded-xl border bg-[var(--surface-card)] px-3 text-sm outline-none transition-colors hover:border-[var(--border-hairline-strong)] focus:border-[var(--series-1)] md:max-w-[220px]",
                filters[key] === ALL
                  ? "border-[var(--border-hairline)] text-[var(--text-secondary)]"
                  : "border-[var(--series-1)] text-[var(--text-primary)]",
              )}
            >
              <option value={ALL}>{allLabel}</option>
              {options[key].map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          ))}
          {filtered && (
            <button
              onClick={() => setFilters(EMPTY_FILTERS)}
              className="col-span-2 flex h-9 items-center justify-center gap-1 rounded-xl px-3 text-xs font-semibold text-[var(--series-1)] transition-colors hover:bg-[var(--gridline)]"
            >
              <X size={13} /> Clear filters
            </button>
          )}
        </div>

        <div className="max-h-[520px] overflow-auto rounded-xl border border-[var(--border-hairline)]">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10">
              <tr className="bg-[var(--surface-card)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)] shadow-[0_1px_0_var(--border-hairline)]">
                {COLUMNS.map((col) => {
                  const activeSort = sortKey === col.key;
                  const SortIcon = !activeSort ? ArrowDownUp : sortDir === "asc" ? ArrowUpWideNarrow : ArrowDownWideNarrow;
                  return (
                    <th
                      key={col.key}
                      onClick={() => toggleSort(col.key)}
                      className={cn(
                        "cursor-pointer select-none whitespace-nowrap px-4 py-3 font-medium transition-colors hover:text-[var(--text-secondary)]",
                        col.align === "right" && "text-right",
                      )}
                    >
                      <span className={cn("inline-flex items-center gap-1", col.align === "right" && "flex-row-reverse")}>
                        {col.label}
                        <SortIcon
                          size={12}
                          className={activeSort ? "text-[var(--series-1)]" : "text-[var(--border-hairline-strong)]"}
                        />
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((t, i) => (
                <tr
                  key={`${t.index}-${i}`}
                  className="border-t border-[var(--border-hairline)] transition-colors hover:bg-[var(--surface-page)]"
                >
                  <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-[var(--text-secondary)]">
                    {formatDate(t.date, t.rawDate)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-[var(--text-secondary)]">{t.asset || "—"}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-[var(--text-secondary)]">{t.category || "—"}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-[var(--text-muted)]">{t.subCategory || "—"}</td>
                  <td className="max-w-[280px] truncate px-4 py-2.5 text-[var(--text-secondary)]" title={t.description}>
                    {t.description || "—"}
                  </td>
                  <td
                    className={cn(
                      "amount whitespace-nowrap px-4 py-2.5 text-right font-medium tabular-nums",
                      kind === "income" ? "text-emerald-700/70" : "text-red-700/70",
                    )}
                  >
                    {formatCurrencyPrecise(Math.abs(t.amount))}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={COLUMNS.length} className="px-3 py-12 text-center text-sm text-[var(--text-muted)]">
                    {filtered ? "No transactions match your filters." : "Nothing recorded for this period."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
