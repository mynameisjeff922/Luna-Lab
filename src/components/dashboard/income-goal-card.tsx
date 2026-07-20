"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Pencil, Target } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";

const STORAGE_KEY = "income-goal";
const DEFAULT_GOAL = 100_000;

const RADIUS = 40;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function IncomeGoalCard({ currentIncome }: { currentIncome: number }) {
  const [goal, setGoal] = useState(DEFAULT_GOAL);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(DEFAULT_GOAL));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = Number(stored);
      if (!Number.isNaN(parsed) && parsed > 0) setGoal(parsed);
    }
  }, []);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const commit = () => {
    const parsed = Number(draft.replace(/[^0-9.]/g, ""));
    if (!Number.isNaN(parsed) && parsed > 0) {
      setGoal(parsed);
      window.localStorage.setItem(STORAGE_KEY, String(parsed));
    }
    setEditing(false);
  };

  const progress = goal > 0 ? Math.min(currentIncome / goal, 1) : 0;
  const percent = Math.round(progress * 100);
  const ringColor = progress >= 1 ? "var(--status-good)" : "var(--series-5)";

  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--series-5)_12%,transparent)] text-[var(--series-5)]">
            <Target size={18} strokeWidth={2.25} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--text-secondary)]">Income goal</p>
            {editing ? (
              <div className="mt-0.5 flex items-center gap-1.5">
                <input
                  ref={inputRef}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && commit()}
                  onBlur={commit}
                  inputMode="decimal"
                  className="w-24 rounded-md border border-[var(--border-hairline-strong)] bg-transparent px-1.5 py-0.5 text-sm font-semibold tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--series-1)]"
                />
                <button onClick={commit} aria-label="Save goal" className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                  <Check size={14} />
                </button>
              </div>
            ) : (
              <p className="amount truncate text-base font-semibold text-[var(--text-primary)]">{formatCurrency(goal)}</p>
            )}
          </div>
        </div>
        {!editing && (
          <button
            onClick={() => {
              setDraft(String(goal));
              setEditing(true);
            }}
            aria-label="Edit income goal"
            className="shrink-0 rounded-md p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--gridline)] hover:text-[var(--text-primary)]"
          >
            <Pencil size={14} />
          </button>
        )}
      </div>

      <div className="relative mx-auto mt-2 h-[88px] w-[88px]">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="var(--gridline)" strokeWidth="9" />
          <circle
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            stroke={ringColor}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={`${CIRCUMFERENCE * progress} ${CIRCUMFERENCE}`}
            className="transition-[stroke-dasharray] duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-xl font-semibold tabular-nums text-[var(--text-primary)]">{percent}%</span>
        </div>
      </div>

      <p className="mt-2 text-center text-xs text-[var(--text-muted)]">
        <span className="amount">{formatCurrency(currentIncome)}</span> of{" "}
        <span className="amount">{formatCurrency(goal)}</span>
      </p>
    </Card>
  );
}
