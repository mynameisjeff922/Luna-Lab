"use client";

import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { AlertTriangle, ChevronDown, Copy, RotateCcw, Trash2 } from "lucide-react";
import type { TransactionType } from "@/lib/types";
import {
  TRANSACTION_TYPES,
  blankRow,
  findPossibleDuplicate,
  isChanged,
  isEmptyRow,
  newKey,
  parseAmountText,
  rowProblems,
  type EntryRow,
  type EntryVocabulary,
  type ExistingTransaction,
  type RowField,
} from "@/lib/transaction-entry";
import { formatCurrencyPrecise } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ComboInput } from "@/components/transactions/combo-input";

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
  /**
   * "edit" works on rows that already exist: no Duplicate (a copy would name
   * the same Sheet row twice), no new row on Enter, no "possibly recorded"
   * hint (every row would match itself), and removing a row means leaving it
   * unchanged. Defaults to "add".
   */
  mode?: "add" | "edit";
}

const cell =
  "h-9 w-full rounded-lg border bg-white px-2 text-sm text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--series-1)] disabled:opacity-60";
const ok = "border-[var(--border-hairline)]";
const bad = "border-[var(--status-critical)] bg-red-50/40";

function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function EntryGrid({ rows, onChange, vocab, existing, showProblems, mode = "add" }: EntryGridProps) {
  const editing = mode === "edit";
  const listId = useId();
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const allCategories = vocab.allCategories;

  const duplicates = useMemo(
    () => new Map(rows.map((r) => [r.key, editing ? null : findPossibleDuplicate(r, existing)])),
    [rows, existing, editing],
  );

  // The grid shows the live rows; deleted ones wait in the Removed group below.
  const active = useMemo(() => rows.filter((r) => !r.removed), [rows]);
  const removed = useMemo(() => rows.filter((r) => r.removed), [rows]);

  // Selection only ever names rows that are still in the grid.
  const selectedRows = active.filter((r) => selected.has(r.key));
  const allSelected = active.length > 0 && selectedRows.length === active.length;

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

  /**
   * Deleting moves a row to the Removed group rather than losing it, so a
   * statement line taken out by mistake can be put back. A row nothing was
   * typed into has nothing to review, so it's dropped outright.
   */
  const removeRows = (keys: Set<string>) => {
    onChange((prev) =>
      prev.flatMap((r) => (!keys.has(r.key) ? [r] : isEmptyRow(r) ? [] : [{ ...r, removed: true }])),
    );
    setSelected(new Set());
  };

  /** Back into the grid, in the place it was deleted from. */
  const restoreRows = (keys: Set<string>) =>
    onChange((prev) => prev.map((r) => (keys.has(r.key) ? { ...r, removed: false } : r)));

  const emptyRemoved = () => onChange((prev) => prev.filter((r) => !r.removed));

  const duplicateRows = (keys: Set<string>) => {
    onChange((prev) => prev.flatMap((r) => (keys.has(r.key) ? [r, { ...r, key: newKey() }] : [r])));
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
    if (e.key === "Enter" && target === active.length && !editing) {
      // Enter on the last row starts a new one, carrying the date and account over.
      e.preventDefault();
      const last = active[index];
      onChange((prev) => [...prev, blankRow({ date: last.date, type: last.type, asset: last.asset })]);
      requestAnimationFrame(() => focusCell(target, column));
      return;
    }
    if (target < 0 || target >= active.length) return;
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
          onDuplicate={editing ? undefined : () => duplicateRows(selected)}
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
                  onChange={() => setSelected(allSelected ? new Set() : new Set(active.map((r) => r.key)))}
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
              <th className="w-[76px] px-1.5 py-2.5" aria-label="Row actions" />
            </tr>
          </thead>
          <tbody>
            {active.length === 0 && (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-left text-sm text-[var(--text-muted)] sm:text-center">
                  No rows. Use <strong>Add row</strong>, or <strong>Import statement PDF</strong>.
                </td>
              </tr>
            )}
            {active.map((row, index) => {
              const n = index + 1;
              const problems = problemsOf(row);
              const dup = duplicates.get(row.key);
              return (
                  <tr
                    key={row.key}
                    className={cn(
                      "border-t border-[var(--border-hairline)] align-top",
                      row.source?.notExpense && "bg-amber-50/70",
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
                      <ComboInput
                        aria-label={`Category for row ${n}`}
                        // Income doesn't lead with spending categories, and vice versa.
                        options={row.type ? vocab.categories[row.type] : allCategories}
                        value={row.category}
                        onValueChange={(category) => update(row.key, { category })}
                        onKeyDown={(e) => onArrow(e, index, "category")}
                        data-grid={listId}
                        data-row={index}
                        data-col="category"
                        className={cn(cell, problems.has("category") ? bad : ok)}
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <ComboInput
                        aria-label={`Sub category for row ${n}`}
                        // Every sub, this category's own first.
                        options={vocab.subCategories[row.category] ?? vocab.allSubCategories}
                        value={row.subCategory}
                        onValueChange={(subCategory) => update(row.key, { subCategory })}
                        onKeyDown={(e) => onArrow(e, index, "subCategory")}
                        data-grid={listId}
                        data-row={index}
                        data-col="subCategory"
                        className={cn(cell, problems.has("subCategory") ? bad : ok)}
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <div className="flex items-center justify-end gap-0.5 pt-0.5">
                        {!editing && (
                          <IconButton label={`Duplicate row ${n}`} onClick={() => duplicateRows(new Set([row.key]))}>
                            <Copy size={14} />
                          </IconButton>
                        )}
                        <IconButton label={editing ? `Leave row ${n} unchanged` : `Delete row ${n}`} onClick={() => removeRows(new Set([row.key]))} danger>
                          <Trash2 size={14} />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {removed.length > 0 && (
        <RemovedGroup
          rows={removed}
          onRestore={(key) => restoreRows(new Set([key]))}
          onRestoreAll={() => restoreRows(new Set(removed.map((r) => r.key)))}
          onEmpty={emptyRemoved}
          note={editing ? "Left as they are in the Sheet. Restore any you still want to change." : undefined}
        />
      )}
    </div>
  );
}

/**
 * Rows deleted from the grid, kept for a second look — the flagged lines of a
 * statement mostly end up here. Nothing in this group is saved.
 */
function RemovedGroup({
  rows,
  onRestore,
  onRestoreAll,
  onEmpty,
  note = "Not saved. Restore any you still want.",
}: {
  rows: EntryRow[];
  onRestore: (key: string) => void;
  onRestoreAll: () => void;
  onEmpty: () => void;
  note?: string;
}) {
  const [open, setOpen] = useState(true);
  return (
    <section className="shrink-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-page)]">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]"
        >
          <ChevronDown size={14} className={cn("transition-transform", !open && "-rotate-90")} />
          Removed · {rows.length}
        </button>
        <span className="text-[var(--text-muted)]">{note}</span>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" onClick={onRestoreAll} className="rounded-lg px-2.5 py-1 font-semibold text-[var(--series-1)] hover:bg-white">
            Restore all
          </button>
          <button
            type="button"
            onClick={onEmpty}
            className="rounded-lg px-2.5 py-1 font-semibold text-[var(--text-secondary)] hover:bg-white hover:text-[var(--status-critical)]"
          >
            Clear list
          </button>
        </div>
      </div>
      {open && (
        <ul className="max-h-44 animate-reveal overflow-auto border-t border-[var(--border-hairline)]">
          {rows.map((row) => {
            const amount = parseAmountText(row.amount);
            return (
              <li
                key={row.key}
                className="flex items-center gap-3 border-b border-[var(--border-hairline)] px-3 py-1.5 text-xs last:border-b-0"
              >
                <span className="w-24 shrink-0 tabular-nums text-[var(--text-muted)]">
                  {row.date ? shortDate(row.date) : "No date"}
                </span>
                <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]" title={row.description}>
                  {row.description || "—"}
                  {row.source?.notExpense && <span className="ml-2 text-amber-700">· {row.source.notExpense}</span>}
                </span>
                <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">
                  {amount > 0 ? formatCurrencyPrecise(amount) : row.amount}
                </span>
                <button
                  type="button"
                  onClick={() => onRestore(row.key)}
                  aria-label={`Restore ${row.description || "row"}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[var(--series-1)] hover:bg-white"
                >
                  <RotateCcw size={12} />
                  Restore
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** What the statement said about a row, and whether it looks already recorded. */
function RowNotes({ row, duplicate }: { row: EntryRow; duplicate: ExistingTransaction | null }) {
  const source = row.source;
  const notes: string[] = [];
  if (source?.foreign) notes.push(source.foreign);
  // "00/03" already explains itself through `notExpense`.
  if (source?.installment && !source.installment.startsWith("00/")) notes.push(`Installment ${source.installment}`);
  const edited = row.original !== undefined && isChanged(row);
  if (!source && !duplicate && !edited) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 text-[11px] leading-4 text-[var(--text-muted)]">
      {edited && <span className="rounded bg-blue-50 px-1.5 font-semibold text-[var(--series-1)]">Edited</span>}
      {source?.notExpense && (
        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 font-semibold text-amber-800">
          <AlertTriangle size={11} />
          Not an expense? {source.notExpense}
        </span>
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
  /** Absent when editing existing rows, which can't be duplicated. */
  onDuplicate?: () => void;
  onDelete: () => void;
  onClear: () => void;
}) {
  const [category, setCategory] = useState("");
  // Every sub, the chosen category's own first.
  const subs = (category && vocab.subCategories[category]) || vocab.allSubCategories;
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
        {onDuplicate && (
          <button type="button" onClick={onDuplicate} className="rounded-lg px-2.5 py-1.5 font-semibold hover:bg-white">
            Duplicate
          </button>
        )}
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
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  danger?: boolean;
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
      )}
    >
      {children}
    </button>
  );
}
