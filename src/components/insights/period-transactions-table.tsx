"use client";

import { useMemo, useState } from "react";
import { ArrowDownUp, ArrowDownWideNarrow, ArrowUpWideNarrow, X } from "lucide-react";
import type { Transaction } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrencyPrecise } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MultiSelect, multiMatches, type MultiValue } from "@/components/ui/multi-select";

type FilterKey = "asset" | "category" | "subCategory" | "description";
export type TableFilters = Record<FilterKey, MultiValue>;
type SortKey = "date" | FilterKey | "amount";
type SortDir = "asc" | "desc";

const FILTERS: { key: FilterKey; allLabel: string; noun: string }[] = [
  { key: "asset", allLabel: "All assets", noun: "assets" },
  { key: "category", allLabel: "All categories", noun: "categories" },
  { key: "subCategory", allLabel: "All sub categories", noun: "sub categories" },
  { key: "description", allLabel: "All descriptions", noun: "descriptions" },
];

const COLUMNS: { key: SortKey; label: string; align?: "right" }[] = [
  { key: "date", label: "Date" },
  { key: "asset", label: "Asset" },
  { key: "category", label: "Category" },
  { key: "subCategory", label: "Sub Category" },
  { key: "description", label: "Description" },
  { key: "amount", label: "Amount", align: "right" },
];

/** Every filter at "everything" (`null`). */
export const EMPTY_FILTERS: TableFilters = {
  asset: null,
  category: null,
  subCategory: null,
  description: null,
};

/** Whether a row passes the filters, leaving out `skip` if given. */
export function matchesFilters(t: Transaction, filters: TableFilters, skip?: FilterKey) {
  return FILTERS.every(({ key }) => key === skip || multiMatches(filters[key], t[key]));
}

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
  /** Held by the page, because the trend chart follows them too. */
  filters: TableFilters;
  onFiltersChange: (filters: TableFilters) => void;
}

/** Line-by-line income or expenses for the selected period, with dropdown filters. */
export function PeriodTransactionsTable({ transactions, kind, periodLabel, filters, onFiltersChange }: PeriodTransactionsTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  // Each dropdown offers what the *other* filters leave, so picking a category
  // narrows the sub categories and descriptions to ones that can still match.
  // The current choices always stay listed, so they never vanish from their own list.
  const options = useMemo(() => {
    const result = {} as Record<FilterKey, string[]>;
    for (const { key } of FILTERS) {
      const values = new Set(transactions.filter((t) => matchesFilters(t, filters, key)).map((t) => t[key]).filter(Boolean));
      for (const v of filters[key] ?? []) values.add(v);
      result[key] = Array.from(values).sort((a, b) => a.localeCompare(b));
    }
    return result;
  }, [transactions, filters]);

  const rows = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return transactions
      .filter((t) => matchesFilters(t, filters))
      .sort((a, b) => {
        const av = sortValue(a, sortKey);
        const bv = sortValue(b, sortKey);
        if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
        return String(av).localeCompare(String(bv)) * dir;
      });
  }, [transactions, filters, sortKey, sortDir]);

  const total = rows.reduce((sum, t) => sum + Math.abs(t.amount), 0);
  const filtered = FILTERS.some(({ key }) => filters[key] !== null);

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
          {FILTERS.map(({ key, allLabel, noun }) => (
            <MultiSelect
              key={key}
              className="min-w-0 md:w-[200px]"
              buttonClassName="h-9"
              value={filters[key]}
              onChange={(value) => onFiltersChange({ ...filters, [key]: value })}
              allLabel={allLabel}
              noun={noun}
              options={options[key]}
            />
          ))}
          {filtered && (
            <button
              onClick={() => onFiltersChange(EMPTY_FILTERS)}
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
