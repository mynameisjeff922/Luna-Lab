-- Job Hunt: Upwork as a source of its own.
--
-- Upwork posts can't be read automatically (signed-in pages behind bot
-- protection), so like JobStreet they come in through "Check a link": the
-- link is pasted, the post's text pasted with it, and tracking it adds the
-- row. Keyed 'upwork:<~01… job id>' so the same job reached by its different
-- Upwork links (job page, apply page, proposal page) is one post.

alter table job_posts drop constraint if exists job_posts_source_check;
alter table job_posts
  add constraint job_posts_source_check
  check (source in ('onlinejobs', 'linkedin', 'jobstreet', 'upwork', 'other'));
