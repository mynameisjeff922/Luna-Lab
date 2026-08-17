-- Finance transactions — imported once from the Google Sheet, which stops
-- being read at runtime after the cutover.
--
-- Column names mirror the Transaction type in src/lib/types.ts (snake_cased).
-- `date` is nullable because the sheet genuinely contains undated rows, and
-- the domain logic in finance.ts already handles `date: null` throughout
-- (getNetWorth counts them; the month-based selectors skip them). Making it
-- NOT NULL here would silently drop those rows on import.
--
-- `raw_date` keeps the sheet's original string so nothing is lost if a value
-- fails to parse — the import can be audited against the source afterwards.

create table if not exists transactions (
  id bigserial primary key,
  -- The sheet's own index column, kept for traceability back to the source row.
  sheet_index text not null default '',
  year_month text not null default '',
  raw_date text not null default '',
  date date,
  type text not null check (type in ('Income', 'Expense', 'Transfer In', 'Transfer Out')),
  asset text not null default '',
  category text not null default '',
  sub_category text not null default '',
  description text not null default '',
  amount numeric(14, 2) not null,
  status boolean not null default false,
  created_at timestamptz not null default now()
);

-- Every page filters or sorts by date, so this is the one index that earns itself.
create index if not exists transactions_date_idx on transactions (date);

alter table transactions enable row level security;
