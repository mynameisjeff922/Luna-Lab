"use client";

import { useId } from "react";
import {
  ITEM_TAGS,
  MAX_SHOPS,
  MEAL_KINDS,
  MEAL_LABEL,
  TAG_LABEL,
  dayLabel,
  type ItemTag,
  type MealKind,
  type Shop,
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
  /**
   * Shopping only: up to three places to try, in order. Always MAX_SHOPS
   * entries long while editing — blanks are stripped on save — so each row
   * can be edited independently without the array shifting under it.
   */
  shops: ShopDraft[];
}

export interface ShopDraft {
  name: string;
  url: string;
}

const EMPTY_SHOPS = (): ShopDraft[] => Array.from({ length: MAX_SHOPS }, () => ({ name: "", url: "" }));

/** Drop blank rows and collapse the holes, which is what actually gets saved. */
export function filledShops(shops: ShopDraft[]): { name: string | null; url: string | null }[] {
  return shops
    .map((s) => ({ name: s.name.trim() || null, url: s.url.trim() || null }))
    .filter((s) => s.name || s.url)
    .slice(0, MAX_SHOPS);
}

/**
 * Spread, never handed out directly — `{ ...EMPTY_DRAFT }` shares this one
 * `shops` array with every draft made from it. Nothing here mutates a shop
 * row in place (setShop and filledShops both map to fresh arrays), and nothing
 * should start: an in-place write would silently edit every future draft too.
 */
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
  shops: EMPTY_SHOPS(),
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
  shops: Shop[];
}): ItemDraft {
  const shops = EMPTY_SHOPS();
  // Padded back out to MAX_SHOPS so the stored list (which has no blanks) and
  // the editable list (which is fixed-length) stay separate concerns.
  item.shops.slice(0, MAX_SHOPS).forEach((s, i) => {
    shops[i] = { name: s.name ?? "", url: s.url ?? "" };
  });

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
    shops,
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

  // Guaranteed MAX_SHOPS long by EMPTY_SHOPS and draftFromItem, but normalised
  // here too so a hand-built draft can never index past the end mid-render.
  const shops: ShopDraft[] = EMPTY_SHOPS().map((blank, i) => draft.shops[i] ?? blank);
  const hasContent = (s: ShopDraft) => Boolean(s.name.trim() || s.url.trim());

  // Only the next empty row is offered, so the form is one field for the
  // common case and grows only if you actually want alternatives.
  let visibleShops = 1;
  while (visibleShops < MAX_SHOPS && hasContent(shops[visibleShops - 1])) visibleShops += 1;

  const setShop = (index: number, patch: Partial<ShopDraft>) =>
    onChange({ ...draft, shops: shops.map((s, i) => (i === index ? { ...s, ...patch } : s)) });

  /**
   * Retagging must not quietly bin the place you already typed. A shopping
   * item keeps its places in `shops`; every other tag keeps one in
   * location/map_url. Switching between them carries the first entry across,
   * so tagging a restaurant Shopping and back again still knows the restaurant.
   */
  const changeTag = (tag: ItemTag) => {
    if (tag === draft.tag) return;

    if (tag === "shopping" && !shops.some(hasContent) && (draft.location.trim() || draft.mapUrl.trim())) {
      const seeded = EMPTY_SHOPS();
      seeded[0] = { name: draft.location, url: draft.mapUrl };
      onChange({ ...draft, tag, shops: seeded, location: "", mapUrl: "" });
      return;
    }

    if (draft.tag === "shopping" && !draft.location.trim() && !draft.mapUrl.trim() && hasContent(shops[0])) {
      onChange({ ...draft, tag, location: shops[0].name, mapUrl: shops[0].url, shops: EMPTY_SHOPS() });
      return;
    }

    set({ tag });
  };

  return (
    <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] bg-[var(--surface-page)] p-3">
      <input
        aria-label="Title"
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
                onClick={() => changeTag(tag)}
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
        aria-label="Area"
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

      {isShopping ? (
        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Where to buy it — tried in order
          </span>

          {shops.slice(0, visibleShops).map((shop, i) => (
            <div
              key={i}
              className="flex flex-col gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-white p-2"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--surface-page)] text-[11px] font-bold text-[var(--text-secondary)]">
                  {i + 1}
                </span>
                <input
                  aria-label={`Shop ${i + 1} name`}
                  value={shop.name}
                  onChange={(e) => setShop(i, { name: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && onSubmit()}
                  placeholder={i === 0 ? "Shop name" : "Another shop to try"}
                  className={cn(INPUT, "min-w-0 flex-1")}
                />
              </div>
              {/* Optional. With no link the name is searched on Google Maps,
                  so filling either one is enough to get a working button. */}
              <input
                aria-label={`Shop ${i + 1} Google Maps link`}
                value={shop.url}
                onChange={(e) => setShop(i, { url: e.target.value })}
                onKeyDown={(e) => e.key === "Enter" && onSubmit()}
                placeholder="Google Maps link (optional)"
                inputMode="url"
                className={INPUT}
              />
            </div>
          ))}

          {visibleShops < MAX_SHOPS && (
            <p className="text-[11px] text-[var(--text-muted)]">
              Fill this one in to add another — up to {MAX_SHOPS}.
            </p>
          )}
        </div>
      ) : (
        <>
          <input
            aria-label="Place name"
            value={draft.location}
            onChange={(e) => set({ location: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && onSubmit()}
            placeholder="Place name"
            className={INPUT}
          />
          {/* Optional. With no link the name is searched on Google Maps, so
              filling either one is enough to get a working button. */}
          <input
            aria-label="Google Maps link"
            value={draft.mapUrl}
            onChange={(e) => set({ mapUrl: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && onSubmit()}
            placeholder="Google Maps link (optional)"
            inputMode="url"
            className={INPUT}
          />
        </>
      )}
      <textarea
        aria-label="Notes"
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
