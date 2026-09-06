"use client";

import { Check, MapPin, Trash2, UtensilsCrossed } from "lucide-react";
import {
  MEAL_LABEL,
  dayLabel,
  locationLabel,
  mapsUrl,
  timeLabel,
  type ItineraryItem,
} from "@/lib/itinerary";
import { cn } from "@/lib/utils";

interface ItemRowProps {
  item: ItineraryItem;
  onToggleDone: (item: ItineraryItem) => void;
  onRemove: (item: ItineraryItem) => void;
  /** The Food view groups by location or meal, where the date isn't otherwise shown. */
  showDay?: boolean;
}

/** One activity or meal: tick, time, title, notes, and its maps link. */
export function ItemRow({ item, onToggleDone, onRemove, showDay = false }: ItemRowProps) {
  const href = item.location ? mapsUrl(item.location) : null;

  return (
    <li className="group flex items-start gap-3 border-t border-[var(--border-hairline)] px-4 py-3">
      <button
        onClick={() => onToggleDone(item)}
        role="checkbox"
        aria-checked={item.done}
        aria-label={`Mark ${item.title} ${item.done ? "not done" : "done"}`}
        className={cn(
          // 28px target inside a 44px row — comfortably tappable on a phone.
          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors",
          item.done
            ? "border-transparent bg-[var(--series-2)] text-white"
            : "border-[var(--border-hairline-strong)] text-transparent hover:border-[var(--series-2)]",
        )}
      >
        <Check size={15} strokeWidth={3} />
      </button>

      <span className="w-16 shrink-0 pt-1 text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
        {item.startTime ? timeLabel(item.startTime) : "—"}
      </span>

      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "text-[15px] font-medium text-[var(--text-primary)]",
            item.done && "text-[var(--text-muted)] line-through",
          )}
        >
          {item.title}
        </p>

        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)]">
          {showDay && <span>{dayLabel(item.day)}</span>}
          {item.tag === "food" && (
            <span className="inline-flex items-center gap-1 font-medium text-[var(--series-3)]">
              <UtensilsCrossed size={12} />
              {item.mealKind ? MEAL_LABEL[item.mealKind] : "Food"}
            </span>
          )}
        </div>

        {item.notes && (
          <p className="mt-0.5 whitespace-pre-line text-xs text-[var(--text-secondary)]">{item.notes}</p>
        )}

        {href && item.location && (
          // target=_blank so the app is still here afterwards; noreferrer
          // because this is an external destination.
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[color-mix(in_srgb,var(--series-1)_10%,white)] px-2.5 text-xs font-semibold text-[var(--series-1)]"
          >
            <MapPin size={13} />
            {locationLabel(item.location)}
          </a>
        )}
      </div>

      <button
        onClick={() => onRemove(item)}
        aria-label={`Remove ${item.title}`}
        className="shrink-0 rounded p-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--status-critical)] focus:opacity-100 group-hover:opacity-100"
      >
        <Trash2 size={14} />
      </button>
    </li>
  );
}
