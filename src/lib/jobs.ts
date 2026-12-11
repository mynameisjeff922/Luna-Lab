import type { Fit } from "@/lib/job-fit";
import type { CoverNote, TailoredResume, VideoScript } from "@/lib/job-tailor";

/**
 * Job Hunt (/jobs): the shapes shared by the server, the API routes and the
 * page. Client-safe — no server imports.
 */

export type JobSource = "onlinejobs" | "linkedin" | "jobstreet" | "upwork" | "other";

export const SOURCE_META: Record<JobSource, { label: string; short: string; color: string }> = {
  onlinejobs: { label: "OnlineJobs.ph", short: "OLJ", color: "#1f6feb" },
  linkedin: { label: "LinkedIn", short: "LinkedIn", color: "#0a66c2" },
  jobstreet: { label: "JobStreet", short: "JobStreet", color: "#e60278" },
  upwork: { label: "Upwork", short: "Upwork", color: "#14a800" },
  other: { label: "Other", short: "Other", color: "#667085" },
};

export const JOB_SOURCES = Object.keys(SOURCE_META) as JobSource[];

export const isJobSource = (v: unknown): v is JobSource => typeof v === "string" && v in SOURCE_META;

export type JobStatus = "saved" | "applied" | "interview" | "offer" | "rejected" | "ghosted" | "withdrawn";

export const STATUS_META: Record<JobStatus, { label: string; color: string; open: boolean }> = {
  saved: { label: "Saved", color: "#667085", open: true },
  applied: { label: "Applied", color: "#2a78d6", open: true },
  interview: { label: "Interview", color: "#7c4dff", open: true },
  offer: { label: "Offer", color: "#0ca30c", open: false },
  rejected: { label: "Rejected", color: "#d03b3b", open: false },
  ghosted: { label: "Ghosted", color: "#98a2b3", open: false },
  withdrawn: { label: "Withdrawn", color: "#b0742b", open: false },
};

export const JOB_STATUSES = Object.keys(STATUS_META) as JobStatus[];

export const isJobStatus = (v: unknown): v is JobStatus => typeof v === "string" && v in STATUS_META;

/** Statuses that mean the employer answered. Ghosted and withdrawn don't. */
export const RESPONSE_STATUSES: JobStatus[] = ["interview", "offer", "rejected"];

/**
 * What a refresh searches for on each site. One results page per search per
 * site, so this list is also the refresh's request budget.
 */
export const SEARCH_QUERIES = [
  "power bi",
  "data analyst",
  "business intelligence",
  "reporting analyst",
  "sql",
  "dashboard",
  "google sheets",
  "excel",
];

export interface StatusChange {
  status: JobStatus;
  at: string;
}

export interface Application {
  jobId: string;
  status: JobStatus;
  appliedOn: string | null;
  notes: string | null;
  /** Who you're dealing with; falls back to the recruiter LinkedIn shows. */
  contact: string | null;
  /** Overrides the post's hours a week (OnlineJobs.ph gives them, LinkedIn doesn't). */
  hoursPerWeek: number | null;
  /** The pay as offered or agreed, in the post's own words; overrides the post's salary. */
  pay: string | null;
  history: StatusChange[];
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationRow {
  job_id: string;
  status: JobStatus;
  applied_on: string | null;
  notes: string | null;
  contact: string | null;
  hours_per_week: number | string | null;
  pay: string | null;
  history: StatusChange[] | null;
  created_at: string;
  updated_at: string;
}

export const rowToApplication = (r: ApplicationRow): Application => ({
  jobId: r.job_id,
  status: r.status,
  appliedOn: r.applied_on,
  notes: r.notes,
  contact: r.contact,
  // numeric comes back from PostgREST as a number, but a string is possible.
  hoursPerWeek: r.hours_per_week === null || r.hours_per_week === undefined ? null : Number(r.hours_per_week),
  pay: r.pay,
  history: Array.isArray(r.history) ? r.history : [],
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const APPLICATION_COLUMNS = "job_id, status, applied_on, notes, contact, hours_per_week, pay, history, created_at, updated_at";

/** A post as the list shows it: no description, which is only read when it's opened. */
export interface JobListing {
  id: string;
  source: JobSource;
  url: string;
  title: string;
  company: string | null;
  companyLogo: string | null;
  location: string | null;
  workType: string | null;
  salary: string | null;
  postedAt: string | null;
  firstSeenAt: string;
  skills: string[];
  niche: string | null;
  hidden: boolean;
  /** The recruiter LinkedIn shows, once the post's page has been read. */
  recruiterName: string | null;
  /** Hours a week as the post states them (OnlineJobs.ph). */
  hoursPerWeek: number | null;
  fit: Fit;
  application: Application | null;
}

export const LISTING_COLUMNS =
  "id, source, url, title, company, company_logo, location, work_type, salary, posted_at, first_seen_at, skills, niche, hidden, " +
  "recruiter_name:details->recruiter->>name, hours_per_week:details->>hoursPerWeek";

export interface JobListingRow {
  id: string;
  source: JobSource;
  url: string;
  title: string;
  company: string | null;
  company_logo: string | null;
  location: string | null;
  work_type: string | null;
  salary: string | null;
  posted_at: string | null;
  first_seen_at: string;
  skills: string[] | null;
  niche: string | null;
  hidden: boolean;
  recruiter_name: string | null;
  hours_per_week: string | null;
}

export interface Recruiter {
  name: string | null;
  headline: string | null;
  url: string | null;
}

/** What opening a post adds to its listing. */
export interface JobDetail {
  id: string;
  description: string | null;
  companyUrl: string | null;
  details: {
    hoursPerWeek?: string | null;
    dateUpdated?: string | null;
    employerId?: string | null;
    seniority?: string | null;
    jobFunction?: string | null;
    industries?: string | null;
    applicants?: string | null;
    postedAgo?: string | null;
    recruiter?: Recruiter | null;
  };
  /** Set when the post's page couldn't be read just now. */
  readError?: string;
}

export interface RefreshSummary {
  at: string;
  found: number;
  added: number;
  detailsRead: number;
  errors: string[];
  /** Telegram alerts sent at the end of this refresh (src/lib/job-alerts.ts). */
  alerted?: number;
  /** Why alerts couldn't all go; they're tried again next run. */
  alertError?: string;
}

export interface JobBoard {
  jobs: JobListing[];
  lastRefresh: RefreshSummary | null;
  /** The 30-minute OnlineJobs.ph check (POST /api/cron/jobs). */
  lastCheck: RefreshSummary | null;
  /** False until scripts/import-career-bank.mjs has run; every fit is then 0. */
  hasCareerBank: boolean;
}

export interface MarketStats {
  since: string;
  skills: { label: string; posts: number; have: boolean | null }[];
  niches: { label: string; posts: number }[];
  weeks: { week: string; source: JobSource; posts: number }[];
  total: number;
}

/** A post's KISS note and resume, as the panel and the check page show them. */
export interface Tailored {
  note: CoverNote;
  resume: TailoredResume;
  noteText: string;
  resumeText: string;
  script: VideoScript;
  scriptText: string;
  /** Three subject lines for the application message: clear, proof-led, personal. */
  subjects: string[];
  importedAt: string;
}

/** A post read from a pasted link, without being added to the list. */
export interface CheckedJob {
  url: string;
  source: JobSource;
  /** Set when the post is already in the list (so tracking it needs no add). */
  storedId: string | null;
  title: string;
  company: string | null;
  companyLogo: string | null;
  location: string | null;
  workType: string | null;
  salary: string | null;
  skills: string[];
  niche: string | null;
  fit: Fit;
  detail: JobDetail;
  application: Application | null;
}

export type CheckResult =
  /** The link couldn't be read (JobStreet, Upwork, or a site we don't read): paste the post in. */
  | { kind: "needs-text"; source: JobSource; url: string; reason: string }
  | { kind: "checked"; job: CheckedJob; tailored: Tailored | null; tailorError: string | null };

/** "3h ago", "2d ago", or a date past a fortnight. */
export function timeAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return "";
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (mins < 60) return `${mins || 1}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days <= 14) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "Asia/Manila" });
}
