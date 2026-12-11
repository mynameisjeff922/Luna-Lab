import "server-only";
import { getSupabase, selectAll, type ReadResult } from "@/lib/supabase";
import { sendJobAlerts } from "@/lib/job-alerts";
import { logError } from "@/lib/log";
import type { CareerBank } from "@/lib/career-bank";
import { scoreFit, skillProfile, type SkillProfile } from "@/lib/job-fit";
import { classifyNiche, extractSkills, TERM_BY_LABEL } from "@/lib/job-terms";
import { readPost, searchLinkedIn, searchOnlineJobs, SiteError, type ScrapedDetail, type ScrapedJob } from "@/lib/job-sources";
import { noteText, resumeText, scriptText, tailorNote, tailorResume, tailorScript, tailorSubjects, type TailorInput } from "@/lib/job-tailor";
import {
  APPLICATION_COLUMNS,
  LISTING_COLUMNS,
  SEARCH_QUERIES,
  rowToApplication,
  type ApplicationRow,
  type JobBoard,
  type ApplicationRow as AppRow,
  type CheckedJob,
  type CheckResult,
  type JobDetail,
  type Tailored,
  type JobListing,
  type JobListingRow,
  type JobSource,
  type MarketStats,
  type RefreshSummary,
} from "@/lib/jobs";

/**
 * Job Hunt's server side: the board the page renders, reading a post's full
 * text when it's opened, the refresh that collects new posts, and the market
 * totals for the dashboard. Shared by the /jobs page and the /api/jobs routes.
 */

export const CAREER_BANK_KEY = "career-bank";
const REFRESH_KEY = "jobs-refresh";
/** The 30-minute OnlineJobs.ph check keeps its own, so the page's 6-hourly refresh (and LinkedIn with it) still runs. */
const CHECK_KEY = "jobs-refresh:onlinejobs";

/** The list shows posts first seen in this window, plus every post with an application. */
const LIST_WINDOW_DAYS = 45;
/** Post pages read per site per refresh, best pre-scores first. The rest are read when opened. */
const DETAIL_BUDGET_PER_SITE = 15;
/** Pause between two requests to the same site. */
const REQUEST_GAP_MS = 900;
/** Posts older than this when found aren't added. */
const MAX_POST_AGE_DAYS = 30;
/** A refresh within this long of the last one returns that one instead of asking the sites again. */
const MIN_REFRESH_GAP_MS = 10 * 60_000;
/** Descriptions are cleared after 30 days (prune_job_posts), so reading one back later isn't attempted either. */
const DETAIL_MAX_AGE_DAYS = 30;

async function readSetting<T>(key: string): Promise<ReadResult<T | null>> {
  const { data, error } = await getSupabase().from("app_settings").select("value").eq("key", key).maybeSingle();
  if (error) return { data: null, error };
  return { data: (data?.value as T | undefined) ?? null, error: null };
}

async function writeSetting(key: string, value: unknown) {
  return getSupabase().from("app_settings").upsert({ key, value, updated_at: new Date().toISOString() });
}

export async function readCareerBank(): Promise<ReadResult<CareerBank | null>> {
  return readSetting<CareerBank>(CAREER_BANK_KEY);
}

/** The resume builder's ticks (`BuilderPicks`). Read only with a session, like the bank. */
export const RESUME_BUILDER_KEY = "resume-builder";

export async function readResumeBuilder(): Promise<ReadResult<unknown>> {
  return readSetting<unknown>(RESUME_BUILDER_KEY);
}

export async function writeResumeBuilder(picks: unknown) {
  return writeSetting(RESUME_BUILDER_KEY, picks);
}

const EMPTY_PROFILE: SkillProfile = { tagLevel: new Map(), skillNames: [] };

function toListing(row: JobListingRow, profile: SkillProfile): Omit<JobListing, "application"> {
  const skills = row.skills ?? [];
  return {
    id: row.id,
    source: row.source,
    url: row.url,
    title: row.title,
    company: row.company,
    companyLogo: row.company_logo,
    location: row.location,
    workType: row.work_type,
    salary: row.salary,
    postedAt: row.posted_at,
    firstSeenAt: row.first_seen_at,
    skills,
    niche: row.niche,
    hidden: row.hidden,
    recruiterName: row.recruiter_name,
    hoursPerWeek: row.hours_per_week && Number(row.hours_per_week) > 0 ? Number(row.hours_per_week) : null,
    fit: scoreFit({ skills, niche: row.niche }, profile),
  };
}

export async function readJobBoard(): Promise<ReadResult<JobBoard>> {
  const supabase = getSupabase();
  const since = new Date(Date.now() - LIST_WINDOW_DAYS * 86_400_000).toISOString();

  const [posts, apps, bank, refresh, check] = await Promise.all([
    selectAll<JobListingRow>((from, to) =>
      supabase
        .from("job_posts")
        .select(LISTING_COLUMNS)
        .gte("first_seen_at", since)
        .order("first_seen_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    selectAll<ApplicationRow>((from, to) =>
      supabase
        .from("job_applications")
        .select(APPLICATION_COLUMNS)
        .order("created_at")
        .order("job_id")
        .range(from, to),
    ),
    readCareerBank(),
    readSetting<RefreshSummary>(REFRESH_KEY),
    readSetting<RefreshSummary>(CHECK_KEY),
  ]);
  if (posts.error) return { data: null, error: posts.error };
  if (apps.error) return { data: null, error: apps.error };
  if (bank.error) return { data: null, error: bank.error };
  if (refresh.error) return { data: null, error: refresh.error };
  if (check.error) return { data: null, error: check.error };

  // Applications to posts older than the window still belong on the board.
  const have = new Set(posts.data.map((p) => p.id));
  const missing = apps.data.map((a) => a.job_id).filter((id) => !have.has(id));
  const older: JobListingRow[] = [];
  for (let i = 0; i < missing.length; i += 100) {
    const chunk = missing.slice(i, i + 100);
    const res = await selectAll<JobListingRow>((from, to) =>
      supabase.from("job_posts").select(LISTING_COLUMNS).in("id", chunk).order("id").range(from, to),
    );
    if (res.error) return { data: null, error: res.error };
    older.push(...res.data);
  }

  const profile = bank.data ? skillProfile(bank.data) : EMPTY_PROFILE;
  const byJob = new Map(apps.data.map((a) => [a.job_id, rowToApplication(a)]));
  const jobs = [...posts.data, ...older].map((row) => ({
    ...toListing(row, profile),
    application: byJob.get(row.id) ?? null,
  }));

  return { data: { jobs, lastRefresh: refresh.data, lastCheck: check.data, hasCareerBank: Boolean(bank.data) }, error: null };
}

// --- A post's full text ----------------------------------------------------

interface DetailRow {
  id: string;
  source: JobSource;
  url: string;
  title: string;
  company: string | null;
  company_url: string | null;
  work_type: string | null;
  salary: string | null;
  first_seen_at: string;
  description: string | null;
  details: JobDetail["details"] | null;
  detail_fetched_at: string | null;
  skills: string[] | null;
}

const rowToDetail = (r: DetailRow): JobDetail => ({
  id: r.id,
  description: r.description,
  companyUrl: r.company_url,
  details: r.details ?? {},
});

/** What a post's page adds to its row: the text, the facts, and skills worked out from the full text. */
function detailUpdate(detail: ScrapedDetail, row: { title: string; skills: string[]; company: string | null; work_type: string | null; salary: string | null }, prevDetails: Record<string, unknown> = {}) {
  // Site tags the row already carried (OnlineJobs.ph's badges) are kept;
  // known terms are recomputed from the fuller text.
  const keptTags = row.skills.filter((s) => !TERM_BY_LABEL.has(s));
  return {
    description: detail.description || null,
    details: { ...prevDetails, ...detail.details },
    detail_fetched_at: new Date().toISOString(),
    skills: extractSkills(`${row.title}\n${detail.description}`, [...keptTags, ...detail.siteTags]),
    company: row.company ?? detail.company,
    work_type: row.work_type ?? detail.workType,
    salary: row.salary ?? detail.salary,
  };
}

/** The post's full text, reading its page first if that hasn't happened yet. */
export async function readJobDetail(id: string): Promise<ReadResult<JobDetail | null>> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("job_posts")
    .select("id, source, url, title, company, company_url, work_type, salary, first_seen_at, description, details, detail_fetched_at, skills")
    .eq("id", id)
    .maybeSingle();
  if (error) return { data: null, error };
  if (!data) return { data: null, error: null };
  const row = data as DetailRow;

  const fresh = Date.now() - new Date(row.first_seen_at).getTime() < DETAIL_MAX_AGE_DAYS * 86_400_000;
  if (row.detail_fetched_at || !fresh) return { data: rowToDetail(row), error: null };

  let scraped: ScrapedDetail | null;
  try {
    scraped = await readPost(row.source, row.url);
  } catch (e) {
    return { data: { ...rowToDetail(row), readError: e instanceof Error ? e.message : "Couldn't read the post." }, error: null };
  }
  if (!scraped) return { data: rowToDetail(row), error: null };

  const update = detailUpdate(scraped, { ...row, skills: row.skills ?? [] }, row.details ?? {});
  const { error: writeError } = await supabase.from("job_posts").update(update).eq("id", id);
  if (writeError) return { data: null, error: writeError };
  return { data: { ...rowToDetail({ ...row, ...update }), }, error: null };
}

// --- Refresh ---------------------------------------------------------------

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * One site's requests, one at a time with a pause between. Both sites answer
 * 429 to a burst, so a refresh never sends them one; and at the first 429 it
 * stops asking that site for the rest of the refresh rather than pressing on.
 */
async function politely<T, R>(items: T[], fn: (item: T) => Promise<R>, onError: (item: T, message: string) => void): Promise<(R | undefined)[]> {
  const out: (R | undefined)[] = [];
  let stopped = false;
  for (let i = 0; i < items.length; i++) {
    if (stopped) {
      out.push(undefined);
      continue;
    }
    if (i > 0) await sleep(REQUEST_GAP_MS);
    try {
      out.push(await fn(items[i]));
    } catch (e) {
      out.push(undefined);
      if (e instanceof SiteError && e.status === 429) {
        stopped = true;
        onError(items[i], `${e.message}; stopped asking it for this refresh`);
      } else onError(items[i], message(e));
    }
  }
  return out;
}

const SEARCHERS: { source: JobSource; label: string; search: (q: string) => Promise<ScrapedJob[]> }[] = [
  { source: "onlinejobs", label: "OnlineJobs.ph", search: searchOnlineJobs },
  { source: "linkedin", label: "LinkedIn", search: searchLinkedIn },
];

/**
 * Search both sites, add the posts not seen before, read the pages of the
 * most promising new ones, and prune. Existing posts only get `last_seen_at`
 * moved on — never re-inserted — so nothing about them (hidden, an opened
 * description) is lost. The two sites are worked in parallel, each one
 * request at a time.
 */
export async function refreshJobs({
  force = false,
  sites,
  appUrl,
}: {
  force?: boolean;
  /** Only these sites; all of them when left out. The 30-minute check passes ["onlinejobs"]. */
  sites?: JobSource[];
  /** The app's own address, for the "Open in Job Hunt" link in alerts. */
  appUrl?: string;
} = {}): Promise<ReadResult<RefreshSummary & { skipped?: boolean }>> {
  const supabase = getSupabase();
  const searchers = sites ? SEARCHERS.filter((s) => sites.includes(s.source)) : SEARCHERS;
  // One summary per set of sites; ["onlinejobs"] lands on CHECK_KEY.
  const key = sites ? `${REFRESH_KEY}:${[...sites].sort().join(",")}` : REFRESH_KEY;

  const last = await readSetting<RefreshSummary>(key);
  if (last.error) return { data: null, error: last.error };
  if (!force && last.data && Date.now() - new Date(last.data.at).getTime() < MIN_REFRESH_GAP_MS) {
    return { data: { ...last.data, skipped: true }, error: null };
  }

  const errors: string[] = [];
  const note = (text: string) => {
    if (errors.length < 10) errors.push(text);
  };

  const perSite = await Promise.all(
    searchers.map((s) => politely(SEARCH_QUERIES, (q) => s.search(q), (q, m) => note(`${s.label} “${q}”: ${m}`))),
  );

  // OnlineJobs.ph search isn't sorted by date, so it turns up posts from months back.
  const oldest = Date.now() - MAX_POST_AGE_DAYS * 86_400_000;
  const found = new Map<string, ScrapedJob>();
  for (const results of perSite) {
    for (const job of results.flatMap((r) => r ?? [])) {
      if (job.postedAt && new Date(job.postedAt).getTime() < oldest) continue;
      if (!found.has(job.id)) found.set(job.id, job);
    }
  }

  // Which of these are already stored.
  const ids = [...found.keys()];
  const existing = new Set<string>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.from("job_posts").select("id").in("id", ids.slice(i, i + 100));
    if (error) return { data: null, error };
    for (const r of data ?? []) existing.add(r.id as string);
  }

  const bank = await readCareerBank();
  if (bank.error) return { data: null, error: bank.error };
  const profile = bank.data ? skillProfile(bank.data) : EMPTY_PROFILE;

  const now = new Date().toISOString();
  const fresh = [...found.values()]
    .filter((j) => !existing.has(j.id))
    .map((j) => {
      const skills = extractSkills(`${j.title}\n${j.snippet ?? ""}`, j.siteTags);
      const niche = classifyNiche(j.title);
      return {
        job: j,
        pre: scoreFit({ skills, niche }, profile).score,
        row: {
          id: j.id,
          source: j.source,
          url: j.url,
          title: j.title,
          company: j.company,
          company_url: j.companyUrl,
          company_logo: j.companyLogo,
          location: j.location,
          work_type: j.workType,
          salary: j.salary,
          posted_at: j.postedAt,
          first_seen_at: now,
          last_seen_at: now,
          description: null as string | null,
          details: {} as Record<string, unknown>,
          detail_fetched_at: null as string | null,
          skills,
          niche,
        },
      };
    })
    .sort((a, b) => b.pre - a.pre);

  // Read the full page of each site's most promising new posts, so their
  // skills — and so their fit — come from the whole text rather than a title.
  // The rest are read when opened.
  let detailsRead = 0;
  await Promise.all(
    searchers.map(async (s) => {
      const toRead = fresh.filter((f) => f.job.source === s.source).slice(0, DETAIL_BUDGET_PER_SITE);
      const reads = await politely(toRead, (f) => readPost(f.job.source, f.job.url), (f, m) => note(`${s.label} post ${f.job.url}: ${m}`));
      reads.forEach((detail, i) => {
        if (!detail) return;
        Object.assign(toRead[i].row, detailUpdate(detail, toRead[i].row));
        detailsRead++;
      });
    }),
  );

  if (fresh.length) {
    const { error } = await supabase.from("job_posts").upsert(fresh.map((f) => f.row), { onConflict: "id", ignoreDuplicates: true });
    if (error) return { data: null, error };
  }
  const seen = [...existing];
  for (let i = 0; i < seen.length; i += 100) {
    const { error } = await supabase.from("job_posts").update({ last_seen_at: now }).in("id", seen.slice(i, i + 100));
    if (error) return { data: null, error };
  }

  const prune = await supabase.rpc("prune_job_posts");
  if (prune.error) errors.push(`Prune: ${prune.error.message}`);

  // Last, once the new posts are stored and their full pages read.
  const alerts = await sendJobAlerts(profile, appUrl);
  if (alerts.error) logError("job alerts", alerts.error);

  const summary: RefreshSummary = {
    at: now,
    found: found.size,
    added: fresh.length,
    detailsRead,
    errors,
    alerted: alerts.sent,
    ...(alerts.error ? { alertError: alerts.error } : {}),
  };
  const saved = await writeSetting(key, summary);
  if (saved.error) return { data: null, error: saved.error };
  return { data: summary, error: null };
}

// --- Adding a post by hand -------------------------------------------------

export interface ManualJob {
  url: string;
  title?: string;
  company?: string;
  location?: string;
  salary?: string;
  workType?: string;
  description?: string;
}

function sourceOf(url: URL): { source: JobSource; externalId: string } {
  const host = url.hostname.replace(/^www\./, "");
  const digits = url.pathname.match(/(\d{5,})(?!.*\d{5,})/)?.[1];
  if (/onlinejobs\.ph$/.test(host) && digits) return { source: "onlinejobs", externalId: digits };
  if (/linkedin\.com$/.test(host)) {
    const id = url.searchParams.get("currentJobId") ?? digits;
    if (id) return { source: "linkedin", externalId: id };
  }
  if (/jobstreet\.com/.test(host) && digits) return { source: "jobstreet", externalId: digits };
  if (/upwork\.com$/.test(host)) {
    // A job's id is its "~01…" ciphertext, the same in /jobs/~01…,
    // /freelance-jobs/apply/Title_~01…/ and /nx/proposals/job/~01…/apply/.
    const cipher = url.pathname.match(/~(0[0-9a-z]{8,})/i)?.[1];
    if (cipher) return { source: "upwork", externalId: cipher.toLowerCase() };
    if (digits) return { source: "upwork", externalId: digits };
  }
  // Anything else is keyed by its address.
  let hash = 0;
  for (const ch of url.href) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return { source: "other", externalId: (hash >>> 0).toString(36) };
}

/** The one address a post is kept under, whichever of the site's links was pasted. */
function canonicalUrl(source: JobSource, externalId: string, url: URL): string {
  if (source === "linkedin") return `https://www.linkedin.com/jobs/view/${externalId}`;
  if (source === "upwork" && externalId.startsWith("0")) return `https://www.upwork.com/jobs/~${externalId}`;
  return url.href;
}

/** A link or title the user has to fix comes back as `problem`, not as an error. */
export async function addManualJob(
  input: ManualJob,
): Promise<ReadResult<{ id: string; existed: boolean } | { problem: string }>> {
  const supabase = getSupabase();
  let url: URL;
  try {
    url = new URL(input.url.trim());
    if (!/^https?:$/.test(url.protocol)) throw new Error();
  } catch {
    return { data: { problem: "That doesn't look like a link to a job post." }, error: null };
  }
  const { source, externalId } = sourceOf(url);
  const id = `${source}:${externalId}`;
  const href = canonicalUrl(source, externalId, url);

  const { data: found, error: findError } = await supabase.from("job_posts").select("id, hidden").eq("id", id).maybeSingle();
  if (findError) return { data: null, error: findError };
  if (found) {
    if (found.hidden) await supabase.from("job_posts").update({ hidden: false }).eq("id", id);
    return { data: { id, existed: true }, error: null };
  }

  // OnlineJobs.ph and LinkedIn links can fill themselves in.
  let scraped: ScrapedDetail | null = null;
  if (!input.description?.trim() || !input.title?.trim()) {
    try {
      scraped = await readPost(source, href);
    } catch {
      scraped = null;
    }
  }
  const title = input.title?.trim() || scraped?.title;
  if (!title) return { data: { problem: "Add the job title — this link can't be read automatically." }, error: null };

  const description = input.description?.trim() || scraped?.description || null;
  const now = new Date().toISOString();
  const row = {
    id,
    source,
    url: href,
    title,
    company: input.company?.trim() || scraped?.company || null,
    location: input.location?.trim() || (source === "upwork" ? "Remote" : null),
    work_type: input.workType?.trim() || scraped?.workType || null,
    salary: input.salary?.trim() || scraped?.salary || null,
    posted_at: null,
    first_seen_at: now,
    last_seen_at: now,
    description,
    details: scraped?.details ?? {},
    // Pasted text counts as read: there's no page to go back to for JobStreet.
    detail_fetched_at: now,
    skills: extractSkills(`${title}\n${description ?? ""}`, scraped?.siteTags ?? []),
    niche: classifyNiche(title),
  };
  const { error } = await supabase.from("job_posts").insert(row);
  if (error) return { data: null, error };
  return { data: { id, existed: false }, error: null };
}

// --- Market totals ---------------------------------------------------------

/** Market totals over the last `days` (null: everything), optionally only from some platforms. */
export async function readMarketStats(days: number | null, sources: JobSource[] | null = null): Promise<ReadResult<MarketStats>> {
  const supabase = getSupabase();
  const since = days ? new Date(Date.now() - days * 86_400_000).toISOString() : "2000-01-01T00:00:00Z";

  const [stats, bank] = await Promise.all([
    supabase.rpc("job_market_stats", { since, sources: sources?.length ? sources : null }),
    readCareerBank(),
  ]);
  if (stats.error) return { data: null, error: stats.error };
  if (bank.error) return { data: null, error: bank.error };
  const profile = bank.data ? skillProfile(bank.data) : null;

  const rows = (stats.data ?? []) as { kind: string; label: string; bucket: string | null; posts: number }[];
  const skills = rows
    .filter((r) => r.kind === "skill")
    .map((r) => {
      const term = TERM_BY_LABEL.get(r.label);
      // A site tag the term list doesn't know can't be judged either way.
      const have = term && profile ? (scoreFit({ skills: [r.label], niche: null }, profile).matched.length > 0) : null;
      return { label: r.label, posts: Number(r.posts), have };
    })
    .sort((a, b) => b.posts - a.posts);
  const niches = rows
    .filter((r) => r.kind === "niche")
    .map((r) => ({ label: r.label, posts: Number(r.posts) }))
    .sort((a, b) => b.posts - a.posts);
  const weeks = rows
    .filter((r) => r.kind === "week")
    .map((r) => ({ week: r.bucket ?? "", source: r.label as JobSource, posts: Number(r.posts) }))
    .sort((a, b) => a.week.localeCompare(b.week));

  return { data: { since, skills, niches, weeks, total: niches.reduce((s, n) => s + n.posts, 0) }, error: null };
}

// --- Tailoring -------------------------------------------------------------

/** The KISS note and resume for a post, or why there are none. */
export async function tailorFor(input: TailorInput): Promise<ReadResult<Tailored | { problem: string }>> {
  const bank = await readCareerBank();
  if (bank.error) return { data: null, error: bank.error };
  if (!bank.data) {
    return { data: { problem: "No career bank yet. Run `node scripts/import-career-bank.mjs --write` on your computer." }, error: null };
  }
  const note = tailorNote(input, bank.data);
  const resume = tailorResume(input, bank.data);
  const script = tailorScript(input, bank.data);
  return {
    data: {
      note,
      resume,
      script,
      noteText: noteText(note),
      resumeText: resumeText(resume),
      scriptText: scriptText(script),
      subjects: tailorSubjects(input, bank.data),
      importedAt: bank.data.importedAt,
    },
    error: null,
  };
}

// --- Checking a link without adding it -------------------------------------

export interface CheckInput {
  url: string;
  title?: string;
  company?: string;
  salary?: string;
  description?: string;
}

/**
 * Read a post from its link and score and tailor it, without adding it to
 * the list — the list lags the sites, and a link is how a post you're looking
 * at right now gets checked. A post already in the list is read from there.
 * A link that can't be read (JobStreet, other sites) asks for the post to be
 * pasted, and the pasted text is used as-is.
 */
export async function checkLink(input: CheckInput): Promise<ReadResult<CheckResult | { problem: string }>> {
  let url: URL;
  try {
    url = new URL(input.url.trim());
    if (!/^https?:$/.test(url.protocol)) throw new Error();
  } catch {
    return { data: { problem: "That doesn't look like a link to a job post." }, error: null };
  }
  const { source, externalId } = sourceOf(url);
  const id = `${source}:${externalId}`;
  const href = canonicalUrl(source, externalId, url);
  const supabase = getSupabase();

  const [stored, app, bank] = await Promise.all([
    supabase
      .from("job_posts")
      .select("id, title, company, company_url, company_logo, location, work_type, salary, description, details, skills, niche")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("job_applications").select(APPLICATION_COLUMNS).eq("job_id", id).maybeSingle<AppRow>(),
    readCareerBank(),
  ]);
  if (stored.error) return { data: null, error: stored.error };
  if (app.error) return { data: null, error: app.error };
  if (bank.error) return { data: null, error: bank.error };
  const profile = bank.data ? skillProfile(bank.data) : EMPTY_PROFILE;

  const pasted = input.description?.trim();
  let scraped: ScrapedDetail | null = null;
  let readError: string | null = null;
  // A stored post with its text needs no request; pasted text replaces reading.
  if (!pasted && !stored.data?.description) {
    try {
      scraped = await readPost(source, href);
    } catch (e) {
      readError = message(e);
    }
  }

  const s = stored.data;
  const title = input.title?.trim() || scraped?.title || s?.title;
  const description = pasted || scraped?.description || s?.description || null;
  if (!title || !description) {
    const site = SEARCHERS.find((x) => x.source === source)?.label;
    return {
      data: {
        kind: "needs-text",
        source,
        url: href,
        reason: readError
          ? `${site ?? "The site"} couldn't be read just now (${readError}). Paste the post instead.`
          : site
            ? "That post couldn't be read. Paste it instead."
            : source === "upwork"
              ? "Upwork posts can't be read automatically (they sit behind a sign-in). Paste the post's title and description from Upwork."
              : `${source === "jobstreet" ? "JobStreet" : "This site"} can't be read automatically. Paste the post's title and description.`,
      },
      error: null,
    };
  }

  const company = input.company?.trim() || s?.company || scraped?.company || null;
  const keptTags = (s?.skills as string[] | null)?.filter((t) => !TERM_BY_LABEL.has(t)) ?? [];
  const skills = extractSkills(`${title}\n${description}`, [...keptTags, ...(scraped?.siteTags ?? [])]);
  const niche = classifyNiche(title);

  const job: CheckedJob = {
    url: href,
    source,
    storedId: s ? id : null,
    title,
    company,
    companyLogo: s?.company_logo ?? scraped?.companyLogo ?? null,
    location: s?.location ?? (source === "onlinejobs" || source === "upwork" ? "Remote" : null),
    workType: s?.work_type ?? scraped?.workType ?? null,
    salary: input.salary?.trim() || s?.salary || scraped?.salary || null,
    skills,
    niche,
    fit: scoreFit({ skills, niche }, profile),
    detail: {
      id,
      description,
      companyUrl: s?.company_url ?? null,
      details: { ...((s?.details as JobDetail["details"] | null) ?? {}), ...(scraped?.details ?? {}) },
    },
    application: app.data ? rowToApplication(app.data) : null,
  };

  const tailored = await tailorFor({ title, company, skills, niche });
  if (tailored.error) return { data: null, error: tailored.error };
  return {
    data: {
      kind: "checked",
      job,
      tailored: "problem" in tailored.data ? null : tailored.data,
      tailorError: "problem" in tailored.data ? tailored.data.problem : null,
    },
    error: null,
  };
}
