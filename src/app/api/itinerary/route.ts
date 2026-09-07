import { NextResponse } from "next/server";
import { getSupabase, selectAll } from "@/lib/supabase";
import {
  isItemTag,
  isMealKind,
  parseShops,
  rowToItem,
  rowToTrip,
  type ItineraryItemRow,
  type TripRow,
} from "@/lib/itinerary";

/**
 * Trips and their activities. GET returns both in one round trip; the page
 * needs them together to render a trip's days.
 *
 * Writes are gated by src/middleware.ts.
 */

export const dynamic = "force-dynamic";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HH_MM = /^\d{2}:\d{2}$/;

export async function GET() {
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

  if (trips.error) return NextResponse.json({ error: trips.error.message }, { status: 500 });
  if (items.error) return NextResponse.json({ error: items.error.message }, { status: 500 });

  return NextResponse.json({
    trips: trips.data.map(rowToTrip),
    items: items.data.map(rowToItem),
  });
}

/** Create a trip (`kind: "trip"`) or an activity (`kind: "item"`). */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const supabase = getSupabase();

  if (body?.kind === "trip") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ error: "A trip name is required." }, { status: 400 });

    const row = {
      id: typeof body.id === "string" ? body.id : crypto.randomUUID(),
      name,
      start_date: isoOrNull(body.startDate),
      end_date: isoOrNull(body.endDate),
      sort_order: typeof body.sortOrder === "number" ? body.sortOrder : 0,
    };
    const { error } = await supabase.from("trips").insert(row);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: row.id });
  }

  if (body?.kind === "item") {
    const tripId = typeof body.tripId === "string" ? body.tripId : null;
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const day = isoOrNull(body.day);

    // `day` is optional: a place you want to go is not yet a plan to go there
    // on a particular date. Undated items live in the Unscheduled bucket (or
    // the Food view) until one is chosen.
    if (!tripId || !title) {
      return NextResponse.json({ error: "Expected { tripId, title }." }, { status: 400 });
    }

    const row = {
      id: typeof body.id === "string" ? body.id : crypto.randomUUID(),
      trip_id: tripId,
      day,
      start_time: typeof body.startTime === "string" && HH_MM.test(body.startTime) ? body.startTime : null,
      title,
      notes: typeof body.notes === "string" ? body.notes : "",
      location: trimmedOrNull(body.location),
      map_url: trimmedOrNull(body.mapUrl),
      area: trimmedOrNull(body.area),
      tag: isItemTag(body.tag) ? body.tag : "activity",
      // A meal kind only means anything on a food item; drop it otherwise so
      // it cannot linger if the item is later retagged.
      meal_kind: isItemTag(body.tag) && body.tag === "food" && isMealKind(body.mealKind) ? body.mealKind : null,
      // Same rule for shops, which only mean anything on a shopping item.
      // parseShops is the single gate: it drops non-objects and blank entries,
      // trims names, and caps the list, so nothing unvalidated reaches jsonb.
      shops: isItemTag(body.tag) && body.tag === "shopping" ? parseShops(body.shops) : [],
      sort_order: typeof body.sortOrder === "number" ? body.sortOrder : 0,
    };
    const { error } = await supabase.from("itinerary_items").insert(row);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: row.id });
  }

  return NextResponse.json({ error: "Expected kind 'trip' or 'item'." }, { status: 400 });
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : null;
  const patch = body?.patch as Record<string, unknown> | undefined;
  if (!id || !patch || typeof patch !== "object") {
    return NextResponse.json({ error: "Expected { kind, id, patch }." }, { status: 400 });
  }

  const supabase = getSupabase();

  if (body.kind === "trip") {
    const update: Record<string, unknown> = {};
    if (typeof patch.name === "string" && patch.name.trim()) update.name = patch.name.trim();
    if (patch.startDate === null || isoOrNull(patch.startDate)) update.start_date = isoOrNull(patch.startDate);
    if (patch.endDate === null || isoOrNull(patch.endDate)) update.end_date = isoOrNull(patch.endDate);
    if (typeof patch.notes === "string") update.notes = patch.notes;
    if (typeof patch.archived === "boolean") update.archived = patch.archived;

    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: "No updatable fields." }, { status: 400 });
    }
    const { error } = await supabase.from("trips").update(update).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const update: Record<string, unknown> = {};
  if (typeof patch.title === "string" && patch.title.trim()) update.title = patch.title.trim();
  if (typeof patch.notes === "string") update.notes = patch.notes;
  if (patch.location === null || typeof patch.location === "string") {
    update.location = trimmedOrNull(patch.location);
  }
  if (patch.mapUrl === null || typeof patch.mapUrl === "string") {
    update.map_url = trimmedOrNull(patch.mapUrl);
  }
  if (patch.area === null || typeof patch.area === "string") {
    update.area = trimmedOrNull(patch.area);
  }
  if (patch.startTime === null) update.start_time = null;
  else if (typeof patch.startTime === "string" && HH_MM.test(patch.startTime)) update.start_time = patch.startTime;
  // null is a real value here — it clears the date and returns the item to the
  // undated bucket — so it must be handled before the string check.
  if (patch.day === null) update.day = null;
  else if (typeof patch.day === "string" && ISO_DATE.test(patch.day)) update.day = patch.day;
  if (typeof patch.sortOrder === "number") update.sort_order = patch.sortOrder;
  // Validated through the same gate as the POST path, so a shop list cannot
  // enter the database by one route having looser rules than the other.
  if (patch.shops !== undefined) update.shops = parseShops(patch.shops);
  if (isItemTag(patch.tag)) {
    update.tag = patch.tag;
    // Retagging to anything but food clears the meal kind, keeping the DB
    // check constraint's rule (meal_kind only on food) true from the app side
    // too. Written as "not food" rather than naming the other tags, so adding
    // a fourth tag later cannot silently leave a stale meal kind behind.
    if (patch.tag !== "food") update.meal_kind = null;
    // Deliberately after the patch.shops handling above, so the tag wins: an
    // item that stops being shopping loses its shops even if the same request
    // tried to set them.
    if (patch.tag !== "shopping") update.shops = [];
  }
  if (patch.mealKind === null) update.meal_kind = null;
  else if (isMealKind(patch.mealKind)) update.meal_kind = patch.mealKind;
  if (typeof patch.done === "boolean") {
    update.done = patch.done;
    // Stamped on tick, cleared on untick, so done_at never describes a row
    // that is no longer done.
    update.done_at = patch.done ? new Date().toISOString() : null;
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "No updatable fields." }, { status: 400 });
  }
  const { error } = await supabase.from("itinerary_items").update(update).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/**
 * Deletes an activity. Trips are archived instead (PATCH { archived: true }) —
 * deleting one would cascade its whole itinerary away.
 */
export async function DELETE(req: Request) {
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : null;
  if (!id) return NextResponse.json({ error: "Expected { id }." }, { status: 400 });

  const { error } = await getSupabase().from("itinerary_items").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/** Trimmed text, or null for anything blank — so "" never becomes a real value. */
function trimmedOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function isoOrNull(value: unknown): string | null {
  return typeof value === "string" && ISO_DATE.test(value) ? value : null;
}
