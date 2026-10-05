"use client";

import type { ReactNode } from "react";
import { Plus, ShoppingBag } from "lucide-react";
import { groupShopping, isLeftover, type ItineraryItem } from "@/lib/itinerary";
import { cn } from "@/lib/utils";
import { AreaGroups } from "@/components/itinerary/area-groups";
import { ItemRow } from "@/components/itinerary/item-row";
import { LeftoversBucket } from "@/components/itinerary/leftovers-bucket";

interface ShoppingViewProps {
  items: ItineraryItem[];
  /** The trip's days — only used to tell whether the trip is over. */
  days: string[];
  onToggleBought: (item: ItineraryItem) => void;
  onRemove: (item: ItineraryItem) => void;
  onEdit: (item: ItineraryItem) => void;
  editingId: string | null;
  renderEditor: () => ReactNode;
  adding: boolean;
  onStartAdd: () => void;
  renderAddForm: () => ReactNode;
}

/**
 * Everything tagged Shopping across the whole trip.
 *
 * Deliberately the plainest of the three views: a list you add to, and a tick
 * for whether you have bought it. No day, no time, no grouping control —
 * ticking something moves it into "Bought" at the bottom, which is the only
 * organisation a shopping list actually needs.
 */
export function ShoppingView({
  items,
  days,
  onToggleBought,
  onRemove,
  onEdit,
  editingId,
  renderEditor,
  adding,
  onStartAdd,
  renderAddForm,
}: ShoppingViewProps) {
  // Once the trip is over, whatever wasn't bought moves out of "To buy" and
  // into "For next time" at the bottom.
  const leftovers = items.filter((i) => i.tag === "shopping" && isLeftover(i, days));
  const groups = groupShopping(items.filter((i) => !leftovers.includes(i)));
  const total = groups.reduce((n, g) => n + g.items.length, 0) + leftovers.length;
  const bought = groups.find((g) => g.key === "bought")?.items.length ?? 0;

  // Shared by both branches below so a row renders identically whether it sits
  // under an area heading or in the flat Bought list.
  const renderRow = (item: ItineraryItem, headed = false) =>
    editingId === item.id ? (
      <li key={item.id}>{renderEditor()}</li>
    ) : (
      <ItemRow
        key={item.id}
        item={item}
        onToggleDone={onToggleBought}
        onRemove={onRemove}
        onEdit={onEdit}
        // No day picker and no time column: a shopping item is not scheduled,
        // so both would be permanently empty.
        showTime={false}
        showArea={!headed}
      />
    );

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-[var(--text-muted)]">
          {total === 0 ? "Nothing on the list yet" : `${bought} of ${total} bought`}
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
            Add something to buy
          </button>
        )}
      </section>

      {groups.length === 0 && (
        <p className="rounded-2xl border border-dashed border-[var(--border-hairline-strong)] py-12 text-center text-sm text-[var(--text-muted)]">
          Nothing to buy yet — add something above.
        </p>
      )}

      {groups.map((group) => (
        <section
          key={group.key}
          className={cn(
            "overflow-hidden rounded-2xl border bg-white/85 backdrop-blur",
            // Bought is visually settled rather than urgent: it is there to be
            // glanced at, not worked through.
            group.key === "bought"
              ? "border-dashed border-[var(--border-hairline-strong)]"
              : "border-[var(--border-hairline)]",
          )}
        >
          <div className="flex items-center gap-2 px-4 pb-2 pt-3">
            <ShoppingBag
              size={15}
              className={group.key === "bought" ? "text-[var(--text-muted)]" : "text-[var(--series-4)]"}
            />
            <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--text-primary)]">
              {group.label}
            </h2>
            <span className="text-xs text-[var(--text-muted)]">{group.items.length}</span>
          </div>
          {/* "To buy" is split by area, because the question you ask standing
              in Shinjuku is what you still need *here*. "Bought" stays flat:
              it is a record of what you already have, and you do not go
              looking through it by neighbourhood.

              renderRow is wrapped rather than passed to map by reference:
              Array.map hands the index in as the second argument, which would
              land in `headed` and strip the area chip off every row but the
              first. */}
          {group.key === "bought" ? (
            <ul>{group.items.map((item) => renderRow(item))}</ul>
          ) : (
            <AreaGroups items={group.items} renderItem={renderRow} />
          )}
        </section>
      ))}

      <LeftoversBucket items={leftovers} renderItem={(item) => renderRow(item)} />
    </div>
  );
}
