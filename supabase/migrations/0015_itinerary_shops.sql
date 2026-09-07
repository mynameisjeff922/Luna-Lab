-- Itinerary: up to three shops per shopping item.
--
-- A thing you want to buy is rarely sold in exactly one place. Recording a
-- few candidates means that when the first shop doesn't have it, the next one
-- is already a tap away instead of a fresh search on the pavement.
--
-- Shape: an ARRAY of { "name": string|null, "url": string|null } objects, in
-- the order you'd try them. That is the same name/link pair `location` and
-- `map_url` already form for an activity, so itemMapLink() resolves each entry
-- unchanged — the link wins when there is one because it points at the exact
-- pin, otherwise the name is searched, and a non-http(s) scheme is discarded
-- rather than trusted.
--
-- jsonb rather than four flat columns (location_2/map_url_2/...): one column
-- instead of four permanently-null ones on every activity and food row, the
-- form renders three identical rows from a loop rather than six bespoke
-- inputs, and the three-shop cap lives in app code so changing it never needs
-- another migration. Matches app_settings.value, the existing jsonb here.
--
-- The trade-off is that Postgres cannot constrain the array's shape, so the
-- API route validates every entry: non-objects dropped, names trimmed, blank
-- entries removed, and the list capped. A check constraint enforces the two
-- things Postgres CAN check cheaply — that it is an array, and that it is
-- never longer than three.
--
-- NOT NULL with a '[]' default, so a shopping item's shop list is always an
-- array and never null. Callers never have to write `shops ?? []`, and a
-- missing list cannot be confused with an empty one.

alter table itinerary_items
  add column if not exists shops jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'itinerary_items_shops_check') then
    alter table itinerary_items
      add constraint itinerary_items_shops_check
      check (jsonb_typeof(shops) = 'array' and jsonb_array_length(shops) <= 3);
  end if;
end $$;
