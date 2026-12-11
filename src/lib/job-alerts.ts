import "server-only";
import { getSupabase, selectAll } from "@/lib/supabase";
import { scoreFit, type SkillProfile } from "@/lib/job-fit";
import { SOURCE_META, type JobSource } from "@/lib/jobs";
import { escapeHtml, sendTelegram, telegramConfigured } from "@/lib/telegram";

/**
 * Phone alerts for strong new posts, sent to Telegram at the end of every
 * refresh — the 30-minute OnlineJobs.ph check and the page's own refresh
 * alike, so a post found by either is never missed by the other.
 *
 * Fit is computed when read, never stored, so this doesn't look only at what
 * the refresh just added: it scores every post first seen in the last day
 * that hasn't been sent (notified_at is null). A send that fails is simply
 * tried again next run, with nothing to keep track of.
 */

/** Chosen by the user from ten days of posts: about two alerts a day. */
export const ALERT_FIT = 85;
/** Posts first seen this recently are considered. */
const ALERT_WINDOW_MS = 24 * 60 * 60_000;
/** A post that repeats one already sent this recently is a repost. */
const REPOST_WINDOW_DAYS = 30;
/** Telegram allows about one message a second to a chat. */
const SEND_GAP_MS = 1100;

/**
 * Office jobs posted as remote. OnlineJobs.ph calls every post "Remote", so
 * the only sign is the title: "Real Time Analyst (Cubao, Cyberpark 1)". Only
 * the title is read — descriptions say things like "our onsite team" of
 * remote roles. "Manila time" and the like are a time zone, not a place.
 */
const ON_SITE =
  /\b(on-?site|office[- ]based|in[- ]office|hybrid|walk-?in|skeleton workforce|makati|bgc|taguig|ortigas|pasig|quezon city|cubao|mandaluyong|san juan|greenhills|pasay|para[ñn]aque|alabang|muntinlupa|las pi[ñn]as|eastwood|cyberpark|cebu|davao|clark|pampanga|iloilo|bacolod|cavite|laguna|baguio|manila(?!\s*(time|hours|shift)))\b/i;

export const looksOnSite = (title: string) => ON_SITE.test(title);

interface AlertRow {
  id: string;
  source: JobSource;
  url: string;
  title: string;
  company: string | null;
  salary: string | null;
  work_type: string | null;
  skills: string[] | null;
  niche: string | null;
}

/**
 * The same post put up twice (Native Pest Management posted one twice, a
 * second apart). Title, company and pay all have to match: two "Property
 * Accountant" posts with no company named but different pay are two jobs.
 */
const norm = (s: string | null) => (s ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const repostKey = (r: { title: string; company: string | null; salary: string | null }) =>
  `${norm(r.title)}|${norm(r.company)}|${norm(r.salary)}`;

function alertText(row: AlertRow, score: number, appUrl: string | undefined): string {
  const facts = [row.company, row.salary, row.work_type].filter((x): x is string => Boolean(x?.trim()));
  const links = [`<a href="${escapeHtml(row.url)}">Open the post</a>`];
  if (appUrl) links.push(`<a href="${escapeHtml(`${appUrl}/jobs?job=${encodeURIComponent(row.id)}`)}">Open in Job Hunt</a>`);
  return [
    `<b>${score} · ${escapeHtml(row.title)}</b>`,
    facts.length ? escapeHtml(facts.join(" · ")) : null,
    escapeHtml(SOURCE_META[row.source]?.label ?? row.source),
    links.join(" · "),
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sends what's due and stamps it. Never fails the refresh it runs in: a
 * problem comes back as `error` for the refresh summary and the log.
 */
export async function sendJobAlerts(profile: SkillProfile, appUrl?: string): Promise<{ sent: number; error: string | null }> {
  if (!telegramConfigured()) return { sent: 0, error: null };
  const supabase = getSupabase();
  const since = new Date(Date.now() - ALERT_WINDOW_MS).toISOString();

  const pending = await selectAll<AlertRow>((from, to) =>
    supabase
      .from("job_posts")
      .select("id, source, url, title, company, salary, work_type, skills, niche")
      .gte("first_seen_at", since)
      .is("notified_at", null)
      .eq("hidden", false)
      .order("id")
      .range(from, to),
  );
  if (pending.error) return { sent: 0, error: `Reading posts to alert: ${pending.error.message}` };

  const strong = pending.data
    .map((row) => ({ row, score: scoreFit({ skills: row.skills ?? [], niche: row.niche }, profile).score }))
    .filter(({ row, score }) => score >= ALERT_FIT && !looksOnSite(row.title))
    .sort((a, b) => b.score - a.score || a.row.id.localeCompare(b.row.id));
  if (!strong.length) return { sent: 0, error: null };

  // A post already tracked needs no alert.
  const tracked = await supabase
    .from("job_applications")
    .select("job_id")
    .in("job_id", strong.map((s) => s.row.id));
  if (tracked.error) return { sent: 0, error: `Reading applications: ${tracked.error.message}` };
  const trackedIds = new Set((tracked.data ?? []).map((r) => r.job_id as string));

  const sentBefore = await selectAll<{ id: string; title: string; company: string | null; salary: string | null }>((from, to) =>
    supabase
      .from("job_posts")
      .select("id, title, company, salary")
      .gte("notified_at", new Date(Date.now() - REPOST_WINDOW_DAYS * 86_400_000).toISOString())
      .order("id")
      .range(from, to),
  );
  if (sentBefore.error) return { sent: 0, error: `Reading sent alerts: ${sentBefore.error.message}` };
  const seen = new Set(sentBefore.data.map(repostKey));

  const sentIds: string[] = [];
  let error: string | null = null;
  for (const { row, score } of strong) {
    if (trackedIds.has(row.id)) continue;
    const key = repostKey(row);
    if (seen.has(key)) continue;
    seen.add(key);
    if (sentIds.length) await sleep(SEND_GAP_MS);
    try {
      await sendTelegram(alertText(row, score, appUrl));
      sentIds.push(row.id);
    } catch (e) {
      // Most likely the bot's setup or Telegram itself: stop here, the rest go next run.
      error = e instanceof Error ? e.message : String(e);
      break;
    }
  }

  if (sentIds.length) {
    const stamped = await supabase.from("job_posts").update({ notified_at: new Date().toISOString() }).in("id", sentIds);
    if (stamped.error) error = `Marking alerts sent: ${stamped.error.message}`;
  }
  return { sent: sentIds.length, error };
}
