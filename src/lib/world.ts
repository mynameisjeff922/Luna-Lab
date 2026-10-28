/**
 * Money Town — turns balances and category totals into a little voxel
 * neighbourhood, one lot per thing.
 *
 * Plain data, no three.js and no "use client": the scene renders whatever
 * this produces as unit boxes, and the page's HTML panel reads the same
 * `Building` list, so the 3D view and the text can't disagree.
 *
 * Coordinates: x runs left→right, z runs back→front (towards the camera),
 * y is up with the grass at 0. Every lot faces +z, onto its own street.
 */
import {
  condenseCategories,
  getAssetBalances,
  getCategoryTotals,
  type AssetBalance,
  type CategorySpending,
  type SubCategoryAmount,
} from "@/lib/finance";
import type { LandProgress } from "@/lib/land";
import type { UnpaidInvoice } from "@/lib/payroll";
import { CATEGORY_PALETTES } from "@/lib/insights-colors";
import type { Transaction } from "@/lib/types";

export type BuildingKind = "home" | "income" | "expense" | "townhall" | "land" | "payroll";

export interface Building {
  id: string;
  kind: BuildingKind;
  name: string;
  amount: number;
  /** Share of total income, total spending, or total positive balances. Null for an account in debt. */
  share: number | null;
  color: string;
  /** What stands on the lot: "Cottage", "Restaurant", "Office tower"… */
  style: string;
  /** Subcategories; for a folded "Other", the categories it folded. */
  subs: SubCategoryAmount[];
  x: number;
  z: number;
  /** Top of the tallest part, for the floating label. */
  height: number;
  /** An empty lot in the time-lapse: this account or category had nothing that month. */
  vacant?: boolean;
  /** Town hall only: this month's net-worth goal, if one was set. */
  goal?: number | null;
  /** Land plot only. */
  land?: LandProgress;
  /** PITC Payroll office only: invoices unpaid as of the day shown, oldest first. */
  unpaid?: UnpaidInvoice[];
  /** Homes: the face of the garden signboard, where the name and balance are painted. */
  poster?: SignPlacement;
  /** Workplaces, stores, payroll: the band at the top of the front wall where the name letters are mounted. */
  led?: SignPlacement;
}

/**
 * A flat, +z-facing area on a lot where a sign's text goes: centre and the
 * largest width/height it may fill. The scene fits the text inside it.
 */
export interface SignPlacement {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
}

/** A townsperson waiting outside the payroll office: one per unpaid invoice. */
export interface Waiter {
  x: number;
  z: number;
  /** Facing the office door. */
  heading: number;
  /** Past due: it wears an exclamation mark. */
  pastDue: boolean;
}

/** One box. Position is the box's centre. `building` indexes `World.buildings`; scenery has none. */
export interface Block {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  color: string;
  building?: number;
}

/** Money moving between two lots over the period, by building id. */
export interface MoneyFlow {
  kind: "income" | "expense" | "transfer";
  from: string;
  to: string;
  amount: number;
}

/**
 * The street grid as plain data. Every street runs along x at `streets[i]`;
 * the cross street runs along z at `crossX`, joining them all on the left.
 * Each lot leaves by its front path onto the street in front of it.
 */
export interface RoadGraph {
  streets: number[];
  crossX: number;
  /** Lane offset from a road's centre line; traffic keeps right. */
  lane: number;
  lots: Record<string, { x: number; frontZ: number; street: number }>;
}

/** A drivable route between two lots, with how many vehicles run it. */
export interface Route {
  kind: MoneyFlow["kind"];
  from: string;
  to: string;
  amount: number;
  color: string;
  /** Lane-offset polyline [x, z] from inside the origin lot to inside the destination lot. */
  points: [number, number][];
  /** Cumulative distance at each point; the last entry is the route length. */
  lengths: number[];
  vehicles: number;
}

export interface World {
  buildings: Building[];
  /** Lots and everything on them, one instanced mesh, pickable. */
  blocks: Block[];
  /** Ground, streets, street trees and lamps — one instanced mesh, static. */
  terrain: Block[];
  clouds: Block[];
  /** Half-extents of the ground along x and z, for camera framing. */
  halfW: number;
  halfD: number;
  /** The larger of the two, for the shadow frustum. */
  radius: number;
  roads: RoadGraph;
  /** Every flow, resolved to building ids (including endpoints not on the map), for the panel. */
  flows: MoneyFlow[];
  /** The flows that can be driven: both ends are lots in this layout. */
  routes: Route[];
  /** The queue outside the payroll office. */
  waiters: Waiter[];
}

// ── House tiers ─────────────────────────────────────────────────────────────

/**
 * The bigger the balance, the nicer the house. Absolute peso thresholds, not
 * ranks, so a house means the same thing month to month: your RCBC account
 * reads as a family house whether or not another account outgrows it.
 */
export const HOUSE_TIERS = [
  { min: -Infinity, label: "Tent" }, // in debt
  { min: 0, label: "Hut" },
  { min: 10_000, label: "Cottage" },
  { min: 50_000, label: "Player's house" },
  { min: 250_000, label: "Rival's villa" },
  { min: 1_000_000, label: "Champion's mansion" },
] as const;

export function houseTier(balance: number): number {
  if (balance < 0) return 0;
  let tier = 1;
  for (let i = 1; i < HOUSE_TIERS.length; i++) if (balance >= HOUSE_TIERS[i].min) tier = i;
  return tier;
}

/**
 * The town hall grows with net worth, on the same fixed-peso idea as houses:
 * a step means the same amount of money whichever month you look at.
 */
export const TOWN_HALL_TIERS = [
  { min: -Infinity, label: "Closed gym" }, // net worth below zero
  { min: 0, label: "Village gym" },
  { min: 100_000, label: "Town gym" },
  { min: 500_000, label: "City gym" },
  { min: 1_000_000, label: "Elite Four hall" },
  { min: 5_000_000, label: "Pokémon League" },
] as const;

export function townHallTier(netWorth: number): number {
  if (netWorth < 0) return 0;
  let tier = 1;
  for (let i = 1; i < TOWN_HALL_TIERS.length; i++) if (netWorth >= TOWN_HALL_TIERS[i].min) tier = i;
  return tier;
}

/** What the land plot looks like after `paid` of the 17 payments. */
export function landStage(paid: number): string {
  if (paid <= 0) return "For sale";
  if (paid === 1) return "Surveyed";
  if (paid <= 7) return "Fencing";
  if (paid <= 10) return "Foundation";
  if (paid <= 14) return "Walls going up";
  if (paid <= 16) return "Roofing";
  return "Finished house";
}

/** The next house up and what it takes, or null at the top (or in debt, where the goal is ₱0). */
export function nextHouse(balance: number): { label: string; min: number } | null {
  const next = HOUSE_TIERS[houseTier(balance) + 1];
  return next ? { label: next.label, min: next.min } : null;
}

// ── Layout constants ────────────────────────────────────────────────────────

const LOT_W = 6.5;
const LOT_D = 6;
const LOT_GAP = 0.6;
const SIDEWALK = 0.6;
const ROAD = 2.0;
/** Back verge between a street and the backs of the next row's lots. */
const VERGE = 0.3;
/** The darker border along each edge of a path. */
const EDGE = 0.1;
const ROW_PITCH = LOT_D + SIDEWALK + ROAD + VERGE;
/** Lots per street on a wide screen; a phone passes fewer so the town is tall, not wide. */
const MAX_PER_ROW = 5;

// Categories beyond these fold into "Other", so the street stays readable.
const MAX_INCOME = 5;
const MAX_EXPENSE = 10;

/** Lot surface height — everything on a lot stands on this. */
export const G = 0.06;

// Hoenn as Pokémon Emerald draws it: saturated GBA grass, warm sandy paths
// with a crisp darker border, and deep, round overworld trees.
export const GRASS = "#3da853";
export const GRASS_DARK = "#2e8b3d";
/** Yards: a shade lighter than the open grass, so a lot still reads as a lot. */
export const LAWN = "#4ab45e";
const DIRT_LOT = "#d8c08c";
/** Store forecourts: pale sand paving. */
const PAVED = "#e2d6b2";
/** Workplace lots: Rustboro's light stone. */
const CONCRETE = "#d9d3c2";
const DIRT = "#9b6a3e";
const ROCK = "#857f75";
/** Every walkway: Emerald's sand, edged in a darker tan where it meets the grass. */
export const PATH = "#d4c49b";
export const PATH_EDGE = "#b8a370";
/** The fine dark speckle GBA sand tiles carry. */
export const SPECKLE = "#c0ad80";
export const FENCE = "#ffffff";
const HEDGE = "#2c8a3c";
const HEDGE_TOP = "#3ea24f";
export const DOOR = "#4a3222";
export const DOOR_WOOD = "#a0623a";
/** Ruby's window glass: a clear mid blue, always set in a white frame (`rubyWindow`). */
export const WINDOW = "#4f86c6";
export const GLASS = "#bfe0f2";
/** Glass the scene lights up at night: window panes and shopfront glass. */
export const GLOW_COLORS: readonly string[] = [WINDOW, GLASS];
export const TRUNK = "#7a4a26";
/** Deep tree greens; each tree's crown is shaded from one of these. */
export const LEAVES = ["#2a7d3c", "#2f8a42", "#267536"];
export const TALL_GRASS = ["#2a8239", "#34964a"];
/** Pixel wildflowers in Hoenn's red, yellow and blue. */
export const FLOWERS = ["#e8443a", "#f7cf38", "#4a7fe0"];
export const GOLD = "#f2c14e";
export const WHITE = "#ffffff";
const CLOUD = "#ffffff";
/** Signboards: a white face in a dark frame, on a wooden post. */
const SIGN_FACE = "#fbfaf4";
const SIGN_FRAME = "#2f3448";
/** The Pokémon Center's deep terracotta, and the Poké Mart's slate blue. */
export const CENTER_RED = "#c4402e";
export const MART_BLUE = "#3c6db4";
/** Cream stucco: the Center, the Mart and the Gym. */
export const STUCCO = "#fbf4e2";
/** Rustboro's cut stone, for the workplaces. */
export const STONE = "#ddd6c6";
export const STONE_DARK = "#bcb3a0";
export const METAL = "#d7dbe0";

// Hoenn houses: cream walls under reddish-brown or slate-blue roofs, alternating.
export const HOUSE_WALLS = ["#f8efd4", "#f4ecd2", "#f7ead6", "#f1ead4", "#f8f1dc", "#f3e7c8"];
export const HOUSE_ROOFS = ["#b04a32", "#4a6fa8", "#9c3f2c", "#5a7cb0", "#b85d3a", "#3f6096"];

/** Mix a hex colour towards black (amount < 0) or white (amount > 0). */
export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const target = amount < 0 ? 0 : 255;
  const t = Math.abs(amount);
  const mix = (c: number) => Math.round(c + (target - c) * t);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

/** Deterministic 0–1 noise, so the town looks the same on every load. */
export function hash(x: number, z: number, seed = 0): number {
  const s = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Square-root scale: small amounts stay visible beside a big one, order is preserved. */
function scaled(amount: number, max: number, lo: number, hi: number): number {
  if (max <= 0) return lo;
  return lo + (hi - lo) * Math.sqrt(Math.max(0, amount) / max);
}

// ── Drawing helpers ─────────────────────────────────────────────────────────

/** Puts a box on a lot: offsets from the lot centre, `y0` is the box's bottom. */
export type Put = (dx: number, y0: number, dz: number, sx: number, sy: number, sz: number, color: string) => void;

function putter(out: Block[], cx: number, cz: number, building?: number, dy = 0): Put {
  return (dx, y0, dz, sx, sy, sz, color) =>
    out.push({ x: cx + dx, y: y0 + dy + sy / 2, z: cz + dz, sx, sy, sz, color, building });
}

/** Scenery off the lots: the helpers draw from the lot surface (G), so this drops them onto the grass. */
function onGrass(out: Block[], cx: number, cz: number): Put {
  return putter(out, cx, cz, undefined, -G);
}

/** Buildings are drawn a little over life size against their lot, so they read from the default zoom. */
const CONTENT_SCALE = 1.12;

/** Scales everything put through it about the lot centre, standing on the lot surface. */
function enlarged(put: Put, k = CONTENT_SCALE): Put {
  return (dx, y0, dz, sx, sy, sz, color) => put(dx * k, G + (y0 - G) * k, dz * k, sx * k, sy * k, sz * k, color);
}

// ── Pokémon Ruby / Emerald (Gen 3) building style ───────────────────────────
// Hoenn's buildings read by a few traits, copied here in boxes: big roofs
// that overhang the walls on a dark eave line, with horizontal tile stripes;
// cream walls on a darker foundation band with trimmed corners; blue-glass
// windows in white frames; dark-framed doors on a little stone step.

/** Ruby roof: a dark overhanging eave, then striped slabs stepping in to a dark ridge along x. */
export function gable(put: Put, dx: number, y0: number, dz: number, w: number, d: number, color: string, steps = 3) {
  put(dx, y0, dz, w + 0.55, 0.1, d + 0.55, shade(color, -0.4));
  for (let k = 0; k < steps; k++) {
    const depth = (d + 0.5) * (1 - k / steps);
    const tone = k === steps - 1 ? shade(color, -0.25) : k % 2 ? shade(color, -0.1) : color;
    put(dx, y0 + 0.1 + k * 0.28, dz, w + 0.45, 0.28, depth, tone);
  }
}

/** Ruby walls: the body, a dark foundation band and darker corner trim. */
export function walls(put: Put, dx: number, y0: number, dz: number, w: number, h: number, d: number, color: string) {
  put(dx, y0, dz, w, h, d, color);
  put(dx, y0, dz, w + 0.04, 0.24, d + 0.04, shade(color, -0.48));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) put(dx + (sx * w) / 2, y0, dz + (sz * d) / 2, 0.12, h, 0.12, shade(color, -0.15));
  }
}

/** One Ruby window: blue glass in a white frame, split into four panes by a white cross. Faces +z (or -z with `back`). */
export function rubyWindow(put: Put, x: number, y: number, z: number, glass: string, back = false) {
  const out = back ? -1 : 1;
  put(x, y - 0.05, z, 0.42, 0.46, 0.05, WHITE);
  put(x, y, z + 0.02 * out, 0.3, 0.34, 0.05, glass);
  put(x, y + 0.15, z + 0.04 * out, 0.3, 0.04, 0.03, WHITE);
  put(x, y, z + 0.04 * out, 0.04, 0.34, 0.03, WHITE);
}

/**
 * Windows on a face from y0 to y1: one row per storey, as many columns as
 * fit. Faces +z at `zFront`; pass `back` for the -z face at that z.
 */
export function windows(
  put: Put,
  dx: number,
  zFront: number,
  w: number,
  y0: number,
  y1: number,
  color = WINDOW,
  skipMiddle = false,
  back = false,
) {
  const cols = Math.max(1, Math.floor(w / 0.65));
  const rows = Math.max(0, Math.floor((y1 - y0) / 0.8));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Leave room for the door on the ground floor.
      if (skipMiddle && r === 0 && cols % 2 === 1 && c === (cols - 1) / 2) continue;
      rubyWindow(put, dx - w / 2 + (w / cols) * (c + 0.5), y0 + 0.3 + r * 0.8, zFront, color, back);
    }
  }
}

/** Ruby door: a dark frame round a wooden door, on a pale stone step. */
export function door(put: Put, dx: number, zFront: number, color = DOOR_WOOD) {
  put(dx, G, zFront, 0.6, 0.9, 0.05, DOOR);
  put(dx, G, zFront + 0.02, 0.46, 0.8, 0.05, color);
  put(dx, G, zFront + 0.2, 0.72, 0.06, 0.34, "#d8d0c0");
}

/**
 * A rounded block of foliage: a core with two crossed slabs through its
 * middle, so the silhouette reads round rather than square.
 */
export function crown(put: Put, dx: number, y0: number, dz: number, w: number, h: number, color: string) {
  put(dx, y0, dz, w * 0.8, h, w * 0.8, color);
  put(dx, y0 + h * 0.18, dz, w, h * 0.64, w * 0.62, color);
  put(dx, y0 + h * 0.18, dz, w * 0.62, h * 0.64, w, color);
}

/**
 * A Hoenn overworld tree: a sturdy trunk on a root flare under a bulbous
 * crown in two tiers — dark below, lighter above, a highlight on top — like
 * the round trees Emerald rings its towns with.
 */
export function tree(put: Put, dx: number, dz: number, size = 1, seed = 0) {
  const k = size;
  const leaves = LEAVES[Math.floor(hash(dx, dz, seed) * LEAVES.length)];
  put(dx, G, dz, 0.36 * k, 0.12 * k, 0.36 * k, shade(TRUNK, -0.18));
  put(dx, G, dz, 0.26 * k, 0.6 * k, 0.26 * k, TRUNK);
  crown(put, dx, G + 0.42 * k, dz, 1.2 * k, 0.62 * k, shade(leaves, -0.2));
  crown(put, dx, G + 0.94 * k, dz, 0.92 * k, 0.5 * k, leaves);
  put(dx + 0.06 * k, G + 1.4 * k, dz + 0.06 * k, 0.46 * k, 0.16 * k, 0.46 * k, shade(leaves, 0.2));
}

/** A tuft of tall grass — where wild Pokémon hide: dark blades with lighter tips. */
export function tallGrass(put: Put, dx: number, dz: number, seed = 0) {
  const c = TALL_GRASS[Math.floor(hash(dx, dz, seed) * TALL_GRASS.length)];
  for (const [ox, oz, h] of [[-0.2, -0.15, 0.42], [0.18, -0.1, 0.36], [0, 0.18, 0.46]]) {
    put(dx + ox, G, dz + oz, 0.18, h, 0.18, c);
    put(dx + ox, G + h, dz + oz, 0.1, 0.08, 0.1, shade(c, 0.25));
  }
}

/** A mark of darker blades, like the tufts drawn on a GBA grass tile. */
function grassTuft(put: Put, dx: number, dz: number) {
  put(dx - 0.05, G, dz, 0.05, 0.12, 0.05, GRASS_DARK);
  put(dx + 0.04, G, dz + 0.03, 0.05, 0.09, 0.05, GRASS_DARK);
}

/** One pixel wildflower: a plus of petals round a pale centre, just above the grass. */
export function flower(put: Put, dx: number, dz: number, color: string) {
  put(dx, G, dz, 0.17, 0.05, 0.06, color);
  put(dx, G, dz, 0.06, 0.05, 0.17, color);
  put(dx, G + 0.01, dz, 0.06, 0.05, 0.06, "#fff3c4");
}

/** A few wildflowers in a little cluster. */
export function flowers(put: Put, dx: number, dz: number, seed = 0) {
  for (let i = 0; i < 3; i++) {
    const c = FLOWERS[Math.floor(hash(dx + i, dz, seed) * FLOWERS.length)];
    flower(put, dx + (i - 1) * 0.28, dz + (i % 2) * 0.22 - 0.1, c);
  }
}

/**
 * The Poké Ball emblem the Center, Mart and Gym wear over their doors:
 * red top, white bottom, a black band and a white button, facing +z.
 */
function pokeBallEmblem(put: Put, dx: number, y: number, zFront: number, size = 0.7) {
  const half = size / 2;
  put(dx, y + half, zFront, size, half, 0.06, "#e3352f");
  put(dx, y, zFront, size, half, 0.06, WHITE);
  put(dx, y + half - 0.04, zFront + 0.01, size + 0.02, 0.08, 0.06, "#2f2f35");
  put(dx, y + half - 0.1, zFront + 0.03, 0.2, 0.2, 0.06, "#2f2f35");
  put(dx, y + half - 0.07, zFront + 0.05, 0.12, 0.14, 0.06, WHITE);
}

/**
 * A 5-row pixel font for the few words painted onto buildings — "MART",
 * "GYM", the Center's "P" — so they read like GBA sprite lettering. Each
 * glyph is its width and the runs that draw it: [x, y, w, h] on its grid,
 * y counted from the top row.
 */
const GLYPHS: Record<string, { w: number; runs: [number, number, number, number][] }> = {
  A: { w: 4, runs: [[1, 0, 2, 1], [0, 1, 1, 4], [3, 1, 1, 4], [1, 2, 2, 1]] },
  G: { w: 4, runs: [[1, 0, 3, 1], [0, 1, 1, 3], [2, 2, 2, 1], [3, 3, 1, 1], [1, 4, 3, 1]] },
  M: { w: 5, runs: [[0, 0, 1, 5], [4, 0, 1, 5], [1, 1, 1, 1], [3, 1, 1, 1], [2, 2, 1, 1]] },
  P: { w: 4, runs: [[0, 0, 1, 5], [1, 0, 2, 1], [3, 1, 1, 1], [1, 2, 2, 1]] },
  R: { w: 4, runs: [[0, 0, 1, 5], [1, 0, 2, 1], [3, 1, 1, 1], [1, 2, 2, 1], [2, 3, 1, 1], [3, 4, 1, 1]] },
  T: { w: 3, runs: [[0, 0, 3, 1], [1, 1, 1, 4]] },
  Y: { w: 3, runs: [[0, 0, 1, 2], [2, 0, 1, 2], [1, 2, 1, 3]] },
};

/** Writes `text` in the pixel font: centred on dx, bottom at y0, pixels `px` across, facing +z at zFront. */
function pixelText(put: Put, text: string, dx: number, y0: number, zFront: number, px: number, color: string) {
  const glyphs = [...text].map((c) => GLYPHS[c]);
  const width = glyphs.reduce((sum, g) => sum + g.w, 0) + glyphs.length - 1;
  let x = dx - (width * px) / 2;
  for (const g of glyphs) {
    for (const [gx, gy, w, h] of g.runs) put(x + (gx + w / 2) * px, y0 + (5 - gy - h) * px, zFront, w * px, h * px, 0.05, color);
    x += (g.w + 1) * px;
  }
}

/**
 * A striped shop awning over a door, facing +z: two slabs stepping down and
 * out from the wall, then a valance hanging off the front edge.
 */
export function awning(put: Put, dx: number, y: number, zFront: number, w: number, colors: readonly string[], stripes = 6) {
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++) {
    const x = dx - w / 2 + sw * (i + 0.5);
    const c = colors[i % colors.length];
    put(x, y + 0.08, zFront + 0.17, sw, 0.08, 0.34, c);
    put(x, y, zFront + 0.47, sw, 0.08, 0.3, c);
    put(x, y - 0.1, zFront + 0.61, sw, 0.12, 0.03, c);
  }
}

/** Automatic sliding doors: two glass panels meeting in the middle, in a pale metal frame, a mat in front. */
function slidingDoors(put: Put, dx: number, zFront: number, w = 1.4) {
  const panel = (w - 0.16) / 2;
  put(dx, G, zFront, w, 1.06, 0.05, METAL);
  put(dx - panel / 2 - 0.02, G, zFront + 0.02, panel, 0.96, 0.05, GLASS);
  put(dx + panel / 2 + 0.02, G, zFront + 0.03, panel, 0.96, 0.05, GLASS);
  put(dx, G, zFront + 0.045, 0.04, 0.96, 0.05, METAL);
  put(dx, G + 0.98, zFront + 0.05, 0.34, 0.06, 0.04, "#3a3f4a");
  put(dx, G, zFront + 0.36, w * 0.8, 0.015, 0.5, "#9a3a30");
}

/** The Pokémon Center's sign: a red pixel "P" on a white board with a red rim, facing +z. */
function centerSign(put: Put, dx: number, y0: number, zFront: number) {
  put(dx, y0, zFront, 0.74, 0.74, 0.06, CENTER_RED);
  put(dx, y0 + 0.06, zFront + 0.02, 0.62, 0.62, 0.06, WHITE);
  pixelText(put, "P", dx, y0 + 0.12, zFront + 0.06, 0.1, CENTER_RED);
}

/** The Poké Mart's sign: "MART" in white pixel letters on a blue board, facing +z. */
function martSign(put: Put, dx: number, y0: number, zFront: number) {
  put(dx, y0, zFront, 1.72, 0.58, 0.06, shade(MART_BLUE, -0.4));
  put(dx, y0 + 0.05, zFront + 0.02, 1.6, 0.48, 0.06, MART_BLUE);
  pixelText(put, "MART", dx, y0 + 0.1, zFront + 0.06, 0.075, WHITE);
}

/**
 * A town signpost: a wooden post under a white board in a dark frame,
 * the board's top half set back a touch so it leans like Emerald's signs.
 */
export function signpost(put: Put, dx: number, dz: number) {
  put(dx, G, dz, 0.1, 0.62, 0.1, TRUNK);
  put(dx, G + 0.42, dz + 0.05, 0.66, 0.22, 0.07, SIGN_FRAME);
  put(dx, G + 0.64, dz + 0.01, 0.66, 0.2, 0.07, SIGN_FRAME);
  put(dx, G + 0.46, dz + 0.08, 0.56, 0.18, 0.04, SIGN_FACE);
  put(dx, G + 0.64, dz + 0.04, 0.56, 0.16, 0.04, SIGN_FACE);
}

/** A car pointing along x. */
function car(put: Put, dx: number, dz: number, color: string) {
  for (const [wx, wz] of [[-0.45, -0.35], [0.45, -0.35], [-0.45, 0.35], [0.45, 0.35]]) {
    put(dx + wx, G, dz + wz, 0.28, 0.28, 0.12, "#2f2f35");
  }
  put(dx, G + 0.12, dz, 1.5, 0.38, 0.78, color);
  put(dx - 0.1, G + 0.5, dz, 0.8, 0.32, 0.7, GLASS);
}

/** A straight, axis-aligned run of white pickets on two rails, from (x0, z0) to (x1, z1). */
export function pickets(put: Put, x0: number, z0: number, x1: number, z1: number, color = FENCE) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
  for (const y of [0.13, 0.31]) {
    put((x0 + x1) / 2, G + y, (z0 + z1) / 2, alongX ? len : 0.05, 0.06, alongX ? 0.05 : len, color);
  }
  const n = Math.max(1, Math.round(len / 0.3));
  for (let i = 0; i <= n; i++) put(x0 + ((x1 - x0) * i) / n, G, z0 + ((z1 - z0) * i) / n, 0.08, 0.46, 0.08, color);
}

/** White picket fence round a lot, with a gate gap at the front for the path between two capped posts. */
function picketFence(put: Put, color = FENCE) {
  const hw = LOT_W / 2 - 0.1;
  const hd = LOT_D / 2 - 0.1;
  const gate = 0.6;
  pickets(put, -hw, -hd, hw, -hd, color);
  pickets(put, -hw, -hd, -hw, hd, color);
  pickets(put, hw, -hd, hw, hd, color);
  pickets(put, -hw, hd, -gate, hd, color);
  pickets(put, gate, hd, hw, hd, color);
  for (const x of [-gate, gate]) {
    put(x, G, hd, 0.14, 0.58, 0.14, color);
    put(x, G + 0.58, hd, 0.18, 0.05, 0.18, color);
  }
}

/** A neatly trimmed hedge round a lot, open at the front: a lighter clipped top on each run. */
function hedge(put: Put) {
  const hw = LOT_W / 2 - 0.2;
  const hd = LOT_D / 2 - 0.2;
  const run = (dx: number, dz: number, sx: number, sz: number) => {
    put(dx, G, dz, sx, 0.4, sz, HEDGE);
    put(dx, G + 0.4, dz, sx - 0.06, 0.07, sz - 0.06, HEDGE_TOP);
  };
  run(0, -hd, LOT_W - 0.4, 0.38);
  run(-hw, 0, 0.38, LOT_D - 0.4);
  run(hw, 0, 0.38, LOT_D - 0.4);
}

/** The lot itself — pickable, so tapping the yard selects what's on it. */
function lot(put: Put, color: string) {
  put(0, 0, 0, LOT_W, G, LOT_D, color);
}

/** Front path from the door out across the verge to the street, in the streets' sand. */
function path(put: Put, dx: number, fromZ: number) {
  const len = LOT_D / 2 - fromZ;
  put(dx, G, fromZ + len / 2, 0.8, 0.02, len, PATH);
  put(dx, 0, LOT_D / 2 + SIDEWALK / 2, 0.8, 0.035, SIDEWALK, PATH);
}

/** A shop's or workplace's forecourt carried on across the verge, so its front opens onto the street. */
function apron(put: Put, w = 3.2) {
  put(0, 0, LOT_D / 2 + SIDEWALK / 2, w, 0.035, SIDEWALK, PATH);
}

// ── Homes ───────────────────────────────────────────────────────────────────

/** `lotPut` draws at lot size (ground, fence, path); `put` draws the enlarged house. */
function buildHome(lotPut: Put, put: Put, tier: number, wall: string, roof: string) {
  const k = CONTENT_SCALE;
  switch (tier) {
    case 0: {
      // Tent: a tarp over a pole, a campfire, no fence — the goal is ₱0.
      lot(lotPut, DIRT_LOT);
      const tarp = "#d0595a";
      [1.9, 1.3, 0.7].forEach((w, k) => put(0, G + k * 0.35, -0.6, w, 0.35, 1.8, k === 2 ? shade(tarp, -0.15) : tarp));
      put(0, G, 0.32, 0.5, 0.6, 0.04, "#3a2f2a");
      put(1.6, G, 1.2, 0.6, 0.12, 0.6, ROCK);
      put(1.6, G + 0.12, 1.2, 0.25, 0.3, 0.25, "#f2994a");
      return;
    }
    case 1: {
      // Hut: warm plank walls under a small roof in the street's colours, one window, tall grass.
      lot(lotPut, shade(LAWN, -0.08));
      const boards = "#d6b386";
      walls(put, 0, G, -0.6, 2.1, 1.3, 1.8, boards);
      gable(put, 0, G + 1.3, -0.6, 2.1, 1.8, roof, 2);
      door(put, -0.4, 0.33, "#6d5236");
      rubyWindow(put, 0.5, G + 0.75, 0.33, WINDOW);
      rubyWindow(put, 0, G + 0.75, -1.53, WINDOW, true);
      path(lotPut, -0.4 * k, 0.3 * k);
      tallGrass(put, 1.9, 1.5, 3);
      tallGrass(put, -1.9, -2.0, 4);
      return;
    }
    case 2: {
      // Cottage: chimney, flower boxes, an entry porch, a tree, a picket fence.
      lot(lotPut, LAWN);
      picketFence(lotPut);
      walls(put, 0, G, -0.8, 2.8, 1.6, 2.2, wall);
      gable(put, 0, G + 1.6, -0.8, 2.8, 2.2, roof);
      put(0.9, G + 1.6, -1.3, 0.35, 1.1, 0.35, "#9a8f84");
      door(put, 0, 0.33);
      for (const x of [-0.85, 0.85]) {
        rubyWindow(put, x, G + 0.8, 0.33, WINDOW);
        put(x, G + 0.5, 0.42, 0.55, 0.14, 0.16, "#e8443a");
      }
      // Porch: a little roof over the door on two white posts.
      put(0, G + 1.04, 0.62, 1.1, 0.1, 0.62, roof);
      put(-0.46, G, 0.86, 0.08, 1.04, 0.08, WHITE);
      put(0.46, G, 0.86, 0.08, 1.04, 0.08, WHITE);
      windows(put, 0, -1.93, 2.8, G + 0.1, G + 1.5, WINDOW, false, true);
      path(lotPut, 0, 0.3 * k);
      tree(put, -2.2, 1.6, 0.9, 1);
      flowers(put, 2.0, 1.5, 2);
      return;
    }
    case 3: {
      // Family house: two storeys, porch, two trees, mailbox.
      lot(lotPut, LAWN);
      picketFence(lotPut);
      walls(put, 0, G, -0.9, 3.2, 2.8, 2.4, wall);
      put(0, G + 1.4, -0.9, 3.3, 0.12, 2.5, shade(wall, -0.15));
      gable(put, 0, G + 2.8, -0.9, 3.2, 2.4, roof, 4);
      put(1.0, G + 2.8, -1.5, 0.38, 1.3, 0.38, "#9a8f84");
      windows(put, 0, 0.32, 3.2, G + 0.1, G + 2.7, WINDOW, true);
      windows(put, 0, -2.13, 3.2, G + 0.1, G + 2.7, WINDOW, false, true);
      door(put, 0, 0.32);
      // Porch roof on two posts.
      put(0, G + 1.1, 0.75, 1.6, 0.12, 0.9, roof);
      put(-0.7, G, 1.1, 0.1, 1.1, 0.1, WHITE);
      put(0.7, G, 1.1, 0.1, 1.1, 0.1, WHITE);
      path(lotPut, 0, 1.2 * k);
      tree(put, -2.3, 1.6, 1, 2);
      tree(put, 2.3, -2.1, 1.1, 3);
      put(1.6, G, 2.3, 0.08, 0.7, 0.08, "#6b6b6b");
      put(1.6, G + 0.7, 2.3, 0.3, 0.22, 0.4, "#3f6fb0");
      return;
    }
    case 4: {
      // Villa: wider two storeys, garage wing, car on the drive, hedges.
      lot(lotPut, LAWN);
      hedge(lotPut);
      walls(put, -0.9, G, -0.9, 3.2, 3.0, 2.6, wall);
      put(-0.9, G + 1.5, -0.9, 3.3, 0.14, 2.7, shade(wall, -0.15));
      gable(put, -0.9, G + 3.0, -0.9, 3.2, 2.6, roof, 4);
      windows(put, -0.9, 0.42, 3.2, G + 0.1, G + 2.9, WINDOW, true);
      windows(put, -0.9, -2.23, 3.2, G + 0.1, G + 2.9, WINDOW, false, true);
      door(put, -0.9, 0.42);
      put(-0.9, G + 1.2, 0.85, 1.4, 0.12, 0.8, roof);
      walls(put, 1.6, G, -0.7, 1.5, 1.6, 2.2, shade(wall, -0.06));
      put(1.6, G + 1.6, -0.7, 1.65, 0.16, 2.35, roof);
      put(1.6, G, 0.42, 1.2, 1.1, 0.06, "#c9ccd1");
      put(1.6, G, 1.5, 1.3, 0.02, 2.0, PATH);
      car(put, 1.6, 1.6, "#3a7bd5");
      path(lotPut, -0.9 * k, 1.25 * k);
      tree(put, -2.2, 1.8, 1, 4);
      return;
    }
    default: {
      // Mansion: centre block with columns and a gold pediment, two wings, a pool.
      lot(lotPut, shade(LAWN, 0.05));
      hedge(lotPut);
      walls(put, 0, G, -1.0, 2.8, 3.6, 2.2, wall);
      gable(put, 0, G + 3.6, -1.0, 2.8, 2.2, roof, 4);
      put(0, G + 3.6, 0.02, 3.1, 0.14, 0.12, GOLD);
      windows(put, 0, -2.13, 2.8, G + 0.1, G + 3.5, WINDOW, false, true);
      for (const side of [-1, 1]) {
        walls(put, side * 1.95, G, -1.0, 1.1, 2.5, 2.0, wall);
        put(side * 1.95, G + 2.5, -1.0, 1.25, 0.2, 2.15, roof);
        windows(put, side * 1.95, 0.02, 1.1, G + 0.1, G + 2.4);
        windows(put, side * 1.95, -2.03, 1.1, G + 0.1, G + 2.4, WINDOW, false, true);
      }
      // Portico: columns under a roof slab.
      put(0, G + 2.4, 0.45, 2.8, 0.2, 0.9, WHITE);
      for (const x of [-1.2, -0.4, 0.4, 1.2]) put(x, G, 0.75, 0.2, 2.4, 0.2, WHITE);
      windows(put, 0, 0.02, 2.8, G + 1.4, G + 3.5);
      door(put, 0, 0.02, GOLD);
      put(1.35, G, 1.85, 1.8, 0.1, 1.2, WHITE);
      put(1.35, G + 0.05, 1.85, 1.5, 0.08, 0.9, "#5ec3ea");
      path(lotPut, -0.3 * k, 0.9 * k);
      put(-1.7, G, 1.9, 0.5, 0.35, 0.5, "#a9a39a");
      put(-1.7, G + 0.35, 1.9, 0.18, 0.5, 0.18, "#8fd3f4");
      return;
    }
  }
}

// ── Stores and workplaces ───────────────────────────────────────────────────

interface Theme {
  label: string;
  /** `s` is a 0.8–1.2 size factor from the amount; `sign` is the category colour. */
  build: (put: Put, s: number, sign: string) => void;
}

/**
 * A Ruby shopfront: trimmed walls, a low roof in the shop's colour on a dark
 * overhanging eave, framed windows front and back, door, sign band. The roof
 * stays low so the props some themes stand on it still sit at `G + h + 0.18`.
 */
function shopfront(put: Put, w: number, h: number, d: number, body: string, sign: string, glass = false) {
  const z = -0.6;
  const front = z + d / 2 + 0.03;
  walls(put, 0, G, z, w, h, d, body);
  put(0, G + h, z, w + 0.45, 0.08, d + 0.45, shade(sign, -0.45));
  put(0, G + h + 0.06, z, w + 0.3, 0.14, d + 0.3, shade(sign, -0.1));
  if (glass) {
    put(0, G + 0.1, front, w * 0.8 + 0.1, 1.05, 0.05, WHITE);
    put(0, G + 0.15, front + 0.02, w * 0.8, 0.95, 0.05, GLASS);
  } else windows(put, 0, front, w, G + 0.1, G + h - 0.4, WINDOW, true);
  windows(put, 0, z - d / 2 - 0.03, w, G + 0.1, G + h - 0.2, WINDOW, false, true);
  door(put, 0, front + 0.03);
  put(0, G + Math.min(h - 0.5, 1.25), front + 0.04, w * 0.7, 0.32, 0.08, sign);
  return front;
}

const THEMES: Record<string, Theme> = {
  restaurant: {
    label: "Café",
    build: (put, s, sign) => {
      const w = 3.4 * s;
      const front = shopfront(put, w, 1.9 * s, 2.4, "#fff1dc", sign);
      awning(put, 0, G + 1.0, front, w, [sign, WHITE]);
      for (const x of [-1.5, 1.5]) {
        put(x, G, 1.7, 0.7, 0.45, 0.7, "#c79a6b");
        put(x, G + 0.45, 1.7, 0.06, 0.7, 0.06, "#6b6b6b");
        put(x, G + 1.1, 1.7, 1.0, 0.1, 1.0, x < 0 ? sign : WHITE);
      }
    },
  },
  gas: {
    // Getting around a Pokémon town means a bike, not a car.
    label: "Bike Shop",
    build: (put, s, sign) => {
      shopfront(put, 3.0 * s, 1.7 * s, 2.0, "#f4f4f2", sign, true);
      // Two bikes on a rack out front: wheels, frame, handlebars.
      for (const x of [-1.2, 0.4]) {
        for (const wx of [-0.35, 0.35]) put(x + wx, G, 1.7, 0.42, 0.42, 0.06, "#2f2f35");
        put(x, G + 0.28, 1.7, 0.7, 0.08, 0.06, sign);
        put(x + 0.32, G + 0.3, 1.7, 0.06, 0.3, 0.06, sign);
        put(x + 0.32, G + 0.58, 1.7, 0.06, 0.06, 0.36, "#2f2f35");
      }
      put(-0.4, G, 2.0, 2.6, 0.12, 0.12, "#8f8a80");
    },
  },
  travel: {
    // Leaving town is a boat ride, so the travel office sits by its own pier.
    label: "Ferry terminal",
    build: (put, s, sign) => {
      const h = 1.8 * s;
      shopfront(put, 3.0 * s, h, 2.0, "#e3f2fb", sign, true);
      put(0, G, 1.75, 4.6, 0.04, 1.6, "#5ab4e6");
      put(-1.9, G, 1.75, 0.8, 0.14, 1.6, "#c79a6b");
      // The ferry: hull, a red stripe, cabin, funnel.
      put(0.4, G + 0.04, 1.75, 2.2, 0.36, 0.8, WHITE);
      put(0.4, G + 0.2, 2.16, 2.2, 0.08, 0.02, sign);
      put(0.2, G + 0.4, 1.75, 1.1, 0.32, 0.6, WHITE);
      put(0.75, G + 0.72, 1.75, 0.22, 0.32, 0.22, sign);
    },
  },
  apartment: {
    label: "Condominiums",
    build: (put, s, sign) => {
      const w = 3.0 * s;
      const h = 3.4 * s;
      const z = -0.7;
      const front = z + 1.1 + 0.03;
      walls(put, 0, G, z, w, h, 2.2, "#f3e8d4");
      put(0, G + h, z, w + 0.2, 0.18, 2.4, "#5c6a88");
      windows(put, 0, front, w, G + 0.1, G + h - 0.1, WINDOW, true);
      // Balconies every storey above the ground floor.
      for (let y = G + 0.8; y < G + h - 0.5; y += 0.8) put(0, y, front + 0.2, w * 0.85, 0.08, 0.4, sign);
      door(put, 0, front + 0.01);
      // Rooftop water tank.
      put(0.8, G + h + 0.18, z, 0.6, 0.6, 0.6, "#8f8a80");
      put(-1.6, G, 1.6, 0.9, 0.02, 2.2, PATH);
    },
  },
  mall: {
    label: "Department Store",
    build: (put, s, sign) => {
      const w = 4.4 * s;
      const h = 1.9 * s;
      const front = shopfront(put, w, h, 2.6, "#f6f1fb", sign, true);
      put(0, G + h - 0.55, front + 0.04, w * 0.6, 0.35, 0.08, sign);
      // A giant shopping bag on the roof.
      const y = G + h + 0.18;
      put(0, y, -0.6, 1.0, 0.9, 0.5, sign);
      put(-0.3, y + 0.9, -0.6, 0.08, 0.35, 0.08, shade(sign, -0.3));
      put(0.3, y + 0.9, -0.6, 0.08, 0.35, 0.08, shade(sign, -0.3));
      put(0, y + 1.2, -0.6, 0.68, 0.08, 0.08, shade(sign, -0.3));
      for (let i = 0; i < 3; i++) put(-1.8 + i * 0.9, G, 1.7, 0.06, 0.02, 1.2, WHITE);
    },
  },
  clinic: {
    // Healthcare is the Pokémon Center: always the terracotta roof, whatever the palette.
    label: "Pokémon Center",
    build: (put, s) => {
      // Emerald's Center: cream stucco under a big striped terracotta roof,
      // the red "P" sign on the roof's front over automatic sliding doors.
      // Never shorter than 1.95, so the name letters clear the doors.
      const w = 3.4 * s;
      const h = Math.max(1.95, 1.9 * s);
      const z = -0.6;
      const d = 2.2;
      const front = z + d / 2 + 0.03;
      walls(put, 0, G, z, w, h, d, STUCCO);
      gable(put, 0, G + h, z, w, d, CENTER_RED, 3);
      put(0, G + h + 0.02, z + (d + 0.55) / 2, w + 0.55, 0.08, 0.04, WHITE);
      centerSign(put, 0, G + h + 0.14, z + (d + 0.5) / 2 + 0.05);
      slidingDoors(put, 0, front, 1.5);
      put(0, G + 1.12, front + 0.14, 1.8, 0.1, 0.34, CENTER_RED);
      // A window either side of the doors, where the front is wide enough to fit one.
      if (w >= 3.1) for (const side of [-1, 1]) windows(put, side * (w / 2 - 0.55), front, 0.8, G + 0.1, G + 0.95);
      windows(put, 0, z - d / 2 - 0.03, w, G + 0.1, G + h - 0.2, WINDOW, false, true);
      flowers(put, -1.8, 1.7, 5);
      flowers(put, 1.8, 1.7, 6);
    },
  },
  cinema: {
    label: "Game Corner",
    build: (put, s, sign) => {
      const w = 3.2 * s;
      const h = 2.8 * s;
      const z = -0.6;
      const front = z + 1.2 + 0.03;
      put(0, G, z, w, h, 2.4, "#4b3f6b");
      put(0, G + h, z, w + 0.2, 0.18, 2.6, "#2f2747");
      door(put, 0, front + 0.01, "#1f1a2e");
      // Marquee with bulbs.
      put(0, G + 1.2, front + 0.3, w + 0.2, 0.5, 0.6, sign);
      for (let i = 0; i < 7; i++) put(-w / 2 + (w / 7) * (i + 0.5), G + 1.72, front + 0.55, 0.1, 0.1, 0.1, GOLD);
      put(0, G + 1.9, front + 0.04, 0.6, h - 2.0, 0.08, GOLD);
      put(-1.0, G + 0.3, front + 0.04, 0.5, 0.7, 0.04, "#e7b3d0");
      put(1.0, G + 0.3, front + 0.04, 0.5, 0.7, 0.04, "#b3d6e7");
    },
  },
  school: {
    label: "Trainers' School",
    build: (put, s, sign) => {
      const w = 4.4 * s;
      const h = 1.9;
      shopfront(put, w, h, 2.2, "#f5e1c8", sign);
      gable(put, 0, G + h + 0.18, -0.6, 1.2, 1.2, "#b8473a", 2);
      put(0, G + h, -0.6, 0.9, 0.9 * s, 0.9, "#f5e1c8");
      put(0, G + h + 0.9 * s - 0.5, -0.6 + 0.47, 0.3, 0.3, 0.04, GOLD);
      // Flagpole.
      put(2.1, G, 1.7, 0.08, 2.6, 0.08, "#c9ccd1");
      put(2.42, G + 2.1, 1.7, 0.56, 0.4, 0.04, sign);
    },
  },
  gifts: {
    label: "Gift shop",
    build: (put, s, sign) => {
      const h = 1.7 * s;
      shopfront(put, 3.0 * s, h, 2.2, "#fdeef4", sign, true);
      // A wrapped present on the roof.
      const y = G + h + 0.18;
      put(0, y, -0.6, 1.1, 0.9, 1.1, sign);
      put(0, y, -0.6, 1.14, 0.94, 0.2, GOLD);
      put(0, y, -0.6, 0.2, 0.94, 1.14, GOLD);
      put(-0.18, y + 0.94, -0.6, 0.3, 0.22, 0.12, GOLD);
      put(0.18, y + 0.94, -0.6, 0.3, 0.22, 0.12, GOLD);
    },
  },
  bank: {
    label: "Bank",
    build: (put, s, sign) => {
      const w = 3.4 * s;
      const h = 2.4 * s;
      const z = -0.9;
      const front = z + 1.1 + 0.03;
      put(0, G, z + 0.3, w + 0.4, 0.25, 2.8, "#e4e0d6");
      put(0, G + 0.25, z, w, h, 2.2, "#f2efe7");
      gable(put, 0, G + 0.25 + h, z, w, 2.2, "#d8d2c4", 3);
      for (let i = 0; i < 4; i++) put(-w / 2 + 0.3 + ((w - 0.6) / 3) * i, G + 0.25, front + 0.35, 0.22, h, 0.22, WHITE);
      door(put, 0, front + 0.01, "#6b5a3a");
      put(0, G + 0.25 + h - 0.4, front + 0.04, w * 0.5, 0.25, 0.06, sign);
      put(0, G + 0.25 + h + 0.95, z, 0.5, 0.5, 0.12, GOLD);
    },
  },
  office: {
    // Rustboro's Devon Corporation: a cut-stone tower under a cornice in the company colour.
    label: "Devon Corp. tower",
    build: (put, s, sign) => {
      const w = 2.6;
      const h = 5.4 * s;
      const z = -0.8;
      const d = 2.2;
      const front = z + d / 2 + 0.03;
      walls(put, 0, G, z, w, h, d, STONE);
      // Stone courses: a darker band between each row of windows.
      for (let y = G + 1.1; y < G + h - 0.3; y += 0.8) put(0, y, z, w + 0.06, 0.08, d + 0.06, STONE_DARK);
      windows(put, 0, front, w, G + 1.0, G + h - 0.1, WINDOW);
      windows(put, 0, z - d / 2 - 0.03, w, G + 1.0, G + h - 0.1, WINDOW, false, true);
      slidingDoors(put, 0, front, 1.2);
      put(0, G + h, z, w + 0.3, 0.12, d + 0.3, shade(sign, -0.35));
      put(0, G + h + 0.12, z, w + 0.14, 0.18, d + 0.14, sign);
      put(0.7, G + h + 0.3, z, 0.06, 1.0, 0.06, "#8f8a80");
      put(-1.6, G, 1.8, 1.2, 0.02, 1.8, PATH);
    },
  },
  warehouse: {
    label: "Warehouse",
    build: (put, s, sign) => {
      const w = 3.8 * s;
      const h = 2.2 * s;
      const z = -0.7;
      const front = z + 1.2 + 0.03;
      walls(put, 0, G, z, w, h, 2.4, STONE);
      gable(put, 0, G + h, z, w, 2.4, sign, 2);
      put(-0.6, G, front, 1.6, 1.4, 0.06, "#a3a8ae");
      for (let y = G + 0.2; y < G + 1.4; y += 0.25) put(-0.6, y, front + 0.02, 1.6, 0.03, 0.04, "#8a8f96");
      door(put, 1.2, front);
      for (const [x, z2, k] of [[1.6, 1.6, 0], [2.2, 1.7, 1], [1.9, 1.6, 2]] as const) {
        put(x, G + (k === 2 ? 0.5 : 0), z2, 0.5, 0.5, 0.5, "#c79a6b");
      }
    },
  },
  foodtruck: {
    label: "Food truck",
    build: (put, s, sign) => {
      put(0, G, -1.0, 3.0 * s, 1.6, 2.0, "#e8e4da");
      gable(put, 0, G + 1.6, -1.0, 3.0 * s, 2.0, "#8b939c", 2);
      put(0, G, 0.03, 2.4, 1.2, 0.06, "#a3a8ae");
      // The truck itself, side on, serving hatch open.
      const z = 1.4;
      for (const x of [-0.8, 0.8]) for (const dz of [-0.45, 0.45]) put(x, G, z + dz, 0.34, 0.34, 0.12, "#2f2f35");
      put(-0.2, G + 0.2, z, 2.0, 1.1, 0.9, sign);
      put(1.15, G + 0.2, z, 0.7, 0.8, 0.9, shade(sign, -0.2));
      put(1.3, G + 0.6, z, 0.35, 0.3, 0.92, GLASS);
      put(-0.3, G + 0.65, z + 0.46, 1.1, 0.45, 0.02, "#2f2f35");
      put(-0.3, G + 1.1, z + 0.6, 1.3, 0.06, 0.3, WHITE);
    },
  },
  factory: {
    label: "Workshop",
    build: (put, s, sign) => {
      const w = 3.2 * s;
      const h = 2.0 * s;
      shopfront(put, w, h, 2.4, sign, WHITE);
      put(w / 2 - 0.3, G + h, -1.3, 0.4, 1.2, 0.4, "#8f8a80");
    },
  },
  store: {
    // Anything without its own look is a Poké Mart: always the slate-blue roof.
    label: "Poké Mart",
    build: (put, s) => {
      // Emerald's Mart: cream stucco, a striped slate-blue roof with the
      // "MART" board on its front, sliding doors under a blue-and-red
      // striped awning. Never shorter than 1.95, so the name letters clear it.
      const w = 3.0 * s;
      const h = Math.max(1.95, 1.7 * s);
      const z = -0.6;
      const d = 2.2;
      const front = z + d / 2 + 0.03;
      walls(put, 0, G, z, w, h, d, STUCCO);
      gable(put, 0, G + h, z, w, d, MART_BLUE, 2);
      put(0, G + h + 0.02, z + (d + 0.55) / 2, w + 0.55, 0.08, 0.04, WHITE);
      martSign(put, 0, G + h + 0.12, z + (d + 0.5) / 2 + 0.05);
      slidingDoors(put, 0, front, 1.3);
      awning(put, 0, G + 1.1, front, 1.9, [MART_BLUE, "#e0483c"]);
      // A window either side of the doors, where the front is wide enough to fit one.
      if (w > 2.7) for (const side of [-1, 1]) windows(put, side * (w / 2 - 0.45), front, 0.6, G + 0.1, G + 0.95);
      windows(put, 0, z - d / 2 - 0.03, w, G + 0.1, G + h - 0.2, WINDOW, false, true);
      put(1.9, G, 0.8, 0.5, 0.5, 0.5, "#c79a6b");
    },
  },
};

/** Pick a theme from the category name. Order matters: "Savings & Investments" must hit bank. */
const THEME_RULES: [RegExp, string][] = [
  [/food|dining|grocer|restaurant|meal/, "restaurant"],
  [/transport|gas|fuel|car|commute|fare/, "gas"],
  [/travel|trip|vacation|flight|hotel/, "travel"],
  [/hous|rent|utilit|bill|home/, "apartment"],
  [/shop|cloth|apparel/, "mall"],
  [/health|medic|pharm|doctor|dental/, "clinic"],
  [/entertain|leisure|fun|movie|subscri|game/, "cinema"],
  [/educat|school|tuition|course|book/, "school"],
  [/gift|donat|charit/, "gifts"],
  [/saving|invest|crypto|stock/, "bank"],
  [/salary|wage|job|payroll/, "office"],
  [/business|sales|client/, "warehouse"],
  [/side|hustle|freelance|gig/, "foodtruck"],
];

function themeFor(category: string, kind: "income" | "expense"): Theme {
  const name = category.toLowerCase();
  const hit = THEME_RULES.find(([re]) => re.test(name));
  return THEMES[hit ? hit[1] : kind === "income" ? "factory" : "store"];
}

// ── Vacant lots, town hall, land plot ───────────────────────────────────────

/** A small sign near the front of a lot: a wooden post, a white board in a dark frame, a coloured band. */
function lotSign(put: Put, dx: number, dz: number, band: string) {
  put(dx, G, dz, 0.1, 0.9, 0.1, TRUNK);
  put(dx, G + 0.5, dz + 0.05, 0.98, 0.58, 0.06, SIGN_FRAME);
  put(dx, G + 0.55, dz + 0.08, 0.86, 0.48, 0.04, SIGN_FACE);
  put(dx, G + 0.7, dz + 0.11, 0.64, 0.14, 0.02, band);
}

/** Time-lapse only: nothing here this month, but the lot keeps its place. */
function buildVacant(put: Put, band: string) {
  lot(put, DIRT_LOT);
  lotSign(put, 1.6, 1.9, band);
  put(-1.4, G, -1.2, 0.5, 0.25, 0.4, "#c9b48a");
  put(0.6, G, -1.8, 0.35, 0.18, 0.3, "#c9b48a");
}

/**
 * Town hall — drawn as the town's Gym, Poké Ball over the door — on a paved
 * plaza, sized by net-worth tier, with a flag that
 * climbs its pole as net worth closes on this month's goal.
 */
function buildTownHall(lotPut: Put, put: Put, tier: number, progress: number | null) {
  lot(lotPut, "#e6dcc0");
  apron(lotPut);
  for (const [x, z] of [[-1.6, 2.4], [1.6, 2.4]]) {
    lotPut(x, G, z, 1.0, 0.2, 0.35, "#a07650");
    lotPut(x, G + 0.2, z - 0.15, 1.0, 0.25, 0.06, "#a07650");
  }
  const z = -0.9;
  const d = 2.4;
  if (tier === 0) {
    // A closed gym: a shuttered grey shed.
    walls(put, 0, G, z, 2.0, 1.2, 1.6, "#b9ada0");
    gable(put, 0, G + 1.2, z, 2.0, 1.6, "#8b939c", 2);
    door(put, 0, z + 0.83, "#8b939c");
  } else {
    // An Emerald Gym: wide cream walls under a big striped slate roof, a
    // white board lettered GYM over double doors, the Poké Ball above it.
    // Each tier is wider and taller; the top two get gold trim, the League
    // corner towers.
    const w = [0, 3.0, 3.4, 3.8, 4.2, 4.4][tier];
    const h = [0, 1.6, 2.0, 2.4, 2.8, 3.2][tier];
    const front = z + d / 2 + 0.03;
    const slate = "#66789c";
    walls(put, 0, G, z, w, h, d, STUCCO);
    gable(put, 0, G + h, z, w, d, slate, tier >= 3 ? 4 : 3);
    if (tier >= 4) {
      put(0, G + h, z, w + 0.6, 0.06, d + 0.6, GOLD);
      // A gold cap along the ridge (four roof steps at these tiers).
      put(0, G + h + 0.1 + 4 * 0.28, z, w + 0.5, 0.08, 0.2, GOLD);
    }
    put(0, G, front, 1.2, 1.0, 0.05, DOOR);
    put(-0.29, G, front + 0.02, 0.52, 0.9, 0.05, DOOR_WOOD);
    put(0.29, G, front + 0.02, 0.52, 0.9, 0.05, DOOR_WOOD);
    put(0, G, front + 0.2, 1.4, 0.06, 0.34, "#d8d0c0");
    put(0, G + 1.1, front + 0.02, Math.min(2.2, w * 0.6), 0.36, 0.06, WHITE);
    pixelText(put, "GYM", 0, G + 1.13, front + 0.07, 0.06, "#3a3f55");
    pokeBallEmblem(put, 0, G + 1.55, front + 0.02, 0.5);
    windows(put, -w / 2 + 0.6, front, 0.9, G + 0.1, G + h - 0.1);
    windows(put, w / 2 - 0.6, front, 0.9, G + 0.1, G + h - 0.1);
    windows(put, 0, z - d / 2 - 0.03, w, G + 0.1, G + h - 0.1, WINDOW, false, true);
    if (tier >= 5) {
      for (const side of [-1, 1]) {
        walls(put, side * (w / 2), G, z + 0.6, 0.8, h + 1.2, 0.8, STUCCO);
        gable(put, side * (w / 2), G + h + 1.2, z + 0.6, 0.8, 0.8, slate, 2);
        put(side * (w / 2), G + h + 1.8, z + 0.6, 0.3, 0.3, 0.3, GOLD);
      }
    }
  }
  // Flagpole: the flag sits as high as you are towards this month's goal.
  // Green once reached; plain white when no goal exists for the month.
  const pole = 3.4;
  lotPut(-2.6, G, 1.9, 0.09, pole, 0.09, "#c9ccd1");
  lotPut(-2.6, G + pole, 1.9, 0.16, 0.16, 0.16, GOLD);
  const p = progress === null ? 1 : Math.max(0, Math.min(1, progress));
  const flag = progress === null ? WHITE : p >= 1 ? "#2e9e5b" : "#2a78d6";
  lotPut(-2.22, G + 0.3 + p * (pole - 0.8), 1.9, 0.66, 0.44, 0.04, flag);
}

/**
 * The land purchase builds up one stage per paid payment: a survey, six
 * fence sections, foundation, walls, roof, and a finished house on the 17th.
 */
function buildLand(lotPut: Put, put: Put, paid: number) {
  lot(lotPut, paid >= 17 ? LAWN : DIRT_LOT);
  if (paid <= 0) {
    lotSign(lotPut, 1.8, 2.0, "#d03b3b");
    return;
  }
  lotSign(lotPut, 1.8, 2.0, "#2e9e5b");
  // Survey stakes at the corners.
  for (const [x, z] of [[-2.9, -2.6], [2.9, -2.6], [-2.9, 2.6], [2.9, 2.6]]) {
    lotPut(x, G, z, 0.1, 0.5, 0.1, "#c79a6b");
    lotPut(x, G + 0.5, z, 0.14, 0.12, 0.14, "#f2994a");
  }

  // Six fence sections, one per payment from the 2nd to the 7th.
  const hw = LOT_W / 2 - 0.1;
  const hd = LOT_D / 2 - 0.1;
  const sections: [number, number, number, number][] = [
    [-hw / 2, -hd, hw, 0.06],
    [hw / 2, -hd, hw, 0.06],
    [-hw, 0, 0.06, LOT_D - 0.2],
    [hw, 0, 0.06, LOT_D - 0.2],
    [-(hw + 0.6) / 2, hd, hw - 0.6, 0.06],
    [(hw + 0.6) / 2, hd, hw - 0.6, 0.06],
  ];
  sections.slice(0, Math.min(6, paid - 1)).forEach(([x, z, sx, sz]) => {
    if (sx > sz) pickets(lotPut, x - sx / 2, z, x + sx / 2, z);
    else pickets(lotPut, x, z - sz / 2, x, z + sz / 2);
  });

  const z = -0.8;
  const w = 3.2;
  const d = 2.6;
  if (paid >= 8) put(0, G, z, w + 0.3, 0.1 * Math.min(3, paid - 7), d + 0.3, "#b7b2a8");
  const floor = G + 0.3;
  if (paid >= 11) {
    const h = 2.0 * Math.min(1, (paid - 10) / 4);
    const wall = "#fbe8c8";
    put(0, floor, z - d / 2 + 0.1, w, h, 0.2, wall);
    put(-w / 2 + 0.1, floor, z, 0.2, h, d, wall);
    put(w / 2 - 0.1, floor, z, 0.2, h, d, wall);
    // Front wall in two pieces either side of the door gap.
    put(-w / 4 - 0.2, floor, z + d / 2 - 0.1, w / 2 - 0.4, h, 0.2, wall);
    put(w / 4 + 0.2, floor, z + d / 2 - 0.1, w / 2 - 0.4, h, 0.2, wall);
  }
  if (paid >= 15) gable(put, 0, floor + 2.0, z, w, d, "#c0583f", paid >= 16 ? 4 : 2);
  if (paid >= 17) {
    door(put, 0, z + d / 2 - 0.02);
    for (const x of [-0.95, 0.95]) rubyWindow(put, x, floor + 0.75, z + d / 2 + 0.01, WINDOW);
    put(1.0, floor + 2.0, z - 0.5, 0.35, 1.1, 0.35, "#9a8f84");
    tree(put, -2.2, 1.6, 0.9, 11);
    path(lotPut, 0, (z + d / 2) * CONTENT_SCALE);
  }
}

// ── Signs ───────────────────────────────────────────────────────────────────

/** A home's garden signboard, lot coordinates (unscaled): centre of the board. */
const SIGNBOARD = { x: -1.9, z: 2.5 };

// ── PITC Payroll office ─────────────────────────────────────────────────────

/** Waiting spots in the payroll office's front yard, lot coordinates, nearest the door first. */
const QUEUE_SPOTS: [number, number][] = [0, 1].flatMap((row) =>
  [0, 1, 2, 3, 4, 5].map((col) => [-1.9 + col * 0.76, 1.15 + row * 0.95] as [number, number]),
);

/** A Ruby-style office with a teal roof and an invoice drop-box by the door. */
function buildPayrollOffice(lotPut: Put, put: Put) {
  lot(lotPut, PAVED);
  hedge(lotPut);
  apron(lotPut);
  const z = -1.1;
  const d = 2.0;
  const w = 3.6;
  const h = 2.2;
  const teal = "#2b9c95";
  const front = z + d / 2 + 0.03;
  walls(put, 0, G, z, w, h, d, "#f6eedb");
  gable(put, 0, G + h, z, w, d, teal, 3);
  door(put, 0, front);
  windows(put, 0, front, w, G + 0.1, G + h - 0.1, WINDOW, true);
  windows(put, 0, z - d / 2 - 0.03, w, G + 0.1, G + h - 0.1, WINDOW, false, true);
  put(1.25, G, front + 0.35, 0.36, 0.7, 0.3, teal);
  put(1.25, G + 0.5, front + 0.51, 0.24, 0.05, 0.02, "#2f2f35");
}

// ── Money flows and routes ──────────────────────────────────────────────────

/** Vehicles on screen at once, across every route — the phone's frame budget. */
export const MAX_VEHICLES = 40;
/** No single route hogs the street. */
const MAX_PER_ROUTE = 6;
const TRANSFER_COLOR = "#9aa1ab";

function transferKey(t: Transaction) {
  return `${t.date?.toDateString() ?? "undated"}|${Math.abs(t.amount).toFixed(2)}`;
}

/**
 * Where the money went, aggregated per (from, to) pair: income lands in an
 * account (workplace → home), spending leaves one (home → store), and a
 * transfer moves between two (home → home).
 *
 * A transfer is two rows — a Transfer Out on one account and a Transfer In on
 * another — with nothing linking them but the date and amount, so they are
 * paired on exactly that. Anything unpaired is left out rather than guessed.
 */
export function getMoneyFlows(transactions: Transaction[]): MoneyFlow[] {
  const totals = new Map<string, MoneyFlow>();
  const add = (kind: MoneyFlow["kind"], from: string, to: string, amount: number) => {
    if (amount <= 0 || from === to) return;
    const key = `${from}→${to}`;
    const entry = totals.get(key) ?? { kind, from, to, amount: 0 };
    entry.amount += amount;
    totals.set(key, entry);
  };

  const ins = new Map<string, Transaction[]>();
  const outs: Transaction[] = [];
  for (const t of transactions) {
    if (!t.asset) continue;
    const category = t.category || "Uncategorized";
    if (t.type === "Income") add("income", `income:${category}`, `home:${t.asset}`, Math.abs(t.amount));
    else if (t.type === "Expense") add("expense", `home:${t.asset}`, `expense:${category}`, Math.abs(t.amount));
    else if (t.type === "Transfer In") ins.set(transferKey(t), [...(ins.get(transferKey(t)) ?? []), t]);
    else outs.push(t);
  }
  for (const out of outs) {
    const candidates = ins.get(transferKey(out));
    const match = candidates?.findIndex((t) => t.asset !== out.asset) ?? -1;
    if (!candidates || match < 0) continue;
    const [into] = candidates.splice(match, 1);
    add("transfer", `home:${out.asset}`, `home:${into.asset}`, Math.abs(out.amount));
  }

  return Array.from(totals.values()).sort((a, b) => b.amount - a.amount);
}

/** Offset `o` to the right of travelling along unit (dx, dz): forward × up = (-dz, dx). */
function rightOf([dx, dz]: [number, number], o: number): [number, number] {
  return [-dz * o, dx * o];
}

/**
 * Out of the origin lot's front path, along its street to the cross street,
 * down the cross street to the destination's street, along it, and in.
 * Two lots on one street skip the cross street. Traffic keeps right.
 */
function routePoints(roads: RoadGraph, from: string, to: string): [number, number][] | null {
  const a = roads.lots[from];
  const b = roads.lots[to];
  if (!a || !b) return null;
  const za = roads.streets[a.street];
  const zb = roads.streets[b.street];
  const inset = 0.9;
  const centre: [number, number][] =
    a.street === b.street
      ? [[a.x, a.frontZ - inset], [a.x, za], [b.x, zb], [b.x, b.frontZ - inset]]
      : [
          [a.x, a.frontZ - inset],
          [a.x, za],
          [roads.crossX, za],
          [roads.crossX, zb],
          [b.x, zb],
          [b.x, b.frontZ - inset],
        ];
  const pts = centre.filter((p, i) => i === 0 || Math.hypot(p[0] - centre[i - 1][0], p[1] - centre[i - 1][1]) > 1e-6);
  if (pts.length < 2) return null;

  const dir = (i: number): [number, number] => {
    const len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    return [(pts[i + 1][0] - pts[i][0]) / len, (pts[i + 1][1] - pts[i][1]) / len];
  };
  return pts.map(([x, z], i) => {
    const last = pts.length - 1;
    let offset: [number, number];
    if (i === 0) offset = rightOf(dir(0), roads.lane);
    else if (i === last) offset = rightOf(dir(last - 1), roads.lane);
    else {
      const before = dir(i - 1);
      const after = dir(i);
      const straight = Math.abs(before[0] * after[0] + before[1] * after[1]) > 0.99;
      // On a right-angle corner the lane corner is both offsets added.
      const [ax, az] = rightOf(after, roads.lane);
      const [bx, bz] = straight ? [0, 0] : rightOf(before, roads.lane);
      offset = [ax + bx, az + bz];
    }
    return [x + offset[0], z + offset[1]];
  });
}

/**
 * Share MAX_VEHICLES across routes by the square root of each amount; routes
 * too small to earn a vehicle get none.
 */
function allocateVehicles(amounts: number[]): number[] {
  const weights = amounts.map((a) => Math.sqrt(Math.max(0, a)));
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (total === 0) return amounts.map(() => 0);
  const exact = weights.map((w) => Math.min(MAX_PER_ROUTE, (MAX_VEHICLES * w) / total));
  const counts = exact.map(Math.floor);
  let left = Math.round(exact.reduce((sum, e) => sum + e, 0)) - counts.reduce((sum, c) => sum + c, 0);
  const byRemainder = exact.map((e, i) => [e - Math.floor(e), i] as const).sort((x, y) => y[0] - x[0]);
  for (const [, i] of byRemainder) {
    if (left <= 0) break;
    if (counts[i] >= MAX_PER_ROUTE) continue;
    counts[i]++;
    left--;
  }
  return counts;
}

// ── Assembly ────────────────────────────────────────────────────────────────

/** Split `n` lots into rows of at most `max`, as evenly as possible. */
function rowSizes(n: number, max: number): number[] {
  if (n === 0) return [];
  const rows = Math.ceil(n / max);
  const per = Math.ceil(n / rows);
  return Array.from({ length: rows }, (_, i) => Math.min(per, n - per * i)).filter((k) => k > 0);
}

/**
 * Every lot the town will ever need, in a fixed order — the time-lapse lays
 * out this, not one month's data, so lots never move between months. Built
 * from the whole history: every account ever used, and the categories
 * condensed by all-time totals (the tail folded into a permanent "Other").
 */
export interface TownRoster {
  accounts: string[];
  income: string[];
  expenses: string[];
}

export function getTownRoster(transactions: Transaction[]): TownRoster {
  return {
    accounts: getAssetBalances(transactions).map((a) => a.asset),
    income: condenseCategories(getCategoryTotals(transactions, "Income"), MAX_INCOME).map((c) => c.category),
    expenses: condenseCategories(getCategoryTotals(transactions, "Expense"), MAX_EXPENSE).map((c) => c.category),
  };
}

/**
 * One period's totals laid onto the roster: same names, same order, zero
 * where nothing happened. Categories the roster folded go to its "Other".
 */
function fitToRoster(totals: CategorySpending[], names: string[]): CategorySpending[] {
  const own = new Set(names.filter((n) => n !== "Other"));
  const byName = new Map(totals.filter((c) => own.has(c.category)).map((c) => [c.category, c]));
  const folded = totals.filter((c) => !own.has(c.category));
  return names.map((name) => {
    if (name === "Other") {
      return {
        category: "Other",
        amount: folded.reduce((sum, c) => sum + c.amount, 0),
        subs: folded.map((c) => ({ name: c.category, amount: c.amount })),
      };
    }
    return byName.get(name) ?? { category: name, amount: 0, subs: [] };
  });
}

export interface TownInput {
  assets: AssetBalance[];
  income: CategorySpending[];
  expenses: CategorySpending[];
  /** From getMoneyFlows() over the same period as income and expenses. */
  flows?: MoneyFlow[];
  /** Town hall and land plot; left out, the town has neither. */
  civic?: { netWorth: number; goal: number | null; land: LandProgress };
  /** Time-lapse: lay out this fixed roster, showing anything empty as a vacant lot. */
  roster?: TownRoster;
  /** PITC Payroll: invoices unpaid as of the day shown. Left out, there is no payroll office. */
  payroll?: UnpaidInvoice[];
}

export function buildWorld(
  { assets, income, expenses, flows = [], civic, roster, payroll }: TownInput,
  maxPerRow = MAX_PER_ROW,
): World {
  const buildings: Building[] = [];
  const blocks: Block[] = [];
  const terrain: Block[] = [];

  // Live, an account at exactly zero is a closed one — no lot for it. In the
  // time-lapse every account keeps its lot, empty while its balance is zero.
  const balances = new Map(assets.map((a) => [a.asset, a.balance]));
  const accounts = roster
    ? roster.accounts.map((asset) => ({ asset, balance: balances.get(asset) ?? 0 }))
    : assets.filter((a) => Math.abs(a.balance) >= 1);
  const positiveTotal = accounts.reduce((sum, a) => sum + Math.max(0, a.balance), 0);

  // Income and spending share one scale, so a salary dwarfs a coffee habit honestly.
  const inc = roster ? fitToRoster(income, roster.income) : condenseCategories(income, MAX_INCOME);
  const exp = roster ? fitToRoster(expenses, roster.expenses) : condenseCategories(expenses, MAX_EXPENSE);
  const maxFlow = Math.max(0, ...inc.map((c) => c.amount), ...exp.map((c) => c.amount));
  const totalIncome = income.reduce((sum, c) => sum + c.amount, 0);
  const totalExpense = expenses.reduce((sum, c) => sum + c.amount, 0);

  type Entry = { make: (x: number, z: number) => void };
  const groups: Entry[][] = [];

  // Back street: workplaces (they're the tallest, so they never hide a house).
  groups.push(
    inc.map((c, i) => ({
      make: (x, z) => {
        const theme = themeFor(c.category, "income");
        const color = CATEGORY_PALETTES.blue[i % CATEGORY_PALETTES.blue.length];
        const index = buildings.length;
        const vacant = !!roster && c.amount === 0;
        buildings.push({
          id: `income:${c.category}`,
          kind: "income",
          name: c.category,
          amount: c.amount,
          share: totalIncome > 0 ? c.amount / totalIncome : null,
          color,
          style: vacant ? "For lease" : theme.label,
          subs: c.subs,
          x,
          z,
          height: 0,
          vacant,
        });
        const put = putter(blocks, x, z, index);
        if (vacant) return buildVacant(put, color);
        lot(put, CONCRETE);
        hedge(put);
        apron(put);
        theme.build(enlarged(put), scaled(c.amount, maxFlow, 0.8, 1.2), color);
      },
    })),
  );

  // The end of the workplaces street: the PITC Payroll office, its queue of
  // unpaid invoices waiting outside.
  if (payroll) {
    groups[0].push({
      make: (x, z) => {
        const index = buildings.length;
        buildings.push({
          id: "civic:payroll",
          kind: "payroll",
          name: "PITC Payroll",
          // USD, unlike everything else on the map — the panel and directory format it as such.
          amount: payroll.reduce((sum, inv) => sum + inv.amount, 0),
          share: null,
          color: "#2b9c95",
          style: payroll.length === 0 ? "All paid up" : `${payroll.length} unpaid`,
          subs: [],
          x,
          z,
          height: 0,
          unpaid: payroll,
        });
        const put = putter(blocks, x, z, index);
        buildPayrollOffice(put, enlarged(put));
      },
    });
  }

  // Middle street: a home per account.
  groups.push(
    accounts.map((a, i) => ({
      make: (x, z) => {
        const tier = houseTier(a.balance);
        const roof = HOUSE_ROOFS[i % HOUSE_ROOFS.length];
        const index = buildings.length;
        const vacant = !!roster && Math.abs(a.balance) < 1;
        buildings.push({
          id: `home:${a.asset}`,
          kind: "home",
          name: a.asset,
          amount: a.balance,
          share: a.balance > 0 && positiveTotal > 0 ? a.balance / positiveTotal : null,
          color: roof,
          style: vacant ? "For sale" : HOUSE_TIERS[tier].label,
          subs: [],
          x,
          z,
          height: 0,
          vacant,
        });
        const put = putter(blocks, x, z, index);
        if (vacant) return buildVacant(put, roof);
        // The lot, fence and hedge stay lot-sized; only the buildings are enlarged.
        buildHome(put, enlarged(put), tier, HOUSE_WALLS[i % HOUSE_WALLS.length], roof);
        // A signboard in the front garden: two wooden posts and a dark frame.
        // The name and balance are painted onto its white face by the scene.
        for (const px of [-2.5, -1.3]) put(px, G, SIGNBOARD.z, 0.1, 1.0, 0.1, TRUNK);
        put(SIGNBOARD.x, G + 0.5, SIGNBOARD.z, 1.62, 0.84, 0.08, SIGN_FRAME);
      },
    })),
  );

  // The end of the homes street: the town hall's plaza, then the land plot.
  if (civic) {
    groups[groups.length - 1].push(
      {
        make: (x, z) => {
          const tier = townHallTier(civic.netWorth);
          const index = buildings.length;
          buildings.push({
            id: "civic:townhall",
            kind: "townhall",
            // The town hall is drawn and named as the town's Pokémon Gym.
            name: "Gym",
            amount: civic.netWorth,
            share: civic.goal && civic.goal > 0 ? Math.max(0, civic.netWorth) / civic.goal : null,
            color: "#1e3a6e",
            style: TOWN_HALL_TIERS[tier].label,
            subs: [],
            x,
            z,
            height: 0,
            goal: civic.goal,
          });
          const put = putter(blocks, x, z, index);
          buildTownHall(put, enlarged(put), tier, civic.goal && civic.goal > 0 ? civic.netWorth / civic.goal : null);
        },
      },
      {
        make: (x, z) => {
          const index = buildings.length;
          buildings.push({
            id: "civic:land",
            kind: "land",
            name: "Land plot",
            amount: civic.land.paidAmount,
            share: civic.land.payable > 0 ? civic.land.paidAmount / civic.land.payable : null,
            color: "#8a6440",
            style: landStage(civic.land.paidCount),
            subs: [],
            x,
            z,
            height: 0,
            land: civic.land,
          });
          const put = putter(blocks, x, z, index);
          buildLand(put, enlarged(put), civic.land.paidCount);
        },
      },
    );
  }

  // Front streets: a store per spending category.
  groups.push(
    exp.map((c, i) => ({
      make: (x, z) => {
        const theme = themeFor(c.category, "expense");
        const color = CATEGORY_PALETTES.red[i % CATEGORY_PALETTES.red.length];
        const index = buildings.length;
        const vacant = !!roster && c.amount === 0;
        buildings.push({
          id: `expense:${c.category}`,
          kind: "expense",
          name: c.category,
          amount: c.amount,
          share: totalExpense > 0 ? c.amount / totalExpense : null,
          color,
          style: vacant ? "For lease" : theme.label,
          subs: c.subs,
          x,
          z,
          height: 0,
          vacant,
        });
        const put = putter(blocks, x, z, index);
        if (vacant) return buildVacant(put, color);
        lot(put, PAVED);
        apron(put);
        theme.build(enlarged(put), scaled(c.amount, maxFlow, 0.8, 1.2), color);
      },
    })),
  );

  // Lay the rows out back to front, each centred on x = 0.
  const rows = groups.flatMap((g) => {
    let start = 0;
    return rowSizes(g.length, maxPerRow).map((size) => {
      const row = g.slice(start, start + size);
      start += size;
      return row;
    });
  });
  const pitchX = LOT_W + LOT_GAP;
  const widest = Math.max(Math.min(3, maxPerRow), ...rows.map((r) => r.length));
  const halfW = (widest * pitchX) / 2 + 2.9;
  const depth = Math.max(1, rows.length) * ROW_PITCH;
  const z0 = -depth / 2 + VERGE + LOT_D / 2 + 0.8;

  const roadZs: number[] = [];
  const lotStreet = new Map<number, number>();
  rows.forEach((row, r) => {
    const z = z0 + r * ROW_PITCH;
    row.forEach((entry, i) => {
      lotStreet.set(buildings.length, r);
      entry.make((i - (row.length - 1) / 2) * pitchX, z);
    });
    roadZs.push(z + LOT_D / 2 + SIDEWALK + ROAD / 2);
  });

  // Label height: the top of each building's tallest part.
  for (const b of blocks) {
    if (b.building === undefined) continue;
    const top = b.y + b.sy / 2;
    if (top > buildings[b.building].height) buildings[b.building].height = top;
  }

  // ── Ground: a grass slab with a soil edge, like a diorama base ──
  const minZ = z0 - LOT_D / 2 - 1.2;
  const maxZ = (roadZs.length > 0 ? roadZs[roadZs.length - 1] : z0 + LOT_D / 2) + ROAD / 2 + SIDEWALK + 1.2;
  const midZ = (minZ + maxZ) / 2;
  const halfD = (maxZ - minZ) / 2;
  const scenery = putter(terrain, 0, 0);
  scenery(0, -0.5, midZ, halfW * 2, 0.5, halfD * 2, GRASS);
  scenery(0, -1.6, midZ, halfW * 2 - 0.2, 1.1, halfD * 2 - 0.2, DIRT);
  scenery(0, -2.2, midZ, halfW * 2 - 0.8, 0.6, halfD * 2 - 0.8, ROCK);

  // Streets are Hoenn's sandy paths: a darker, crisp border where the sand
  // meets the grass, and the fine speckle GBA sand tiles carry.
  const crossX = -halfW + 1.6;
  const top = minZ + 0.6;
  const border = (x0: number, x1: number, zA: number, zB: number) =>
    scenery((x0 + x1) / 2, 0, (zA + zB) / 2, x1 - x0, 0.04, zB - zA, PATH_EDGE);
  for (const rz of roadZs) {
    scenery(0, 0, rz, halfW * 2, 0.03, ROAD, PATH);
    // Both edges, broken where the cross path meets the street.
    for (const [zA, zB] of [[rz - ROAD / 2 - EDGE, rz - ROAD / 2], [rz + ROAD / 2, rz + ROAD / 2 + EDGE]]) {
      border(-halfW, crossX - ROAD / 2, zA, zB);
      border(crossX + ROAD / 2, halfW, zA, zB);
    }
    // Jittered up to 0.6 along x, so the last one still lands on the ground.
    for (let x = -halfW + 0.5; x < halfW - 0.8; x += 0.9) {
      scenery(x + hash(x, rz) * 0.6, 0.03, rz + (hash(rz, x) - 0.5) * (ROAD - 0.4), 0.12, 0.008, 0.08, SPECKLE);
    }
  }
  // A cross path down the left side joins them up, edged between the streets and across its top end.
  if (roadZs.length > 0) {
    const bottom = roadZs[roadZs.length - 1] + ROAD / 2;
    scenery(crossX, 0.005, (top + bottom) / 2, ROAD, 0.03, bottom - top, PATH);
    const left = crossX - ROAD / 2;
    const right = crossX + ROAD / 2;
    border(left - EDGE, right + EDGE, top - EDGE, top);
    let from = top - EDGE;
    for (const rz of roadZs) {
      border(left - EDGE, left, from, rz - ROAD / 2);
      border(right, right + EDGE, from, rz - ROAD / 2);
      from = rz + ROAD / 2;
    }
  }

  // The grass verge in front of each row of lots: a little tree, then a
  // signpost, in each gap between lots, and wildflowers either side of every
  // front path. Behind each street, a line of wildflowers along its edge.
  rows.forEach((row, r) => {
    const front = z0 + r * ROW_PITCH + LOT_D / 2;
    for (let i = 0; i <= row.length; i++) {
      const put = onGrass(terrain, (i - row.length / 2) * pitchX, front + (SIDEWALK - EDGE) / 2);
      if (i % 2 === 0) tree(put, 0, 0, 0.5, i + r);
      else signpost(put, 0, 0);
    }
    row.forEach((_, i) => {
      const x = (i - (row.length - 1) / 2) * pitchX;
      for (const side of [-1, 1]) flowers(onGrass(terrain, x + side * 2.4, front + 0.25), 0, 0, i * 2 + side + r * 7);
    });
    const verge = roadZs[r] + ROAD / 2 + EDGE + 0.1;
    if (r === rows.length - 1) return;
    for (let x = crossX + ROAD / 2 + EDGE + 0.4; x < halfW - 0.4; x += 0.75) {
      if (hash(x, verge, 9) < 0.35) continue;
      flower(onGrass(terrain, x + (hash(verge, x) - 0.5) * 0.3, verge), 0, 0, FLOWERS[Math.floor(hash(x, r, 10) * FLOWERS.length)]);
    }
  });

  // White picket fences along the town's open sides: the front, past the
  // last street, and the left, beside the cross path — each broken where a
  // street runs out of town.
  const fence = onGrass(terrain, 0, 0);
  const frontFence = roadZs.length > 0 ? roadZs[roadZs.length - 1] + ROAD / 2 + EDGE + 0.3 : maxZ - 1.2;
  pickets(fence, -halfW + 0.3, frontFence, halfW - 0.3, frontFence);
  // Behind the cross path's top end, where the wall of trees stops short of it.
  pickets(fence, -halfW + 0.3, minZ + 0.3, -halfW + 2.9, minZ + 0.3);
  let fenceFrom = minZ + 0.3;
  for (const rz of roadZs) {
    pickets(fence, -halfW + 0.3, fenceFrom, -halfW + 0.3, rz - ROAD / 2 - EDGE - 0.2);
    fenceFrom = rz + ROAD / 2 + EDGE + 0.2;
  }
  if (frontFence > fenceFrom) pickets(fence, -halfW + 0.3, fenceFrom, -halfW + 0.3, frontFence);

  // A wall of round trees along the back and right-hand edges — Emerald
  // rings its towns with them — with tall grass and flowers in the gaps.
  for (let x = -halfW + 3.4; x < halfW - 0.6; x += 1.15) {
    tree(onGrass(terrain, x, minZ + 0.6), 0, 0, 0.95 + hash(x, 0, 2) * 0.25, x);
  }
  const onStreet = (z: number) => roadZs.some((rz) => Math.abs(z - rz) < ROAD / 2 + SIDEWALK + 0.3);
  for (let z = minZ + 1.8; z < maxZ - 0.6; z += 1.15) {
    // The streets run out to the edge; leave their ends open.
    if (onStreet(z)) continue;
    tree(onGrass(terrain, halfW - 0.6, z), 0, 0, 0.9 + hash(z, 0, 4) * 0.25, z);
    const tufts = onGrass(terrain, halfW - 1.9, z);
    if (hash(z, halfW, 5) < 0.55) tallGrass(tufts, 0, 0, z);
    else if (hash(z, halfW, 6) < 0.5) flowers(tufts, 0, 0, z);
  }
  // Along the front edge, past the fence.
  for (let x = -halfW + 1.2; x < halfW - 2.4; x += 1.3) {
    const put = onGrass(terrain, x, maxZ - 0.7);
    if (hash(x, maxZ, 7) < 0.45) tallGrass(put, 0, 0, x);
    else if (hash(x, maxZ, 8) < 0.6) flowers(put, 0, 0, x);
    else grassTuft(put, 0, 0);
  }

  // Clouds drifting high over the back corners.
  const radius = Math.max(halfW, halfD);
  const clouds: Block[] = [];
  [
    [-0.8, 9, -1.1],
    [0.7, 11, -1.0],
    [1.15, 8, 0.2],
  ].forEach(([fx, y, fz], i) => {
    const x = fx * halfW;
    const z = midZ + fz * halfD;
    const w = 3 + hash(i, 3) * 2;
    clouds.push(
      { x, y, z, sx: w, sy: 0.7, sz: w * 0.6, color: CLOUD },
      { x: x + w * 0.2, y: y + 0.5, z, sx: w * 0.55, sy: 0.55, sz: w * 0.4, color: CLOUD },
    );
  });

  // Centre everything on z = 0 for the camera.
  for (const list of [blocks, terrain, clouds]) for (const b of list) b.z -= midZ;
  for (const b of buildings) b.z -= midZ;

  // ── Roads and traffic ──
  const roads: RoadGraph = {
    streets: roadZs.map((z) => z - midZ),
    crossX,
    lane: ROAD / 4,
    lots: Object.fromEntries(
      buildings.map((b, i) => [b.id, { x: b.x, frontZ: b.z + LOT_D / 2, street: lotStreet.get(i) ?? 0 }]),
    ),
  };

  // A category folded into "Other" sends its money to the Other lot.
  const ids = new Set(buildings.map((b) => b.id));
  const resolve = (id: string) => {
    if (ids.has(id)) return id;
    const kind = id.slice(0, id.indexOf(":"));
    return (kind === "income" || kind === "expense") && ids.has(`${kind}:Other`) ? `${kind}:Other` : id;
  };
  const merged = new Map<string, MoneyFlow>();
  for (const f of flows) {
    const from = resolve(f.from);
    const to = resolve(f.to);
    const key = `${from}→${to}`;
    const entry = merged.get(key) ?? { ...f, from, to, amount: 0 };
    entry.amount += f.amount;
    merged.set(key, entry);
  }
  const resolved = Array.from(merged.values()).sort((a, b) => b.amount - a.amount);

  const byId = new Map(buildings.map((b) => [b.id, b]));
  const drivable = resolved.flatMap((f) => {
    const points = routePoints(roads, f.from, f.to);
    return points ? [{ f, points }] : [];
  });
  const counts = allocateVehicles(drivable.map((r) => r.f.amount));
  const routes: Route[] = drivable.map(({ f, points }, i) => {
    const lengths = [0];
    for (let k = 1; k < points.length; k++) {
      lengths.push(lengths[k - 1] + Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]));
    }
    // Vans wear the workplace's blue, cars the store's red, transfers grey.
    const color =
      f.kind === "income"
        ? (byId.get(f.from)?.color ?? TRANSFER_COLOR)
        : f.kind === "expense"
          ? (byId.get(f.to)?.color ?? TRANSFER_COLOR)
          : TRANSFER_COLOR;
    return { kind: f.kind, from: f.from, to: f.to, amount: f.amount, color, points, lengths, vehicles: counts[i] };
  });

  // Where the signs go. Homes: the face of the garden signboard. Workplaces,
  // stores and the payroll office: a band across the top of the front wall,
  // like hotel letters. The front wall is the building's biggest box (the
  // walls() body) — the lot plate, hedges and roof slabs are all too thin
  // to win — so each sign sits on the real facade whatever the theme.
  const mainBox = new Map<number, Block>();
  for (const block of blocks) {
    if (block.building === undefined || block.sy < 0.9 || block.sx < 1) continue;
    const best = mainBox.get(block.building);
    if (!best || block.sx * block.sy * block.sz > best.sx * best.sy * best.sz) mainBox.set(block.building, block);
  }
  buildings.forEach((b, i) => {
    if (b.vacant) return;
    if (b.kind === "home") {
      // Just in front of the board's frame (G + 0.5 to G + 1.34, 0.08 thick).
      b.poster = { x: b.x + SIGNBOARD.x, y: G + 0.92, z: b.z + SIGNBOARD.z + 0.05, w: 1.46, h: 0.7 };
      return;
    }
    const main = mainBox.get(i);
    if (!main || !(b.kind === "income" || b.kind === "expense" || b.kind === "payroll")) return;
    const top = main.y + main.sy / 2;
    // Big, like hotel letters, across the top of the facade just under the
    // eave. They stand 0.16 proud of the wall: the shopfront sign band sticks
    // out ~0.11 and window frames ~0.05, and anything nearer the wall is
    // buried behind them.
    const h = 0.62;
    b.led = { x: main.x, y: top - h / 2 - 0.06, z: main.z + main.sz / 2 + 0.16, w: main.sx * 0.94, h };
  });

  // The payroll queue: one townsperson per unpaid invoice, oldest nearest the
  // door, facing it (-z). Two rows of six fill the yard; the panel lists the rest.
  const office = buildings.find((b) => b.kind === "payroll");
  const waiters: Waiter[] = (office?.unpaid ?? []).slice(0, QUEUE_SPOTS.length).map((inv, i) => ({
    x: office!.x + QUEUE_SPOTS[i][0],
    z: office!.z + QUEUE_SPOTS[i][1],
    heading: Math.PI / 2,
    pastDue: inv.pastDue,
  }));

  return { buildings, blocks, terrain, clouds, halfW, halfD, radius, roads, flows: resolved, routes, waiters };
}
