-- Job Hunt, round two.
--
-- Applications get the facts the applications table shows that a post often
-- doesn't carry, or carries wrongly: who you're dealing with, the hours, and
-- the pay as offered or agreed. Each is optional and overrides what the post
-- says (the recruiter LinkedIn shows, OnlineJobs.ph's hours a week, the
-- post's salary text).
alter table job_applications
  add column if not exists contact text,
  add column if not exists hours_per_week numeric check (hours_per_week is null or (hours_per_week > 0 and hours_per_week <= 100)),
  add column if not exists pay text;

-- The market totals take an optional list of platforms. The old one-argument
-- version is dropped first: with both in place PostgREST can't tell which a
-- call means.
drop function if exists job_market_stats(timestamptz);

create or replace function job_market_stats(since timestamptz, sources text[] default null)
returns table (kind text, label text, bucket text, posts bigint)
language sql
stable
as $$
  with p as (
    select * from job_posts
     where first_seen_at >= since
       and (sources is null or source = any (sources))
  )
  select 'skill', s, null::text, count(*)
    from p, unnest(p.skills) s
   group by s
  union all
  select 'niche', coalesce(p.niche, 'Other'), null::text, count(*)
    from p
   group by coalesce(p.niche, 'Other')
  union all
  select 'week', p.source, to_char(date_trunc('week', p.first_seen_at at time zone 'Asia/Manila'), 'YYYY-MM-DD'), count(*)
    from p
   group by p.source, date_trunc('week', p.first_seen_at at time zone 'Asia/Manila');
$$;
