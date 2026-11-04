"use client";

import Link from "next/link";
import { startTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { logError } from "@/lib/log";

/**
 * What a route's error boundary shows instead of Next's bare crash page.
 *
 * In production Next replaces a server error's message with a generic one and
 * attaches a `digest`; the same digest is logged on the server (see
 * src/instrumentation.ts), so it's shown here as the reference to search for.
 */
export function ErrorPanel({
  error,
  reset,
  operation,
}: {
  error: Error & { digest?: string };
  reset: () => void;
  operation: string;
}) {
  useEffect(() => {
    logError(operation, error, { digest: error.digest });
  }, [error, operation]);

  const router = useRouter();
  // reset() alone only re-renders on the client, which can't fix a failed
  // server-component read; refreshing first re-runs it on the server.
  const retry = () =>
    startTransition(() => {
      router.refresh();
      reset();
    });

  return (
    <div className="flex min-h-[60vh] animate-page-in items-center justify-center px-4 py-10">
      <Card className="w-full max-w-md p-6 hover:shadow-[var(--shadow-card)]">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-critical)]" />
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">This page couldn’t load</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Something failed while loading it. Nothing was changed — trying again is safe.
            </p>
            {error.digest && (
              <p className="mt-3 break-all font-mono text-xs text-[var(--text-muted)]">Ref: {error.digest}</p>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={retry}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--sidebar-bg)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
              >
                <RotateCcw className="h-4 w-4" />
                Try again
              </button>
              <Link
                href="/"
                className="inline-flex items-center rounded-lg border border-[var(--border-hairline-strong)] px-3 py-1.5 text-sm font-medium text-[var(--text-primary)] hover:bg-black/5"
              >
                Home
              </Link>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
