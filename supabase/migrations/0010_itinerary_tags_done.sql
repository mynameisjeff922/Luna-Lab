-- Itinerary: tags, meal kinds, and a done flag.
--
-- `tag` splits an itinerary into the two things a trip is actually made of:
-- things you do, and things you eat. The Food view filters on it, so it is a
-- fixed vocabulary rather than free text — a typo'd "foood" would silently
-- drop a restaurant out of that view.
--
-- `done` is a plain boolean here, deliberately UNLIKE tasks/task_completions.
-- A task recurs, so "done" is only meaningful per period and needs its own
-- row per period. An itinerary item happens once: you either did that lunch
-- or you didn't, and there is no second occurrence to disambiguate.

alter table itinerary_items
  add column if not exists tag text not null default 'activity',
  add column if not exists meal_kind text,
  add column if not exists done boolean not null default false,
  -- When it was ticked. Not used for display yet, but a done flag with no
  -- timestamp cannot answer "what did we actually do on day 2" later.
  add column if not exists done_at timestamptz;

-- Postgres has no `add constraint if not exists`, so guard each one by name.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'itinerary_items_tag_check') then
    alter table itinerary_items
      add constraint itinerary_items_tag_check check (tag in ('activity', 'food'));
  end if;

  -- meal_kind is only meaningful on a food item; anything else must leave it
  -- null so the Food view's grouping cannot land in an "empty" bucket.
  if not exists (select 1 from pg_constraint where conname = 'itinerary_items_meal_kind_check') then
    alter table itinerary_items
      add constraint itinerary_items_meal_kind_check
      check (meal_kind is null or meal_kind in ('breakfast', 'lunch', 'dinner', 'snack'));
  end if;
end $$;

create index if not exists itinerary_items_tag_idx on itinerary_items (tag);
