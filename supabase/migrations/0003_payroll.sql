-- PITC Payroll — submitted invoices and their payment status.
--
-- id is `text` for the same reason as land_expenses: real rows carry
-- hand-written ids ("seed-01" … "seed-09") alongside crypto.randomUUID()
-- values, and a uuid column would reject them at import time.
--
-- `week` is UNIQUE on purpose. The invoice generator upserts by payroll-week
-- label so regenerating a week updates its row instead of duplicating it —
-- previously enforced by a find() in application code, now enforced by the
-- database, which is the only place it can't be bypassed.

create table if not exists payroll_entries (
  id text primary key default gen_random_uuid()::text,
  number text not null,
  invoice_date date not null,
  week text not null unique,
  link text not null default '',
  amount numeric(14, 2) not null,
  -- rate/hours_per_day feed the derived "days worked" column. 0 means
  -- "unknown" (rows predating those fields) and renders as "—" rather than
  -- a bogus number, so they are not nullable.
  rate numeric(10, 2) not null default 0,
  hours_per_day numeric(6, 2) not null default 0,
  paid boolean not null default false,
  -- Null unless paid. `date`, not timestamptz: a calendar day with no zone.
  date_paid date,
  created_at timestamptz not null default now()
);

alter table payroll_entries enable row level security;
