-- Daily Tasks — recurring checklist with completion history.
--
-- Two tables rather than a `done` flag on each task. A flag cleared nightly
-- would make "done today" trivial but would destroy the history the whole
-- point of this feature depends on. Instead every tick writes a row keyed by
-- the period it belongs to:
--
--   * "done this period?"  -> does a completion row exist for this period_start
--   * the nightly reset    -> automatic; tomorrow is a different period_start,
--                             so there is nothing to clear
--   * double-ticking       -> impossible; UNIQUE (task_id, period_start)
--   * analytics            -> already there, no extra bookkeeping
--
-- period_start is the START of the containing period, computed client-side as
-- a LOCAL date (see src/lib/tasks.ts): the day itself for daily, that week's
-- Monday for weekly, the 1st for monthly. `once` tasks store the day they were
-- completed and count as done whenever any row exists.

create table if not exists tasks (
  id text primary key default gen_random_uuid()::text,
  title text not null,
  cadence text not null check (cadence in ('daily', 'weekly', 'monthly', 'once')),
  -- Optional in-app route, so a task can point at a page (the wheel does).
  link text,
  sort_order integer not null default 0,
  -- Archived rather than deleted: removing a task would take its completion
  -- history with it and silently rewrite past consistency figures.
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists task_completions (
  id bigserial primary key,
  task_id text not null references tasks (id) on delete cascade,
  period_start date not null,
  completed_at timestamptz not null default now(),
  unique (task_id, period_start)
);

create index if not exists task_completions_task_idx on task_completions (task_id);
create index if not exists task_completions_period_idx on task_completions (period_start);

alter table tasks enable row level security;
alter table task_completions enable row level security;

-- Starter set. Fixed ids + ON CONFLICT so re-running this migration can't
-- duplicate them, and so deleting one in the UI keeps it deleted.
insert into tasks (id, title, cadence, link, sort_order) values
  ('seed-wheel',     'Speaking practice',        'daily',   '/games/wheel-of-topics', 10),
  ('seed-exercise',  'Exercise',                 'daily',   null,                     20),
  ('seed-read',      'Read',                     'daily',   null,                     30),
  ('seed-spending',  'Review weekly spending',   'weekly',  '/dashboard/insights',    40),
  ('seed-networth',  'Review net worth vs goal', 'monthly', '/dashboard',             50)
on conflict (id) do nothing;
