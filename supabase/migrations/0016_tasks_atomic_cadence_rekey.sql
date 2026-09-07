-- Tasks: make a cadence change atomic, and re-key subtask history with it.
--
-- Changing a task's cadence reinterprets every completion it has: a daily task
-- ticked on a Tuesday is keyed to that date, but as a weekly task the lookup
-- asks for that week's Monday and finds nothing. So the history has to be
-- rebuilt. The route did that as a read, then a DELETE of everything, then an
-- INSERT — three round trips with no transaction around them.
--
-- That lost data two ways:
--
--   1. Anything failing between the DELETE and the INSERT wiped the history
--      outright. The one table this app is most careful never to delete from,
--      emptied by a dropped connection.
--   2. A tick landing between the read and the DELETE was deleted without ever
--      being re-keyed, because the rebuild worked from a stale snapshot.
--
-- Doing it inside one function fixes both. It is a single call from the
-- client's perspective, so it either all happens or none of it does, and the
-- row lock stops a concurrent change slipping in behind it.
--
-- It also re-keys SUBTASK completions, which the route never did at all.
-- 0008 keys subtask_completions by the parent task's period, "so a subtask
-- inherits its parent's cadence without storing it twice" — so changing the
-- cadence left every subtask's history on keys nothing would look up again.

/**
 * The period a completion belongs to. Mirrors periodStartFor() in
 * src/lib/tasks.ts; the two must agree or ticks land in buckets the grid
 * never reads.
 */
create or replace function task_period_start(p_cadence text, p_completed_at timestamptz)
returns date
language sql
immutable
as $$
  -- Converted to Asia/Manila before any date maths. The app's day boundary is
  -- pinned to that zone rather than UTC or the server's clock, and without the
  -- conversion every tick made before 08:00 Manila would bucket a day early.
  select case p_cadence
    -- date_trunc('week') returns Monday, matching startOfWeek()'s Mon-Sun week.
    when 'weekly'  then date_trunc('week',  p_completed_at at time zone 'Asia/Manila')::date
    when 'monthly' then date_trunc('month', p_completed_at at time zone 'Asia/Manila')::date
    -- daily and once both key on the day itself.
    else (p_completed_at at time zone 'Asia/Manila')::date
  end;
$$;

/** Re-key one task's history to a new cadence, and apply the cadence. */
create or replace function rekey_task_cadence(p_task_id text, p_cadence text)
returns jsonb
language plpgsql
as $$
declare
  v_current   text;
  v_task_rows jsonb;
  v_sub_rows  jsonb;
  v_tasks_out integer := 0;
  v_subs_out  integer := 0;
begin
  if p_cadence not in ('daily', 'weekly', 'monthly', 'once') then
    raise exception 'Unknown cadence: %', p_cadence;
  end if;

  -- FOR UPDATE serialises concurrent cadence changes on the same task and
  -- holds the row for the rest of the transaction.
  select cadence into v_current from tasks where id = p_task_id for update;
  if not found then
    raise exception 'No such task: %', p_task_id;
  end if;

  -- Nothing to rebuild if the cadence is not actually changing. Returning
  -- early also means a no-op PATCH never deletes and re-inserts history.
  if v_current is not distinct from p_cadence then
    return jsonb_build_object('rekeyed', 0, 'subtaskRekeyed', 0, 'changed', false);
  end if;

  -- The rebuilt history is snapshotted BEFORE anything is deleted, as explicit
  -- sequential statements rather than a DELETE ... RETURNING feeding an INSERT
  -- into the same table. The CTE form is shorter, but its evaluation order is
  -- exactly the thing not to be clever about in code that erases history.
  select coalesce(jsonb_agg(jsonb_build_object('p', period_start, 'c', completed_at)), '[]'::jsonb)
    into v_task_rows
    from (
      select task_period_start(p_cadence, completed_at) as period_start,
             -- Several daily ticks inside one week legitimately collapse into
             -- one weekly tick. Keep the earliest, so completed_at still says
             -- when the work actually happened. completed_at is NOT NULL
             -- (0006), so min() has no null case to worry about.
             min(completed_at) as completed_at
        from task_completions
       where task_id = p_task_id
       group by 1
    ) s;

  delete from task_completions where task_id = p_task_id;

  insert into task_completions (task_id, period_start, completed_at)
  select p_task_id, (e ->> 'p')::date, (e ->> 'c')::timestamptz
    from jsonb_array_elements(v_task_rows) e;
  get diagnostics v_tasks_out = row_count;

  -- Subtasks, by the same rule and in the same transaction. Grouped by subtask
  -- as well as period, so two subtasks collapsing into the same week keep one
  -- row each rather than being merged into one.
  select coalesce(
           jsonb_agg(jsonb_build_object('s', subtask_id, 'p', period_start, 'c', completed_at)),
           '[]'::jsonb
         )
    into v_sub_rows
    from (
      select sc.subtask_id,
             task_period_start(p_cadence, sc.completed_at) as period_start,
             min(sc.completed_at) as completed_at
        from subtask_completions sc
        join task_subtasks ts on ts.id = sc.subtask_id
       where ts.task_id = p_task_id
       group by sc.subtask_id, task_period_start(p_cadence, sc.completed_at)
    ) s;

  delete from subtask_completions
   where subtask_id in (select id from task_subtasks where task_id = p_task_id);

  insert into subtask_completions (subtask_id, period_start, completed_at)
  select e ->> 's', (e ->> 'p')::date, (e ->> 'c')::timestamptz
    from jsonb_array_elements(v_sub_rows) e;
  get diagnostics v_subs_out = row_count;

  -- Applied last, inside the same transaction, so the cadence and the history
  -- it implies can never disagree.
  update tasks set cadence = p_cadence where id = p_task_id;

  return jsonb_build_object('rekeyed', v_tasks_out, 'subtaskRekeyed', v_subs_out, 'changed', true);
end;
$$;

-- Writes are meant to go through the app's password gate, so these are not
-- exposed to the anon/authenticated PostgREST roles. Guarded by role existence
-- so the file still runs on a plain Postgres.
do $$
begin
  execute 'revoke all on function task_period_start(text, timestamptz) from public';
  execute 'revoke all on function rekey_task_cadence(text, text) from public';
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function task_period_start(text, timestamptz) to service_role';
    execute 'grant execute on function rekey_task_cadence(text, text) to service_role';
  end if;
end $$;
