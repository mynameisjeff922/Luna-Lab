"use client";

import { Check, MapPin, Pencil, Trash2, UtensilsCrossed } from "lucide-react";
import {
  MEAL_LABEL,
  dayLabel,
  itemMapLink,
  shopLink,
  timeLabel,
  type ItineraryItem,
  type MapLink,
} from "@/lib/itinerary";
import { cn } from "@/lib/utils";

interface ItemRowProps {
  item: ItineraryItem;
  onToggleDone: (item: ItineraryItem) => void;
  onRemove: (item: ItineraryItem) => void;
  onEdit: (item: ItineraryItem) => void;
  /** The Food view groups by location or meal, where the date isn't otherwise shown. */
  showDay?: boolean;
  /** Shopping items have no time, so the column would be a permanent dash. */
  showTime?: boolean;
  /** Off under an area heading, where the chip would just repeat it. */
  showArea?: boolean;
  /** When given, the row offers a day picker — used to schedule undated food. */
  days?: string[];
  onDayChange?: (item: ItineraryItem, day: string | null) => void;
}

/** One activity or meal: tick, time, title, notes, area, and its maps link. */
export function ItemRow({
  item,
  onToggleDone,
  onRemove,
  onEdit,
  showDay = false,
  showTime = true,
  showArea = true,
  days,
  onDayChange,
}: ItemRowProps) {
  // A shopping item carries its places in `shops`; everything else carries one
  // in location/map_url. Both resolve through the same rules, so a shop with
  // only a name still gets a working search link and a `javascript:` URL still
  // gets discarded rather than reaching an href.
  const shopLinks = item.shops
    .map((shop, index) => ({ link: shopLink(shop), index }))
    .filter((s): s is { link: MapLink; index: number } => s.link !== null);

  const map = itemMapLink(item);

  return (
    <li className="group flex items-start gap-3 border-t border-[var(--border-hairline)] px-4 py-3">
      <button
        onClick={() => onToggleDone(item)}
        role="checkbox"
        aria-checked={item.done}
        aria-label={`Mark ${item.title} ${item.done ? "not done" : "done"}`}
        className={cn(
          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors",
          item.done
            ? "border-transparent bg-[var(--series-2)] text-white"
            : "border-[var(--border-hairline-strong)] text-transparent hover:border-[var(--series-2)]",
        )}
      >
        <Check size={15} strokeWidth={3} />
      </button>

      {showTime && (
        <span className="w-16 shrink-0 pt-1 text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
          {item.startTime ? timeLabel(item.startTime) : "—"}
        </span>
      )}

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
          {showDay && <span>{item.day ? dayLabel(item.day) : "No day yet"}</span>}
          {item.tag === "food" && (
            <span className="inline-flex items-center gap-1 font-medium text-[var(--series-3)]">
              <UtensilsCrossed size={12} />
              {item.mealKind ? MEAL_LABEL[item.mealKind] : "Food"}
            </span>
          )}
          {showArea && item.area && (
            <span className="rounded-full bg-[color-mix(in_srgb,var(--series-5)_14%,white)] px-2 py-0.5 font-medium text-[var(--series-5)]">
              {item.area}
            </span>
          )}
        </div>

        {item.notes && (
          <p className="mt-0.5 whitespace-pre-line text-xs text-[var(--text-secondary)]">{item.notes}</p>
        )}

        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {/* Shops in the order you'd try them, so when the first place is out
              of stock the next is already a tap away. Numbered only when
              there is more than one — a lone "1" badge says nothing. */}
          {shopLinks.map(({ link, index }) => (
            <a
              key={index}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[color-mix(in_srgb,var(--series-1)_10%,white)] px-2.5 text-xs font-semibold text-[var(--series-1)]"
            >
              {shopLinks.length > 1 && (
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--series-1)] text-[9px] font-bold text-white">
                  {index + 1}
                </span>
              )}
              <MapPin size={13} />
              {link.label}
            </a>
          ))}

          {map && (
            // target=_blank so the app is still here afterwards; noreferrer
            // because this is an external destination.
            <a
              href={map.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[color-mix(in_srgb,var(--series-1)_10%,white)] px-2.5 text-xs font-semibold text-[var(--series-1)]"
            >
              <MapPin size={13} />
              {map.label}
            </a>
          )}

          {days && onDayChange && (
            <select
              value={item.day ?? ""}
              onChange={(e) => onDayChange(item, e.target.value || null)}
              aria-label={`Day for ${item.title}`}
              className="h-9 rounded-lg border border-[var(--border-hairline)] bg-white px-2 text-xs font-medium text-[var(--text-secondary)] outline-none focus:border-[var(--series-1)]"
            >
              <option value="">No day yet</option>
              {days.map((d) => (
                <option key={d} value={d}>
                  {dayLabel(d)}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Always visible on a phone: there is no hover on touch, so hiding these
          behind group-hover would make edit and delete unreachable there. */}
      <div className="flex shrink-0 gap-0.5 transition-opacity sm:opacity-0 sm:focus-within:opacity-100 sm:group-hover:opacity-100">
        <button
          onClick={() => onEdit(item)}
          aria-label={`Edit ${item.title}`}
          className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--series-1)]"
        >
          <Pencil size={14} />
        </button>
        <button
          onClick={() => onRemove(item)}
          aria-label={`Remove ${item.title}`}
          className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--status-critical)]"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </li>
  );
}
