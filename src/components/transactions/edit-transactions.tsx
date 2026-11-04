"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertCircle, Check, Loader2, X } from "lucide-react";
import {
  isChanged,
  rowProblems,
  toPayload,
  type EntryRow,
  type EntryVocabulary,
} from "@/lib/transaction-entry";
import { cn } from "@/lib/utils";
import { EntryGrid } from "@/components/transactions/entry-grid";

/**
 * Edit existing transactions in the same grid Add transactions uses — one
 * row, or several ticked in the table (four installments at once, say, with
 * the bulk bar setting their paid dates). Saving sends only the rows that
 * changed; PATCH /api/transactions finds each one's Sheet row by what it was
 * and writes just the changed cells, then syncs.
 *
 * Unlike adding, nothing is kept as a draft: an edit is a handful of changes
 * to rows that still exist, so closing simply asks before throwing them away.
 */

type Result = { changedRows: number; syncError: string | null };

interface EditTransactionsProps {
  /** The rows to edit, already built with `rowFromTransaction`. */
  initialRows: EntryRow[];
  vocab: EntryVocabulary;
  onClose: () => void;
}

export function EditTransactions({ initialRows, vocab, onClose }: EditTransactionsProps) {
  const router = useRouter();
  const [rows, setRows] = useState<EntryRow[]>(initialRows);
  const [showProblems, setShowProblems] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  // Rows taken out of the grid (the Removed group) are left as they are.
  const changed = rows.filter((r) => !r.removed && isChanged(r));
  const incomplete = changed.filter((r) => rowProblems(r).length > 0);

  const close = () => {
    if (saving) return;
    if (!result && changed.length > 0 && !window.confirm(`Discard changes to ${changed.length} transaction${changed.length === 1 ? "" : "s"}?`)) {
      return;
    }
    onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const save = async () => {
    if (saving) return;
    setShowProblems(true);
    setError(null);
    setNeedsAuth(false);
    if (changed.length === 0) {
      setError("Nothing has changed yet.");
      return;
    }
    if (incomplete.length > 0) {
      setError(`${incomplete.length} row${incomplete.length === 1 ? "" : "s"} still need${incomplete.length === 1 ? "s" : ""} the outlined fields.`);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ edits: changed.map((r) => ({ original: r.original, next: toPayload(r) })) }),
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
      setResult({ changedRows: data.changedRows, syncError: data.syncError });
      router.refresh();
    } catch {
      setError("Couldn't reach the server. Nothing was saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in bg-slate-900/40 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-transactions-title"
        className="flex min-h-0 w-full animate-dialog-in flex-col gap-3 bg-white p-4 shadow-2xl sm:rounded-2xl sm:p-5"
      >
        <header className="flex shrink-0 items-start justify-between gap-3">
          <div>
            <h2 id="edit-transactions-title" className="text-lg font-semibold text-[var(--text-primary)]">
              Edit {initialRows.length === 1 ? "transaction" : `${initialRows.length} transactions`}
            </h2>
            <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
              Changes are written to the same rows in your Google Sheet, then synced.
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

        {result ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <div
              className={cn(
                "flex h-12 w-12 items-center justify-center rounded-full",
                result.syncError ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600",
              )}
            >
              {result.syncError ? <AlertCircle size={22} /> : <Check size={22} />}
            </div>
            <p className="text-base font-semibold text-[var(--text-primary)]">
              Updated {result.changedRows} transaction{result.changedRows === 1 ? "" : "s"} in your Sheet
            </p>
            <p className="max-w-md text-sm text-[var(--text-secondary)]">
              {result.syncError ? (
                <>
                  But the app couldn&apos;t sync afterwards ({result.syncError}). The changes are in the Sheet — press{" "}
                  <strong>Sync from Sheet</strong> to bring them in.
                </>
              ) : (
                "The dashboard is up to date."
              )}
            </p>
            <button type="button" onClick={onClose} className="mt-2 rounded-lg bg-[var(--series-1)] px-4 py-2 text-xs font-semibold text-white">
              Done
            </button>
          </div>
        ) : (
          <>
            <EntryGrid rows={rows} onChange={setRows} vocab={vocab} existing={[]} showProblems={showProblems} mode="edit" />
            <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-3">
              {error ? (
                <span className="mr-auto inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-critical)]">
                  <AlertCircle size={13} />
                  {error}
                  {needsAuth && (
                    <Link href="/login?next=/dashboard/transactions" className="underline underline-offset-2">
                      Sign in
                    </Link>
                  )}
                </span>
              ) : (
                <span className="mr-auto text-xs text-[var(--text-muted)]">
                  {changed.length === 0
                    ? "No changes yet."
                    : `${changed.length} of ${initialRows.length} changed${incomplete.length > 0 ? ` · ${incomplete.length} not ready` : ""}`}
                </span>
              )}
              <button
                type="button"
                onClick={close}
                disabled={saving}
                className="rounded-lg px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-page)] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={save}
                disabled={saving || changed.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--series-1)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {saving && <Loader2 size={13} className="animate-spin" />}
                {saving ? "Saving…" : changed.length === 0 ? "Save changes" : `Save ${changed.length} change${changed.length === 1 ? "" : "s"}`}
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
