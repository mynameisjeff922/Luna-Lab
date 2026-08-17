"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle, Check, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

type Result = { added: number; after: number } | null;

/**
 * Re-imports transactions from the Google Sheet, which is still where they're
 * entered. Reports the row delta rather than a bare "done" so a sync that
 * silently found nothing new is visible instead of looking like success.
 */
export function SyncTransactionsButton() {
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState<Result>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);

  const sync = async () => {
    if (syncing) return;
    setSyncing(true);
    setError(null);
    setResult(null);
    setNeedsAuth(false);

    try {
      const res = await fetch("/api/transactions/sync", { method: "POST" });
      const data = await res.json().catch(() => null);

      if (res.status === 401) {
        setNeedsAuth(true);
        setError("Sign in to sync.");
        return;
      }
      if (!res.ok) {
        setError(data?.error ?? "Sync failed.");
        return;
      }

      setResult({ added: data.added, after: data.after });
      // Pull the freshly synced rows into the server-rendered page.
      router.refresh();
    } catch {
      setError("Couldn't reach the server.");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {result && (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-good-text)]">
          <Check size={13} />
          {result.added === 0
            ? `Up to date — ${result.after} transactions`
            : result.added > 0
              ? `Added ${result.added} — ${result.after} total`
              : `Removed ${Math.abs(result.added)} — ${result.after} total`}
        </span>
      )}
      {error && (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-critical)]">
          <AlertCircle size={13} />
          {error}
          {needsAuth && (
            <Link href="/login?next=/dashboard/transactions" className="underline underline-offset-2">
              Sign in
            </Link>
          )}
        </span>
      )}
      <button
        onClick={sync}
        disabled={syncing}
        title="Re-import transactions from the Google Sheet"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline-strong)] bg-white px-3 py-1.5",
          "text-xs font-semibold text-[var(--text-secondary)] shadow-sm transition-colors",
          "hover:border-[var(--series-1)] hover:text-[var(--series-1)] disabled:opacity-60",
        )}
      >
        <RefreshCw size={13} className={syncing ? "animate-spin" : undefined} />
        {syncing ? "Syncing…" : "Sync from Sheet"}
      </button>
    </div>
  );
}
