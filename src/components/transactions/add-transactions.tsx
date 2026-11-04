"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, Check, FileUp, Loader2, Plus, X } from "lucide-react";
import {
  blankRow,
  findPossibleDuplicate,
  isEmptyRow,
  rowFromStatement,
  rowProblems,
  toPayload,
  type EntryRow,
  type EntryVocabulary,
  type ExistingTransaction,
} from "@/lib/transaction-entry";
import { formatCurrencyPrecise } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EntryGrid } from "@/components/transactions/entry-grid";

/**
 * "Add transactions": a spreadsheet-like popup to type transactions in — one
 * or many — or to read them off a bank/card statement PDF, edit them, and
 * save. Saving writes them into the Google Sheet and re-syncs, so the Sheet
 * stays where every transaction lives (see POST /api/transactions).
 *
 * The draft is kept in localStorage until it's saved or discarded, so closing
 * the popup — or the tab — halfway through a 50-line statement loses nothing.
 * It is a per-device convenience, not data: nothing reads it but this popup.
 */

const DRAFT_KEY = "transaction-entry-draft";

function loadDraft(): EntryRow[] | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    const rows = raw ? (JSON.parse(raw) as EntryRow[]) : null;
    return Array.isArray(rows) && rows.length > 0 ? rows : null;
  } catch {
    return null;
  }
}

function saveDraft(rows: EntryRow[]) {
  try {
    if (rows.every(isEmptyRow)) localStorage.removeItem(DRAFT_KEY);
    else localStorage.setItem(DRAFT_KEY, JSON.stringify(rows));
  } catch {
    // Storage blocked or full: the draft just won't survive a reload.
  }
}

type Saved = { written: number; firstRow: number; lastRow: number; syncError: string | null };

interface AddTransactionsProps {
  vocab: EntryVocabulary;
  existing: ExistingTransaction[];
}

export function AddTransactions({ vocab, existing }: AddTransactionsProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<EntryRow[]>([]);
  const [showProblems, setShowProblems] = useState(false);
  const [importing, setImporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [hasDraft, setHasDraft] = useState(false);

  // Read after mount: localStorage doesn't exist on the server.
  useEffect(() => setHasDraft(loadDraft() !== null), []);

  const changeRows = (update: EntryRow[] | ((prev: EntryRow[]) => EntryRow[])) => setRows(update);

  // Keep the draft in step with the grid while the popup is open.
  useEffect(() => {
    if (!open) return;
    saveDraft(rows);
    setHasDraft(!rows.every(isEmptyRow));
  }, [rows, open]);

  const openDialog = () => {
    setRows(loadDraft() ?? [blankRow()]);
    setSaved(null);
    setError(null);
    setNeedsAuth(false);
    setShowProblems(false);
    setOpen(true);
  };

  const close = () => {
    if (saving) return;
    setOpen(false);
    setImporting(false);
  };

  // Esc closes, like any dialog; the draft is kept.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Rows in the Removed group are kept for review but never saved or counted.
  const filled = rows.filter((r) => !r.removed && !isEmptyRow(r));
  const incomplete = filled.filter((r) => rowProblems(r).length > 0);

  const discard = () => {
    if (filled.length > 0 && !window.confirm(`Discard ${filled.length} unsaved row${filled.length === 1 ? "" : "s"}?`)) {
      return;
    }
    changeRows([blankRow()]);
    setShowProblems(false);
    setError(null);
  };

  const save = async () => {
    if (saving) return;
    setShowProblems(true);
    setError(null);
    setNeedsAuth(false);
    if (filled.length === 0) {
      setError("Nothing to save yet.");
      return;
    }
    if (incomplete.length > 0) {
      setError(`${incomplete.length} row${incomplete.length === 1 ? "" : "s"} still need${incomplete.length === 1 ? "s" : ""} the outlined fields.`);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: filled.map(toPayload) }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        setNeedsAuth(true);
        setError("Sign in to save.");
        return;
      }
      if (!res.ok) {
        setError(data?.error ?? "Saving failed.");
        return;
      }
      // The rows are in the Sheet now. Clear the draft whatever the sync did,
      // so nothing can save them a second time.
      changeRows([blankRow()]);
      setShowProblems(false);
      setSaved({ written: data.written, firstRow: data.firstRow, lastRow: data.lastRow, syncError: data.syncError });
      router.refresh();
    } catch {
      setError("Couldn't reach the server. Nothing was saved.");
    } finally {
      setSaving(false);
    }
  };

  const addImported = (imported: EntryRow[]) => {
    // A lone blank row (the starting one) makes way for the statement.
    changeRows((prev) => [...prev.filter((r) => !isEmptyRow(r)), ...imported]);
    setImporting(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--series-1)] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
      >
        <Plus size={14} />
        Add transactions
        {hasDraft && <span className="ml-0.5 rounded bg-white/25 px-1 text-[10px] font-semibold">Draft</span>}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex animate-fade-in bg-slate-900/40 sm:p-6"
          onMouseDown={(e) => e.target === e.currentTarget && close()}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-transactions-title"
            className="flex min-h-0 w-full animate-dialog-in flex-col gap-3 bg-white p-4 shadow-2xl sm:rounded-2xl sm:p-5"
          >
            <header className="flex shrink-0 items-start justify-between gap-3">
              <div>
                <h2 id="add-transactions-title" className="text-lg font-semibold text-[var(--text-primary)]">
                  Add transactions
                </h2>
                <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                  Type them in, or read them off a statement. Saving adds them to your Google Sheet, then syncs.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={close}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-page)]"
              >
                <X size={18} />
              </button>
            </header>

            {saved ? (
              <SavedPanel saved={saved} onMore={() => setSaved(null)} onDone={close} />
            ) : (
              <>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => changeRows((prev) => [...prev, blankRow(lastDefaults(prev))])}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline-strong)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--series-1)] hover:text-[var(--series-1)]"
                  >
                    <Plus size={13} />
                    Add row
                  </button>
                  <button
                    type="button"
                    onClick={() => setImporting((v) => !v)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold",
                      importing
                        ? "border-[var(--series-1)] bg-blue-50 text-[var(--series-1)]"
                        : "border-[var(--border-hairline-strong)] bg-white text-[var(--text-secondary)] hover:border-[var(--series-1)] hover:text-[var(--series-1)]",
                    )}
                  >
                    <FileUp size={13} />
                    Import statement PDF
                  </button>
                  <span className="ml-auto text-xs text-[var(--text-muted)]">
                    {filled.length} row{filled.length === 1 ? "" : "s"}
                  </span>
                </div>

                {importing && <ImportPanel existing={existing} onImport={addImported} onCancel={() => setImporting(false)} />}

                <EntryGrid rows={rows} onChange={changeRows} vocab={vocab} existing={existing} showProblems={showProblems} />

                <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-3">
                  {error && (
                    <span className="mr-auto inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-critical)]">
                      <AlertCircle size={13} />
                      {error}
                      {needsAuth && (
                        <Link href="/login?next=/dashboard/transactions" className="underline underline-offset-2">
                          Sign in
                        </Link>
                      )}
                    </span>
                  )}
                  {!error && incomplete.length > 0 && (
                    <span className="mr-auto text-xs text-[var(--text-muted)]">
                      {incomplete.length} of {filled.length} aren&apos;t ready — every row needs a date, type, account and amount, and income and expenses a category and sub category
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={discard}
                    disabled={saving}
                    className="rounded-lg px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-page)] disabled:opacity-50"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={save}
                    disabled={saving || filled.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--series-1)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {saving && <Loader2 size={13} className="animate-spin" />}
                    {saving
                      ? "Saving…"
                      : filled.length === 0
                        ? "Save"
                        : `Save ${filled.length} transaction${filled.length === 1 ? "" : "s"}`}
                  </button>
                </footer>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/** A new row starts with the previous row's date, type and account — you usually enter a run of them. */
function lastDefaults(rows: EntryRow[]): Partial<EntryRow> {
  const last = [...rows].reverse().find((r) => !r.removed && !isEmptyRow(r));
  return last ? { date: last.date, type: last.type, asset: last.asset } : {};
}

function SavedPanel({ saved, onMore, onDone }: { saved: Saved; onMore: () => void; onDone: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <div
        className={cn(
          "flex h-12 w-12 items-center justify-center rounded-full",
          saved.syncError ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600",
        )}
      >
        {saved.syncError ? <AlertCircle size={22} /> : <Check size={22} />}
      </div>
      <p className="text-base font-semibold text-[var(--text-primary)]">
        Saved {saved.written} transaction{saved.written === 1 ? "" : "s"} to your Sheet
      </p>
      <p className="max-w-md text-sm text-[var(--text-secondary)]">
        {saved.firstRow === saved.lastRow ? `Row ${saved.firstRow}` : `Rows ${saved.firstRow}–${saved.lastRow}`} of the
        Income Expense tab.{" "}
        {saved.syncError ? (
          <>
            But the app couldn&apos;t sync afterwards ({saved.syncError}). They&apos;re safe in the Sheet — press{" "}
            <strong>Sync from Sheet</strong> to bring them in. Don&apos;t save them again.
          </>
        ) : (
          "The dashboard is up to date."
        )}
      </p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={onMore}
          className="rounded-lg border border-[var(--border-hairline-strong)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--series-1)] hover:text-[var(--series-1)]"
        >
          Add more
        </button>
        <button type="button" onClick={onDone} className="rounded-lg bg-[var(--series-1)] px-4 py-2 text-xs font-semibold text-white">
          Done
        </button>
      </div>
    </div>
  );
}

type ImportState =
  | { kind: "idle" }
  | { kind: "reading" }
  | { kind: "read"; rows: EntryRow[]; pages: number; fileName: string; dueDate: string | null }
  | { kind: "error"; message: string; needsPassword?: boolean };

/**
 * Pick a statement, give its password if it has one, and preview what was
 * read before adding it to the grid. The PDF is read here, in the browser.
 *
 * A card bill is paid in one go, so every row from a statement shares one
 * paid date: it's set once here (the statement's due date to start with) and
 * each row can still be changed in the grid. Nothing that looks like a
 * non-expense is left out — those rows arrive flagged for you to review.
 */
function ImportPanel({
  existing,
  onImport,
  onCancel,
}: {
  existing: ExistingTransaction[];
  onImport: (rows: EntryRow[]) => void;
  onCancel: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [state, setState] = useState<ImportState>({ kind: "idle" });
  const [dropRecorded, setDropRecorded] = useState(false);
  const [paidDate, setPaidDate] = useState("");

  const read = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setState({ kind: "reading" });
    try {
      const { readStatementPdf, StatementPasswordError } = await import("@/lib/statement-pdf");
      try {
        const result = await readStatementPdf(file, password);
        setState({
          kind: "read",
          rows: result.lines.map((line) => rowFromStatement(line)),
          pages: result.pages,
          fileName: file.name,
          dueDate: result.dueDate,
        });
        setPaidDate(result.dueDate ?? "");
      } catch (error) {
        if (error instanceof StatementPasswordError) {
          setState({ kind: "error", message: error.message, needsPassword: true });
        } else {
          throw error;
        }
      }
    } catch {
      setState({ kind: "error", message: "Couldn't read that file as a PDF statement." });
    }
  };

  const preview = useMemo(() => {
    if (state.kind !== "read") return null;
    const credits = state.rows.filter((r) => r.source?.credit);
    const flagged = state.rows.filter((r) => r.source?.notExpense).length;
    const recorded = state.rows.filter((r) => findPossibleDuplicate(r, existing) !== null);
    const charges = state.rows.filter((r) => !r.source?.credit).reduce((s, r) => s + Number(r.amount), 0);
    const creditTotal = credits.reduce((s, r) => s + Number(r.amount), 0);
    const recordedKeys = new Set(recorded.map((r) => r.key));
    const kept = state.rows.filter((r) => !(dropRecorded && recordedKeys.has(r.key)));
    return { credits: credits.length, flagged, recorded: recorded.length, charges, creditTotal, kept };
  }, [state, existing, dropRecorded]);

  const field =
    "h-9 rounded-lg border border-[var(--border-hairline)] bg-white px-2.5 text-sm outline-none focus:border-[var(--series-1)]";

  return (
    <div className="shrink-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-page)] p-3">
      <form onSubmit={read} className="flex flex-wrap items-center gap-2">
        <input
          type="file"
          accept="application/pdf,.pdf"
          aria-label="Statement PDF"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setState({ kind: "idle" });
          }}
          className="max-w-full text-xs text-[var(--text-secondary)] file:mr-2 file:rounded-lg file:border file:border-[var(--border-hairline-strong)] file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[var(--text-secondary)]"
        />
        <input
          type="password"
          aria-label="Statement password"
          placeholder="PDF password, if any"
          autoComplete="off"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={cn(field, "w-48")}
        />
        <button
          type="submit"
          disabled={!file || state.kind === "reading"}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--series-1)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          {state.kind === "reading" && <Loader2 size={13} className="animate-spin" />}
          Read statement
        </button>
        <button type="button" onClick={onCancel} className="rounded-lg px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-white">
          Cancel
        </button>
        <span className="basis-full text-[11px] text-[var(--text-muted)]">
          Read on this device — the PDF and its password aren&apos;t uploaded anywhere.
        </span>
      </form>

      {state.kind === "error" && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-critical)]">
          <AlertCircle size={13} />
          {state.message}
          {state.needsPassword && " Enter it above and read again."}
        </p>
      )}

      {state.kind === "read" && preview && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--border-hairline)] pt-3 text-xs text-[var(--text-secondary)]">
          {state.rows.length === 0 ? (
            <span className="font-medium text-[var(--status-critical)]">
              No transaction lines found in {state.fileName}. This statement&apos;s layout may not be supported yet.
            </span>
          ) : (
            <>
              <span>
                <strong className="text-[var(--text-primary)]">{state.rows.length} lines</strong> from {state.pages} page
                {state.pages === 1 ? "" : "s"} · {formatCurrencyPrecise(preview.charges)} charges
                {preview.credits > 0 && <> · {formatCurrencyPrecise(preview.creditTotal)} credits</>}
              </span>
              {preview.flagged > 0 && (
                <span className="inline-flex items-center gap-1 font-medium text-amber-800">
                  <AlertCircle size={12} />
                  {preview.flagged} look{preview.flagged === 1 ? "s" : ""} like {preview.flagged === 1 ? "it isn't an expense" : "they aren't expenses"} — highlighted in the grid to review
                </span>
              )}
              <label className="inline-flex items-center gap-1.5">
                <span>Paid date for every row</span>
                <input
                  type="date"
                  aria-label="Paid date for every row from this statement"
                  value={paidDate}
                  onChange={(e) => setPaidDate(e.target.value)}
                  className={cn(field, "h-8 text-xs")}
                />
                {state.dueDate && paidDate === state.dueDate && (
                  <span className="text-[var(--text-muted)]">the statement&apos;s due date</span>
                )}
              </label>
              {preview.recorded > 0 && (
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={dropRecorded} onChange={(e) => setDropRecorded(e.target.checked)} className="h-3.5 w-3.5 accent-[var(--series-1)]" />
                  Leave out {preview.recorded} possibly already recorded
                </label>
              )}
              <button
                type="button"
                disabled={preview.kept.length === 0}
                onClick={() => onImport(preview.kept.map((r) => ({ ...r, paidDate })))}
                className="ml-auto rounded-lg bg-[var(--series-1)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                Add {preview.kept.length} to the grid
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
