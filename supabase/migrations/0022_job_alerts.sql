-- Job Hunt: phone alerts for strong new posts.
--
-- Every 30 minutes Postgres asks the app to check OnlineJobs.ph
-- (POST /api/cron/jobs). Any post first seen in the last day that fits 85 or
-- more is sent to Telegram once; notified_at records that it went, so it never
-- goes twice. A send that fails leaves it null and the next run tries again.
alter table job_posts add column if not exists notified_at timestamptz;

-- The schedule. pg_cron runs it, pg_net makes the request; both are on the
-- free tier. The address and the secret live in Vault, not in this file (the
-- repo is public). Before running this part, store them once in the SQL editor:
--
--   select vault.create_secret('https://<your-app>.vercel.app/api/cron/jobs', 'job_alerts_url');
--   select vault.create_secret('<the CRON_SECRET you set on Vercel>', 'cron_secret');
--
-- To change one later: select vault.update_secret(id, '<new value>') with the
-- id from vault.secrets. To stop the alerts: select cron.unschedule('job-alerts');
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Scheduling under the same name again replaces the job rather than adding one.
select cron.schedule(
  'job-alerts',
  '*/30 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'job_alerts_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    -- A check takes 20–45s; pg_net's default 5s would hang up on it.
    timeout_milliseconds := 60000
  );
  $$
);
