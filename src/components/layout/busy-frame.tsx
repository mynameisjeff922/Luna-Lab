"use client";

import type { ReactNode } from "react";
import { useIsBusy } from "@/components/layout/pending";

/**
 * The page area's "working on it" state: a slim bar pinned to the top of the
 * content and the page dimmed a little (both in globals.css, `.busy-bar` and
 * `[data-busy]`), so a click that takes a moment visibly did something.
 */
export function BusyFrame({ children }: { children: ReactNode }) {
  const busy = useIsBusy();
  return (
    <>
      <div className="sticky top-0 z-30 h-0" aria-hidden>
        {busy && <div className="busy-bar" />}
      </div>
      <div data-busy={busy} aria-busy={busy}>
        {children}
      </div>
      <span className="sr-only" role="status">
        {busy ? "Loading…" : ""}
      </span>
    </>
  );
}
