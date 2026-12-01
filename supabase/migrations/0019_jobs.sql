-- Job Hunt (/jobs): job posts collected from OnlineJobs.ph and LinkedIn (and
-- pasted in by hand, e.g. from JobStreet), and the applications made to them.
--
-- Sized for Supabase's free tier (500 MB). A post's description is the only
-- large column, so it is cleared once a post is 30 days old unless it has an
-- application (prune_job_posts). What's left of a row is a few hundred bytes —
-- title, company, skills, niche — kept for a year so the dashboard can still
-- count which skills and niches the market asks for. Counting happens in
-- Postgres (job_market_stats), so the dashboard downloads a few dozen rows of
-- totals rather than every post.

create table if not exists job_posts (
  -- '<source>:<id on that site>', so the same post seen by two searches is one row.
  id text primary key,
  source text not null check (source in ('onlinejobs', 'linkedin', 'jobstreet', 'other')),
  url text not null,
  title text not null,
  company text,
  company_url text,
  company_logo text,
  location text,
  work_type text,
  salary text,
  posted_at timestamptz,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  -- Plain text. Null until the post's own page has been read, and again once pruned.
  description text,
  -- Facts that only some sources give: hours a week, seniority, industry,
  -- applicant count, the recruiter who posted it.
  details jsonb not null default '{}'::jsonb,
  detail_fetched_at timestamptz,
  -- Normalised skills and keywords found in the post (src/lib/job-terms.ts),
  -- and the role family its title falls in. Neither depends on the career
  -- bank, so the fit score is worked out when the page is read, not stored.
  skills text[] not null default '{}',
  niche text,
  hidden boolean not null default false
);

create index if not exists job_posts_first_seen_idx on job_posts (first_seen_at desc, id);
create index if not exists job_posts_skills_idx on job_posts using gin (skills);

create table if not exists job_applications (
  -- One application per post. A post with an application is never pruned.
  job_id text primary key references job_posts (id) on delete restrict,
  status text not null check (status in ('saved', 'applied', 'interview', 'offer', 'rejected', 'ghosted', 'withdrawn')),
  applied_on date,
  notes text,
  -- Every status the application has had, oldest first: [{ "status": "applied", "at": "2026-12-01T…" }].
  -- The dashboard's response rate and days-to-reply come from this.
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table job_posts enable row level security;
alter table job_applications enable row level security;

-- Clear old descriptions and drop year-old posts nobody applied to.
create or replace function prune_job_posts()
returns void
language sql
as $$
  update job_posts p
     set description = null, details = p.details - 'descriptionHtml'
   where p.description is not null
     and p.first_seen_at < now() - interval '30 days'
     and not exists (select 1 from job_applications a where a.job_id = p.id);

  delete from job_posts p
   where p.first_seen_at < now() - interval '365 days'
     and not exists (select 1 from job_applications a where a.job_id = p.id);
$$;

-- Totals for the dashboard's market panel: how many posts named each skill,
-- how many fell in each niche, and how many arrived each week per source,
-- over posts first seen since `since`.
create or replace function job_market_stats(since timestamptz)
returns table (kind text, label text, bucket text, posts bigint)
language sql
stable
as $$
  select 'skill', s, null::text, count(*)
    from job_posts p, unnest(p.skills) s
   where p.first_seen_at >= since
   group by s
  union all
  select 'niche', coalesce(p.niche, 'Other'), null::text, count(*)
    from job_posts p
   where p.first_seen_at >= since
   group by coalesce(p.niche, 'Other')
  union all
  select 'week', p.source, to_char(date_trunc('week', p.first_seen_at at time zone 'Asia/Manila'), 'YYYY-MM-DD'), count(*)
    from job_posts p
   where p.first_seen_at >= since
   group by p.source, date_trunc('week', p.first_seen_at at time zone 'Asia/Manila');
$$;
