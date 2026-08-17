-- Idea Board — first feature moved off localStorage.
--
-- Ids are supplied by the client (crypto.randomUUID) so the UI can insert
-- optimistically without waiting for a round-trip; the default is only a
-- fallback. Tags stay a text[] on the item rather than a join table because
-- that's exactly how the UI uses them (a flat list of chips per card), and
-- idea_board_tags is just the list of custom tag names the user has invented
-- so they stay offered in the dropdown even when no card currently uses them.

create table if not exists idea_board_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  notes text not null default '',
  tags text[] not null default '{}',
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  status text not null default 'idea' check (status in ('idea', 'planned', 'done')),
  created_at timestamptz not null default now()
);

create table if not exists idea_board_tags (
  tag text primary key
);

-- The project has "automatic RLS" on, so this is belt-and-braces: with RLS on
-- and no policies, anon/authenticated are denied everything while the
-- server-only service_role client (src/lib/supabase.ts) bypasses RLS entirely.
alter table idea_board_items enable row level security;
alter table idea_board_tags enable row level security;
