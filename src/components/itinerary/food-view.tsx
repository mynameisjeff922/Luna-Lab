"use client";

import { UtensilsCrossed } from "lucide-react";
import {
  FOOD_GROUPINGS,
  groupFood,
  type FoodGrouping,
  type ItineraryItem,
} from "@/lib/itinerary";
import { cn } from "@/lib/utils";
import { ItemRow } from "@/components/itinerary/item-row";

interface FoodViewProps {
  items: ItineraryItem[];
  grouping: FoodGrouping;
  onGroupingChange: (grouping: FoodGrouping) => void;
  onToggleDone: (item: ItineraryItem) => void;
  onRemove: (item: ItineraryItem) => void;
}

/** Everything tagged Food across the whole trip, bucketed however you ask. */
export function FoodView({ items, grouping, onGroupingChange, onToggleDone, onRemove }: FoodViewProps) {
  const groups = groupFood(items, grouping);
  const total = groups.reduce((n, g) => n + g.items.length, 0);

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
        </span>
      </div>

      {groups.length === 0 && (
        <p className="rounded-2xl border border-dashed border-[var(--border-hairline-strong)] py-12 text-center text-sm text-[var(--text-muted)]">
          Nothing tagged Food yet — tag an activity as Food when you add it.
        </p>
      )}

      {groups.map((group) => (
        <section
          key={group.key}
          className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-white/85 backdrop-blur"
        >
          <div className="flex items-center gap-2 px-4 pb-2 pt-3">
            <UtensilsCrossed size={15} className="text-[var(--series-3)]" />
            <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--text-primary)]">
              {group.label}
            </h2>
            <span className="text-xs text-[var(--text-muted)]">{group.items.length}</span>
          </div>
          <ul>
            {group.items.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                onToggleDone={onToggleDone}
                onRemove={onRemove}
                // The date is the group heading when grouping by date; every
                // other grouping mixes days, so show it on the row instead.
                showDay={grouping !== "date"}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
