-- Itinerary: a third tag, for the things you plan to buy.
--
-- A shopping list is the same shape as the Food view — a collection you add to
-- freely and tick off — so it reuses itinerary_items rather than getting a
-- table of its own. That is only cheap because a shopping item needs NO new
-- columns: title, notes, area, location, map_url, done/done_at and sort_order
-- all already exist and all already mean the right thing.
--
-- What it does NOT use is day, start_time and meal_kind. Those stay null for
-- every shopping row: "buy a Nintendo Switch in Akihabara" is not a plan to do
-- it at 2:30 PM on the 23rd. The UI hides those controls for this tag, and the
-- API clears meal_kind when an item is retagged here, the same way it already
-- does when an item is retagged to an activity.
--
-- Widening a check constraint cannot fail on existing data: every current row
-- is 'activity' or 'food', and both remain legal. No rows are rewritten.

alter table itinerary_items
  drop constraint if exists itinerary_items_tag_check;

-- Re-added under the same name, guarded so re-running the file is safe.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'itinerary_items_tag_check') then
    alter table itinerary_items
      add constraint itinerary_items_tag_check
      check (tag in ('activity', 'food', 'shopping'));
  end if;
end $$;
