"use client";

import type { ReactNode } from "react";
import { MapPin } from "lucide-react";
import { NO_AREA, groupByArea, type ItineraryItem } from "@/lib/itinerary";

interface AreaGroupsProps {
  items: ItineraryItem[];
  /**
   * `headed` is true when a heading above this row already names its area, so
   * the caller can drop the row's area chip rather than repeat it.
   */
  renderItem: (item: ItineraryItem, headed: boolean) => ReactNode;
}

/**
 * A list of items split into area sub-headings — "what do I still need while
 * I'm in Shinjuku", which is the question both the Unscheduled bucket and the
 * shopping list get asked on the ground.
 *
 * Headings are suppressed when everything lands in a single untagged bucket:
 * on a trip where nobody uses areas, a lone "No area" heading above the whole
 * list says nothing. One real area still gets its heading, because naming it
 * is the useful part.
 */
export function AreaGroups({ items, renderItem }: AreaGroupsProps) {
  const groups = groupByArea(items);
  const showHeadings = groups.length > 1 || (groups.length === 1 && groups[0].key !== NO_AREA);

  return (
    <>
      {groups.map((group) => (
        <div key={group.key}>
          {showHeadings && (
            <div className="flex items-center gap-1.5 border-t border-[var(--border-hairline)] bg-[var(--surface-page)] px-4 py-1.5">
              <MapPin size={11} className="shrink-0 text-[var(--series-5)]" />
              <h3 className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                {group.label}
              </h3>
              <span className="text-[11px] tabular-nums text-[var(--text-muted)]">{group.items.length}</span>
            </div>
          )}
          {/* Only a real area name counts as "headed" — under "No area" there
              is nothing to repeat, and the row has no chip to hide anyway. */}
          <ul>{group.items.map((item) => renderItem(item, showHeadings && group.key !== NO_AREA))}</ul>
        </div>
      ))}
    </>
  );
}
