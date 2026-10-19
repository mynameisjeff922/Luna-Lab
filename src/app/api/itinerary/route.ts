import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { serverError } from "@/lib/api-errors";
import { isItemTag, isMealKind, parseShops, type ItemTag, type MealKind } from "@/lib/itinerary";
import { readItinerary } from "@/lib/itinerary-server";
import { badRequest, hhmm, idBody, idField, isoDate, lenient, parse, readBody, text, trimmedOrNull } from "@/lib/validate";
import { z } from "zod";

/**
 * Trips and their activities. GET returns both in one round trip; the page
 * needs them together to render a trip's days.
 *
 * Writes are gated by src/middleware.ts.
 */

export const dynamic = "force-dynamic";

const itemTag = z.custom<ItemTag>(isItemTag);
const mealKind = z.custom<MealKind>(isMealKind);
/** Free text that may be cleared: a string (trimmed, blank → null) or null. */
const clearableText = z.string().nullable();

const tripCreate = z.object({
  kind: z.literal("trip"),
  name: z.string({ error: "A trip name is required." }).trim().min(1, { error: "A trip name is required." }),
  // Sent by the client so a retried create can't make a second row.
  id: lenient(idField),
  startDate: lenient(isoDate),
  endDate: lenient(isoDate),
  sortOrder: lenient(z.number()),
});

const itemCreate = z.object({
  kind: z.literal("item"),
  tripId: z.string({ error: "Expected { tripId, title }." }).min(1, { error: "Expected { tripId, title }." }),
  title: z.string({ error: "Expected { tripId, title }." }).trim().min(1, { error: "Expected { tripId, title }." }),
  id: lenient(idField),
  // `day` is optional: a place you want to go is not yet a plan to go there
  // on a particular date. Undated items live in the Unscheduled bucket (or
  // the Food view) until one is chosen.
  day: lenient(isoDate),
  startTime: lenient(hhmm),
  notes: lenient(z.string()),
  location: lenient(z.string()),
  mapUrl: lenient(z.string()),
  area: lenient(z.string()),
  tag: lenient(itemTag),
  mealKind: lenient(mealKind),
  // Anything; parseShops is the only gate into that column (see below).
  shops: z.unknown().optional(),
  sortOrder: lenient(z.number()),
});

const tripPatch = z.object({
  name: lenient(text),
  startDate: lenient(isoDate.nullable()),
  endDate: lenient(isoDate.nullable()),
  notes: lenient(z.string()),
  archived: lenient(z.boolean()),
});

const itemPatch = z.object({
  title: lenient(text),
  notes: lenient(z.string()),
  location: lenient(clearableText),
  mapUrl: lenient(clearableText),
  area: lenient(clearableText),
  startTime: lenient(hhmm.nullable()),
  // null is a real value here — it clears the date and returns the item to
  // the undated bucket — so it is accepted alongside a date, not dropped.
  day: lenient(isoDate.nullable()),
  sortOrder: lenient(z.number()),
  shops: z.unknown().optional(),
  tag: lenient(itemTag),
  mealKind: lenient(mealKind.nullable()),
  done: lenient(z.boolean()),
});

const itineraryPatch = z.object(
  { kind: z.unknown().optional(), id: idField, patch: z.record(z.string(), z.unknown()) },
  { error: "Expected { kind, id, patch }." },
);

export async function GET() {
  const { data, error } = await readItinerary();
  if (error) return serverError("GET /api/itinerary", error);
  return NextResponse.json(data);
}

/** Create a trip (`kind: "trip"`) or an activity (`kind: "item"`). */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const supabase = getSupabase();

  if (body?.kind === "trip") {
    const trip = parse(tripCreate, body);
    if (!trip.ok) return trip.response;
    const t = trip.data;

    const row = {
      id: t.id ?? crypto.randomUUID(),
      name: t.name,
      start_date: t.startDate ?? null,
      end_date: t.endDate ?? null,
      sort_order: t.sortOrder ?? 0,
    };
    const { error } = await supabase.from("trips").insert(row);
    if (error) return serverError("POST /api/itinerary", error);
    return NextResponse.json({ ok: true, id: row.id });
  }

  if (body?.kind === "item") {
    const item = parse(itemCreate, body);
    if (!item.ok) return item.response;
    const i = item.data;
    const tag = i.tag ?? "activity";

    const row = {
      id: i.id ?? crypto.randomUUID(),
      trip_id: i.tripId,
      day: i.day ?? null,
      start_time: i.startTime ?? null,
      title: i.title,
      notes: i.notes ?? "",
      location: trimmedOrNull(i.location),
      map_url: trimmedOrNull(i.mapUrl),
      area: trimmedOrNull(i.area),
      tag,
      // A meal kind only means anything on a food item; drop it otherwise so
      // it cannot linger if the item is later retagged.
      meal_kind: tag === "food" ? (i.mealKind ?? null) : null,
      // Same rule for shops, which only mean anything on a shopping item.
      // parseShops is the single gate: it drops non-objects and blank entries,
      // trims names, and caps the list, so nothing unvalidated reaches jsonb.
      shops: tag === "shopping" ? parseShops(i.shops) : [],
      sort_order: i.sortOrder ?? 0,
    };
    const { error } = await supabase.from("itinerary_items").insert(row);
    if (error) return serverError("POST /api/itinerary", error);
    return NextResponse.json({ ok: true, id: row.id });
  }

  return badRequest("Expected kind 'trip' or 'item'.");
}

export async function PATCH(req: Request) {
  const body = await readBody(req, itineraryPatch);
  if (!body.ok) return body.response;
  const { kind, id } = body.data;

  const supabase = getSupabase();

  if (kind === "trip") {
    // Every field is lenient, so this can't fail; it only drops invalid fields.
    const patch = tripPatch.parse(body.data.patch);
    const update: Record<string, unknown> = {};
    if (patch.name !== undefined) update.name = patch.name;
    if (patch.startDate !== undefined) update.start_date = patch.startDate;
    if (patch.endDate !== undefined) update.end_date = patch.endDate;
    if (patch.notes !== undefined) update.notes = patch.notes;
    if (patch.archived !== undefined) update.archived = patch.archived;

    if (Object.keys(update).length === 0) return badRequest("No updatable fields.");
    const { error } = await supabase.from("trips").update(update).eq("id", id);
    if (error) return serverError("PATCH /api/itinerary", error);
    return NextResponse.json({ ok: true });
  }

  const patch = itemPatch.parse(body.data.patch);
  const update: Record<string, unknown> = {};
  if (patch.title !== undefined) update.title = patch.title;
  if (patch.notes !== undefined) update.notes = patch.notes;
  if (patch.location !== undefined) update.location = trimmedOrNull(patch.location);
  if (patch.mapUrl !== undefined) update.map_url = trimmedOrNull(patch.mapUrl);
  if (patch.area !== undefined) update.area = trimmedOrNull(patch.area);
  if (patch.startTime !== undefined) update.start_time = patch.startTime;
  if (patch.day !== undefined) update.day = patch.day;
  if (patch.sortOrder !== undefined) update.sort_order = patch.sortOrder;
  // Validated through the same gate as the POST path, so a shop list cannot
  // enter the database by one route having looser rules than the other.
  if (patch.shops !== undefined) update.shops = parseShops(patch.shops);
  if (patch.tag !== undefined) {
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
  if (patch.mealKind !== undefined) update.meal_kind = patch.mealKind;
  if (patch.done !== undefined) {
    update.done = patch.done;
    // Stamped on tick, cleared on untick, so done_at never describes a row
    // that is no longer done.
    update.done_at = patch.done ? new Date().toISOString() : null;
  }

  if (Object.keys(update).length === 0) return badRequest("No updatable fields.");
  const { error } = await supabase.from("itinerary_items").update(update).eq("id", id);
  if (error) return serverError("PATCH /api/itinerary", error);
  return NextResponse.json({ ok: true });
}

/**
 * Deletes an activity. Trips are archived instead (PATCH { archived: true }) —
 * deleting one would cascade its whole itinerary away.
 */
export async function DELETE(req: Request) {
  const body = await readBody(req, idBody, "Expected { id }.");
  if (!body.ok) return body.response;
  const { id } = body.data;

  const { error } = await getSupabase().from("itinerary_items").delete().eq("id", id);
  if (error) return serverError("DELETE /api/itinerary", error);
  return NextResponse.json({ ok: true });
}

