-- Land Payments — paid/unpaid state + the ad-hoc "other expenses" list.
--
-- The 17-payment schedule itself (₱300k down + 16×₱50k) stays hardcoded in
-- src/lib/land.ts: it's a fixed contract, not user data, so storing it would
-- just be a second copy that can drift. Only which ones are ticked is state,
-- keyed by the schedule's stable payment ids ("down", "inst-2025-05", …).

create table if not exists land_payment_status (
  payment_id text primary key,
  paid boolean not null default false
);

-- `date` (not timestamptz) because these are calendar days with no time or
-- zone meaning; Postgres hands them back as "yyyy-mm-dd", which is exactly
-- what the UI already parses as a LOCAL date per the project's date rule.
-- id is `text`, not `uuid`, on purpose: existing localStorage rows carry
-- hand-written seed ids like "seed-notary" alongside real crypto.randomUUID()
-- values, and a uuid column would reject them at import time. New rows still
-- get a uuid string by default.
create table if not exists land_expenses (
  id text primary key default gen_random_uuid()::text,
  date date not null,
  description text not null,
  amount numeric(14, 2) not null,
  created_at timestamptz not null default now()
);

alter table land_payment_status enable row level security;
alter table land_expenses enable row level security;
