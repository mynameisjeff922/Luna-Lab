"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A filter dropdown that picks several values at once: a checkbox per option,
 * with Select all and Clear all at the top.
 *
 * `value` is the selection: `null` means everything (no filter — what every
 * filter starts as), `[]` means nothing, otherwise the chosen options. Ticking
 * every option collapses back to `null`, so "all" has one spelling and a
 * caller can treat `null` as "don't filter" without comparing lists.
 */

export type MultiValue = string[] | null;

/** Whether `item` passes a multi-select filter. */
export function multiMatches(value: MultiValue, item: string): boolean {
  return value === null || value.includes(item);
}

interface MultiSelectProps {
  /** Shown when everything is selected, e.g. "All categories". */
  allLabel: string;
  /** Plural noun for a count, e.g. "categories" → "3 categories". */
  noun: string;
  options: string[];
  value: MultiValue;
  onChange: (value: MultiValue) => void;
  className?: string;
  /** Classes for the trigger, so each page can keep its own control height and radius. */
  buttonClassName?: string;
}

const SEARCH_FROM = 10;
/** The list's width (`w-64`), to decide which way it opens. */
const PANEL_WIDTH = 256;

export function MultiSelect({ allLabel, noun, options, value, onChange, className, buttonClassName }: MultiSelectProps) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // Open leftwards from the button's right edge when the list wouldn't fit to its right.
  const [alignRight, setAlignRight] = useState(false);
  const [query, setQuery] = useState("");

  // Close on a click or focus anywhere outside, and on Esc.
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const isChecked = (o: string) => multiMatches(value, o);

  const toggle = (o: string) => {
    const current = value ?? options;
    const next = current.includes(o) ? current.filter((v) => v !== o) : [...current, o];
    // Every option ticked is the same as no filter.
    onChange(options.every((opt) => next.includes(opt)) ? null : next);
  };

  const label =
    value === null
      ? allLabel
      : value.length === 0
        ? `No ${noun}`
        : value.length === 1
          ? value[0]
          : `${value.length} ${noun}`;

  const q = query.trim().toLowerCase();
  const shown = q ? options.filter((o) => o.toLowerCase().includes(q)) : options;

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${allLabel.replace(/^All /, "Filter by ")}: ${label}`}
        onClick={() => {
          const r = rootRef.current?.getBoundingClientRect();
          if (r) setAlignRight(r.left + PANEL_WIDTH > window.innerWidth - 8);
          setOpen((v) => !v);
        }}
        className={cn(
          "flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-xl border bg-[var(--surface-card)] px-3 text-left text-sm outline-none transition-colors hover:border-[var(--border-hairline-strong)] focus:border-[var(--series-1)]",
          value === null
            ? "border-[var(--border-hairline)] text-[var(--text-secondary)]"
            : "border-[var(--series-1)] text-[var(--text-primary)]",
          buttonClassName,
        )}
      >
        <span className="truncate">{label}</span>
        <ChevronDown size={14} className={cn("shrink-0 text-[var(--text-muted)] transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div
          className={cn(
            "absolute z-30 mt-1 w-64 max-w-[calc(100vw-2rem)] animate-pop-in rounded-xl border border-[var(--border-hairline-strong)] bg-white p-1.5 shadow-[var(--shadow-card-hover)]",
            alignRight ? "right-0 origin-top-right" : "left-0 origin-top-left",
          )}
        >
          <div className="flex items-center justify-between gap-2 px-1.5 pb-1.5 pt-0.5 text-xs">
            <button type="button" onClick={() => onChange(null)} className="font-semibold text-[var(--series-1)] hover:underline">
              Select all
            </button>
            <button type="button" onClick={() => onChange([])} className="font-semibold text-[var(--text-secondary)] hover:underline">
              Clear all
            </button>
          </div>
          {options.length >= SEARCH_FROM && (
            <label className="relative mb-1 block">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                aria-label={`Search ${noun}`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${noun}…`}
                className="h-8 w-full rounded-lg border border-[var(--border-hairline)] pl-7 pr-2 text-xs outline-none focus:border-[var(--series-1)]"
              />
            </label>
          )}
          <ul id={listId} role="listbox" aria-multiselectable="true" className="max-h-64 overflow-auto">
            {shown.map((o) => {
              const checked = isChecked(o);
              return (
                <li key={o} role="option" aria-selected={checked}>
                  <button
                    type="button"
                    onClick={() => toggle(o)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-[var(--text-primary)] hover:bg-[var(--surface-page)]"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                        checked ? "border-[var(--series-1)] bg-[var(--series-1)] text-white" : "border-[var(--border-hairline-strong)]",
                      )}
                    >
                      {checked && <Check size={11} strokeWidth={3} />}
                    </span>
                    <span className="truncate">{o}</span>
                  </button>
                </li>
              );
            })}
            {shown.length === 0 && <li className="px-2 py-1.5 text-xs text-[var(--text-muted)]">No matches</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
