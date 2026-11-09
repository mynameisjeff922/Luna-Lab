"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useIsBusy } from "@/components/layout/pending";

const STEP_MS = 60; // between one card and the next
const MAX_STEPS = 8; // later cards all start with the eighth
const DURATION_MS = 320;
const ROW_TOLERANCE = 24; // px: cards whose tops are this close share a row

/**
 * When a pending change lands (a new month from the server, or Insights
 * catching up with a new period or view), the cards whose content changed
 * fade up one after another in reading order: left to right, then top to
 * bottom. Cards that didn't change stay put, so switching Income/Expense
 * only replays the chart and table, not the KPIs above them.
 *
 * Changes are found with a MutationObserver that runs only while something is
 * pending, and cards are `[data-card]` (the shared Card, and the net worth hero
 * card). The animation is the Web Animations API with fill "backwards", so it
 * hides a card the moment its new content is in and leaves no transform behind
 * afterwards. Under reduced motion the cards fade without rising.
 */
export function BusyFrame({ children }: { children: ReactNode }) {
  const busy = useIsBusy();
  const rootRef = useRef<HTMLDivElement>(null);
  const observerRef = useRef<MutationObserver | null>(null);
  const changedRef = useRef<Set<Element>>(new Set());
  const runningRef = useRef<Animation[]>([]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    if (busy) {
      changedRef.current = new Set();
      const observer = new MutationObserver((records) => collect(records, root, changedRef.current));
      observer.observe(root, {
        subtree: true,
        childList: true,
        characterData: true,
        // The SVG attributes a chart's data changes; not class or style, which hovering changes.
        attributeFilter: ["d", "points", "width", "height", "x", "y", "cx", "cy"],
      });
      observerRef.current = observer;
      return;
    }

    const observer = observerRef.current;
    if (!observer) return;
    collect(observer.takeRecords(), root, changedRef.current);
    observer.disconnect();
    observerRef.current = null;
    runningRef.current.forEach((a) => a.cancel());
    runningRef.current = cascade(root, changedRef.current);
  }, [busy]);

  useEffect(
    () => () => {
      observerRef.current?.disconnect();
      runningRef.current.forEach((a) => a.cancel());
    },
    [],
  );

  return (
    <>
      <div ref={rootRef} aria-busy={busy}>
        {children}
      </div>
      <span className="sr-only" role="status">
        {busy ? "Loading…" : ""}
      </span>
    </>
  );
}

/** The outermost card inside `root` that holds `node`, if any. */
function outerCard(node: Node, root: Element): Element | null {
  let el = node instanceof Element ? node : node.parentElement;
  let found: Element | null = null;
  while (el && el !== root) {
    if (el.hasAttribute("data-card")) found = el;
    el = el.parentElement;
  }
  return found;
}

function collect(records: MutationRecord[], root: Element, changed: Set<Element>) {
  for (const record of records) {
    const card = outerCard(record.target, root);
    if (card) {
      changed.add(card);
      continue;
    }
    // A whole section was swapped (a remount): the cards are the added nodes.
    record.addedNodes.forEach((node) => {
      if (!(node instanceof Element)) return;
      if (node.hasAttribute("data-card")) changed.add(node);
      node.querySelectorAll("[data-card]").forEach((c) => {
        if (outerCard(c, root) === c) changed.add(c);
      });
    });
  }
}

function cascade(root: Element, changed: Set<Element>): Animation[] {
  const cards = [...changed].filter((c) => c.isConnected && root.contains(c));
  if (cards.length === 0) return [];

  // Reading order: rows by top edge (with a little tolerance), then left to right.
  const placed = cards.map((el) => ({ el, rect: el.getBoundingClientRect() }));
  placed.sort((a, b) =>
    Math.abs(a.rect.top - b.rect.top) > ROW_TOLERANCE ? a.rect.top - b.rect.top : a.rect.left - b.rect.left,
  );

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rise = reduced ? "0px" : "10px";
  const easing = getComputedStyle(document.documentElement).getPropertyValue("--ease-out").trim() || "ease-out";

  return placed.map(({ el }, i) =>
    el.animate(
      [
        { opacity: 0, translate: `0 ${rise}` },
        { opacity: 1, translate: "0 0" },
      ],
      { duration: DURATION_MS, delay: Math.min(i, MAX_STEPS) * STEP_MS, easing, fill: "backwards" },
    ),
  );
}
