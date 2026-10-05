"use client";

import type { ReactNode } from "react";
import { Plus, UtensilsCrossed } from "lucide-react";
import {
  FOOD_GROUPINGS,
  NO_DATE,
  groupFood,
  isLeftover,
  type FoodGrouping,
  type ItineraryItem,
} from "@/lib/itinerary";
import { cn } from "@/lib/utils";
import { ItemRow } from "@/components/itinerary/item-row";
import { LeftoversBucket } from "@/components/itinerary/leftovers-bucket";

interface FoodViewProps {
  items: ItineraryItem[];
  grouping: FoodGrouping;
  onGroupingChange: (grouping: FoodGrouping) => void;
  onToggleDone: (item: ItineraryItem) => void;
  onRemove: (item: ItineraryItem) => void;
  onEdit: (item: ItineraryItem) => void;
  onDayChange: (item: ItineraryItem, day: string | null) => void;
  days: string[];
  editingId: string | null;
  renderEditor: () => ReactNode;
  /** null when the add form is closed. */
  adding: boolean;
  onStartAdd: () => void;
  renderAddForm: () => ReactNode;
}

/**
 * Everything tagged Food across the whole trip.
 *
 * Food is collected here rather than planned day by day: a place you want to
 * eat at is not yet a plan to eat there on the 14th. Items with no day sit in
 * their own group until one is chosen.
 */
export function FoodView({
  items,
  grouping,
  onGroupingChange,
  onToggleDone,
  onRemove,
  onEdit,
  onDayChange,
  days,
  editingId,
  renderEditor,
  adding,
  onStartAdd,
  renderAddForm,
}: FoodViewProps) {
  // Leftovers come out of the groups and into "For next time" at the bottom,
  // the same rule the Itinerary tab uses.
  const leftovers = items.filter((i) => i.tag === "food" && isLeftover(i, days));
  const groups = groupFood(
    items.filter((i) => !leftovers.includes(i)),
    grouping,
  );
  const total = groups.reduce((n, g) => n + g.items.length, 0) + leftovers.length;
  const undated = items.filter((i) => i.tag === "food" && i.day === null).length;

  const renderRow = (item: ItineraryItem, showDay: boolean) =>
    editingId === item.id ? (
      <li key={item.id}>{renderEditor()}</li>
    ) : (
      <ItemRow
        key={item.id}
        item={item}
        onToggleDone={onToggleDone}
        onRemove={onRemove}
        onEdit={onEdit}
        onDayChange={onDayChange}
        days={days}
        showDay={showDay}
      />
    );

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Group by</span>
        {FOOD_GROUPINGS.map((g) => (
          <button
            key={g.value}
            onClick={() => onGroupingChange(g.value)}
            className={cn(
              "min-h-[36px] rounded-lg border px-3 text-xs font-semibold transition-colors",
              g.value === grouping
                ? "border-transparent bg-[var(--series-3)] text-white"
                : "border-[var(--border-hairline)] bg-white/85 text-[var(--text-secondary)]",
            )}
          >
            {g.label}
          </button>
        ))}
        <span className="ml-auto text-xs text-[var(--text-muted)]">
          {total} {total === 1 ? "place" : "places"}
          {undated > 0 && ` · ${undated} undated`}
        </span>
      </div>

      <section className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-white/85 backdrop-blur">
        {adding ? (
          renderAddForm()
        ) : (
          <button
            onClick={onStartAdd}
            className="flex min-h-[44px] w-full items-center gap-1.5 px-4 text-sm font-medium text-[var(--text-secondary)] active:bg-[var(--surface-page)]"
          >
            <Plus size={15} />
            Add a place — a day is optional
          </button>
        )}
      </section>

      {groups.length === 0 && (
        <p className="rounded-2xl border border-dashed border-[var(--border-hairline-strong)] py-12 text-center text-sm text-[var(--text-muted)]">
          Nothing tagged Food yet — add a place above, or tag an activity as Food.
        </p>
      )}

      {groups.map((group) => (
        <section
          key={group.key}
          className={cn(
            "overflow-hidden rounded-2xl border bg-white/85 backdrop-blur",
            group.key === NO_DATE ? "border-dashed border-[var(--border-hairline-strong)]" : "border-[var(--border-hairline)]",
          )}
        >
          <div className="flex items-center gap-2 px-4 pb-2 pt-3">
            <UtensilsCrossed size={15} className="text-[var(--series-3)]" />
            <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--text-primary)]">
              {group.label}
            </h2>
            <span className="text-xs text-[var(--text-muted)]">{group.items.length}</span>
          </div>
          {/* The date is the group heading when grouping by date; every other
              grouping mixes days, so show it on the row instead. */}
          <ul>{group.items.map((item) => renderRow(item, grouping !== "date"))}</ul>
        </section>
      ))}

      <LeftoversBucket items={leftovers} renderItem={(item) => renderRow(item, true)} />
    </div>
  );
}
