"use client";

import {
  HOURS_12,
  MERIDIEMS,
  joinTime,
  minuteOptionsFor,
  splitTime,
  type Meridiem,
} from "@/lib/itinerary";
import { cn } from "@/lib/utils";

interface TimePickerProps {
  /** "HH:MM" in 24h, or "" for no time. */
  value: string;
  onChange: (value: string) => void;
}

const SELECT =
  "h-10 rounded-xl border border-[var(--border-hairline)] bg-white px-2 text-sm outline-none focus:border-[var(--series-1)]";

/**
 * Hour, minute and AM/PM as three separate controls, so each can be changed on
 * its own. Only the minute is restricted — to :00 and :30.
 */
export function TimePicker({ value, onChange }: TimePickerProps) {
  const parts = splitTime(value);
  const minutes = minuteOptionsFor(value || null);

  // Editing any part of an empty time needs a base to build on; 9:00 AM is a
  // more useful starting point than midnight.
  const base = parts ?? { hour12: 9, minute: "00", meridiem: "AM" as Meridiem };
  const set = (next: Partial<typeof base>) => onChange(joinTime({ ...base, ...next }));

  return (
    <div className="flex items-center gap-1">
      <select
        value={parts ? String(parts.hour12) : ""}
        onChange={(e) => (e.target.value ? set({ hour12: Number(e.target.value) }) : onChange(""))}
        aria-label="Hour"
        className={cn(SELECT, "w-[68px]")}
      >
        <option value="">--</option>
        {HOURS_12.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>

      <span className="text-sm font-semibold text-[var(--text-muted)]">:</span>

      <select
        value={parts ? parts.minute : ""}
        onChange={(e) => set({ minute: e.target.value })}
        aria-label="Minute"
        disabled={!parts}
        className={cn(SELECT, "w-[68px] disabled:opacity-50")}
      >
        {!parts && <option value="">--</option>}
        {minutes.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>

      <select
        value={parts ? parts.meridiem : ""}
        onChange={(e) => set({ meridiem: e.target.value as Meridiem })}
        aria-label="AM or PM"
        disabled={!parts}
        className={cn(SELECT, "w-[72px] disabled:opacity-50")}
      >
        {!parts && <option value="">--</option>}
        {MERIDIEMS.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>

      {parts && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear time"
          className="ml-1 h-10 rounded-lg px-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--status-critical)]"
        >
          Clear
        </button>
      )}
    </div>
  );
}
