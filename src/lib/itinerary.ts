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
  /** yyyy-mm-dd */
  day: string;
  /** "HH:MM", or null for an unscheduled activity. */
  startTime: string | null;
  title: string;
  notes: string;
  /** A place name or a pasted Google Maps URL. */
  location: string | null;
  tag: ItemTag;
  /** Only ever set on a food item; null on an activity. */
  mealKind: MealKind | null;
  done: boolean;
  sortOrder: number;
}

export interface ItineraryItemRow {
  id: string;
  trip_id: string;
  day: string;
  start_time: string | null;
  title: string;
  notes: string;
  location: string | null;
  tag: string;
  meal_kind: string | null;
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
  tag: isItemTag(r.tag) ? r.tag : "activity",
  mealKind: isMealKind(r.meal_kind) ? r.meal_kind : null,
  done: Boolean(r.done),
  sortOrder: r.sort_order,
});

/**
 * A Google Maps link for a location.
 *
 * Accepts either a place name or a Maps URL the user pasted from the share
 * sheet. A pasted URL is used as-is so it points at the exact pin; anything
 * else becomes a Maps search.
 *
 * The https form is deliberate: `geo:` is Android-only and `maps://` is
 * iOS-only, whereas both platforms intercept a maps.google.com https link and
 * open it in the installed app.
 */
export function mapsUrl(location: string): string | null {
  const value = location.trim();
  if (!value) return null;

  if (looksLikeUrl(value)) {
    // Only http(s) is honoured. A pasted "link" could otherwise be a
    // javascript: URL, which would run in the page when clicked.
    try {
      const parsed = new URL(value);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.toString();
    } catch {
      // Malformed — fall through and treat it as a search term.
    }
  }

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(value)}`;
}

/** Rough check so obvious URLs are treated as links rather than search text. */
export function looksLikeUrl(value: string): boolean {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value.trim());
}

/** Short label for the maps button: the place name, or the host for a URL. */
export function locationLabel(location: string): string {
  const value = location.trim();
  if (!looksLikeUrl(value)) return value;
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return value;
  }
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
  return Array.from(new Set(items.filter((i) => i.tripId === trip.id).map((i) => i.day))).sort();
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

export type ItemTag = "activity" | "food";
export const ITEM_TAGS: ItemTag[] = ["activity", "food"];

export type MealKind = "breakfast" | "lunch" | "dinner" | "snack";
export const MEAL_KINDS: MealKind[] = ["breakfast", "lunch", "dinner", "snack"];

export const TAG_LABEL: Record<ItemTag, string> = { activity: "Activity", food: "Food" };
export const MEAL_LABEL: Record<MealKind, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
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
 * The only start times an activity can have: every half hour.
 *
 * A <select> rather than <input type="time"> with step=1800, because step is
 * advisory — it moves the spinner arrows but a typed "14:07" still passes.
 * Restricting the options is the only way the increment actually holds.
 */
export const TIME_SLOTS: string[] = Array.from({ length: 48 }, (_, i) => {
  const h = Math.floor(i / 2);
  const m = i % 2 === 0 ? "00" : "30";
  return `${String(h).padStart(2, "0")}:${m}`;
});

/** True for a time already on the half-hour grid. */
export function isTimeSlot(time: string): boolean {
  return TIME_SLOTS.includes(time);
}

/**
 * The options to show for a stored value, keeping an off-grid time (set before
 * this rule existed, or by an API call) selectable rather than silently
 * rewriting it to the nearest slot the moment the row is edited.
 */
export function timeOptionsFor(current: string | null): string[] {
  if (current && !isTimeSlot(current)) return [current, ...TIME_SLOTS].sort();
  return TIME_SLOTS;
}

/* -------------------------------------------------------- carry-over ----- */

/** Today as yyyy-mm-dd in the app's timezone, not the device's. */
export function todayKey(now: Date = new Date()): string {
  return toIsoDate(todayInAppZone(now));
}

/**
 * Where an unfinished item from a past day should surface.
 *
 * Nothing is rewritten: the row keeps the day it was planned for, and this is
 * purely a display rule. Storing the move would overwrite what was originally
 * planned, and a timezone slip would then corrupt real dates with no way back.
 *
 * Target is the first day of the trip that has not already passed. A trip
 * entirely in the past has no such day, so its leftovers gather on its last
 * day rather than vanishing.
 */
export function carryOverTarget(days: string[], today: string = todayKey()): string | null {
  if (days.length === 0) return null;
  return days.find((d) => d >= today) ?? days[days.length - 1];
}

export interface DayPlan {
  day: string;
  /** Items actually planned for this day. */
  planned: ItineraryItem[];
  /** Unfinished leftovers from earlier days, shown here as backups. */
  carriedOver: ItineraryItem[];
}

/**
 * Lay a trip's items out over its days, rolling unfinished past items forward.
 *
 * An item is carried when its day has passed and it is not ticked. It is then
 * shown ONLY on the carry-over day — leaving it on its original day too would
 * double-count it and make "3 of 5 done" meaningless.
 */
export function planDays(days: string[], items: ItineraryItem[], today: string = todayKey()): DayPlan[] {
  const target = carryOverTarget(days, today);
  const isCarried = (i: ItineraryItem) => !i.done && i.day < today && days.includes(i.day) && i.day !== target;

  return days.map((day) => ({
    day,
    planned: sortItems(items.filter((i) => i.day === day && !isCarried(i))),
    carriedOver: day === target ? sortItems(items.filter(isCarried)) : [],
  }));
}

/* ------------------------------------------------------------- food ------ */

export type FoodGrouping = "date" | "location" | "meal";

export const FOOD_GROUPINGS: { value: FoodGrouping; label: string }[] = [
  { value: "date", label: "Date" },
  { value: "location", label: "Location" },
  { value: "meal", label: "Meal" },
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

  if (grouping === "location") {
    const buckets = new Map<string, ItineraryItem[]>();
    for (const item of food) {
      // Group on the readable label, so the same place pasted once as a name
      // and once as a Maps link does not split into two buckets by accident.
      const key = item.location ? locationLabel(item.location) : "No location";
      buckets.set(key, [...(buckets.get(key) ?? []), item]);
    }
    return [...buckets.entries()]
      .sort(([a], [b]) => (a === "No location" ? 1 : b === "No location" ? -1 : a.localeCompare(b)))
      .map(([key, items]) => ({ key, label: key, items: sortItems(items) }));
  }

  const days = [...new Set(food.map((i) => i.day))].sort();
  return days.map((day) => ({
    key: day,
    label: dayLabel(day),
    items: sortItems(food.filter((i) => i.day === day)),
  }));
}
