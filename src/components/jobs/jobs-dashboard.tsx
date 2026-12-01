"use client";

import { memo, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  JOB_STATUSES,
  RESPONSE_STATUSES,
  SOURCE_META,
  STATUS_META,
  type Application,
  type JobListing,
  type JobSource,
  type JobStatus,
  type MarketStats,
} from "@/lib/jobs";
import { FitBadge, SourceChip, StatusSelect } from "@/components/jobs/job-bits";
import { jobsApi, saveApplication, unsaveApplication, type ApiResult } from "@/components/jobs/jobs-client";

/** Fixed categorical order (validated: series 1, 2, 3, 5). Colour follows the source, never its rank. */
const SOURCE_SERIES: Record<JobSource, string> = {
  onlinejobs: "var(--series-1)",
  linkedin: "var(--series-2)",
  jobstreet: "var(--series-3)",
  other: "var(--series-5)",
};
const HAVE_COLOR = "var(--series-1)";
const GAP_COLOR = "var(--series-3)";
const UNRATED_COLOR = "#c9ced8";

const TOOLTIP_PROPS = {
  allowEscapeViewBox: { x: true, y: true },
  wrapperStyle: { zIndex: 30 },
  cursor: { fill: "rgba(16,24,40,0.04)" },
  contentStyle: { borderRadius: 10, border: "1px solid var(--border-hairline)", fontSize: 12 },
} as const;

const DAY = 86_400_000;

function parseDay(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** The Manila calendar day of a timestamp, as a local-midnight Date. */
const manilaDay = (iso: string) => parseDay(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(iso)));

/** The day the application went out: its applied date, else the day it was first marked Applied. */
function appliedAt(a: Application): Date | null {
  if (a.appliedOn) return parseDay(a.appliedOn);
  const h = a.history.find((c) => c.status === "applied");
  return h ? manilaDay(h.at) : null;
}

/** Whole calendar days between two days, so applying and hearing back the same day is 0. */
const daysBetween = (from: Date, to: Date) => Math.max(0, Math.round((to.getTime() - from.getTime()) / DAY));

const submitted = (a: Application) => a.status !== "saved" || a.history.some((h) => h.status !== "saved");
const firstResponse = (a: Application) => a.history.find((h) => RESPONSE_STATUSES.includes(h.status));
const reached = (a: Application, s: JobStatus) => a.history.some((h) => h.status === s) || a.status === s;

export function JobsDashboard({
  jobs,
  initialStats,
  onOpenJob,
  onApplication,
  onReload,
  onError,
}: {
  jobs: JobListing[];
  initialStats: MarketStats | null;
  onOpenJob: (id: string) => void;
  onApplication: (id: string, application: Application | null) => void;
  onReload: () => Promise<void>;
  onError: (res: ApiResult<unknown>) => void;
}) {
  const tracked = useMemo(() => jobs.filter((j): j is JobListing & { application: Application } => Boolean(j.application)), [jobs]);

  const kpis = useMemo(() => {
    const apps = tracked.map((j) => j.application);
    const sent = apps.filter(submitted);
    const responded = sent.filter((a) => firstResponse(a));
    const replyDays = responded
      .map((a) => {
        const start = appliedAt(a);
        const reply = firstResponse(a);
        return start && reply ? daysBetween(start, manilaDay(reply.at)) : null;
      })
      .filter((d): d is number => d !== null);
    return {
      saved: apps.filter((a) => a.status === "saved").length,
      sent: sent.length,
      responded: responded.length,
      rate: sent.length ? Math.round((responded.length / sent.length) * 100) : null,
      interviews: sent.filter((a) => reached(a, "interview") || reached(a, "offer")).length,
      offers: sent.filter((a) => reached(a, "offer")).length,
      active: apps.filter((a) => a.status === "applied" || a.status === "interview").length,
      avgReply: replyDays.length ? Math.round(replyDays.reduce((s, d) => s + d, 0) / replyDays.length) : null,
    };
  }, [tracked]);

  const funnel = [
    { stage: "Applied", count: kpis.sent },
    { stage: "Got a reply", count: kpis.responded },
    { stage: "Interview", count: kpis.interviews },
    { stage: "Offer", count: kpis.offers },
  ];

  return (
    <div className="mt-5 space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Kpi label="Applications" value={kpis.sent} sub={`${kpis.saved} saved to apply`} />
        <Kpi label="Response rate" value={kpis.rate === null ? "—" : `${kpis.rate}%`} sub={`${kpis.responded} replied`} />
        <Kpi label="Interviews" value={kpis.interviews} sub={kpis.sent ? `${Math.round((kpis.interviews / kpis.sent) * 100)}% of applications` : "—"} />
        <Kpi label="Offers" value={kpis.offers} />
        <Kpi label="In progress" value={kpis.active} sub="Applied or interviewing" />
        <Kpi label="Days to a reply" value={kpis.avgReply === null ? "—" : kpis.avgReply} sub="Average" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Pipeline</CardTitle>
          </CardHeader>
          <CardContent>
            {kpis.sent === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--text-muted)]">Mark a post Applied and it shows up here.</p>
            ) : (
              <ResponsiveContainer width="100%" height={4 * 36 + 10}>
                <BarChart data={funnel} layout="vertical" margin={{ top: 0, right: 36, bottom: 0, left: 0 }} barCategoryGap={8}>
                  <XAxis type="number" hide allowDecimals={false} domain={[0, "dataMax"]} />
                  <YAxis type="category" dataKey="stage" width={88} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--text-secondary)" }} />
                  <Tooltip {...TOOLTIP_PROPS} formatter={(v) => [v, "Applications"]} />
                  <Bar dataKey="count" fill={HAVE_COLOR} radius={[0, 4, 4, 0]} maxBarSize={22}>
                    <LabelList dataKey="count" position="right" style={{ fontSize: 12, fill: "var(--text-primary)", fontWeight: 600 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <ApplicationsTable
          rows={tracked}
          onOpenJob={onOpenJob}
          handlers={{ onApplication, onReload, onError }}
        />
      </div>

      <Market initialStats={initialStats} />
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium text-[var(--text-secondary)]">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--text-primary)]">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{sub}</p>}
    </Card>
  );
}

// --- Applications table ----------------------------------------------------

function ApplicationsTable({
  rows,
  onOpenJob,
  handlers,
}: {
  rows: (JobListing & { application: Application })[];
  onOpenJob: (id: string) => void;
  handlers: Parameters<typeof saveApplication>[3];
}) {
  const [filter, setFilter] = useState<JobStatus | "all">("all");
  const sorted = useMemo(
    () =>
      rows
        .filter((r) => filter === "all" || r.application.status === filter)
        .sort((a, b) => b.application.updatedAt.localeCompare(a.application.updatedAt)),
    [rows, filter],
  );
  const statusCounts = useMemo(() => {
    const c = new Map<JobStatus, number>();
    for (const r of rows) c.set(r.application.status, (c.get(r.application.status) ?? 0) + 1);
    return c;
  }, [rows]);

  const waitText = (a: Application) => {
    const start = appliedAt(a);
    if (!start) return "—";
    const reply = firstResponse(a);
    const days = daysBetween(start, manilaDay(reply ? reply.at : new Date().toISOString()));
    return reply ? `replied in ${days}d` : STATUS_META[a.status].open ? `${days}d waiting` : `${days}d`;
  };

  return (
    <Card className="min-w-0">
      <CardHeader className="flex-wrap">
        <CardTitle>Applications</CardTitle>
        <div className="flex flex-wrap gap-1">
          {(["all", ...JOB_STATUSES] as const)
            .filter((s) => s === "all" || statusCounts.get(s))
            .map((s) => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                aria-pressed={filter === s}
                className={cn(
                  "rounded-md px-2 py-0.5 text-xs font-medium",
                  filter === s ? "bg-[var(--sidebar-bg)] text-white" : "bg-[var(--surface-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                {s === "all" ? "All" : STATUS_META[s].label} {s === "all" ? rows.length : statusCounts.get(s)}
              </button>
            ))}
        </div>
      </CardHeader>
      <CardContent className="px-0 pb-2">
        {rows.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-[var(--text-muted)]">
            Nothing tracked yet. Open a post and set its status to Saved or Applied.
          </p>
        ) : (
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="sticky top-0 z-10 bg-white text-left text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th className="px-5 py-2 font-medium">Job</th>
                  <th className="px-2 py-2 font-medium">Fit</th>
                  <th className="px-2 py-2 font-medium">Status</th>
                  <th className="px-2 py-2 font-medium">Applied</th>
                  <th className="px-2 py-2 font-medium">Waiting</th>
                  <th className="px-2 py-2 pr-5 font-medium"><span className="sr-only">Link</span></th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((r) => (
                  <tr key={r.id} className="border-t border-[var(--border-hairline)]">
                    <td className="max-w-[260px] px-5 py-2">
                      <button onClick={() => onOpenJob(r.id)} className="block w-full text-left">
                        <span className="line-clamp-1 font-medium text-[var(--text-primary)] hover:underline">{r.title}</span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                          <SourceChip source={r.source} />
                          <span className="truncate">{r.company}</span>
                        </span>
                      </button>
                    </td>
                    <td className="px-2 py-2">
                      <FitBadge score={r.fit.score} />
                    </td>
                    <td className="px-2 py-2">
                      <StatusSelect
                        value={r.application.status}
                        label={`Status for ${r.title}`}
                        className="py-1 text-xs"
                        onChange={(s) =>
                          s === null
                            ? void unsaveApplication(r.id, handlers)
                            : void saveApplication(r.id, r.application, { status: s }, handlers)
                        }
                      />
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-xs text-[var(--text-secondary)]">
                      {r.application.appliedOn
                        ? parseDay(r.application.appliedOn).toLocaleDateString("en-US", { month: "short", day: "numeric" })
                        : "—"}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-xs text-[var(--text-secondary)]">{waitText(r.application)}</td>
                    <td className="px-2 py-2 pr-5">
                      <a href={r.url} target="_blank" rel="noreferrer" aria-label={`Open ${r.title}`} className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                        <ExternalLink size={15} />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// --- Market panel ----------------------------------------------------------

const WINDOWS = [
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: null, label: "All time" },
] as const;

function Market({ initialStats }: { initialStats: MarketStats | null }) {
  const [days, setDays] = useState<number | null>(30);
  const [stats, setStats] = useState<MarketStats | null>(initialStats);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialStats ? null : "Couldn't load market totals.");

  const choose = async (next: number | null) => {
    setDays(next);
    setLoading(true);
    const res = await jobsApi<MarketStats>(`/api/jobs/insights${next ? `?days=${next}` : ""}`);
    setLoading(false);
    if (res.ok && res.data) {
      setStats(res.data);
      setError(null);
    } else setError(res.error);
  };

  return (
    <section aria-label="What the market asks for" className={cn("space-y-3 transition-opacity", loading && "opacity-60")}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">What the market asks for</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Across {stats?.total ?? 0} posts collected{days ? ` in the last ${days} days` : ""}.
          </p>
        </div>
        <div className="flex rounded-xl border border-[var(--border-hairline)] bg-white/80 p-1">
          {WINDOWS.map((w) => (
            <button
              key={w.label}
              onClick={() => choose(w.days)}
              aria-pressed={days === w.days}
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs font-medium",
                days === w.days ? "bg-[var(--sidebar-bg)] text-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="text-sm text-[var(--status-critical)]">{error}</p>}
      {stats && <MarketCharts stats={stats} />}
    </section>
  );
}

const MarketCharts = memo(function MarketCharts({ stats }: { stats: MarketStats }) {
  const topSkills = stats.skills.slice(0, 15);
  const gaps = stats.skills.filter((s) => s.have === false).slice(0, 6);
  const niches = stats.niches.slice(0, 10);
  const pct = (n: number) => (stats.total ? Math.round((n / stats.total) * 100) : 0);

  const sources = JOB_SOURCE_ORDER.filter((s) => stats.weeks.some((w) => w.source === s));
  const weeks = useMemo(() => {
    const byWeek = new Map<string, Record<string, number | string>>();
    for (const w of stats.weeks) {
      const row = byWeek.get(w.week) ?? { week: w.week };
      row[w.source] = w.posts;
      byWeek.set(w.week, row);
    }
    return [...byWeek.values()];
  }, [stats.weeks]);

  if (stats.total === 0) {
    return (
      <Card className="p-8 text-center text-sm text-[var(--text-muted)]">No posts collected in this window yet. Refresh on the Jobs tab.</Card>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex-wrap">
          <CardTitle>Top skills and keywords</CardTitle>
          <Legend
            items={[
              { color: HAVE_COLOR, label: "In your career bank" },
              { color: GAP_COLOR, label: "Not in it" },
              { color: UNRATED_COLOR, label: "Site tag" },
            ]}
          />
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={topSkills.length * 26 + 10}>
            <BarChart data={topSkills} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }} barCategoryGap={4}>
              <XAxis type="number" hide allowDecimals={false} domain={[0, "dataMax"]} />
              <YAxis type="category" dataKey="label" width={130} tickLine={false} axisLine={false} interval={0} tick={{ fontSize: 12, fill: "var(--text-secondary)" }} />
              <Tooltip
                {...TOOLTIP_PROPS}
                formatter={(v, _n, p) => [
                  `${v} posts (${pct(Number(v))}%)`,
                  p.payload.have === null ? "Site tag" : p.payload.have ? "In your career bank" : "Not in your career bank",
                ]}
              />
              <Bar dataKey="posts" radius={[0, 4, 4, 0]} maxBarSize={18}>
                {topSkills.map((s) => (
                  <Cell key={s.label} fill={s.have === null ? UNRATED_COLOR : s.have ? HAVE_COLOR : GAP_COLOR} />
                ))}
                <LabelList dataKey="posts" position="right" style={{ fontSize: 11, fill: "var(--text-secondary)" }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>Niches</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={niches.length * 26 + 10}>
              <BarChart data={niches} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }} barCategoryGap={4}>
                <XAxis type="number" hide allowDecimals={false} domain={[0, "dataMax"]} />
                <YAxis type="category" dataKey="label" width={170} tickLine={false} axisLine={false} interval={0} tick={{ fontSize: 12, fill: "var(--text-secondary)" }} />
                <Tooltip {...TOOLTIP_PROPS} formatter={(v) => [`${v} posts (${pct(Number(v))}%)`, "Posts"]} />
                <Bar dataKey="posts" fill="var(--series-5)" radius={[0, 4, 4, 0]} maxBarSize={18}>
                  <LabelList dataKey="posts" position="right" style={{ fontSize: 11, fill: "var(--text-secondary)" }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Skills to work on</CardTitle>
          </CardHeader>
          <CardContent>
            {gaps.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">Your career bank covers every skill these posts name.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {gaps.map((g) => (
                  <li key={g.label} className="flex items-center justify-between gap-3">
                    <span className="font-medium text-[var(--text-primary)]">{g.label}</span>
                    <span className="tabular-nums text-xs text-[var(--text-secondary)]">
                      {g.posts} posts · {pct(g.posts)}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="lg:col-span-2">
        <CardHeader className="flex-wrap">
          <CardTitle>Posts collected per week</CardTitle>
          {sources.length > 1 && <Legend items={sources.map((s) => ({ color: SOURCE_SERIES[s], label: SOURCE_META[s].label }))} />}
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={weeks} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
              <CartesianGrid vertical={false} stroke="var(--gridline)" />
              <XAxis
                dataKey="week"
                tickLine={false}
                axisLine={{ stroke: "var(--axis)" }}
                tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                tickFormatter={(w: string) => parseDay(w).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
              <Tooltip
                {...TOOLTIP_PROPS}
                labelFormatter={(w) => `Week of ${parseDay(String(w)).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}
              />
              {sources.map((s, i) => (
                <Bar
                  key={s}
                  dataKey={s}
                  name={SOURCE_META[s].label}
                  stackId="posts"
                  fill={SOURCE_SERIES[s]}
                  stroke="var(--surface-card)"
                  strokeWidth={1}
                  radius={i === sources.length - 1 ? [4, 4, 0, 0] : 0}
                  maxBarSize={36}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
});

const JOB_SOURCE_ORDER: JobSource[] = ["onlinejobs", "linkedin", "jobstreet", "other"];

function Legend({ items }: { items: { color: string; label: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
