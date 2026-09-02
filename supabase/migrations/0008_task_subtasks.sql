-- Subtasks: alternative routes to completing a parent task.
--
-- Subtasks are grouped. Completing EVERY subtask in ANY ONE group completes the
-- parent for that period. That single rule covers what was asked for:
--
--   group "circuit"   -> Pullups + Dips + Leg raises + Squats + incline walk
--   group "badminton" -> Badminton
--
-- Badminton is just a group of one, so ticking it alone satisfies the parent,
-- while the circuit needs all five. No special-casing, and adding a third
-- route later is one more group_key.
--
-- The parent's own completion is NOT written to task_completions when it has
-- subtasks — it is derived at read time from these rows (see
-- derivedParentCompletions in src/lib/tasks.ts). Materialising it would mean
-- two sources of truth that could drift apart.

create table if not exists task_subtasks (
  id text primary key default gen_random_uuid()::text,
  task_id text not null references tasks (id) on delete cascade,
  title text not null,
  group_key text not null default 'main',
  sort_order integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- Mirrors task_completions: one row per subtask per period, same period keys,
-- so a subtask inherits its parent's cadence without storing it twice.
create table if not exists subtask_completions (
  id bigserial primary key,
  subtask_id text not null references task_subtasks (id) on delete cascade,
  period_start date not null,
  completed_at timestamptz not null default now(),
  unique (subtask_id, period_start)
);

create index if not exists task_subtasks_task_idx on task_subtasks (task_id);
create index if not exists subtask_completions_subtask_idx on subtask_completions (subtask_id);
create index if not exists subtask_completions_period_idx on subtask_completions (period_start);

alter table task_subtasks enable row level security;
alter table subtask_completions enable row level security;

-- Seed the Exercise routine. Fixed ids + ON CONFLICT so re-running cannot
-- duplicate them, and so deleting one in the UI keeps it deleted.
insert into task_subtasks (id, task_id, title, group_key, sort_order) values
  ('sub-pullups',   'seed-exercise', 'Pullups',            'circuit',   10),
  ('sub-dips',      'seed-exercise', 'Dips',               'circuit',   20),
  ('sub-legraise',  'seed-exercise', 'Leg raises',         'circuit',   30),
  ('sub-squats',    'seed-exercise', 'Squats',             'circuit',   40),
  ('sub-walk',      'seed-exercise', 'Short incline walk', 'circuit',   50),
  ('sub-badminton', 'seed-exercise', 'Badminton',          'badminton', 60)
on conflict (id) do nothing;
