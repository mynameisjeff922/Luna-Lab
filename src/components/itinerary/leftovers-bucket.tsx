"use client";

import type { ReactNode } from "react";
import { History } from "lucide-react";
import { LEFTOVERS_HINT, LEFTOVERS_LABEL, type ItineraryItem } from "@/lib/itinerary";

/**
 * The "For next time" bucket at the bottom of each view: unticked items the
 * trip has moved past (see `isLeftover`), kept as a list to start from on a
 * return visit. Rendered nowhere when it would be empty.
 */
export function LeftoversBucket({
  items,
  renderItem,
}: {
  items: ItineraryItem[];
  renderItem: (item: ItineraryItem) => ReactNode;
}) {
  if (items.length === 0) return null;

  return (
    <section className="overflow-hidden rounded-2xl border border-[color-mix(in_srgb,var(--series-7)_40%,white)] bg-white/85 backdrop-blur">
      <div className="flex items-center gap-2 bg-[color-mix(in_srgb,var(--series-7)_8%,white)] px-4 pb-2 pt-3">
        <History size={15} className="text-[var(--series-7)]" />
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">{LEFTOVERS_LABEL}</h2>
        <span className="text-xs text-[var(--text-muted)]">— {LEFTOVERS_HINT}</span>
        <span className="ml-auto text-xs text-[var(--text-muted)]">{items.length}</span>
      </div>
      <ul>{items.map((item) => renderItem(item))}</ul>
    </section>
  );
}
