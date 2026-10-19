-- Transactions: make "Sync from Sheet" an all-or-nothing replace.
--
-- The sync route deleted every transaction and then re-inserted the Sheet's
-- rows 500 at a time, each chunk its own request with no transaction around
-- them. A failure on any chunk after the first — a dropped connection, a
-- timeout, one bad row — left the table holding part of the history, and
-- every dashboard figure quietly wrong until the next successful sync.
--
-- Doing the delete and the insert inside one function makes it a single
-- statement from the client's side: either the whole new set is committed or
-- the old set is untouched. The table lock stops two syncs (two tabs, a double
-- tap) interleaving their deletes and inserts into a doubled table.

create or replace function replace_transactions(p_rows jsonb)
returns integer
language plpgsql
as $$
declare
  inserted integer;
begin
  -- Same guard as the route: an empty payload is a broken read, never an
  -- instruction to delete everything. Checked here too so no caller can skip it.
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'replace_transactions: refusing to replace transactions with an empty set';
  end if;

  -- Readers keep seeing the old rows until commit; only other writers wait.
  lock table transactions in exclusive mode;

  delete from transactions where id > 0;

  insert into transactions
    (sheet_index, year_month, raw_date, date, type, asset, category, sub_category, description, amount, status)
  select
    r.sheet_index, r.year_month, r.raw_date, r.date, r.type, r.asset, r.category,
    r.sub_category, r.description, r.amount, r.status
  from jsonb_to_recordset(p_rows) as r(
    sheet_index text,
    year_month text,
    raw_date text,
    date date,
    type text,
    asset text,
    category text,
    sub_category text,
    description text,
    amount numeric,
    status boolean
  );

  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

-- Writes go through the app's password gate, so this is not exposed to the
-- anon/authenticated PostgREST roles. Guarded by role existence so the file
-- still runs on a plain Postgres.
do $$
begin
  execute 'revoke all on function replace_transactions(jsonb) from public';
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function replace_transactions(jsonb) to service_role';
  end if;
end $$;
