"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";

/**
 * "Working on it" for the dashboard pages.
 *
 * A month change re-renders the page on the server, which takes a moment, and
 * a period switch on Insights recomputes every chart. Without a signal the
 * button presses and then nothing seems to happen, which reads as a missed
 * click. The control shows a spinner while it's in flight (the month chip,
 * the period filter), and when it lands the shell's BusyFrame fades the cards
 * that changed in one by one, left to right, top to bottom.
 *
 * Two sources feed it: `useBusyNavigation()` for server navigations (a React
 * transition, pending until the new page has rendered) and `useBusySignal()`
 * for client work a component defers itself (`useDeferredValue`).
 */
interface PendingContextValue {
  busy: boolean;
  startNavigation: (url: string) => void;
  setSignal: (id: symbol, busy: boolean) => void;
}

const PendingContext = createContext<PendingContextValue | null>(null);

export function PendingProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [navigating, startTransition] = useTransition();
  const [signals, setSignals] = useState<ReadonlySet<symbol>>(() => new Set());

  const startNavigation = useCallback(
    (url: string) => startTransition(() => router.push(url, { scroll: false })),
    [router],
  );
  const setSignal = useCallback((id: symbol, on: boolean) => {
    setSignals((prev) => {
      if (prev.has(id) === on) return prev;
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ busy: navigating || signals.size > 0, startNavigation, setSignal }),
    [navigating, signals, startNavigation, setSignal],
  );
  return <PendingContext.Provider value={value}>{children}</PendingContext.Provider>;
}

export function useIsBusy() {
  return useContext(PendingContext)?.busy ?? false;
}

/**
 * `push(url)` navigates inside a transition; `pending` stays true until the
 * new page has rendered. Outside the shell it still works, with its own
 * transition, so a component never depends on where it's rendered.
 */
export function useBusyNavigation() {
  const ctx = useContext(PendingContext);
  const router = useRouter();
  const [localPending, startTransition] = useTransition();
  const [target, setTarget] = useState<string | null>(null);
  const shellBusy = ctx?.busy ?? false;
  const pending = ctx ? shellBusy && target !== null : localPending;

  // Forget the target once the navigation has landed.
  useEffect(() => {
    if (!pending) setTarget(null);
  }, [pending]);

  const push = useCallback(
    (url: string) => {
      setTarget(url);
      if (ctx) ctx.startNavigation(url);
      else startTransition(() => router.push(url, { scroll: false }));
    },
    [ctx, router],
  );
  return { push, pending, target };
}

/** Reports client-side work (e.g. a stale deferred value) to the shell, so BusyFrame cascades the result in. */
export function useBusySignal(busy: boolean) {
  const setSignal = useContext(PendingContext)?.setSignal;
  const [id] = useState(() => Symbol("busy"));
  useEffect(() => {
    setSignal?.(id, busy);
  }, [setSignal, id, busy]);
  useEffect(() => () => setSignal?.(id, false), [setSignal, id]);
}
