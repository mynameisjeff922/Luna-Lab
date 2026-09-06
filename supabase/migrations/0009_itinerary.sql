-- Itinerary: trips, and the activities planned within them.
--
-- Days are not a table. A trip's days are derived from its start/end dates, so
-- shifting a trip by a week does not require rewriting a day table, and an
-- activity simply carries the date it happens on.

create table if not exists trips (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  start_date date,
  end_date date,
  notes text not null default '',
  -- Archived rather than deleted: a finished trip is a record worth keeping,
  -- and deleting it would cascade its whole itinerary away.
  archived boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists itinerary_items (
  id text primary key default gen_random_uuid()::text,
  trip_id text not null references trips (id) on delete cascade,
  -- The calendar day this activity happens on. `date`, not timestamptz: a
  -- travel day is a local calendar day, and the app compares it as a
  -- "yyyy-mm-dd" string like every other date here.
  day date not null,
  -- Optional; activities without one sort after those with one.
  start_time time,
  title text not null,
  notes text not null default '',
  -- Either a place name ("Tokyo DisneySea") or a pasted Google Maps URL.
  -- Turned into a maps link by mapsUrl() in src/lib/itinerary.ts, which
  -- refuses any scheme other than http/https.
  location text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists itinerary_items_trip_idx on itinerary_items (trip_id);
create index if not exists itinerary_items_day_idx on itinerary_items (day);

alter table trips enable row level security;
alter table itinerary_items enable row level security;
