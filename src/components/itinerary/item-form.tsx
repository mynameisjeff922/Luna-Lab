"use client";

import { useId } from "react";
import {
  ITEM_TAGS,
  MEAL_KINDS,
  MEAL_LABEL,
  TAG_LABEL,
  dayLabel,
  type ItemTag,
  type MealKind,
} from "@/lib/itinerary";
import { cn } from "@/lib/utils";
import { TimePicker } from "@/components/itinerary/time-picker";

export interface ItemDraft {
  title: string;
  /** "HH:MM" 24h, or "" for none. */
  startTime: string;
  location: string;
  mapUrl: string;
  area: string;
  notes: string;
  tag: ItemTag;
  mealKind: MealKind;
  /** yyyy-mm-dd, or "" for "not decided yet". */
  day: string;
}

export const EMPTY_DRAFT: ItemDraft = {
  title: "",
  startTime: "",
  location: "",
  mapUrl: "",
  area: "",
  notes: "",
  tag: "activity",
  mealKind: "meal",
  day: "",
};

/** A draft prefilled from an existing item, for editing it in place. */
export function draftFromItem(item: {
  title: string;
  startTime: string | null;
  location: string | null;
  mapUrl: string | null;
  area: string | null;
  notes: string;
  tag: ItemTag;
  mealKind: MealKind | null;
  day: string | null;
}): ItemDraft {
  return {
    title: item.title,
    startTime: item.startTime ?? "",
    location: item.location ?? "",
    mapUrl: item.mapUrl ?? "",
    area: item.area ?? "",
    notes: item.notes,
    tag: item.tag,
    mealKind: item.mealKind ?? "meal",
    day: item.day ?? "",
  };
}

interface ItemFormProps {
  draft: ItemDraft;
  onChange: (draft: ItemDraft) => void;
  onCancel: () => void;
  onSubmit: () => void;
  submitLabel: string;
  /** Areas already used on this trip, offered as suggestions. */
  areas: string[];
  /** When given, the form lets you pick (or clear) the day. */
  days?: string[];
  /** Food added from the Food view starts untagged by day and always is food. */
  lockTag?: boolean;
}

const INPUT =
  "h-10 rounded-xl border border-[var(--border-hairline)] bg-white px-3 text-sm outline-none focus:border-[var(--series-1)]";

const PLACEHOLDER: Record<ItemTag, string> = {
  activity: "Activity",
  food: "Restaurant or dish",
  shopping: "Something to buy",
};

/** The add/edit form for an activity or a meal. */
export function ItemForm({
  draft,
  onChange,
  onCancel,
  onSubmit,
  submitLabel,
  areas,
  days,
  lockTag = false,
}: ItemFormProps) {
  const listId = useId();
  const set = (patch: Partial<ItemDraft>) => onChange({ ...draft, ...patch });

  // A thing to buy has no day and no time — "buy a rice cooker in Akihabara"
  // is not a plan to do it at 2:30 on the 23rd. Those controls are hidden
  // rather than disabled, because an empty control you cannot use is just
  // clutter on a phone.
  const isShopping = draft.tag === "shopping";

  return (
    <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] bg-[var(--surface-page)] p-3">
      <input
        autoFocus
        value={draft.title}
        onChange={(e) => set({ title: e.target.value })}
        onKeyDown={(e) => e.key === "Enter" && onSubmit()}
        placeholder={PLACEHOLDER[draft.tag]}
        className={INPUT}
      />

      <div className="flex flex-wrap items-center gap-2">
        {!lockTag && (
          <div className="flex gap-1 rounded-xl border border-[var(--border-hairline)] bg-white p-1">
            {ITEM_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => set({ tag })}
                className={cn(
                  "min-h-[32px] rounded-lg px-3 text-xs font-semibold transition-colors",
                  draft.tag === tag ? "bg-[var(--series-1)] text-white" : "text-[var(--text-secondary)]",
                )}
              >
                {TAG_LABEL[tag]}
              </button>
            ))}
          </div>
        )}

        {draft.tag === "food" && (
          <select
            value={draft.mealKind}
            onChange={(e) => set({ mealKind: e.target.value as MealKind })}
            aria-label="Meal kind"
            className={cn(INPUT, "px-2")}
          >
            {MEAL_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {MEAL_LABEL[kind]}
              </option>
            ))}
          </select>
        )}
      </div>

      {days && !isShopping && (
        <label className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Day</span>
          <select
            value={draft.day}
            onChange={(e) => set({ day: e.target.value })}
            aria-label="Day"
            className={cn(INPUT, "px-2")}
          >
            {/* Undated is a first-class state: a place you want to eat at is
                not yet a plan to eat there on a particular day. */}
            <option value="">No day yet</option>
            {days.map((d) => (
              <option key={d} value={d}>
                {dayLabel(d)}
              </option>
            ))}
          </select>
        </label>
      )}

      {!isShopping && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Time</span>
          <TimePicker value={draft.startTime} onChange={(startTime) => set({ startTime })} />
        </div>
      )}

      <input
        value={draft.area}
        onChange={(e) => set({ area: e.target.value })}
        onKeyDown={(e) => e.key === "Enter" && onSubmit()}
        list={listId}
        placeholder="Area — Tokyo, Shinjuku…"
        className={INPUT}
      />
      <datalist id={listId}>
        {areas.map((a) => (
          <option key={a} value={a} />
        ))}
      </datalist>

      <input
        value={draft.location}
        onChange={(e) => set({ location: e.target.value })}
        onKeyDown={(e) => e.key === "Enter" && onSubmit()}
        placeholder={isShopping ? "Store name (optional)" : "Place name"}
        className={INPUT}
      />
      {/* Optional. With no link the name is searched on Google Maps, so
          filling either one is enough to get a working button. */}
      <input
        value={draft.mapUrl}
        onChange={(e) => set({ mapUrl: e.target.value })}
        onKeyDown={(e) => e.key === "Enter" && onSubmit()}
        placeholder="Google Maps link (optional)"
        inputMode="url"
        className={INPUT}
      />
      <textarea
        value={draft.notes}
        onChange={(e) => set({ notes: e.target.value })}
        placeholder="Notes (optional)"
        rows={2}
        className="resize-y rounded-xl border border-[var(--border-hairline)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--series-1)]"
      />

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-10 rounded-xl px-3 text-sm font-medium text-[var(--text-secondary)]"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onSubmit}
          className="h-10 rounded-xl bg-[var(--series-1)] px-4 text-sm font-semibold text-white"
        >
          {submitLabel}
        </button>
      </div>
    </div>
  );
}
