"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownUp,
  ArrowDownWideNarrow,
  ArrowLeftRight,
  ArrowUpWideNarrow,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Circle,
  Pencil,
  Search,
} from "lucide-react";
import type { Transaction, TransactionType } from "@/lib/types";
import { formatCurrencyPrecise } from "@/lib/format";
import { balanceDate } from "@/lib/finance";
import { cn } from "@/lib/utils";
import { MultiSelect, multiMatches, type MultiValue } from "@/components/ui/multi-select";
import { rowFromTransaction, type EntryVocabulary } from "@/lib/transaction-entry";
import { EditTransactions } from "@/components/transactions/edit-transactions";

type SortKey =
  | "index"
  | "yearMonth"
  | "date"
  | "paidDate"
  | "type"
  | "asset"
  | "category"
  | "subCategory"
  | "description"
  | "amount"
  | "status";

type SortDir = "asc" | "desc";

const COLUMNS: { key: SortKey; label: string; align?: "right" | "center"; className?: string }[] = [
  { key: "index", label: "#" },
  { key: "date", label: "Date" },
  { key: "paidDate", label: "Paid" },
  { key: "type", label: "Transaction" },
  { key: "asset", label: "Assets" },
  { key: "category", label: "Category" },
  { key: "subCategory", label: "Sub Category" },
  { key: "description", label: "Description" },
  { key: "amount", label: "Amount", align: "right" },
  { key: "status", label: "Status", align: "center" },
];

const TYPE_PILL: Record<TransactionType, string> = {
  Income: "bg-emerald-50 text-emerald-700",
  Expense: "bg-red-50 text-red-600",
  "Transfer In": "bg-blue-50 text-blue-700",
  "Transfer Out": "bg-amber-50 text-amber-700",
};

const TYPE_ICON: Record<TransactionType, typeof ArrowUpCircle> = {
  Income: ArrowDownCircle,
  Expense: ArrowUpCircle,
  "Transfer In": ArrowLeftRight,
  "Transfer Out": ArrowLeftRight,
};

/** Amount text color per type — softened tones of the transaction pill colors. */
const TYPE_AMOUNT_TEXT: Record<TransactionType, string> = {
  Income: "text-emerald-700/70",
  Expense: "text-red-700/70",
  "Transfer In": "text-blue-700/70",
  "Transfer Out": "text-amber-700/70",
};

function formatDate(date: Date | null, raw: string): string {
  if (!date) return raw || "—";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** Value used to order a given column; strings compared case-insensitively downstream. */
function sortValue(t: Transaction, key: SortKey): number | string {
  switch (key) {
    case "index":
      return Number(t.index) || 0;
    case "date":
      return t.date ? t.date.getTime() : -Infinity;
    case "paidDate": {
      // Unpaid-later rows sort by the day they hit the account, same as balances do.
      const d = balanceDate(t);
      return d ? d.getTime() : -Infinity;
    }
    case "amount":
      return Math.abs(t.amount);
    case "status":
      return t.status ? 1 : 0;
    default:
      return (t[key] as string).toLowerCase();
  }
}

const TYPES: TransactionType[] = ["Income", "Expense", "Transfer In", "Transfer Out"];
const SORT_KEYS = new Set<string>(["yearMonth", ...COLUMNS.map((c) => c.key)]);
const DEFAULT_SORT: SortKey = "date";
const DEFAULT_DIR: SortDir = "desc";

/**
 * The table's query params, raw from the URL — validated here, not trusted.
 * The multi-select filters repeat their key (`?category=Food&category=Travel`);
 * a key present with an empty value means "none selected".
 */
export interface TableParams {
  q?: string;
  type?: string[];
  category?: string[];
  asset?: string[];
  sort?: string;
  dir?: string;
}

/**
 * A multi-select filter from the URL. Absent → everything; present but empty
 * → nothing; otherwise the listed values that still exist. If none of them
 * do (a renamed category), it falls back to everything rather than showing an
 * empty table with no visible reason.
 */
function filterFromUrl(values: string[] | undefined, options: readonly string[]): MultiValue {
  if (values === undefined) return null;
  if (values.every((v) => v === "")) return [];
  const valid = values.filter((v) => options.includes(v));
  return valid.length === 0 || valid.length === options.length ? null : valid;
}

/** Write a multi-select filter back as repeated keys (nothing for "all", one empty key for "none"). */
function filterToUrl(url: URL, key: string, value: MultiValue) {
  url.searchParams.delete(key);
  if (value === null) return;
  if (value.length === 0) url.searchParams.append(key, "");
  for (const v of value) url.searchParams.append(key, v);
}

export function TransactionsTable({
  transactions,
  params = {},
  vocab,
}: {
  transactions: Transaction[];
  params?: TableParams;
  /** The edit grid's dropdown choices. Without it the table is read-only. */
  vocab?: EntryVocabulary;
}) {
  // Ticked rows, for editing several at once. Held by object identity: a sync
  // or save hands the table new objects, which clears the ticks with it.
  const [selected, setSelected] = useState<Set<Transaction>>(new Set());
  const [editing, setEditing] = useState<Transaction[] | null>(null);
  useEffect(() => setSelected(new Set()), [transactions]);

  const toggleRow = (t: Transaction) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });

  const categories = useMemo(
    () => Array.from(new Set(transactions.map((t) => t.category).filter(Boolean))).sort(),
    [transactions],
  );
  const assets = useMemo(
    () => Array.from(new Set(transactions.map((t) => t.asset).filter(Boolean))).sort(),
    [transactions],
  );

  // Filters start from the URL, so a refresh, the back button or a bookmark
  // ("Food in March") lands on the same view. A value that no longer matches
  // anything — a renamed category — falls back to "All" rather than showing
  // an empty table with no visible reason.
  const [search, setSearch] = useState(params.q ?? "");
  const [typeFilter, setTypeFilter] = useState<MultiValue>(() => filterFromUrl(params.type, TYPES));
  const [categoryFilter, setCategoryFilter] = useState<MultiValue>(() => filterFromUrl(params.category, categories));
  const [assetFilter, setAssetFilter] = useState<MultiValue>(() => filterFromUrl(params.asset, assets));
  const [sortKey, setSortKey] = useState<SortKey>(
    params.sort && SORT_KEYS.has(params.sort) ? (params.sort as SortKey) : DEFAULT_SORT,
  );
  const [sortDir, setSortDir] = useState<SortDir>(
    params.dir === "asc" || params.dir === "desc" ? params.dir : DEFAULT_DIR,
  );

  // Mirror the filters back into the URL. replaceState rather than the
  // router: this updates the address bar without a server round trip (Next
  // keeps useSearchParams in step), and without stacking a history entry per
  // keystroke. Other params on the page are left alone.
  useEffect(() => {
    const url = new URL(window.location.href);
    const set = (key: string, value: string, fallback: string) => {
      if (value && value !== fallback) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    };
    set("q", search.trim(), "");
    filterToUrl(url, "type", typeFilter);
    filterToUrl(url, "category", categoryFilter);
    filterToUrl(url, "asset", assetFilter);
    set("sort", sortKey, DEFAULT_SORT);
    set("dir", sortDir, DEFAULT_DIR);
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }, [search, typeFilter, categoryFilter, assetFilter, sortKey, sortDir]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = transactions.filter((t) => {
      if (!multiMatches(typeFilter, t.type)) return false;
      if (!multiMatches(categoryFilter, t.category)) return false;
      if (!multiMatches(assetFilter, t.asset)) return false;
      if (q) {
        const haystack = `${t.description} ${t.category} ${t.subCategory} ${t.asset} ${t.type} ${t.yearMonth}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const dir = sortDir === "asc" ? 1 : -1;
    return rows.sort((a, b) => {
      const av = sortValue(a, sortKey);
      const bv = sortValue(b, sortKey);
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
      return String(av).localeCompare(String(bv)) * dir;
    });
  }, [transactions, search, typeFilter, categoryFilter, assetFilter, sortKey, sortDir]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let transferIn = 0;
    let transferOut = 0;
    for (const t of filtered) {
      const abs = Math.abs(t.amount);
      if (t.type === "Income") income += abs;
      else if (t.type === "Expense") expense += abs;
      else if (t.type === "Transfer In") transferIn += abs;
      else if (t.type === "Transfer Out") transferOut += abs;
    }
    return { income, expense, transferIn, transferOut, netFlow: income - expense };
  }, [filtered]);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      // Sensible starting direction: text ascending (A→Z), numbers/dates descending (high→low, newest).
      setSortDir(key === "yearMonth" || key === "type" || key === "asset" || key === "category" || key === "subCategory" || key === "description" ? "asc" : "desc");
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 lg:gap-4">
      {/* Stat cards — reflect the currently filtered rows. One swipeable row under lg, so they never push the table off the screen. */}
      <div className="-mx-4 flex shrink-0 snap-x scroll-px-4 gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-7 sm:scroll-px-7 sm:px-7 lg:mx-0 lg:grid lg:grid-cols-5 lg:gap-3 lg:overflow-visible lg:px-0">
        <StatTile label="Total Income" value={totals.income} tone="income" count={filtered.filter((t) => t.type === "Income").length} />
        <StatTile label="Total Expense" value={totals.expense} tone="expense" count={filtered.filter((t) => t.type === "Expense").length} />
        <StatTile label="Total Transfer In" value={totals.transferIn} tone="in" count={filtered.filter((t) => t.type === "Transfer In").length} />
        <StatTile label="Total Transfer Out" value={totals.transferOut} tone="out" count={filtered.filter((t) => t.type === "Transfer Out").length} />
        <StatTile label="Net Flow" value={totals.netFlow} tone="net" count={filtered.length} signed />
      </div>

      {/* Controls */}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="relative w-full lg:w-auto lg:min-w-[200px] lg:flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            aria-label="Search transactions"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search transactions…"
            className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] pl-9 pr-3 text-sm outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--series-1)]"
          />
        </div>
        <MultiSelect className="min-w-0 flex-1 lg:w-44 lg:flex-none" value={typeFilter} onChange={setTypeFilter} allLabel="All Types" noun="types" options={TYPES} />
        <MultiSelect className="min-w-0 flex-1 lg:w-48 lg:flex-none" value={categoryFilter} onChange={setCategoryFilter} allLabel="All Categories" noun="categories" options={categories} />
        <MultiSelect className="min-w-0 flex-1 lg:w-40 lg:flex-none" value={assetFilter} onChange={setAssetFilter} allLabel="All Assets" noun="assets" options={assets} />
        {vocab && selected.size > 0 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setEditing(filtered.filter((t) => selected.has(t)))}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--series-1)] px-3 text-sm font-semibold text-white"
            >
              <Pencil size={14} />
              Edit {selected.size} selected
            </button>
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="h-10 rounded-xl px-3 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-card)]"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Table — only this scrolls */}
      <div className="min-h-0 flex-1 overflow-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="bg-[var(--surface-card)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)] shadow-[0_1px_0_var(--border-hairline)]">
              {vocab && (
                <th className="w-10 px-4 py-3.5">
                  <input
                    type="checkbox"
                    aria-label="Select all shown transactions"
                    checked={filtered.length > 0 && filtered.every((t) => selected.has(t))}
                    onChange={(e) => setSelected(e.target.checked ? new Set(filtered) : new Set())}
                    className="h-4 w-4 accent-[var(--series-1)]"
                  />
                </th>
              )}
              {COLUMNS.map((col) => {
                const activeSort = sortKey === col.key;
                const SortIcon = !activeSort ? ArrowDownUp : sortDir === "asc" ? ArrowUpWideNarrow : ArrowDownWideNarrow;
                return (
                  <th
                    key={col.key}
                    onClick={() => toggleSort(col.key)}
                    className={cn(
                      "cursor-pointer select-none whitespace-nowrap px-4 py-3.5 font-medium transition-colors hover:text-[var(--text-secondary)]",
                      col.align === "right" && "text-right",
                      col.align === "center" && "text-center",
                    )}
                  >
                    <span className={cn("inline-flex items-center gap-1", col.align === "right" && "flex-row-reverse")}>
                      {col.label}
                      <SortIcon size={12} className={activeSort ? "text-[var(--series-1)]" : "text-[var(--border-hairline-strong)]"} />
                    </span>
                  </th>
                );
              })}
              {vocab && <th className="w-12 px-2 py-3.5" aria-label="Edit" />}
            </tr>
          </thead>
          <tbody>
            {filtered.map((t, i) => {
              const TypeIcon = TYPE_ICON[t.type];
              return (
                <tr
                  key={`${t.index}-${i}`}
                  className={cn(
                    "group border-t border-[var(--border-hairline)] transition-colors hover:bg-[var(--surface-page)]",
                    selected.has(t) && "bg-blue-50/50",
                  )}
                >
                  {vocab && (
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Select transaction ${t.index}`}
                        checked={selected.has(t)}
                        onChange={() => toggleRow(t)}
                        className="h-4 w-4 accent-[var(--series-1)]"
                      />
                    </td>
                  )}
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums text-[var(--text-muted)]">{t.index}</td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums text-[var(--text-secondary)]">{formatDate(t.date, t.rawDate)}</td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums text-[var(--text-secondary)]">
                    {t.paidDate && t.date?.getTime() !== t.paidDate.getTime() ? (
                      formatDate(t.paidDate, "")
                    ) : (
                      <span className="text-[var(--text-muted)]" title="Paid the same day">
                        —
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium", TYPE_PILL[t.type])}>
                      <TypeIcon size={11} />
                      {t.type}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-[var(--text-secondary)]">{t.asset || "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-[var(--text-secondary)]">{t.category || "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-[var(--text-muted)]">{t.subCategory || "—"}</td>
                  <td className="max-w-[240px] truncate px-4 py-3 text-[var(--text-secondary)]" title={t.description}>
                    {t.description || "—"}
                  </td>
                  <td className={cn("amount whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums", TYPE_AMOUNT_TEXT[t.type])}>
                    {formatCurrencyPrecise(Math.abs(t.amount))}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-center">
                    {t.status ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 size={11} />
                        Completed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                        <Circle size={11} />
                        Pending
                      </span>
                    )}
                  </td>
                  {vocab && (
                    <td className="px-2 py-3 text-right">
                      <button
                        type="button"
                        aria-label={`Edit transaction ${t.index}`}
                        title="Edit"
                        onClick={() => setEditing([t])}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-white hover:text-[var(--series-1)] sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                      >
                        <Pencil size={14} />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length + (vocab ? 2 : 0)} className="px-3 py-16 text-center text-sm text-[var(--text-muted)]">
                  No transactions match your filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="shrink-0 pb-1 text-center text-xs text-[var(--text-muted)]">
        Showing {filtered.length} of {transactions.length} transactions · All amounts in Philippine Peso (PHP)
      </p>
      {vocab && editing && (
        <EditTransactions initialRows={editing.map(rowFromTransaction)} vocab={vocab} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function StatTile({
  label,
  value,
  tone,
  count,
  signed,
}: {
  label: string;
  value: number;
  tone: "income" | "expense" | "in" | "out" | "net";
  count: number;
  signed?: boolean;
}) {
  const toneCls: Record<string, string> = {
    income: "text-emerald-700/75",
    expense: "text-red-700/75",
    in: "text-blue-700/75",
    out: "text-amber-700/75",
    net: value >= 0 ? "text-emerald-700/75" : "text-red-700/75",
  };
  const display = signed && value < 0 ? `−${formatCurrencyPrecise(Math.abs(value))}` : formatCurrencyPrecise(Math.abs(value));
  return (
    <div className="w-40 shrink-0 snap-start rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-3 shadow-[var(--shadow-card)] lg:w-auto lg:p-4">
      <p className="text-xs font-medium text-[var(--text-muted)]">{label}</p>
      <p className={cn("amount mt-1 text-base font-bold tabular-nums lg:mt-1.5 lg:text-lg", toneCls[tone])}>{display}</p>
      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{count} transaction{count === 1 ? "" : "s"}</p>
    </div>
  );
}
