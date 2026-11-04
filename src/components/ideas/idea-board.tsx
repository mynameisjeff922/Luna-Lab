"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { IdeaBoardData } from "@/lib/ideas-server";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  NotebookPen,
  Plus,
  Search,
  Timer,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  DEFAULT_TAGS,
  LEGACY_ITEMS_KEY,
  LEGACY_TAGS_KEY,
  STATUS_ORDER,
  isValidItem,
  newItem,
  type IdeaItem,
  type IdeaPriority,
  type IdeaStatus,
} from "@/lib/ideas";
import { cn } from "@/lib/utils";

/** Deterministic chip color per tag so the same tag always looks the same. */
const TAG_COLORS = [
  { bg: "#e3effc", text: "#1d5eb3" },
  { bg: "#fdefd8", text: "#9a6a00" },
  { bg: "#e5f6e5", text: "#1d7a1d" },
  { bg: "#f3e8fd", text: "#7434c2" },
  { bg: "#fde8ef", text: "#b23355" },
];

function tagColor(tag: string) {
  let hash = 0;
  for (let i = 0; i < tag.length; i++) hash = (hash * 31 + tag.charCodeAt(i)) | 0;
  return TAG_COLORS[Math.abs(hash) % TAG_COLORS.length];
}

const COLUMNS: { status: IdeaStatus; label: string; icon: typeof Lightbulb; accent: string }[] = [
  { status: "idea", label: "Ideas", icon: Lightbulb, accent: "#2a78d6" },
  { status: "planned", label: "In Progress", icon: Timer, accent: "#eda100" },
  { status: "done", label: "Done", icon: CheckCircle2, accent: "#0ca30c" },
];

const PRIORITY_META: Record<IdeaPriority, { label: string; color: string; rank: number }> = {
  high: { label: "High", color: "#d03b3b", rank: 0 },
  medium: { label: "Medium", color: "#eda100", rank: 1 },
  low: { label: "Low", color: "#98a2b3", rank: 2 },
};

/** How long to wait after the last keystroke before persisting title/notes edits. */
const TEXT_SAVE_DEBOUNCE_MS = 600;

const JSON_HEADERS = { "Content-Type": "application/json" };

/** Ideas still sitting in this browser's localStorage from before the Supabase move. */
function readLegacyData(): { items: IdeaItem[]; tags: string[] } | null {
  try {
    const rawItems = window.localStorage.getItem(LEGACY_ITEMS_KEY);
    if (!rawItems) return null;
    const parsed: unknown = JSON.parse(rawItems);
    if (!Array.isArray(parsed)) return null;
    const items = parsed.filter(isValidItem);
    if (items.length === 0) return null;

    let tags: string[] = [];
    const rawTags = window.localStorage.getItem(LEGACY_TAGS_KEY);
    if (rawTags) {
      const parsedTags: unknown = JSON.parse(rawTags);
      if (Array.isArray(parsedTags)) tags = parsedTags.filter((t): t is string => typeof t === "string");
    }
    return { items, tags };
  } catch {
    return null;
  }
}

/**
 * `initial` is the board as the server read it, so the page arrives filled in.
 * null means the server read failed; the board then loads from the API itself.
 */
export function IdeaBoard({ initial = null }: { initial?: IdeaBoardData | null }) {
  const [loaded, setLoaded] = useState(initial !== null);
  const [items, setItems] = useState<IdeaItem[]>(initial?.items ?? []);
  const [customTags, setCustomTags] = useState<string[]>(initial?.tags ?? []);
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [legacy, setLegacy] = useState<{ items: IdeaItem[]; tags: string[] } | null>(null);
  const [importing, setImporting] = useState(false);

  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [tagDraft, setTagDraft] = useState("");
  const [creatingTagFor, setCreatingTagFor] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<IdeaStatus | null>(null);

  const textTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const refresh = useCallback(async () => {
    const res = await fetch("/api/ideas");
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(data?.error ?? "Couldn't load ideas.");
      return null;
    }
    const data = (await res.json()) as { items: IdeaItem[]; tags: string[] };
    setItems(data.items);
    setCustomTags(data.tags);
    return data;
  }, []);

  useEffect(() => {
    (async () => {
      const data = initial ?? (await refresh());
      // Only offer the import when the board is empty — never risk duplicating
      // ideas that are already saved server-side.
      if (data && data.items.length === 0) setLegacy(readLegacyData());
      setLoaded(true);
    })();
  }, [initial, refresh]);

  useEffect(() => {
    const timers = textTimers.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
    };
  }, []);

  /** Runs a write, and on any failure re-syncs from the server so the UI can't drift. */
  const write = useCallback(
    async (request: () => Promise<Response>) => {
      try {
        const res = await request();
        if (res.status === 401) {
          setNeedsAuth(true);
          setError("Sign in to save changes.");
          await refresh();
          return false;
        }
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          setError(data?.error ?? "Couldn't save that change.");
          await refresh();
          return false;
        }
        setNeedsAuth(false);
        setError(null);
        return true;
      } catch {
        setError("Couldn't reach the server — your change wasn't saved.");
        await refresh();
        return false;
      }
    },
    [refresh],
  );

  const patchItem = useCallback(
    (id: string, patch: Partial<IdeaItem>) =>
      write(() =>
        fetch("/api/ideas", { method: "PATCH", headers: JSON_HEADERS, body: JSON.stringify({ id, patch }) }),
      ),
    [write],
  );

  /** Optimistic local edit + immediate persist. */
  const update = useCallback(
    (id: string, patch: Partial<IdeaItem>) => {
      setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
      void patchItem(id, patch);
    },
    [patchItem],
  );

  /** Same, but debounced — title/notes fire on every keystroke. */
  const updateText = useCallback(
    (id: string, patch: Partial<IdeaItem>) => {
      setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
      const existing = textTimers.current.get(id);
      if (existing) clearTimeout(existing);
      textTimers.current.set(
        id,
        setTimeout(() => {
          textTimers.current.delete(id);
          void patchItem(id, patch);
        }, TEXT_SAVE_DEBOUNCE_MS),
      );
    },
    [patchItem],
  );

  const addItem = () => {
    const title = draft.trim();
    if (!title) return;
    const item = newItem(title);
    setItems((prev) => [item, ...prev]);
    setDraft("");
    void write(() =>
      fetch("/api/ideas", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ item }) }),
    );
  };

  const remove = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    if (expandedId === id) setExpandedId(null);
    void write(() =>
      fetch("/api/ideas", { method: "DELETE", headers: JSON_HEADERS, body: JSON.stringify({ id }) }),
    );
  };

  const move = (id: string, dir: -1 | 1) => {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    const next = STATUS_ORDER[STATUS_ORDER.indexOf(item.status) + dir];
    if (next) update(id, { status: next });
  };

  const addTagToItem = (id: string, tag: string) => {
    const item = items.find((i) => i.id === id);
    if (!item || item.tags.includes(tag)) return;
    update(id, { tags: [...item.tags, tag] });
  };

  const createTag = (id: string) => {
    const tag = tagDraft.trim().toLowerCase();
    setTagDraft("");
    setCreatingTagFor(null);
    if (!tag) return;
    if (!DEFAULT_TAGS.includes(tag) && !customTags.includes(tag)) {
      setCustomTags((prev) => [...prev, tag]);
      void write(() =>
        fetch("/api/ideas/tags", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ tag }) }),
      );
    }
    addTagToItem(id, tag);
  };

  const importLegacy = async () => {
    if (!legacy || importing) return;
    setImporting(true);
    const ok = await write(() =>
      fetch("/api/ideas", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ items: legacy.items }) }),
    );
    if (ok && legacy.tags.length > 0) {
      await write(() =>
        fetch("/api/ideas/tags", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ tags: legacy.tags }) }),
      );
    }
    if (ok) {
      await refresh();
      // localStorage is deliberately left untouched as a fallback copy.
      setLegacy(null);
    }
    setImporting(false);
  };

  const allTags = useMemo(() => {
    const tags = new Set<string>(DEFAULT_TAGS);
    for (const t of customTags) tags.add(t);
    for (const item of items) for (const t of item.tags) tags.add(t);
    return Array.from(tags).sort();
  }, [items, customTags]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (activeTag && !item.tags.includes(activeTag)) return false;
      if (q && !item.title.toLowerCase().includes(q) && !item.notes.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, search, activeTag]);

  return (
    <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col px-5 py-8 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/"
            className="-ml-2 mb-1 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/60 hover:text-[var(--text-primary)]"
          >
            <ArrowLeft size={15} />
            Home
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Idea Board</h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">Things to build next — drag cards or use the arrows.</p>
        </div>
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            aria-label="Search ideas"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ideas…"
            className="h-10 w-56 rounded-xl border border-[var(--border-hairline)] bg-white/80 pl-9 pr-3 text-sm text-[var(--text-primary)] shadow-sm outline-none backdrop-blur placeholder:text-[var(--text-muted)] focus:border-[var(--series-1)]"
          />
        </div>
      </header>

      {error && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--status-critical)_30%,transparent)] bg-[color-mix(in_srgb,var(--status-critical)_8%,white)] px-4 py-2.5 text-sm text-[var(--status-critical)]">
          <span>{error}</span>
          {needsAuth && (
            <Link href="/login?next=/ideas" className="font-semibold underline underline-offset-2">
              Sign in
            </Link>
          )}
        </div>
      )}

      {legacy && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-white/80 px-4 py-3 backdrop-blur">
          <Upload size={16} className="text-[var(--series-1)]" />
          <p className="min-w-0 flex-1 text-sm text-[var(--text-secondary)]">
            Found <span className="font-semibold text-[var(--text-primary)]">{legacy.items.length}</span> idea
            {legacy.items.length === 1 ? "" : "s"} saved in this browser. Import them so they sync across devices?
          </p>
          <button
            onClick={importLegacy}
            disabled={importing}
            className="rounded-lg bg-[var(--series-1)] px-3.5 py-2 text-sm font-semibold text-white transition-[background-color,box-shadow,filter,scale] hover:brightness-110 hover:shadow-md disabled:opacity-60"
          >
            {importing ? "Importing…" : "Import"}
          </button>
          <button
            onClick={() => setLegacy(null)}
            className="rounded-lg px-2.5 py-2 text-sm font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
          >
            Not now
          </button>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <input
          aria-label="New idea"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addItem()}
          placeholder="Add an idea… (press Enter)"
          className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--border-hairline)] bg-white/80 px-4 text-sm text-[var(--text-primary)] shadow-sm outline-none backdrop-blur placeholder:text-[var(--text-muted)] focus:border-[var(--series-1)]"
        />
        <button
          onClick={addItem}
          className="flex h-11 items-center gap-1.5 rounded-xl bg-[var(--series-1)] px-4 text-sm font-semibold text-white shadow-md transition-[background-color,box-shadow,filter,scale] hover:brightness-110 hover:shadow-md"
        >
          <Plus size={16} />
          Add
        </button>
      </div>

      {allTags.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setActiveTag(null)}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-medium transition-colors",
              activeTag === null
                ? "bg-[var(--text-primary)] text-white"
                : "bg-white/70 text-[var(--text-secondary)] hover:bg-white",
            )}
          >
            All
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              onClick={() => setActiveTag(activeTag === tag ? null : tag)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                activeTag === tag
                  ? "bg-[var(--text-primary)] text-white"
                  : "bg-white/70 text-[var(--text-secondary)] hover:bg-white",
              )}
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      <div className="mt-5 grid flex-1 grid-cols-1 gap-4 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const ColIcon = col.icon;
          const colItems = visible
            .filter((item) => item.status === col.status)
            .sort((a, b) => PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank || b.createdAt - a.createdAt);

          return (
            <section
              key={col.status}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(col.status);
              }}
              onDragLeave={() => setDragOver((cur) => (cur === col.status ? null : cur))}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(null);
                const id = e.dataTransfer.getData("text/plain");
                if (id) update(id, { status: col.status });
              }}
              className={cn(
                "flex min-h-[300px] flex-col rounded-2xl border bg-white/55 p-3 backdrop-blur transition-colors",
                dragOver === col.status ? "border-[var(--series-1)] bg-white/80" : "border-[var(--border-hairline)]",
              )}
            >
              <div className="flex items-center gap-2 px-1.5 pb-3 pt-1">
                <ColIcon size={16} style={{ color: col.accent }} />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">{col.label}</h2>
                <span className="ml-auto rounded-full bg-white/80 px-2 py-0.5 text-xs font-medium tabular-nums text-[var(--text-muted)]">
                  {colItems.length}
                </span>
              </div>

              <div className="flex flex-1 flex-col gap-2">
                {loaded && colItems.length === 0 && (
                  <p className="mt-8 text-center text-xs text-[var(--text-muted)]">
                    {col.status === "idea" ? "Add your first idea above." : "Nothing here yet."}
                  </p>
                )}
                {colItems.map((item) => {
                  const expanded = expandedId === item.id;
                  const pri = PRIORITY_META[item.priority];
                  return (
                    <article
                      key={item.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData("text/plain", item.id)}
                      className="cursor-grab rounded-xl border border-[var(--border-hairline)] bg-white p-3 shadow-sm transition-shadow hover:shadow-md active:cursor-grabbing"
                    >
                      <div className="flex items-start gap-2">
                        <span
                          title={`${pri.label} priority`}
                          className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ background: pri.color }}
                        />
                        <button
                          onClick={() => setExpandedId(expanded ? null : item.id)}
                          className={cn(
                            "min-w-0 flex-1 text-left text-sm font-medium text-[var(--text-primary)]",
                            item.status === "done" && "text-[var(--text-muted)] line-through",
                          )}
                        >
                          {item.title}
                          {item.notes && !expanded && (
                            <NotebookPen size={12} className="ml-1.5 inline text-[var(--text-muted)]" />
                          )}
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            onClick={() => move(item.id, -1)}
                            disabled={item.status === "idea"}
                            aria-label="Move left"
                            className="rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--gridline)] hover:text-[var(--text-primary)] disabled:invisible"
                          >
                            <ChevronLeft size={14} />
                          </button>
                          <button
                            onClick={() => move(item.id, 1)}
                            disabled={item.status === "done"}
                            aria-label="Move right"
                            className="rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--gridline)] hover:text-[var(--text-primary)] disabled:invisible"
                          >
                            <ChevronRight size={14} />
                          </button>
                        </div>
                      </div>

                      {item.tags.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1 pl-4">
                          {item.tags.map((tag) => {
                            const c = tagColor(tag);
                            return (
                              <span
                                key={tag}
                                className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                style={{ background: c.bg, color: c.text }}
                              >
                                #{tag}
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {expanded && (
                        <div className="mt-3 border-t border-[var(--border-hairline)] pt-3">
                          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                            Title
                          </label>
                          <input
                            aria-label="Title"
                            value={item.title}
                            onChange={(e) => updateText(item.id, { title: e.target.value })}
                            className="mb-2 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-page)] px-2.5 py-1.5 text-sm font-medium text-[var(--text-primary)] outline-none focus:border-[var(--series-1)]"
                          />
                          <textarea
                            aria-label="Notes"
                            value={item.notes}
                            onChange={(e) => updateText(item.id, { notes: e.target.value })}
                            placeholder="Notes, details, steps…"
                            rows={3}
                            className="w-full resize-y rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-page)] px-2.5 py-2 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--series-1)]"
                          />

                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <select
                              aria-label="Add a tag"
                              value=""
                              onChange={(e) => {
                                const v = e.target.value;
                                if (v === "__new") {
                                  setCreatingTagFor(item.id);
                                  setTagDraft("");
                                } else if (v) {
                                  addTagToItem(item.id, v);
                                }
                              }}
                              className="h-7 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-page)] px-2 text-xs text-[var(--text-secondary)] outline-none focus:border-[var(--series-1)]"
                            >
                              <option value="" disabled>
                                Add tag…
                              </option>
                              {allTags
                                .filter((t) => !item.tags.includes(t))
                                .map((t) => (
                                  <option key={t} value={t}>
                                    #{t}
                                  </option>
                                ))}
                              <option value="__new">+ New tag…</option>
                            </select>
                            {creatingTagFor === item.id && (
                              <input
                                aria-label="New tag name"
                                autoFocus
                                value={tagDraft}
                                onChange={(e) => setTagDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") createTag(item.id);
                                  if (e.key === "Escape") setCreatingTagFor(null);
                                }}
                                onBlur={() => createTag(item.id)}
                                placeholder="New tag name + Enter"
                                className="h-7 w-36 rounded-lg border border-[var(--series-1)] bg-[var(--surface-page)] px-2 text-xs outline-none placeholder:text-[var(--text-muted)]"
                              />
                            )}
                            {item.tags.map((tag) => {
                              const c = tagColor(tag);
                              return (
                                <button
                                  key={tag}
                                  onClick={() => update(item.id, { tags: item.tags.filter((t) => t !== tag) })}
                                  title={`Remove #${tag}`}
                                  className="flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-opacity hover:opacity-70"
                                  style={{ background: c.bg, color: c.text }}
                                >
                                  #{tag}
                                  <X size={9} />
                                </button>
                              );
                            })}
                          </div>

                          <div className="mt-2 flex items-center justify-between">
                            <div className="flex gap-1">
                              {(Object.keys(PRIORITY_META) as IdeaPriority[]).map((p) => (
                                <button
                                  key={p}
                                  onClick={() => update(item.id, { priority: p })}
                                  className={cn(
                                    "rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors",
                                    item.priority === p ? "text-white" : "bg-[var(--gridline)] text-[var(--text-secondary)]",
                                  )}
                                  style={item.priority === p ? { background: PRIORITY_META[p].color } : undefined}
                                >
                                  {PRIORITY_META[p].label}
                                </button>
                              ))}
                            </div>
                            <button
                              onClick={() => remove(item.id)}
                              aria-label="Delete idea"
                              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--status-critical)_10%,transparent)] hover:text-[var(--status-critical)]"
                            >
                              <Trash2 size={13} />
                              Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
