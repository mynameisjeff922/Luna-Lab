/** Domain types + row mapping for the Idea Board (Supabase-backed). */

export type IdeaStatus = "idea" | "planned" | "done";
export type IdeaPriority = "high" | "medium" | "low";

export interface IdeaItem {
  id: string;
  title: string;
  notes: string;
  tags: string[];
  priority: IdeaPriority;
  status: IdeaStatus;
  /** Epoch ms — the UI sorts on this. Stored as timestamptz in Postgres. */
  createdAt: number;
}

/** Tags always offered in the dropdown; custom ones are added alongside. */
export const DEFAULT_TAGS = ["app", "personal"];

export const STATUS_ORDER: IdeaStatus[] = ["idea", "planned", "done"];

/** Shape as it comes back from Postgres. */
export interface IdeaRow {
  id: string;
  title: string;
  notes: string;
  tags: string[];
  priority: IdeaPriority;
  status: IdeaStatus;
  created_at: string;
}

export function rowToItem(row: IdeaRow): IdeaItem {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes ?? "",
    tags: row.tags ?? [],
    priority: row.priority,
    status: row.status,
    createdAt: Date.parse(row.created_at),
  };
}

export function itemToRow(item: IdeaItem): IdeaRow {
  return {
    id: item.id,
    title: item.title,
    notes: item.notes,
    tags: item.tags,
    priority: item.priority,
    status: item.status,
    created_at: new Date(item.createdAt).toISOString(),
  };
}

/**
 * Runtime guard for the legacy localStorage blob being imported — not
 * trusted input. API payloads are checked by the route's zod schema, which
 * keeps zod out of the page bundle; the two describe the same shape.
 */
export function isValidItem(value: unknown): value is IdeaItem {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.title === "string" &&
    typeof v.notes === "string" &&
    Array.isArray(v.tags) &&
    v.tags.every((t) => typeof t === "string") &&
    (v.priority === "high" || v.priority === "medium" || v.priority === "low") &&
    (v.status === "idea" || v.status === "planned" || v.status === "done") &&
    typeof v.createdAt === "number"
  );
}

export function newItem(title: string): IdeaItem {
  return {
    id: crypto.randomUUID(),
    title,
    notes: "",
    tags: [],
    priority: "medium",
    status: "idea",
    createdAt: Date.now(),
  };
}

/** localStorage keys the board used before Supabase — kept only for the one-time import. */
export const LEGACY_ITEMS_KEY = "idea-board-items";
export const LEGACY_TAGS_KEY = "idea-board-tags";
