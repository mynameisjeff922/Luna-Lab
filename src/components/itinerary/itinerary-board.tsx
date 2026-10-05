"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Archive, CalendarDays, CornerDownRight, Inbox, JapaneseYen, Plus } from "lucide-react";
import {
  dayLabel,
  planDays,
  todayKey,
  tripAreas,
  tripDays,
  tripNights,
  type FoodGrouping,
  type ItineraryItem,
  type Trip,
} from "@/lib/itinerary";
import { cn } from "@/lib/utils";
import { AreaGroups } from "@/components/itinerary/area-groups";
import { FoodView } from "@/components/itinerary/food-view";
import { ShoppingView } from "@/components/itinerary/shopping-view";
import { YenConverter } from "@/components/itinerary/yen-converter";
import { ItemRow } from "@/components/itinerary/item-row";
import {
  EMPTY_DRAFT,
  ItemForm,
  draftFromItem,
  filledShops,
  type ItemDraft,
} from "@/components/itinerary/item-form";

const JSON_HEADERS = { "Content-Type": "application/json" };

type View = "plan" | "food" | "shopping";

const VIEWS: View[] = ["plan", "food", "shopping"];
const VIEW_LABEL: Record<View, string> = {
  plan: "Itinerary",
  food: "Food",
  shopping: "Shopping",
};

export function ItineraryBoard() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [tripId, setTripId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);

  const [view, setView] = useState<View>("plan");
  const [foodGrouping, setFoodGrouping] = useState<FoodGrouping>("date");
  // Survives switching tabs on purpose: the converter is used alongside the
  // shopping list, so closing it whenever the view changes would get in the way.
  const [showConverter, setShowConverter] = useState(false);

  const [tripDraft, setTripDraft] = useState({ name: "", startDate: "", endDate: "" });
  const [showNewTrip, setShowNewTrip] = useState(false);
  const [editingTrip, setEditingTrip] = useState(false);

  // `draftDay` is the day whose add-form is open; "" means the unscheduled
  // bucket, and null means no add-form is open anywhere.
  const [draftDay, setDraftDay] = useState<string | null>(null);
  const [addingFood, setAddingFood] = useState(false);
  const [addingShopping, setAddingShopping] = useState(false);
  const [itemDraft, setItemDraft] = useState<ItemDraft>(EMPTY_DRAFT);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<ItemDraft>(EMPTY_DRAFT);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/itinerary");
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(data?.error ?? "Couldn't load your trips.");
      return null;
    }
    const data = (await res.json()) as { trips: Trip[]; items: ItineraryItem[] };
    setTrips(data.trips);
    setItems(data.items);
    return data;
  }, []);

  useEffect(() => {
    (async () => {
      const data = await refresh();
      if (data) {
        const active = data.trips.filter((t) => !t.archived);
        setTripId((prev) => prev ?? active[0]?.id ?? null);
      }
      setLoaded(true);
    })();
  }, [refresh]);

  const write = useCallback(
    async (request: () => Promise<Response>) => {
      try {
        const res = await request();
        if (res.status === 401) {
          setNeedsAuth(true);
          setError("Sign in to save changes.");
          await refresh();
          return false;
        }
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          setError(data?.error ?? "Couldn't save that change.");
          await refresh();
          return false;
        }
        setNeedsAuth(false);
        setError(null);
        return true;
      } catch {
        setError("Couldn't reach the server — your change wasn't saved.");
        await refresh();
        return false;
      }
    },
    [refresh],
  );

  const activeTrips = useMemo(() => trips.filter((t) => !t.archived), [trips]);
  const trip = activeTrips.find((t) => t.id === tripId) ?? activeTrips[0] ?? null;
  const tripItems = useMemo(() => (trip ? items.filter((i) => i.tripId === trip.id) : []), [items, trip]);
  const days = useMemo(() => (trip ? tripDays(trip, items) : []), [trip, items]);
  const areas = useMemo(() => tripAreas(tripItems), [tripItems]);

  // Computed with an explicit Asia/Manila boundary, so a laptop in another
  // timezone rolls the day over at the same moment this phone does.
  const today = todayKey();
  const tripPlan = useMemo(() => planDays(days, tripItems, today), [days, tripItems, today]);

  // Undated activities sit in their own bucket under the days. Undated food
  // lives in the Food view instead, which is where food is collected.
  //
  // Items dated OUTSIDE the trip's range land here too. Shortening a trip
  // leaves them pointing at a day the board no longer draws, and without this
  // they would render nowhere at all — still counted in the header, still in
  // the API response, but invisible and so impossible to re-date. Food in that
  // state stays reachable under its date in the Food view.
  //
  // Tested positively, as `tag === "activity"`. The old form was `!== "food"`,
  // which quietly meant "everything that isn't food" — so adding the Shopping
  // tag would have dumped the entire shopping list into this bucket on the
  // Itinerary tab, with no code change and no type error to point at it.
  const unscheduled = useMemo(
    () => tripItems.filter((i) => i.tag === "activity" && (i.day === null || !days.includes(i.day))),
    [tripItems, days],
  );

  const closeForms = () => {
    setDraftDay(null);
    setAddingFood(false);
    setAddingShopping(false);
    setEditingId(null);
  };

  const addTrip = async () => {
    const name = tripDraft.name.trim();
    if (!name) return;
    const id = crypto.randomUUID();
    const sortOrder = Math.max(0, ...trips.map((t) => t.sortOrder)) + 10;
    const ok = await write(() =>
      fetch("/api/itinerary", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          kind: "trip",
          id,
          name,
          startDate: tripDraft.startDate || null,
          endDate: tripDraft.endDate || null,
          sortOrder,
        }),
      }),
    );
    if (ok) {
      setTripDraft({ name: "", startDate: "", endDate: "" });
      setShowNewTrip(false);
      setTripId(id);
      await refresh();
    }
  };

  const saveTrip = async () => {
    if (!trip) return;
    const name = tripDraft.name.trim();
    if (!name) return;
    const ok = await write(() =>
      fetch("/api/itinerary", {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          kind: "trip",
          id: trip.id,
          patch: { name, startDate: tripDraft.startDate || null, endDate: tripDraft.endDate || null },
        }),
      }),
    );
    if (ok) {
      setEditingTrip(false);
      await refresh();
    }
  };

  /** Body shared by create and update, so both write the same shape. */
  const itemBody = (draft: ItemDraft) => ({
    day: draft.day || null,
    title: draft.title.trim(),
    startTime: draft.startTime || null,
    location: draft.location || null,
    mapUrl: draft.mapUrl || null,
    area: draft.area || null,
    notes: draft.notes || "",
    tag: draft.tag,
    mealKind: draft.tag === "food" ? draft.mealKind : null,
    // Blank rows are stripped here rather than stored: the form keeps a
    // fixed-length list so each row edits independently, but a hole is not a
    // shop and has no business reaching the database.
    shops: draft.tag === "shopping" ? filledShops(draft.shops) : [],
  });

  const addItem = async (draft: ItemDraft) => {
    if (!draft.title.trim() || !trip) return;
    const sortOrder =
      Math.max(0, ...tripItems.filter((i) => i.day === (draft.day || null)).map((i) => i.sortOrder)) + 10;
    const ok = await write(() =>
      fetch("/api/itinerary", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ kind: "item", tripId: trip.id, ...itemBody(draft), sortOrder }),
      }),
    );
    if (ok) {
      setItemDraft(EMPTY_DRAFT);
      closeForms();
      await refresh();
    }
  };

  const saveItem = async () => {
    if (!editingId || !editDraft.title.trim()) return;
    const ok = await write(() =>
      fetch("/api/itinerary", {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({ kind: "item", id: editingId, patch: itemBody(editDraft) }),
      }),
    );
    if (ok) {
      setEditingId(null);
      await refresh();
    }
  };

  const startEdit = (item: ItineraryItem) => {
    setDraftDay(null);
    setAddingFood(false);
    setAddingShopping(false);
    setEditingId(item.id);
    setEditDraft(draftFromItem(item));
  };

  const changeDay = (item: ItineraryItem, day: string | null) => {
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, day } : i)));
    void write(() =>
      fetch("/api/itinerary", {
        method: "PATCH",
        headers: JSON_HEADERS,
        // `day: null` is a real value here, not "leave it alone" — it puts the
        // item back in the undated bucket.
        body: JSON.stringify({ kind: "item", id: item.id, patch: { day } }),
      }),
    );
  };

  const toggleDone = (item: ItineraryItem) => {
    const done = !item.done;
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, done } : i)));
    void write(() =>
      fetch("/api/itinerary", {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({ kind: "item", id: item.id, patch: { done } }),
      }),
    );
  };

  const removeItem = (item: ItineraryItem) => {
    setItems((prev) => prev.filter((i) => i.id !== item.id));
    void write(() =>
      fetch("/api/itinerary", { method: "DELETE", headers: JSON_HEADERS, body: JSON.stringify({ id: item.id }) }),
    );
  };

  const archiveTrip = (target: Trip) => {
    setTrips((prev) => prev.map((t) => (t.id === target.id ? { ...t, archived: true } : t)));
    if (tripId === target.id) setTripId(activeTrips.find((t) => t.id !== target.id)?.id ?? null);
    void write(() =>
      fetch("/api/itinerary", {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({ kind: "trip", id: target.id, patch: { archived: true } }),
      }),
    );
  };

  const renderEditor = () => (
    <ItemForm
      draft={editDraft}
      onChange={setEditDraft}
      onCancel={() => setEditingId(null)}
      onSubmit={saveItem}
      submitLabel="Save"
      areas={areas}
      days={days}
    />
  );

  const nights = trip ? tripNights(trip) : null;
  // The header tally sits beside "5 nights" and reads as how much of the trip
  // you have actually done, so shopping is left out of it: having bought a fan
  // is not progress through an itinerary, and folding the two together makes
  // the number mean neither. The Shopping view carries its own "x of y bought".
  const plannedItems = tripItems.filter((i) => i.tag !== "shopping");
  const doneCount = plannedItems.filter((i) => i.done).length;

  return (
    <div className="relative z-10 mx-auto flex min-h-screen max-w-4xl flex-col px-4 py-7 sm:px-6">
      <header>
        <Link
          href="/"
          className="-ml-2 mb-1 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/60 hover:text-[var(--text-primary)]"
        >
          <ArrowLeft size={15} />
          Home
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Itinerary</h1>
        <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
          Plan a trip day by day. Tap a place to open it in Google Maps.
        </p>
      </header>

      {error && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--status-critical)_30%,transparent)] bg-[color-mix(in_srgb,var(--status-critical)_8%,white)] px-4 py-2.5 text-sm text-[var(--status-critical)]">
          <span>{error}</span>
          {needsAuth && (
            <Link href="/login?next=/itinerary" className="font-semibold underline underline-offset-2">
              Sign in
            </Link>
          )}
        </div>
      )}

      {/* Trip picker */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {activeTrips.map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setTripId(t.id);
              closeForms();
            }}
            className={cn(
              "min-h-[40px] rounded-xl border px-3.5 text-sm font-semibold transition-colors",
              t.id === trip?.id
                ? "border-transparent bg-[var(--series-1)] text-white"
                : "border-[var(--border-hairline)] bg-white/85 text-[var(--text-secondary)]",
            )}
          >
            {t.name}
          </button>
        ))}
        <button
          onClick={() => {
            setEditingTrip(false);
            setTripDraft({ name: "", startDate: "", endDate: "" });
            setShowNewTrip((v) => !v);
          }}
          className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-dashed border-[var(--border-hairline-strong)] px-3 text-sm font-medium text-[var(--text-secondary)]"
        >
          <Plus size={15} />
          New trip
        </button>
      </div>

      {(showNewTrip || editingTrip) && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl border border-[var(--border-hairline)] bg-white/85 p-3 backdrop-blur">
          <label className="flex min-w-[150px] flex-1 flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Trip</span>
            <input
              value={tripDraft.name}
              onChange={(e) => setTripDraft({ ...tripDraft, name: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && (editingTrip ? saveTrip() : addTrip())}
              placeholder="Japan, September"
              className="h-10 rounded-xl border border-[var(--border-hairline)] px-3 text-sm outline-none focus:border-[var(--series-1)]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">From</span>
            <input
              type="date"
              value={tripDraft.startDate}
              onChange={(e) => setTripDraft({ ...tripDraft, startDate: e.target.value })}
              className="h-10 rounded-xl border border-[var(--border-hairline)] px-2 text-sm outline-none focus:border-[var(--series-1)]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">To</span>
            <input
              type="date"
              value={tripDraft.endDate}
              onChange={(e) => setTripDraft({ ...tripDraft, endDate: e.target.value })}
              className="h-10 rounded-xl border border-[var(--border-hairline)] px-2 text-sm outline-none focus:border-[var(--series-1)]"
            />
          </label>
          {editingTrip && (
            <button
              onClick={() => setEditingTrip(false)}
              className="h-10 rounded-xl px-3 text-sm font-medium text-[var(--text-secondary)]"
            >
              Cancel
            </button>
          )}
          <button
            onClick={editingTrip ? saveTrip : addTrip}
            className="h-10 rounded-xl bg-[var(--series-1)] px-4 text-sm font-semibold text-white"
          >
            {editingTrip ? "Save" : "Create"}
          </button>
        </div>
      )}

      {loaded && !trip && (
        <p className="mt-6 rounded-2xl border border-dashed border-[var(--border-hairline-strong)] py-12 text-center text-sm text-[var(--text-muted)]">
          No trips yet — create one above to start planning.
        </p>
      )}

      {trip && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-white/85 px-4 py-3 backdrop-blur">
            <CalendarDays size={16} className="text-[var(--series-1)]" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">{trip.name}</p>
              <p className="text-xs text-[var(--text-muted)]">
                {trip.startDate && trip.endDate
                  ? `${dayLabel(trip.startDate)} – ${dayLabel(trip.endDate)}${nights ? ` · ${nights} night${nights === 1 ? "" : "s"}` : ""}`
                  : "No dates set"}
                {" · "}
                {doneCount}/{plannedItems.length} done
              </p>
            </div>
            <button
              onClick={() => {
                setShowNewTrip(false);
                setTripDraft({
                  name: trip.name,
                  startDate: trip.startDate ?? "",
                  endDate: trip.endDate ?? "",
                });
                setEditingTrip((v) => !v);
              }}
              title="Edit this trip"
              aria-label={`Edit ${trip.name}`}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--series-1)]"
            >
              <CalendarDays size={15} />
            </button>
            <button
              onClick={() => archiveTrip(trip)}
              title="Archive this trip"
              aria-label={`Archive ${trip.name}`}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--series-1)]"
            >
              <Archive size={15} />
            </button>
          </div>

          {/* View switch, with the converter toggle beside it. The converter is
              a panel rather than a fourth tab so it can stay open over the
              shopping list — you convert a price tag while looking at what you
              came to buy, not instead of it. */}
          <div className="mt-4 flex items-center gap-2">
            <div className="flex w-fit gap-1 rounded-xl border border-[var(--border-hairline)] bg-white/85 p-1 backdrop-blur">
              {VIEWS.map((v) => (
                <button
                  key={v}
                  onClick={() => {
                    setView(v);
                    closeForms();
                  }}
                  className={cn(
                    // px-3 on a phone so the converter button still fits on the
                    // same row as the three tabs at 375px.
                    "min-h-[36px] rounded-lg px-3 text-sm font-semibold transition-colors sm:px-4",
                    view === v
                      ? "bg-[var(--series-1)] text-white"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {VIEW_LABEL[v]}
                </button>
              ))}
            </div>
            <button
              onClick={() => setShowConverter((v) => !v)}
              aria-pressed={showConverter}
              aria-label="Yen to peso converter"
              title="Yen to peso converter"
              className={cn(
                "flex min-h-[46px] min-w-[46px] items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition-colors",
                showConverter
                  ? "border-transparent bg-[var(--series-5)] text-white"
                  : "border-[var(--border-hairline)] bg-white/85 text-[var(--text-secondary)] backdrop-blur hover:text-[var(--text-primary)]",
              )}
            >
              <JapaneseYen size={16} />
              {/* Icon-only on a phone, where the row has no room for a label. */}
              <span className="hidden sm:inline">Convert</span>
            </button>
          </div>

          {showConverter && <YenConverter onClose={() => setShowConverter(false)} />}

          {view === "shopping" ? (
            <ShoppingView
              items={tripItems}
              onToggleBought={toggleDone}
              onRemove={removeItem}
              onEdit={startEdit}
              editingId={editingId}
              renderEditor={renderEditor}
              adding={addingShopping}
              onStartAdd={() => {
                setEditingId(null);
                setDraftDay(null);
                setAddingFood(false);
                // Added here it is shopping by definition, and never dated.
                setItemDraft({ ...EMPTY_DRAFT, tag: "shopping" });
                setAddingShopping(true);
              }}
              renderAddForm={() => (
                <ItemForm
                  draft={itemDraft}
                  onChange={setItemDraft}
                  onCancel={() => setAddingShopping(false)}
                  onSubmit={() => addItem(itemDraft)}
                  submitLabel="Add item"
                  areas={areas}
                  lockTag
                />
              )}
            />
          ) : view === "food" ? (
            <FoodView
              items={tripItems}
              grouping={foodGrouping}
              onGroupingChange={setFoodGrouping}
              onToggleDone={toggleDone}
              onRemove={removeItem}
              onEdit={startEdit}
              onDayChange={changeDay}
              days={days}
              editingId={editingId}
              renderEditor={renderEditor}
              adding={addingFood}
              onStartAdd={() => {
                setEditingId(null);
                setDraftDay(null);
                // Food added here is food by definition, and starts undated.
                setItemDraft({ ...EMPTY_DRAFT, tag: "food" });
                setAddingFood(true);
              }}
              renderAddForm={() => (
                <ItemForm
                  draft={itemDraft}
                  onChange={setItemDraft}
                  onCancel={() => setAddingFood(false)}
                  onSubmit={() => addItem(itemDraft)}
                  submitLabel="Add place"
                  areas={areas}
                  days={days}
                  lockTag
                />
              )}
            />
          ) : (
            <div className="mt-4 flex flex-col gap-3">
              {days.length === 0 && (
                <p className="rounded-2xl border border-dashed border-[var(--border-hairline-strong)] py-10 text-center text-sm text-[var(--text-muted)]">
                  Set a start and end date on this trip to lay out its days.
                </p>
              )}

              {tripPlan.days.map((plan, index) => {
                // A leftover is still part of its own day's tally — it moved
                // to the bucket for display, but the day did leave it undone.
                const skipped = tripPlan.leftovers.filter((i) => i.day === plan.day).length;
                const total = plan.planned.length + skipped;
                const done = plan.planned.filter((i) => i.done).length;
                return (
                  <section
                    key={plan.day}
                    className={cn(
                      "overflow-hidden rounded-2xl border bg-white/85 backdrop-blur",
                      plan.day === today ? "border-[var(--series-1)]" : "border-[var(--border-hairline)]",
                    )}
                  >
                    <div className="flex items-center gap-2 px-4 pb-2 pt-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--series-1)] text-[11px] font-bold text-white">
                        {index + 1}
                      </span>
                      <h2 className="text-sm font-semibold text-[var(--text-primary)]">{dayLabel(plan.day)}</h2>
                      {plan.day === today && (
                        <span className="rounded-full bg-[var(--series-1)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                          Today
                        </span>
                      )}
                      <span className="ml-auto text-xs text-[var(--text-muted)]">
                        {total ? `${done}/${total} done` : "nothing planned"}
                      </span>
                    </div>

                    <ul>
                      {plan.planned.map((item) =>
                        editingId === item.id ? (
                          <li key={item.id}>{renderEditor()}</li>
                        ) : (
                          <ItemRow
                            key={item.id}
                            item={item}
                            onToggleDone={toggleDone}
                            onRemove={removeItem}
                            onEdit={startEdit}
                          />
                        ),
                      )}
                    </ul>

                    {draftDay === plan.day ? (
                      <ItemForm
                        draft={itemDraft}
                        onChange={setItemDraft}
                        onCancel={() => setDraftDay(null)}
                        onSubmit={() => addItem(itemDraft)}
                        submitLabel="Add activity"
                        areas={areas}
                        days={days}
                      />
                    ) : (
                      <button
                        onClick={() => {
                          setEditingId(null);
                          setAddingFood(false);
                          setItemDraft({ ...EMPTY_DRAFT, day: plan.day });
                          setDraftDay(plan.day);
                        }}
                        className="flex min-h-[44px] w-full items-center gap-1.5 border-t border-[var(--border-hairline)] px-4 text-sm font-medium text-[var(--text-secondary)] active:bg-[var(--surface-page)]"
                      >
                        <Plus size={15} />
                        Add activity
                      </button>
                    )}
                  </section>
                );
              })}

              {/* Unfinished items from days that have passed, gathered after
                  the last day instead of piled onto a real one. Ticking one
                  sends it back to the day it was planned for; re-dating it to
                  a day still ahead moves it there. */}
              {tripPlan.leftovers.length > 0 && (
                <section className="overflow-hidden rounded-2xl border border-[color-mix(in_srgb,var(--series-7)_40%,white)] bg-white/85 backdrop-blur">
                  <div className="flex items-center gap-2 bg-[color-mix(in_srgb,var(--series-7)_8%,white)] px-4 pb-2 pt-3">
                    <CornerDownRight size={15} className="text-[var(--series-7)]" />
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">Not done</h2>
                    <span className="ml-auto text-xs text-[var(--text-muted)]">
                      {tripPlan.leftovers.length} left from past days
                    </span>
                  </div>
                  <ul>
                    {tripPlan.leftovers.map((item) =>
                      editingId === item.id ? (
                        <li key={item.id}>{renderEditor()}</li>
                      ) : (
                        <ItemRow
                          key={item.id}
                          item={item}
                          onToggleDone={toggleDone}
                          onRemove={removeItem}
                          onEdit={startEdit}
                          // A leftover is exactly the thing you want to
                          // re-date in one tap, so it gets the picker, and
                          // shows the day it was originally planned for.
                          onDayChange={changeDay}
                          days={days}
                          showDay
                        />
                      ),
                    )}
                  </ul>
                </section>
              )}

              {/* Undated activities. Giving one a day moves it up into that day;
                  clearing the day brings it back here. */}
              <section className="overflow-hidden rounded-2xl border border-dashed border-[var(--border-hairline-strong)] bg-white/85 backdrop-blur">
                <div className="flex items-center gap-2 px-4 pb-2 pt-3">
                  <Inbox size={15} className="text-[var(--text-muted)]" />
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">Unscheduled</h2>
                  <span className="ml-auto text-xs text-[var(--text-muted)]">
                    {unscheduled.length
                      ? `${unscheduled.length} waiting for a day`
                      : "ideas without a day land here"}
                  </span>
                </div>

                {/* Split by area: undated ideas pile up over a trip, and
                    "what was I going to do in Shibuya" is how you actually
                    come looking for one. */}
                <AreaGroups
                  items={unscheduled}
                  renderItem={(item, headed) =>
                    editingId === item.id ? (
                      <li key={item.id}>{renderEditor()}</li>
                    ) : (
                      <ItemRow
                        key={item.id}
                        item={item}
                        onToggleDone={toggleDone}
                        onRemove={removeItem}
                        onEdit={startEdit}
                        onDayChange={changeDay}
                        days={days}
                        // Shows "No day yet", or the out-of-range date that
                        // stranded it here.
                        showDay
                        showArea={!headed}
                      />
                    )
                  }
                />


                {draftDay === "" ? (
                  <ItemForm
                    draft={itemDraft}
                    onChange={setItemDraft}
                    onCancel={() => setDraftDay(null)}
                    onSubmit={() => addItem(itemDraft)}
                    submitLabel="Add activity"
                    areas={areas}
                    days={days}
                  />
                ) : (
                  <button
                    onClick={() => {
                      setEditingId(null);
                      setAddingFood(false);
                      setItemDraft(EMPTY_DRAFT);
                      setDraftDay("");
                    }}
                    className="flex min-h-[44px] w-full items-center gap-1.5 border-t border-[var(--border-hairline)] px-4 text-sm font-medium text-[var(--text-secondary)] active:bg-[var(--surface-page)]"
                  >
                    <Plus size={15} />
                    Add without a day
                  </button>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
