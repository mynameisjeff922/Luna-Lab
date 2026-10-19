import "server-only";
import { getSupabase, selectAll, type ReadResult } from "@/lib/supabase";
import {
  rowToItem,
  rowToTrip,
  type ItineraryItem,
  type ItineraryItemRow,
  type Trip,
  type TripRow,
} from "@/lib/itinerary";

/**
 * Trips and their items, shared by GET /api/itinerary and the /itinerary
 * page, which renders them on the server so the board arrives filled in.
 * Server-only: it goes through the service-role client.
 */

export interface ItineraryData {
  trips: Trip[];
  items: ItineraryItem[];
}

export async function readItinerary(): Promise<ReadResult<ItineraryData>> {
  const supabase = getSupabase();

  // Both queries page. PostgREST caps a response at 1000 rows and gives no
  // sign that it truncated, so an unpaged select would quietly start dropping
  // items off the end of a long trip while the board carried on rendering.
  //
  // Each orders by id as a tiebreaker: sort_order and day both have ties, and
  // day is nullable besides. Paging over an unstable order can repeat a row on
  // one page and skip it on the next.
  const [trips, items] = await Promise.all([
    selectAll<TripRow>((from, to) =>
      supabase
        .from("trips")
        .select("id, name, start_date, end_date, notes, archived, sort_order")
        .order("sort_order")
        .order("id")
        .range(from, to),
    ),
    selectAll<ItineraryItemRow>((from, to) =>
      supabase
        .from("itinerary_items")
        .select(
          "id, trip_id, day, start_time, title, notes, location, map_url, area, tag, meal_kind, shops, done, sort_order",
        )
        .order("day")
        .order("id")
        .range(from, to),
    ),
  ]);

  if (trips.error) return { data: null, error: trips.error };
  if (items.error) return { data: null, error: items.error };

  return {
    data: { trips: trips.data.map(rowToTrip), items: items.data.map(rowToItem) },
    error: null,
  };
}
