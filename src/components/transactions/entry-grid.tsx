"use client";

import { Fragment, useId, useMemo, useState, type KeyboardEvent } from "react";
import { AlertTriangle, Copy, Scissors, Trash2 } from "lucide-react";
import type { TransactionType } from "@/lib/types";
import {
  TRANSACTION_TYPES,
  addMonths,
  blankRow,
  findPossibleDuplicate,
  newKey,
  parseAmountText,
  rowProblems,
  splitInstallments,
  type EntryRow,
  type EntryVocabulary,
  type ExistingTransaction,
  type RowField,
} from "@/lib/transaction-entry";
import { formatCurrencyPrecise } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * The spreadsheet part of Add transactions: one row per transaction, every
 * cell editable in place, plus actions on the selected rows. Rows live in the
 * parent (it saves and persists the draft); this only edits them.
 */

interface EntryGridProps {
  rows: EntryRow[];
  /** Always given an update function, so edits that land before a re-render can't overwrite each other. */
  onChange: (update: (rows: EntryRow[]) => EntryRow[]) => void;
  vocab: EntryVocabulary;
  existing: ExistingTransaction[];
  /** Outline the cells a row still needs — turned on by the first save attempt. */
  showProblems: boolean;
}

const cell =
  "h-9 w-full rounded-lg border bg-white px-2 text-sm text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--series-1)] disabled:opacity-60";
const ok = "border-[var(--border-hairline)]";
const bad = "border-[var(--status-critical)] bg-red-50/40";

function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function EntryGrid({ rows, onChange, vocab, existing, showProblems }: EntryGridProps) {
  const listId = useId();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [splitting, setSplitting] = useState<string | null>(null);

  const allCategories = useMemo(
    () => Array.from(new Set(TRANSACTION_TYPES.flatMap((t) => vocab.categories[t]))),
    [vocab],
  );
  const subListIndex = useMemo(
    () => new Map(Object.keys(vocab.subCategories).map((c, i) => [c, i])),
    [vocab],
  );

  const duplicates = useMemo(
    () => new Map(rows.map((r) => [r.key, findPossibleDuplicate(r, existing)])),
    [rows, existing],
  );

  // Selection only ever names rows that still exist.
  const selectedRows = rows.filter((r) => selected.has(r.key));
  const allSelected = rows.length > 0 && selectedRows.length === rows.length;

  const update = (key: string, patch: Partial<EntryRow>) =>
    onChange((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const updateSelected = (patch: Partial<EntryRow>) =>
    onChange((prev) => prev.map((r) => (selected.has(r.key) ? { ...r, ...patch } : r)));

  const toggle = (key: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const removeRows = (keys: Set<string>) => {
    onChange((prev) => prev.filter((r) => !keys.has(r.key)));
    setSelected(new Set());
  };

  const duplicateRows = (keys: Set<string>) => {
    onChange((prev) => prev.flatMap((r) => (keys.has(r.key) ? [r, { ...r, key: newKey() }] : [r])));
  };

  const split = (key: string, count: number, firstPaid: string) => {
    onChange((prev) => prev.flatMap((r) => (r.key === key ? splitInstallments(r, count, firstPaid) : [r])));
    setSplitting(null);
    setSelected(new Set());
  };

  /**
   * ↑/↓ (and Enter) in a text cell move to the same column one row up or
   * down, like a spreadsheet. Only text cells: selects and dates use the
   * arrow keys themselves.
   */
  const onArrow = (e: KeyboardEvent<HTMLInputElement>, index: number, column: string) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Enter") return;
    const step = e.key === "ArrowUp" ? -1 : 1;
    const target = index + step;
    if (e.key === "Enter" && target === rows.length) {
      // Enter on the last row starts a new one, carrying the date and account over.
      e.preventDefault();
      const last = rows[index];
      onChange((prev) => [...prev, blankRow({ date: last.date, type: last.type, asset: last.asset })]);
      requestAnimationFrame(() => focusCell(target, column));
      return;
    }
    if (target < 0 || target >= rows.length) return;
    e.preventDefault();
    focusCell(target, column);
  };

  const focusCell = (index: number, column: string) => {
    document.querySelector<HTMLInputElement>(`[data-grid="${listId}"][data-row="${index}"][data-col="${column}"]`)?.focus();
  };

  const problemsOf = (row: EntryRow): Set<RowField> => new Set(showProblems ? rowProblems(row) : []);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* Always takes its space, so ticking the first row doesn't shift the rows under the pointer. */}
      {selectedRows.length === 0 ? (
        <div className="flex h-[46px] shrink-0 items-center rounded-xl border border-dashed border-[var(--border-hairline)] px-3 text-xs text-[var(--text-muted)]">
          Tick rows to set their type, account, category or paid date all at once.
        </div>
      ) : (
        <BulkBar
          count={selectedRows.length}
          vocab={vocab}
          allCategories={allCategories}
          onSet={updateSelected}
          onDuplicate={() => duplicateRows(selected)}
          onDelete={() => removeRows(selected)}
          onClear={() => setSelected(new Set())}
        />
      )}

      <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-[var(--border-hairline)]">
        <table className="w-full min-w-[1380px] border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-[var(--surface-page)]">
            <tr className="text-left text-[11px] uppercase tracking-wide text-[var(--text-muted)] shadow-[0_1px_0_var(--border-hairline)]">
              <th className="w-10 px-3 py-2.5">
                <input
                  type="checkbox"
                  aria-label="Select all rows"
                  checked={allSelected}
                  onChange={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.key)))}
                  className="h-4 w-4 accent-[var(--series-1)]"
                />
              </th>
              <th className="w-[148px] px-1.5 py-2.5 font-medium">Date</th>
              <th className="min-w-[260px] px-1.5 py-2.5 font-medium">Description</th>
              <th className="w-[124px] px-1.5 py-2.5 text-right font-medium">Amount</th>
              <th className="w-[148px] px-1.5 py-2.5 font-medium" title="When the money actually left or reached the account. Blank means the same day.">
                Paid date
              </th>
              <th className="w-[132px] px-1.5 py-2.5 font-medium">Type</th>
              <th className="w-[120px] px-1.5 py-2.5 font-medium">Account</th>
              <th className="w-[150px] px-1.5 py-2.5 font-medium">Category</th>
              <th className="w-[150px] px-1.5 py-2.5 font-medium">Sub category</th>
              <th className="w-[100px] px-1.5 py-2.5" aria-label="Row actions" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-left text-sm text-[var(--text-muted)] sm:text-center">
                  No rows. Use <strong>Add row</strong>, or <strong>Import statement PDF</strong>.
                </td>
              </tr>
            )}
            {rows.map((row, index) => {
              const n = index + 1;
              const problems = problemsOf(row);
              const dup = duplicates.get(row.key);
              const subIndex = subListIndex.get(row.category);
              return (
                <Fragment key={row.key}>
                  <tr
                    className={cn(
                      "border-t border-[var(--border-hairline)] align-top",
                      selected.has(row.key) && "bg-blue-50/50",
                    )}
                  >
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label={`Select row ${n}`}
                        checked={selected.has(row.key)}
                        onChange={() => toggle(row.key)}
                        className="mt-2.5 h-4 w-4 accent-[var(--series-1)]"
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <input
                        type="date"
                        aria-label={`Date for row ${n}`}
                        value={row.date}
                        onChange={(e) => update(row.key, { date: e.target.value })}
                        className={cn(cell, problems.has("date") ? bad : ok)}
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <input
                        aria-label={`Description for row ${n}`}
                        value={row.description}
                        onChange={(e) => update(row.key, { description: e.target.value })}
                        onKeyDown={(e) => onArrow(e, index, "description")}
                        data-grid={listId}
                        data-row={index}
                        data-col="description"
                        className={cn(cell, ok)}
                      />
                      <RowNotes row={row} duplicate={dup ?? null} />
                    </td>
                    <td className="px-1.5 py-2">
                      <input
                        aria-label={`Amount for row ${n}`}
                        inputMode="decimal"
                        value={row.amount}
                        onChange={(e) => update(row.key, { amount: e.target.value })}
                        onBlur={() => {
                          const v = parseAmountText(row.amount);
                          if (v > 0) update(row.key, { amount: v.toFixed(2) });
                        }}
                        onKeyDown={(e) => onArrow(e, index, "amount")}
                        data-grid={listId}
                        data-row={index}
                        data-col="amount"
                        className={cn(cell, "text-right tabular-nums", problems.has("amount") ? bad : ok)}
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <input
                        type="date"
                        aria-label={`Paid date for row ${n}`}
                        value={row.paidDate}
                        onChange={(e) => update(row.key, { paidDate: e.target.value })}
                        className={cn(cell, problems.has("paidDate") ? bad : ok, !row.paidDate && "text-[var(--text-muted)]")}
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <select
                        aria-label={`Type for row ${n}`}
                        value={row.type}
                        onChange={(e) => update(row.key, { type: e.target.value as TransactionType | "" })}
                        className={cn(cell, problems.has("type") ? bad : ok, !row.type && "text-[var(--text-muted)]")}
                      >
                        <option value="">Type…</option>
                        {TRANSACTION_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-1.5 py-2">
                      <select
                        aria-label={`Account for row ${n}`}
                        value={row.asset}
                        onChange={(e) => update(row.key, { asset: e.target.value })}
                        className={cn(cell, problems.has("asset") ? bad : ok, !row.asset && "text-[var(--text-muted)]")}
                      >
                        <option value="">Account…</option>
                        {vocab.assets.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-1.5 py-2">
                      <input
                        aria-label={`Category for row ${n}`}
                        list={`${listId}-cat-${row.type || "all"}`}
                        value={row.category}
                        onChange={(e) => update(row.key, { category: e.target.value })}
                        onKeyDown={(e) => onArrow(e, index, "category")}
                        data-grid={listId}
                        data-row={index}
                        data-col="category"
                        className={cn(cell, ok)}
                      />
                      {/* One list per type, so Income doesn't offer spending categories. */}
                      {index === 0 && (
                        <>
                          <datalist id={`${listId}-cat-all`}>
                            {allCategories.map((c) => (
                              <option key={c} value={c} />
                            ))}
                          </datalist>
                          {TRANSACTION_TYPES.map((t) => (
                            <datalist key={t} id={`${listId}-cat-${t}`}>
                              {(vocab.categories[t].length ? vocab.categories[t] : allCategories).map((c) => (
                                <option key={c} value={c} />
                              ))}
                            </datalist>
                          ))}
                          {Object.entries(vocab.subCategories).map(([c, subs], i) => (
                            <datalist key={c} id={`${listId}-sub-${i}`}>
                              {subs.map((s) => (
                                <option key={s} value={s} />
                              ))}
                            </datalist>
                          ))}
                        </>
                      )}
                    </td>
                    <td className="px-1.5 py-2">
                      <input
                        aria-label={`Sub category for row ${n}`}
                        list={subIndex === undefined ? undefined : `${listId}-sub-${subIndex}`}
                        value={row.subCategory}
                        onChange={(e) => update(row.key, { subCategory: e.target.value })}
                        onKeyDown={(e) => onArrow(e, index, "subCategory")}
                        data-grid={listId}
                        data-row={index}
                        data-col="subCategory"
                        className={cn(cell, ok)}
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <div className="flex items-center justify-end gap-0.5 pt-0.5">
                        <IconButton
                          label={`Split row ${n} into installments`}
                          onClick={() => setSplitting(splitting === row.key ? null : row.key)}
                          active={splitting === row.key}
                        >
                          <Scissors size={14} />
                        </IconButton>
                        <IconButton label={`Duplicate row ${n}`} onClick={() => duplicateRows(new Set([row.key]))}>
                          <Copy size={14} />
                        </IconButton>
                        <IconButton label={`Delete row ${n}`} onClick={() => removeRows(new Set([row.key]))} danger>
                          <Trash2 size={14} />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                  {splitting === row.key && (
                    <tr className="bg-[var(--surface-page)]">
                      <td />
                      <td colSpan={9} className="px-1.5 pb-3 pt-1">
                        <SplitForm row={row} onSplit={(count, first) => split(row.key, count, first)} onCancel={() => setSplitting(null)} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** What the statement said about a row, and whether it looks already recorded. */
function RowNotes({ row, duplicate }: { row: EntryRow; duplicate: ExistingTransaction | null }) {
  const source = row.source;
  const notes: string[] = [];
  if (source?.foreign) notes.push(source.foreign);
  if (source?.installment) {
    notes.push(
      source.installment.startsWith("00/")
        ? "Installment conversion — reverses the original charge"
        : `Installment ${source.installment}`,
    );
  }
  if (!source && !duplicate) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 text-[11px] leading-4 text-[var(--text-muted)]">
      {source?.credit && (
        <span className="rounded bg-emerald-50 px-1.5 font-semibold text-emerald-700">Credit / payment</span>
      )}
      {notes.map((note) => (
        <span key={note}>{note}</span>
      ))}
      {duplicate && (
        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
          <AlertTriangle size={11} />
          Possibly recorded: {shortDate(duplicate.date)} · {duplicate.description || duplicate.asset} ·{" "}
          {formatCurrencyPrecise(duplicate.amount)}
        </span>
      )}
    </div>
  );
}

function SplitForm({
  row,
  onSplit,
  onCancel,
}: {
  row: EntryRow;
  onSplit: (count: number, firstPaid: string) => void;
  onCancel: () => void;
}) {
  const total = parseAmountText(row.amount);
  const defaultFirst = row.paidDate || (row.date ? addMonths(row.date, 1) : "");
  const [count, setCount] = useState(3);
  const [firstPaid, setFirstPaid] = useState(defaultFirst);
  const each = total > 0 && count >= 2 ? Math.floor((total * 100) / count) / 100 : null;
  const ready = each !== null && Boolean(firstPaid) && count <= 60;

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-white px-3 py-2.5 text-sm text-[var(--text-secondary)]">
      <span>
        Split <strong className="text-[var(--text-primary)]">{total > 0 ? formatCurrencyPrecise(total) : "this row"}</strong> into
      </span>
      <input
        type="number"
        min={2}
        max={60}
        aria-label="Number of monthly payments"
        value={count}
        onChange={(e) => setCount(Math.max(0, Math.floor(Number(e.target.value))))}
        className={cn(cell, ok, "w-16")}
      />
      <span>monthly payments, first paid</span>
      <input
        type="date"
        aria-label="First payment date"
        value={firstPaid}
        onChange={(e) => setFirstPaid(e.target.value)}
        className={cn(cell, ok, "w-[148px]")}
      />
      {each !== null && <span className="text-[var(--text-muted)]">≈ {formatCurrencyPrecise(each)} each</span>}
      <span className="basis-full text-xs text-[var(--text-muted)] sm:basis-auto">
        All keep the purchase date, so the full amount counts as that month&apos;s spending.
      </span>
      <div className="ml-auto flex gap-2">
        <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-page)]">
          Cancel
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => onSplit(count, firstPaid)}
          className="rounded-lg bg-[var(--series-1)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          Split
        </button>
      </div>
    </div>
  );
}

function BulkBar({
  count,
  vocab,
  allCategories,
  onSet,
  onDuplicate,
  onDelete,
  onClear,
}: {
  count: number;
  vocab: EntryVocabulary;
  allCategories: string[];
  onSet: (patch: Partial<EntryRow>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClear: () => void;
}) {
  const [category, setCategory] = useState("");
  const subs = vocab.subCategories[category] ?? [];
  const control =
    "h-8 rounded-lg border border-[var(--border-hairline)] bg-white px-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--series-1)]";

  return (
    <div className="flex min-h-[46px] shrink-0 flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/60 px-3 py-1.5 text-xs text-[var(--text-secondary)]">
      <span className="font-semibold text-[var(--text-primary)]">{count} selected</span>
      <span className="text-[var(--text-muted)]">Set:</span>
      <select
        aria-label="Set type for selected rows"
        value=""
        onChange={(e) => e.target.value && onSet({ type: e.target.value as TransactionType })}
        className={control}
      >
        <option value="">Type…</option>
        {TRANSACTION_TYPES.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
      <select
        aria-label="Set account for selected rows"
        value=""
        onChange={(e) => e.target.value && onSet({ asset: e.target.value })}
        className={control}
      >
        <option value="">Account…</option>
        {vocab.assets.map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </select>
      <select
        aria-label="Set category for selected rows"
        value={category}
        onChange={(e) => {
          setCategory(e.target.value);
          if (e.target.value) onSet({ category: e.target.value, subCategory: "" });
        }}
        className={control}
      >
        <option value="">Category…</option>
        {allCategories.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      {subs.length > 0 && (
        <select
          aria-label="Set sub category for selected rows"
          value=""
          onChange={(e) => e.target.value && onSet({ subCategory: e.target.value })}
          className={control}
        >
          <option value="">Sub category…</option>
          {subs.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      )}
      <label className="inline-flex items-center gap-1.5">
        <span className="text-[var(--text-muted)]">Paid</span>
        <input
          type="date"
          aria-label="Set paid date for selected rows"
          // Empties itself after each use, so the same date can be applied to the next batch.
          value=""
          onChange={(e) => e.target.value && onSet({ paidDate: e.target.value })}
          className={control}
        />
      </label>
      <div className="ml-auto flex items-center gap-1">
        <button type="button" onClick={onDuplicate} className="rounded-lg px-2.5 py-1.5 font-semibold hover:bg-white">
          Duplicate
        </button>
        <button type="button" onClick={onDelete} className="rounded-lg px-2.5 py-1.5 font-semibold text-[var(--status-critical)] hover:bg-white">
          Delete
        </button>
        <button type="button" onClick={onClear} className="rounded-lg px-2.5 py-1.5 font-semibold hover:bg-white">
          Clear
        </button>
      </div>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  children,
  danger,
  active,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  danger?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label.replace(/ row \d+/, "")}
      onClick={onClick}
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-page)]",
        danger ? "hover:text-[var(--status-critical)]" : "hover:text-[var(--series-1)]",
        active && "bg-blue-50 text-[var(--series-1)]",
      )}
    >
      {children}
    </button>
  );
}
