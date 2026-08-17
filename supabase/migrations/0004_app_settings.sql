-- Generic key/value store for the small scalar settings that don't justify a
-- table each: invoice-settings (one object), income-goal (a number),
-- wheel-used-topics (an array), hide-amounts and sidebar-collapsed (booleans).
--
-- jsonb rather than text so each setting keeps its own shape and the reader
-- doesn't have to know how to parse it. Five near-identical single-row tables
-- would be the alternative, and there's nothing relational about any of them.

create table if not exists app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table app_settings enable row level security;
