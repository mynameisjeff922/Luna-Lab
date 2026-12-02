import "server-only";
import type { JobSource } from "@/lib/jobs";

/**
 * Reading job posts off OnlineJobs.ph and LinkedIn's public (signed-out) pages.
 *
 * Both serve plain HTML to an ordinary request, so these are small regex
 * parsers over the parts of the page that carry a post: the search results
 * (a page of cards) and the post's own page (full text and the poster).
 * JobStreet is deliberately absent — it sits behind bot protection that turns
 * automated requests away, and the app doesn't try to get round that; its
 * posts come in through "Add a job" instead.
 *
 * Kept polite: a request identifies itself, has a timeout, isn't retried,
 * and a refresh reads one results page per search plus a capped number of
 * post pages (see refreshJobs in jobs-server.ts).
 */

const USER_AGENT = "Mozilla/5.0 (compatible; LunaLab-JobHunt/1.0; personal job tracker)";
const TIMEOUT_MS = 12_000;

export interface ScrapedJob {
  id: string;
  source: JobSource;
  url: string;
  title: string;
  company: string | null;
  companyUrl: string | null;
  companyLogo: string | null;
  location: string | null;
  workType: string | null;
  salary: string | null;
  postedAt: string | null;
  /** A teaser from the results page; the full text comes from `ScrapedDetail`. */
  snippet: string | null;
  siteTags: string[];
}

export interface ScrapedDetail {
  title: string | null;
  companyLogo: string | null;
  description: string;
  company: string | null;
  workType: string | null;
  salary: string | null;
  siteTags: string[];
  details: Record<string, unknown>;
}

/** A site answered with an error status. 429 means slow down: the refresh stops asking that site. */
export class SiteError extends Error {
  constructor(
    readonly host: string,
    readonly status: number,
  ) {
    super(status === 429 ? `${host} asked us to slow down (429)` : `${host} answered ${status}`);
  }
}

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml", "accept-language": "en-US,en;q=0.8" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new SiteError(new URL(url).hostname, res.status);
  return res.text();
}

// --- HTML helpers ----------------------------------------------------------

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", bull: "•" };

export function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

/** Block-level tags become line breaks, list items bullets, everything else is dropped. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/\r/g, "")
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<li[^>]*>/gi, "\n• ")
      .replace(/<\/(p|div|li|ul|ol|h[1-6])>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const clean = (s: string | undefined | null): string | null => {
  if (!s) return null;
  const t = decodeEntities(s.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
  return t || null;
};

const first = (html: string, re: RegExp): string | null => clean(html.match(re)?.[1]);

// --- OnlineJobs.ph ---------------------------------------------------------

const OLJ = "https://www.onlinejobs.ph";

/** "2026-12-01 01:08:28" in Manila time → ISO. */
function manilaToIso(s: string | null): string | null {
  const m = s?.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/);
  return m ? new Date(`${m[1]}T${m[2]}+08:00`).toISOString() : null;
}

export async function searchOnlineJobs(query: string): Promise<ScrapedJob[]> {
  const html = await fetchHtml(`${OLJ}/jobseekers/jobsearch?jobkeyword=${encodeURIComponent(query)}`);
  const jobs: ScrapedJob[] = [];
  const cards = html.matchAll(/<a href="(\/jobseekers\/job\/[^"]*?-(\d+))"[^>]*>([\s\S]*?)<!-- End -->/g);
  for (const [, path, id, card] of cards) {
    const heading = card.match(/<h4[^>]*>([\s\S]*?)<\/h4>/)?.[1] ?? "";
    const title = clean(heading.replace(/<span[\s\S]*<\/span>/, ""));
    if (!title) continue;
    const desc = card.match(/<div class="desc[^"]*">([\s\S]*?)<\/div>/)?.[1] ?? "";
    jobs.push({
      id: `onlinejobs:${id}`,
      source: "onlinejobs",
      url: `${OLJ}${path}`,
      title,
      company: first(card, /class="jobpost-cat-box-logo"[^>]*alt="([^"]*)"/),
      companyUrl: null,
      companyLogo: card.match(/<img src="([^"]+)" class="jobpost-cat-box-logo"/)?.[1] ?? null,
      location: "Remote",
      workType: first(heading, /<span class="badge[^"]*">([^<]*)<\/span>/),
      salary: first(card, /<dd class="col">([\s\S]*?)<\/dd>/),
      postedAt: manilaToIso(card.match(/data-temp="([^"]+)"/)?.[1] ?? null),
      snippet: htmlToText(desc.replace(/<a [^>]*>See More<\/a>/i, "")) || null,
      siteTags: [...card.matchAll(/class='badge'>([^<]+)<\/a>/g)].map((m) => clean(m[1])).filter((t): t is string => Boolean(t)),
    });
  }
  return jobs;
}

export async function readOnlineJobsPost(url: string): Promise<ScrapedDetail> {
  const html = await fetchHtml(url);
  const fact = (label: string) =>
    first(html, new RegExp(`<h3 class="fs-12 mb-0">${label}</h3>\\s*<p class="fs-18">([\\s\\S]*?)</p>`));
  const description = htmlToText(html.match(/<p id="job-description"[^>]*>([\s\S]*?)<\/p>\s*<\/div>/)?.[1] ?? "");
  const employerId = html.match(/const employerId = (\d+)/)?.[1] ?? null;
  return {
    title: first(html, /<h1 class="[^"]*job__title"[^>]*>([\s\S]*?)<\/h1>/),
    companyLogo: html.match(/job__logo">\s*<img src="([^"]+)"/)?.[1] ?? null,
    description,
    company: first(html, /<h3 class="[^"]*job__logo">([\s\S]*?)<\/h3>/),
    workType: fact("TYPE OF WORK"),
    salary: fact("WAGE / SALARY"),
    siteTags: [...html.matchAll(/class="card-worker-topskill"[^>]*>([^<]+)</g)].map((m) => clean(m[1])).filter((t): t is string => Boolean(t)),
    details: {
      hoursPerWeek: fact("HOURS PER WEEK"),
      dateUpdated: fact("DATE UPDATED"),
      employerId,
    },
  };
}

// --- LinkedIn --------------------------------------------------------------

const LINKEDIN_GUEST = "https://www.linkedin.com/jobs-guest/jobs/api";

/** Remote roles open to the Philippines, posted in the last week. */
export async function searchLinkedIn(query: string): Promise<ScrapedJob[]> {
  const params = new URLSearchParams({ keywords: query, location: "Philippines", f_WT: "2", f_TPR: "r604800", start: "0" });
  const html = await fetchHtml(`${LINKEDIN_GUEST}/seeMoreJobPostings/search?${params}`);
  const jobs: ScrapedJob[] = [];
  for (const card of html.split(/<li>/).slice(1)) {
    const id = card.match(/urn:li:jobPosting:(\d+)/)?.[1];
    const title = first(card, /<h3 class="base-search-card__title">([\s\S]*?)<\/h3>/);
    if (!id || !title) continue;
    const companyLink = card.match(/<h4 class="base-search-card__subtitle">\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    jobs.push({
      id: `linkedin:${id}`,
      source: "linkedin",
      url: `https://www.linkedin.com/jobs/view/${id}`,
      title,
      company: clean(companyLink?.[2]) ?? first(card, /<h4 class="base-search-card__subtitle">([\s\S]*?)<\/h4>/),
      companyUrl: companyLink ? decodeEntities(companyLink[1]).split("?")[0] : null,
      companyLogo: card.match(/data-delayed-url="([^"]+)"/)?.[1]?.replace(/&amp;/g, "&") ?? null,
      location: first(card, /<span class="job-search-card__location">([\s\S]*?)<\/span>/),
      workType: "Remote",
      salary: first(card, /<span class="job-search-card__salary-info">([\s\S]*?)<\/span>/),
      postedAt: (() => {
        const d = card.match(/<time[^>]*datetime="(\d{4}-\d{2}-\d{2})"/)?.[1];
        return d ? new Date(`${d}T00:00:00+08:00`).toISOString() : null;
      })(),
      snippet: null,
      siteTags: [],
    });
  }
  return jobs;
}

export async function readLinkedInPost(url: string): Promise<ScrapedDetail> {
  const id = url.match(/(\d{6,})/)?.[1];
  if (!id) throw new Error("Not a LinkedIn job link.");
  const html = await fetchHtml(`${LINKEDIN_GUEST}/jobPosting/${id}`);

  const criteria: Record<string, string> = {};
  for (const m of html.matchAll(
    /<h3 class="description__job-criteria-subheader">([\s\S]*?)<\/h3>\s*<span class="description__job-criteria-text[^"]*">([\s\S]*?)<\/span>/g,
  )) {
    const k = clean(m[1]);
    const v = clean(m[2]);
    if (k && v) criteria[k] = v;
  }

  // The "Meet the hiring team" card, when the poster chose to show it.
  const recruiterBlock = html.match(/message-the-recruiter[\s\S]*?<\/section>/)?.[0] ?? "";
  const recruiter = recruiterBlock
    ? {
        name: first(recruiterBlock, /base-main-card__title[^>]*>([\s\S]*?)<\/h3>/),
        headline: first(recruiterBlock, /base-main-card__subtitle[^>]*>([\s\S]*?)<\/h4>/),
        url: recruiterBlock.match(/href="(https:\/\/[a-z]+\.linkedin\.com\/in\/[^"?]+)/)?.[1] ?? null,
      }
    : null;

  return {
    title: first(html, /class="top-card-layout__title[^"]*"[^>]*>([\s\S]*?)<\/h[12]>/),
    companyLogo: html.match(/class="artdeco-entity-image[^"]*"[^>]*data-delayed-url="([^"]+)"/)?.[1]?.replace(/&amp;/g, "&") ?? null,
    description: htmlToText(html.match(/<div class="show-more-less-html__markup[^"]*">([\s\S]*?)<\/div>/)?.[1] ?? ""),
    company: first(html, /class="topcard__org-name-link[^"]*"[^>]*>([\s\S]*?)<\/a>/),
    workType: criteria["Employment type"] ?? null,
    salary: first(html, /<div class="salary compensation__salary">([\s\S]*?)<\/div>/),
    siteTags: [],
    details: {
      seniority: criteria["Seniority level"] ?? null,
      jobFunction: criteria["Job function"] ?? null,
      industries: criteria["Industries"] ?? null,
      applicants: first(html, /<(?:figcaption|span) class="num-applicants__caption[^"]*">([\s\S]*?)<\/(?:figcaption|span)>/),
      postedAgo: first(html, /<span class="posted-time-ago__text[^"]*">([\s\S]*?)<\/span>/),
      recruiter: recruiter?.name ? recruiter : null,
    },
  };
}

export async function readPost(source: JobSource, url: string): Promise<ScrapedDetail | null> {
  if (source === "onlinejobs") return readOnlineJobsPost(url);
  if (source === "linkedin") return readLinkedInPost(url);
  return null; // JobStreet and anything else: what was pasted is all there is.
}
