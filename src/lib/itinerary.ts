/** Itinerary domain: trips, activities, and turning a location into a map link. */

import { parseIsoDate, toIsoDate } from "@/lib/payroll";
import { todayInAppZone } from "@/lib/tasks";

export interface Trip {
  id: string;
  name: string;
  /** yyyy-mm-dd, or null while still being planned. */
  startDate: string | null;
  endDate: string | null;
  notes: string;
  archived: boolean;
  sortOrder: number;
}

export interface TripRow {
  id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  notes: string;
  archived: boolean;
  sort_order: number;
}

export const rowToTrip = (r: TripRow): Trip => ({
  id: r.id,
  name: r.name,
  startDate: r.start_date,
  endDate: r.end_date,
  notes: r.notes ?? "",
  archived: r.archived,
  sortOrder: r.sort_order,
});

export interface ItineraryItem {
  id: string;
  tripId: string;
  /** yyyy-mm-dd, or null for something you want to do but haven't dated yet. */
  day: string | null;
  /** "HH:MM", or null for an unscheduled activity. */
  startTime: string | null;
  title: string;
  notes: string;
  /** The place's name, e.g. "Ichiran Shinjuku". */
  location: string | null;
  /** A Google Maps URL pasted from the share sheet, if there is one. */
  mapUrl: string | null;
  /** Free-text geo tag: "Tokyo", "Shinjuku". Grouped on, not linked. */
  area: string | null;
  tag: ItemTag;
  /** Only ever set on a food item; null on an activity. */
  mealKind: MealKind | null;
  /**
   * Up to three places to buy this, in the order you'd try them. Only ever
   * populated on a shopping item; always an array, never null.
   */
  shops: Shop[];
  done: boolean;
  sortOrder: number;
}

/**
 * One place you might buy something: a name, a pasted Maps link, or both.
 *
 * The same pair `location` and `map_url` form for an activity, so `shopLink`
 * resolves it with exactly the same rules.
 */
export interface Shop {
  name: string | null;
  url: string | null;
}

/** Three is plenty to try on foot, and the cap the DB constraint enforces. */
export const MAX_SHOPS = 3;

export interface ItineraryItemRow {
  id: string;
  trip_id: string;
  day: string | null;
  start_time: string | null;
  title: string;
  notes: string;
  location: string | null;
  map_url: string | null;
  area: string | null;
  tag: string;
  meal_kind: string | null;
  /** jsonb — arrives as whatever was stored, so it is parsed, not cast. */
  shops: unknown;
  done: boolean;
  sort_order: number;
}

export const rowToItem = (r: ItineraryItemRow): ItineraryItem => ({
  id: r.id,
  tripId: r.trip_id,
  day: r.day,
  // Postgres `time` comes back as "HH:MM:SS"; the UI only ever shows HH:MM.
  startTime: r.start_time ? r.start_time.slice(0, 5) : null,
  title: r.title,
  notes: r.notes ?? "",
  location: r.location,
  mapUrl: r.map_url,
  area: r.area,
  tag: isItemTag(r.tag) ? r.tag : "activity",
  mealKind: isMealKind(r.meal_kind) ? r.meal_kind : null,
  shops: parseShops(r.shops),
  done: Boolean(r.done),
  sortOrder: r.sort_order,
});

/**
 * Read a `shops` value back out of jsonb.
 *
 * Postgres guarantees this is an array of at most three, and nothing more —
 * the elements themselves could be anything, so every one is checked rather
 * than cast. Junk is dropped instead of throwing: a malformed row should cost
 * you one shop button, not the whole itinerary page.
 */
export function parseShops(value: unknown): Shop[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((entry): Shop | null => {
      if (typeof entry !== "object" || entry === null) return null;
      const { name, url } = entry as { name?: unknown; url?: unknown };
      const shop: Shop = {
        name: typeof name === "string" && name.trim() ? name.trim() : null,
        url: typeof url === "string" && url.trim() ? url.trim() : null,
      };
      // An entry with neither is not a shop, just a blank row that got saved.
      return shop.name || shop.url ? shop : null;
    })
    .filter((s): s is Shop => s !== null)
    .slice(0, MAX_SHOPS);
}

/**
 * The maps button for one shop. Delegates to itemMapLink, because a shop is
 * the same name/link pair an activity's location and map_url already form —
 * including the rule that a non-http(s) scheme is discarded rather than
 * reaching an href.
 */
export function shopLink(shop: Shop): MapLink | null {
  return itemMapLink({ location: shop.name, mapUrl: shop.url });
}

/**
 * The http(s) form of a URL, or null for anything else.
 *
 * Only http/https is honoured: a pasted "link" could otherwise be a
 * `javascript:` URL, which would run in the page when clicked.
 */
export function httpUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/**
 * A Google Maps search for a place name.
 *
 * The https form is deliberate: `geo:` is Android-only and `maps://` is
 * iOS-only, whereas both platforms intercept a maps.google.com https link and
 * open it in the installed app.
 */
export function mapsSearchUrl(name: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name.trim())}`;
}

/** Rough check so obvious URLs are treated as links rather than search text. */
export function looksLikeUrl(value: string): boolean {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value.trim());
}

/** Hostname of a URL, for labelling a link that has no name beside it. */
export function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export interface MapLink {
  href: string;
  label: string;
}

/**
 * The maps button for an item: where it goes, and what it says.
 *
 * The pasted link wins when there is one, because it points at the exact pin;
 * otherwise the name is searched. A link with a scheme other than http(s) is
 * discarded rather than trusted, falling back to searching the name — and if
 * there is no name either, the item simply gets no button.
 */
export function itemMapLink(item: { location: string | null; mapUrl: string | null }): MapLink | null {
  const name = item.location?.trim() ?? "";
  const href = item.mapUrl ? httpUrl(item.mapUrl) : null;

  if (href) return { href, label: name || hostLabel(href) };
  if (name) return { href: mapsSearchUrl(name), label: name };
  return null;
}

/** How an item is labelled when grouping food by place. */
export function placeLabel(item: { location: string | null; mapUrl: string | null }): string {
  return itemMapLink(item)?.label ?? "No location";
}

/**
 * The days a trip spans. Falls back to the days its activities land on when
 * the trip has no dates yet, so a half-planned trip still renders.
 */
export function tripDays(trip: Trip, items: ItineraryItem[]): string[] {
  if (trip.startDate && trip.endDate) {
    const days: string[] = [];
    const end = parseIsoDate(trip.endDate);
    for (let d = parseIsoDate(trip.startDate); d <= end; d.setDate(d.getDate() + 1)) {
      days.push(toIsoDate(d));
    }
    return days;
  }
  return Array.from(
    new Set(
      items
        .filter((i) => i.tripId === trip.id)
        .map((i) => i.day)
        .filter((d): d is string => d !== null),
    ),
  ).sort();
}

/** Timed activities first in clock order, then untimed ones by their own order. */
export function sortItems(items: ItineraryItem[]): ItineraryItem[] {
  return [...items].sort((a, b) => {
    if (a.startTime && b.startTime) return a.startTime.localeCompare(b.startTime);
    if (a.startTime) return -1;
    if (b.startTime) return 1;
    return a.sortOrder - b.sortOrder;
  });
}

/** "Fri, Sep 12" */
export function dayLabel(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

/** "2:30 PM" from "14:30". */
export function timeLabel(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${period}`;
}

/** Nights between the dates, for the trip summary. */
export function tripNights(trip: Trip): number | null {
  if (!trip.startDate || !trip.endDate) return null;
  const ms = parseIsoDate(trip.endDate).getTime() - parseIsoDate(trip.startDate).getTime();
  return Math.max(0, Math.round(ms / 86_400_000));
}

/* ---------------------------------------------------------------- tags --- */

export type ItemTag = "activity" | "food" | "shopping";
export const ITEM_TAGS: ItemTag[] = ["activity", "food", "shopping"];

/** Just the two: a sit-down meal, or something grabbed on the way. */
export type MealKind = "meal" | "snack";
export const MEAL_KINDS: MealKind[] = ["meal", "snack"];

export const TAG_LABEL: Record<ItemTag, string> = {
  activity: "Activity",
  food: "Food",
  shopping: "Shopping",
};
export const MEAL_LABEL: Record<MealKind, string> = {
  meal: "Meal",
  snack: "Snack",
};

export function isItemTag(value: unknown): value is ItemTag {
  return typeof value === "string" && (ITEM_TAGS as string[]).includes(value);
}

export function isMealKind(value: unknown): value is MealKind {
  return typeof value === "string" && (MEAL_KINDS as string[]).includes(value);
}

/* ------------------------------------------------------- time (30 min) --- */

/**
 * Start times are picked as three parts — hour, minute, AM/PM — so each can be
 * changed on its own, the way <input type="time"> behaves.
 *
 * Only the MINUTE is constrained, to :00 and :30. Doing this with
 * <input type="time" step="1800"> would not hold: step only moves the spinner
 * arrows, and a typed "14:07" still passes validation.
 */
export const HOURS_12 = Array.from({ length: 12 }, (_, i) => i + 1);
export const MINUTES = ["00", "30"];
export type Meridiem = "AM" | "PM";
export const MERIDIEMS: Meridiem[] = ["AM", "PM"];

export interface TimeParts {
  hour12: number;
  minute: string;
  meridiem: Meridiem;
}

/** Split "14:30" into { hour12: 2, minute: "30", meridiem: "PM" }. */
export function splitTime(time: string): TimeParts | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!m) return null;
  const h = Number(m[1]);
  if (h > 23 || Number(m[2]) > 59) return null;
  return {
    hour12: h % 12 === 0 ? 12 : h % 12,
    minute: m[2],
    meridiem: h >= 12 ? "PM" : "AM",
  };
}

/** The inverse: 2, "30", "PM" -> "14:30". */
export function joinTime({ hour12, minute, meridiem }: TimeParts): string {
  const base = hour12 % 12;
  const h = meridiem === "PM" ? base + 12 : base;
  return `${String(h).padStart(2, "0")}:${minute}`;
}

/**
 * Minute options for a stored value. An existing off-grid minute (a row saved
 * before this rule, or written by an API call) stays selectable, so opening
 * the editor cannot silently round someone's 9:20 to 9:30.
 */
export function minuteOptionsFor(current: string | null): string[] {
  const parts = current ? splitTime(current) : null;
  if (parts && !MINUTES.includes(parts.minute)) return [...MINUTES, parts.minute].sort();
  return MINUTES;
}

/* -------------------------------------------------------- carry-over ----- */

/** Today as yyyy-mm-dd in the app's timezone, not the device's. */
export function todayKey(now: Date = new Date()): string {
  return toIsoDate(todayInAppZone(now));
}

export interface DayPlan {
  day: string;
  /** Items planned for this day that are done, or whose day hasn't passed. */
  planned: ItineraryItem[];
}

export interface TripPlan {
  days: DayPlan[];
  /**
   * Unfinished items the trip has moved past, gathered in one bucket after
   * the last day rather than piled onto a real day. See `isLeftover`.
   */
  leftovers: ItineraryItem[];
}

/** Heading for the leftovers bucket, shared by all three views. */
export const LEFTOVERS_LABEL = "For next time";
export const LEFTOVERS_HINT = "not done this trip";

/** True once the trip's last day is behind us. */
export function isTripOver(days: string[], today: string = todayKey()): boolean {
  return days.length > 0 && days[days.length - 1] < today;
}

/**
 * Whether an unticked item belongs in the "For next time" bucket.
 *
 * - A dated item whose day has passed is a leftover as soon as that day ends,
 *   even mid-trip.
 * - Anything else — undated ideas, food, the shopping list, and items dated
 *   outside the trip — is still a live option until the trip is over, and
 *   only becomes a leftover then. Mid-trip, "no day yet" means "maybe
 *   tomorrow", not "skipped".
 * - Shopping ignores its day entirely: it is never scheduled, and a day left
 *   over from before it was retagged means nothing here.
 *
 * Purely a display rule — nothing is rewritten. Ticking a leftover returns it
 * to wherever it normally shows.
 */
export function isLeftover(item: ItineraryItem, days: string[], today: string = todayKey()): boolean {
  if (item.done) return false;
  if (isTripOver(days, today)) return true;
  if (item.tag === "shopping") return false;
  return item.day !== null && days.includes(item.day) && item.day < today;
}

/**
 * Lay a trip's items out over its days, pulling leftovers out into a
 * separate bucket after the last day.
 *
 * Nothing is rewritten: a leftover keeps the day it was planned for, and this
 * is purely a display rule. Storing the move would overwrite what was
 * originally planned, and a timezone slip would then corrupt real dates with
 * no way back.
 *
 * A leftover is shown ONLY in the bucket — leaving it on its original day too
 * would double-count it and make "3 of 5 done" meaningless.
 *
 * The bucket holds what this tab shows: items on the day board (activities and
 * dated food) plus unscheduled activities. Undated food and the shopping list
 * get the same bucket in their own views instead.
 */
export function planDays(days: string[], items: ItineraryItem[], today: string = todayKey()): TripPlan {
  // Shopping is excluded by tag rather than by having no day, because an item
  // retagged to Shopping keeps whatever day it used to have. Filtering here
  // rather than clearing that day on write means retagging is reversible: tag
  // it back and it returns to the day it was planned for.
  const dated = items.filter(
    (i): i is ItineraryItem & { day: string } => i.day !== null && i.tag !== "shopping",
  );
  const onBoard = (i: ItineraryItem) => i.tag !== "shopping" && i.day !== null && days.includes(i.day);
  const unscheduled = (i: ItineraryItem) => i.tag === "activity" && (i.day === null || !days.includes(i.day));

  return {
    days: days.map((day) => ({
      day,
      planned: sortItems(dated.filter((i) => i.day === day && !isLeftover(i, days, today))),
    })),
    leftovers: sortItems(items.filter((i) => (onBoard(i) || unscheduled(i)) && isLeftover(i, days, today))),
  };
}

/* ------------------------------------------------------------- food ------ */

/** Label for food with no day chosen yet. Sorted last in every grouping. */
export const NO_DATE = "No date yet";

export type FoodGrouping = "date" | "location" | "meal" | "area";

export const FOOD_GROUPINGS: { value: FoodGrouping; label: string }[] = [
  { value: "date", label: "Date" },
  { value: "location", label: "Location" },
  { value: "meal", label: "Type" },
  { value: "area", label: "Area" },
];

export interface FoodGroup {
  key: string;
  label: string;
  items: ItineraryItem[];
}

/** Food items for a trip, bucketed by the chosen grouping. */
export function groupFood(items: ItineraryItem[], grouping: FoodGrouping): FoodGroup[] {
  const food = items.filter((i) => i.tag === "food");

  if (grouping === "meal") {
    // Fixed order so the list reads like a day of eating, not alphabetically.
    const order: (MealKind | "unset")[] = [...MEAL_KINDS, "unset"];
    return order
      .map((kind) => ({
        key: kind,
        label: kind === "unset" ? "Unspecified" : MEAL_LABEL[kind],
        items: sortItems(food.filter((i) => (i.mealKind ?? "unset") === kind)),
      }))
      .filter((g) => g.items.length > 0);
  }

  if (grouping === "area") {
    return groupByArea(food);
  }

  if (grouping === "location") {
    // Group on the readable label, so the same place pasted once as a name
    // and once as a Maps link does not split into two buckets by accident.
    return bucketBy(food, placeLabel, "No location");
  }

  return bucketBy(food, (i) => i.day ?? NO_DATE, NO_DATE).map((g) => ({
    ...g,
    label: g.key === NO_DATE ? NO_DATE : dayLabel(g.key),
  }));
}

/** Bucket items by a key, sorting the "missing" bucket last. */
function bucketBy(
  items: ItineraryItem[],
  keyOf: (item: ItineraryItem) => string,
  emptyKey: string,
): FoodGroup[] {
  const buckets = new Map<string, ItineraryItem[]>();
  for (const item of items) {
    const key = keyOf(item);
    buckets.set(key, [...(buckets.get(key) ?? []), item]);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => (a === emptyKey ? 1 : b === emptyKey ? -1 : a.localeCompare(b)))
    .map(([key, group]) => ({ key, label: key, items: sortItems(group) }));
}

/** Label for an item with no area yet. Sorted last, the same way NO_DATE is. */
export const NO_AREA = "No area";

/**
 * Items bucketed by area, alphabetically, with the untagged ones last.
 *
 * One definition, used by the Food view's Area grouping, the Unscheduled
 * bucket and the shopping list — "Shinjuku" must mean the same bucket in all
 * three, and area is free text, so the trimming rule has to live in one place.
 */
export function groupByArea(items: ItineraryItem[]): FoodGroup[] {
  return bucketBy(items, (i) => i.area?.trim() || NO_AREA, NO_AREA);
}

/** Areas already used on a trip, for the add/edit form's suggestions. */
export function tripAreas(items: ItineraryItem[]): string[] {
  return [...new Set(items.map((i) => i.area?.trim()).filter((a): a is string => Boolean(a)))].sort();
}

/* --------------------------------------------------------- shopping ------ */

/**
 * The shopping list, split into what you still need and what you already have.
 *
 * There is deliberately no "group by" control here, unlike the Food view.
 * A shopping list has exactly one question — have I bought this yet — and the
 * answer is the grouping. Bought items sort below rather than disappearing, so
 * you can see what you already picked up without untick-and-retick.
 *
 * A group with nothing in it is dropped rather than rendered empty: an empty
 * "Bought" heading on a fresh list is noise, and the view shows its own empty
 * state when there is nothing at all.
 */
export function groupShopping(items: ItineraryItem[]): FoodGroup[] {
  const shopping = items.filter((i) => i.tag === "shopping");

  return [
    { key: "to-buy", label: "To buy", items: sortItems(shopping.filter((i) => !i.done)) },
    { key: "bought", label: "Bought", items: sortItems(shopping.filter((i) => i.done)) },
  ].filter((g) => g.items.length > 0);
}
