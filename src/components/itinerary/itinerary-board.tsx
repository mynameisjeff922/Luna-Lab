"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Archive, CalendarDays, MapPin, Plus, Trash2 } from "lucide-react";
import {
  dayLabel,
  locationLabel,
  mapsUrl,
  sortItems,
  timeLabel,
  tripDays,
  tripNights,
  type ItineraryItem,
  type Trip,
} from "@/lib/itinerary";
import { cn } from "@/lib/utils";

const JSON_HEADERS = { "Content-Type": "application/json" };

export function ItineraryBoard() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [tripId, setTripId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);

  const [tripDraft, setTripDraft] = useState({ name: "", startDate: "", endDate: "" });
  const [showNewTrip, setShowNewTrip] = useState(false);
  const [draftDay, setDraftDay] = useState<string | null>(null);
  const [itemDraft, setItemDraft] = useState({ title: "", startTime: "", location: "", notes: "" });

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

  const addItem = async (day: string) => {
    const title = itemDraft.title.trim();
    if (!title || !trip) return;
    const sortOrder = Math.max(0, ...tripItems.filter((i) => i.day === day).map((i) => i.sortOrder)) + 10;
    const ok = await write(() =>
      fetch("/api/itinerary", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          kind: "item",
          tripId: trip.id,
          day,
          title,
          startTime: itemDraft.startTime || null,
          location: itemDraft.location || null,
          notes: itemDraft.notes || "",
          sortOrder,
        }),
      }),
    );
    if (ok) {
      setItemDraft({ title: "", startTime: "", location: "", notes: "" });
      setDraftDay(null);
      await refresh();
    }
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

  const nights = trip ? tripNights(trip) : null;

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
          Plan a trip day by day. Tap a location to open it in Google Maps.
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
            onClick={() => setTripId(t.id)}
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
          onClick={() => setShowNewTrip((v) => !v)}
          className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-dashed border-[var(--border-hairline-strong)] px-3 text-sm font-medium text-[var(--text-secondary)]"
        >
          <Plus size={15} />
          New trip
        </button>
      </div>

      {showNewTrip && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl border border-[var(--border-hairline)] bg-white/85 p-3 backdrop-blur">
          <label className="flex min-w-[150px] flex-1 flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Trip</span>
            <input
              value={tripDraft.name}
              onChange={(e) => setTripDraft({ ...tripDraft, name: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && addTrip()}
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
          <button
            onClick={addTrip}
            className="h-10 rounded-xl bg-[var(--series-1)] px-4 text-sm font-semibold text-white"
          >
            Create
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
                {tripItems.length} {tripItems.length === 1 ? "activity" : "activities"}
              </p>
            </div>
            <button
              onClick={() => archiveTrip(trip)}
              title="Archive this trip"
              aria-label={`Archive ${trip.name}`}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--series-1)]"
            >
              <Archive size={15} />
            </button>
          </div>

          <div className="mt-4 flex flex-col gap-3">
            {days.length === 0 && (
              <p className="rounded-2xl border border-dashed border-[var(--border-hairline-strong)] py-10 text-center text-sm text-[var(--text-muted)]">
                Set a start and end date on this trip to lay out its days.
              </p>
            )}

            {days.map((day, index) => {
              const dayItems = sortItems(tripItems.filter((i) => i.day === day));
              return (
                <section
                  key={day}
                  className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-white/85 backdrop-blur"
                >
                  <div className="flex items-center gap-2 px-4 pb-2 pt-3">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--series-1)] text-[11px] font-bold text-white">
                      {index + 1}
                    </span>
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">{dayLabel(day)}</h2>
                    <span className="ml-auto text-xs text-[var(--text-muted)]">
                      {dayItems.length || "nothing"} {dayItems.length === 1 ? "activity" : dayItems.length ? "activities" : "planned"}
                    </span>
                  </div>

                  <ul>
                    {dayItems.map((item) => {
                      const href = item.location ? mapsUrl(item.location) : null;
                      return (
                        <li
                          key={item.id}
                          className="group flex items-start gap-3 border-t border-[var(--border-hairline)] px-4 py-3"
                        >
                          <span className="w-16 shrink-0 pt-0.5 text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                            {item.startTime ? timeLabel(item.startTime) : "—"}
                          </span>

                          <div className="min-w-0 flex-1">
                            <p className="text-[15px] font-medium text-[var(--text-primary)]">{item.title}</p>
                            {item.notes && (
                              <p className="mt-0.5 whitespace-pre-line text-xs text-[var(--text-secondary)]">
                                {item.notes}
                              </p>
                            )}
                            {href && item.location && (
                              // target=_blank so the app returns here afterwards;
                              // noreferrer because this is an external destination.
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[color-mix(in_srgb,var(--series-1)_10%,white)] px-2.5 text-xs font-semibold text-[var(--series-1)]"
                              >
                                <MapPin size={13} />
                                {locationLabel(item.location)}
                              </a>
                            )}
                          </div>

                          <button
                            onClick={() => removeItem(item)}
                            aria-label={`Remove ${item.title}`}
                            className="shrink-0 rounded p-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--status-critical)] focus:opacity-100 group-hover:opacity-100"
                          >
                            <Trash2 size={14} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>

                  {draftDay === day ? (
                    <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] bg-[var(--surface-page)] p-3">
                      <div className="flex gap-2">
                        <input
                          type="time"
                          value={itemDraft.startTime}
                          onChange={(e) => setItemDraft({ ...itemDraft, startTime: e.target.value })}
                          aria-label="Start time"
                          className="h-10 w-28 rounded-xl border border-[var(--border-hairline)] px-2 text-sm outline-none focus:border-[var(--series-1)]"
                        />
                        <input
                          autoFocus
                          value={itemDraft.title}
                          onChange={(e) => setItemDraft({ ...itemDraft, title: e.target.value })}
                          onKeyDown={(e) => e.key === "Enter" && addItem(day)}
                          placeholder="Activity"
                          className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--border-hairline)] px-3 text-sm outline-none focus:border-[var(--series-1)]"
                        />
                      </div>
                      <input
                        value={itemDraft.location}
                        onChange={(e) => setItemDraft({ ...itemDraft, location: e.target.value })}
                        onKeyDown={(e) => e.key === "Enter" && addItem(day)}
                        placeholder="Place name or paste a Google Maps link"
                        className="h-10 rounded-xl border border-[var(--border-hairline)] px-3 text-sm outline-none focus:border-[var(--series-1)]"
                      />
                      <textarea
                        value={itemDraft.notes}
                        onChange={(e) => setItemDraft({ ...itemDraft, notes: e.target.value })}
                        placeholder="Notes (optional)"
                        rows={2}
                        className="resize-y rounded-xl border border-[var(--border-hairline)] px-3 py-2 text-sm outline-none focus:border-[var(--series-1)]"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => setDraftDay(null)}
                          className="h-10 rounded-xl px-3 text-sm font-medium text-[var(--text-secondary)]"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => addItem(day)}
                          className="h-10 rounded-xl bg-[var(--series-1)] px-4 text-sm font-semibold text-white"
                        >
                          Add activity
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setDraftDay(day);
                        setItemDraft({ title: "", startTime: "", location: "", notes: "" });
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
          </div>
        </>
      )}
    </div>
  );
}
