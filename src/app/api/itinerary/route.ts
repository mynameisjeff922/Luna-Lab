import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import {
  isItemTag,
  isMealKind,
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

  const [trips, items] = await Promise.all([
    supabase.from("trips").select("id, name, start_date, end_date, notes, archived, sort_order").order("sort_order"),
    supabase
      .from("itinerary_items")
      .select("id, trip_id, day, start_time, title, notes, location, tag, meal_kind, done, sort_order")
      .order("day"),
  ]);

  if (trips.error) return NextResponse.json({ error: trips.error.message }, { status: 500 });
  if (items.error) return NextResponse.json({ error: items.error.message }, { status: 500 });

  return NextResponse.json({
    trips: (trips.data as TripRow[]).map(rowToTrip),
    items: (items.data as ItineraryItemRow[]).map(rowToItem),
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

    if (!tripId || !title || !day) {
      return NextResponse.json({ error: "Expected { tripId, title, day }." }, { status: 400 });
    }

    const row = {
      id: typeof body.id === "string" ? body.id : crypto.randomUUID(),
      trip_id: tripId,
      day,
      start_time: typeof body.startTime === "string" && HH_MM.test(body.startTime) ? body.startTime : null,
      title,
      notes: typeof body.notes === "string" ? body.notes : "",
      location: typeof body.location === "string" && body.location.trim() ? body.location.trim() : null,
      tag: isItemTag(body.tag) ? body.tag : "activity",
      // A meal kind only means anything on a food item; drop it otherwise so
      // it cannot linger if the item is later retagged.
      meal_kind: isItemTag(body.tag) && body.tag === "food" && isMealKind(body.mealKind) ? body.mealKind : null,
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
    update.location = typeof patch.location === "string" && patch.location.trim() ? patch.location.trim() : null;
  }
  if (patch.startTime === null) update.start_time = null;
  else if (typeof patch.startTime === "string" && HH_MM.test(patch.startTime)) update.start_time = patch.startTime;
  if (typeof patch.day === "string" && ISO_DATE.test(patch.day)) update.day = patch.day;
  if (typeof patch.sortOrder === "number") update.sort_order = patch.sortOrder;
  if (isItemTag(patch.tag)) {
    update.tag = patch.tag;
    // Retagging to an activity clears the meal kind, keeping the DB check
    // constraint's rule (meal_kind only on food) true from the app side too.
    if (patch.tag === "activity") update.meal_kind = null;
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

function isoOrNull(value: unknown): string | null {
  return typeof value === "string" && ISO_DATE.test(value) ? value : null;
}
