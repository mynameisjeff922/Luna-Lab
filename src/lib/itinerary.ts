/** Itinerary domain: trips, activities, and turning a location into a map link. */

import { parseIsoDate, toIsoDate } from "@/lib/payroll";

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
