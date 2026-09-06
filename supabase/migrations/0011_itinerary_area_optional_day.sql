-- Itinerary: a geo tag per item, and days that are no longer mandatory.
--
-- `area` is free text on purpose — "Tokyo", "Shinjuku", "near the hotel" are
-- all valid, and a fixed vocabulary would mean editing an enum every time a
-- trip visits somewhere new. The form suggests areas already used on the trip,
-- which is what actually keeps the spelling consistent.
--
-- Separate from `location`: location is the specific place a maps link points
-- at; area is the neighbourhood you group by.

alter table itinerary_items
  add column if not exists area text;

create index if not exists itinerary_items_area_idx on itinerary_items (area);

-- A place you want to eat at is not the same as a plan to eat there on the
-- 14th. Dropping NOT NULL lets a restaurant be collected first and given a day
-- later, instead of forcing a date at the moment you write it down.
--
-- Widening a column like this is safe to re-run and cannot lose data: every
-- existing row already satisfies the looser rule.
alter table itinerary_items
  alter column day drop not null;
