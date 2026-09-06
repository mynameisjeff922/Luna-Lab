-- Itinerary: food is just a meal or a snack.
--
-- breakfast/lunch/dinner turned out to be more precision than the trip needs —
-- what matters when planning is whether it's a sit-down meal or something you
-- grab. All three collapse into 'meal'; 'snack' is unchanged.
--
-- Order matters. The constraint is dropped BEFORE the rows are rewritten,
-- because the old values would fail the new rule and the new values would fail
-- the old one — there is no ordering that satisfies both with the constraint
-- in place.

alter table itinerary_items
  drop constraint if exists itinerary_items_meal_kind_check;

update itinerary_items
   set meal_kind = 'meal'
 where meal_kind in ('breakfast', 'lunch', 'dinner');

-- Re-add under the same name, guarded so re-running is safe.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'itinerary_items_meal_kind_check') then
    alter table itinerary_items
      add constraint itinerary_items_meal_kind_check
      check (meal_kind is null or meal_kind in ('meal', 'snack'));
  end if;
end $$;
