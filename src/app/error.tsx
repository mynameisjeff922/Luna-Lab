"use client";

import { ErrorPanel } from "@/components/ui/error-panel";

/** Catches anything a page throws, app-wide; the root layout stays up. */
export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="min-h-screen bg-[var(--surface-page)]">
      <ErrorPanel error={error} reset={reset} operation="page" />
    </div>
  );
}
