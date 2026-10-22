-- A second date on every transaction: when the money actually left (or
-- reached) the account, as opposed to `date`, when the purchase happened.
--
-- A card purchase on Sep 22 that is paid on Oct 15 — or converted into three
-- monthly installments — is spending on Sep 22, but the account balance only
-- drops on the day each payment is made. Spending figures keep bucketing on
-- `date`; balances and net worth bucket on `paid_date`.
--
-- Nullable, and null means "same as `date`", so every existing row keeps
-- exactly the meaning it had. It comes from column K ("Paid Date") of the
-- Sheet's Income Expense tab.
--
-- Run in the Supabase SQL editor. Additive: code that predates it ignores the
-- column, and the old replace_transactions() ignores the extra key.

alter table transactions add column if not exists paid_date date;

-- Same function as 0017, now carrying paid_date.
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
    (sheet_index, year_month, raw_date, date, paid_date, type, asset, category, sub_category, description, amount, status)
  select
    r.sheet_index, r.year_month, r.raw_date, r.date, r.paid_date, r.type, r.asset, r.category,
    r.sub_category, r.description, r.amount, r.status
  from jsonb_to_recordset(p_rows) as r(
    sheet_index text,
    year_month text,
    raw_date text,
    date date,
    paid_date date,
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

do $$
begin
  execute 'revoke all on function replace_transactions(jsonb) from public';
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function replace_transactions(jsonb) to service_role';
  end if;
end $$;
