/**
 * Money Town — turns balances and category totals into a little 3D
 * neighbourhood, one lot per thing.
 *
 * Plain data, no three.js and no "use client": each lot is described by a
 * `LotModel` that the scene's building kit (src/components/world/kit/)
 * turns into geometry, and the page's HTML panel reads the same `Building`
 * list, so the 3D view and the text can't disagree.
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
  /** Everything but homes: the name board, in world coordinates (see `lotSign`). */
  sign?: TextSign;
  /** What the building kit draws on this lot. */
  model: LotModel;
}

/** What the building kit draws on a lot. Plain data: the kit turns it into one merged mesh. */
export type LotModel =
  /** A home; tier 0 is the tent (an account in debt). */
  | { kind: "house"; tier: number; wall: string; roof: string; seed: number }
  /** The Gym (town hall): `progress` is net worth over this month's goal, null with no goal. */
  | { kind: "gym"; tier: number; progress: number | null }
  /** A store or workplace: `s` is its 0.8–1.2 size, `color` the category's; `work` puts it on a workplace's paving. */
  | { kind: "shop"; theme: ThemeKey; s: number; color: string; work: boolean }
  | { kind: "payroll" }
  /** The land plot after `paid` of its 17 payments. */
  | { kind: "land"; paid: number }
  /** Time-lapse only: nothing here this month. */
  | { kind: "vacant"; color: string; label: "For sale" | "For lease" };

/** A name board: where it is (its face), what it says, and its colours. */
export interface TextSign extends SignPlacement {
  text: string;
  face: string;
  ink: string;
  /** The frame round the board, drawn by the kit. */
  border: string;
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

/** A wild Pokémon on an empty plot. With `range` it paces that far either side of x; with 0 it stands. */
export interface WildPokemon {
  x: number;
  z: number;
  species: number;
  range: number;
  /** Where in its pacing it starts, so they don't all turn at once. */
  phase: number;
}

/** One box. Position is the box's centre. (Finders Keepers' scene is still built from these.) */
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

/** Scenery off the lots, drawn by the kit (`fence` runs from (x, z) to (x1, z1)). */
export type Prop =
  | { kind: "tree" | "bush"; x: number; z: number; s: number }
  | { kind: "flowers"; x: number; z: number; n: number; spread: number }
  | { kind: "tallGrass" | "signpost"; x: number; z: number }
  | { kind: "fence"; x: number; z: number; x1: number; z1: number };

export interface Cloud {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface World {
  buildings: Building[];
  /** The ground slab and the streets: flat slabs. */
  terrain: Block[];
  /** Trees, flowers, fences and signposts round the lots. */
  props: Prop[];
  clouds: Cloud[];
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
  /** Wild Pokémon on the empty plots. */
  wild: WildPokemon[];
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

/**
 * The Gym's main hall for each tier, in lot coordinates (y from the lot
 * surface): shared by the building kit, which draws it, and by `buildWorld`,
 * which puts the "GYM" letters on its sign board.
 */
export function gymLayout(tier: number) {
  if (tier === 0) return { w: 3.0, d: 2.4, h: 2.0, z: -0.7, sign: { y: 1.55, w: 0.9, h: 0.3 } };
  const w = [0, 3.8, 4.3, 4.7, 5.0, 5.0][tier];
  const h = [0, 2.2, 2.45, 2.7, 2.9, 3.1][tier];
  // Low enough that the roof's overhang leaves it in view of the town's camera.
  return { w, d: 3.2, h, z: -0.9, sign: { y: h - 0.55, w: 1.2, h: 0.42 } };
}

// ── Layout constants ────────────────────────────────────────────────────────

export const LOT_W = 6.5;
export const LOT_D = 6;
const LOT_GAP = 0.6;
/** The verge between a row of lots and its street. */
export const SIDEWALK = 0.6;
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

// The Emerald box style: Money Town's look until the rounded remake, and still
// Finders Keepers' (src/lib/finders-keepers.ts draws with these colours and
// the box helpers below). Money Town itself is now drawn by the kit.
//
// Hoenn as Pokémon Emerald draws it: saturated GBA grass, warm sandy paths
// with a crisp darker border, and deep, round overworld trees.
export const GRASS = "#3da853";
/** Yards: a shade lighter than the open grass, so a lot still reads as a lot. */
export const LAWN = "#4ab45e";
const ROCK = "#857f75";
/** Every walkway: Emerald's sand, edged in a darker tan where it meets the grass. */
export const PATH = "#d4c49b";
export const PATH_EDGE = "#b8a370";
/** The fine dark speckle GBA sand tiles carry. */
export const SPECKLE = "#c0ad80";
export const FENCE = "#ffffff";
export const DOOR = "#4a3222";
export const DOOR_WOOD = "#a0623a";
/** Ruby's window glass: a clear mid blue, always set in a white frame (`rubyWindow`). */
export const WINDOW = "#4f86c6";
export const GLASS = "#bfe0f2";
export const TRUNK = "#7a4a26";
/** Deep tree greens; each tree's crown is shaded from one of these. */
export const LEAVES = ["#2a7d3c", "#2f8a42", "#267536"];
export const TALL_GRASS = ["#2a8239", "#34964a"];
/** Pixel wildflowers in Hoenn's red, yellow and blue. */
export const FLOWERS = ["#e8443a", "#f7cf38", "#4a7fe0"];
export const GOLD = "#f2c14e";
export const WHITE = "#ffffff";
/** The dark frame round a post-mounted sign. */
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

// The remade town's ground and streets, from the approved mockup.
const GROUND = "#4b8139";
const SOIL = "#a8784a";
const STREET = "#ecd6a4";
const STREET_EDGE = "#d4b97f";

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

// ── Stores and workplaces ───────────────────────────────────────────────────

/** What each themed lot is called in the panel. The kit draws each one (kit/shops.ts). */
export const THEMES = {
  restaurant: "Café",
  // Getting around a Pokémon town means a bike, not a car.
  gas: "Bike Shop",
  // Leaving town is a boat ride, so the travel office sits by its own pier.
  travel: "Ferry terminal",
  apartment: "Condominiums",
  mall: "Department Store",
  // Healthcare is the Pokémon Center: always the red roof, whatever the palette.
  clinic: "Pokémon Center",
  cinema: "Game Corner",
  school: "Trainers' School",
  gifts: "Gift shop",
  bank: "Bank",
  // Rustboro's Devon Corporation.
  office: "Devon Corp. tower",
  warehouse: "Warehouse",
  foodtruck: "Food truck",
  factory: "Workshop",
  // Anything without its own look is a Poké Mart: always the blue roof.
  store: "Poké Mart",
} as const;

export type ThemeKey = keyof typeof THEMES;

/** Pick a theme from the category name. Order matters: "Savings & Investments" must hit bank. */
const THEME_RULES: [RegExp, ThemeKey][] = [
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

function themeFor(category: string, kind: "income" | "expense"): ThemeKey {
  const name = category.toLowerCase();
  const hit = THEME_RULES.find(([re]) => re.test(name));
  return hit ? hit[1] : kind === "income" ? "factory" : "store";
}

type SignLook = Pick<TextSign, "face" | "ink" | "border">;

/** A themed lot's main block of walls (lot coordinates) and the board its name goes on. */
export interface ShopLayout {
  w: number;
  h: number;
  d: number;
  /** Centre of the walls along z; the front wall is at z + d / 2. */
  z: number;
  sign: Omit<TextSign, "text">;
}

/**
 * Where each theme's walls and name board are. Shared by the kit, which
 * draws the building round it, and by `lotSign`, which puts the name on the
 * board. `s` is the 0.8–1.2 size factor from the amount: a small shop is
 * narrower, a big one wider and taller. Under a gabled roof the board sits
 * about half a unit below the wall top: any higher and the overhang hides it
 * from the town's camera.
 */
export function shopLayout(theme: ThemeKey, s: number, color: string): ShopLayout {
  const m = Math.max(1, s);
  const plain: SignLook = { face: WHITE, ink: shade(color, -0.45), border: color };
  const layout = (w: number, h: number, d: number, z: number, signY: number, signW: number, signH: number, look: SignLook): ShopLayout => ({
    w,
    h,
    d,
    z,
    sign: { x: 0, y: signY, z: z + d / 2 + 0.12, w: signW, h: signH, ...look },
  });
  switch (theme) {
    case "restaurant": {
      const w = 3.4 * s;
      const h = 2.3 * m;
      return layout(w, h, 2.5, -0.8, h - 0.5, Math.min(2.2, w * 0.62), 0.4, { face: "#4a2c1a", ink: "#f8e6c0", border: "#2e1a0e" });
    }
    case "gas": {
      const w = 3.0 * s;
      const h = 2.2 * m;
      return layout(w, h, 2.2, -0.8, h - 0.5, Math.min(2.2, w * 0.7), 0.4, plain);
    }
    case "travel": {
      const w = 3.0 * s;
      const h = 2.2 * m;
      return layout(w, h, 2.0, -1.4, h - 0.5, Math.min(2.2, w * 0.7), 0.4, { face: WHITE, ink: "#2a5a8a", border: "#2a5a8a" });
    }
    case "apartment": {
      // A flat roof, so the board can go right at the top, above the windows.
      const w = 3.2 * s;
      const h = 3.6 * m;
      return layout(w, h, 2.4, -0.9, h - 0.3, Math.min(2.0, w * 0.6), 0.36, { face: "#2f3a55", ink: WHITE, border: "#1d2436" });
    }
    case "mall": {
      const w = 4.4 * s;
      const h = 2.5 * m;
      return layout(w, h, 2.8, -0.9, h - 0.34, Math.min(3.0, w * 0.66), 0.44, plain);
    }
    case "clinic": {
      const w = 4.4 * s;
      const h = 2.6 * m;
      return layout(w, h, 3.0, -0.7, h - 0.48, Math.min(2.6, w * 0.6), 0.32, { face: WHITE, ink: CENTER_RED, border: CENTER_RED });
    }
    case "cinema": {
      const w = 3.4 * s;
      return layout(w, 2.8 * m, 2.6, -0.8, 2.2, Math.min(2.4, w * 0.7), 0.5, { face: "#2a1f3d", ink: GOLD, border: GOLD });
    }
    case "school": {
      const w = 4.4 * s;
      const h = 2.3 * m;
      return layout(w, h, 2.4, -0.8, h - 0.5, Math.min(2.4, w * 0.55), 0.38, { face: "#2f5a3a", ink: WHITE, border: "#7a4e2c" });
    }
    case "gifts": {
      const w = 3.0 * s;
      const h = 2.2 * m;
      return layout(w, h, 2.2, -0.8, h - 0.5, Math.min(2.0, w * 0.66), 0.38, { ...plain, face: "#fff6fa" });
    }
    case "bank": {
      // The board sits on the frieze over the columns, not on the wall behind them.
      const w = 3.6 * s;
      const h = 2.5 * m;
      const bank = layout(w, h, 2.4, -1.1, 0.3 + h + 0.21, Math.min(2.4, w * 0.6), 0.3, { face: "#f2efe7", ink: "#5a4a2a", border: GOLD });
      bank.sign.z = -1.1 + 1.2 + 0.95;
      return bank;
    }
    case "office": {
      const h = 6.2 * s;
      return layout(2.8, h, 2.4, -0.8, h - 0.42, 1.9, 0.42, { face: "#2f4a7a", ink: WHITE, border: "#1d2f52" });
    }
    case "warehouse": {
      const w = 3.8 * s;
      const h = 2.4 * m;
      return layout(w, h, 2.6, -0.8, h - 0.42, Math.min(2.2, w * 0.55), 0.38, { ...plain, ink: "#3a3f4a" });
    }
    case "foodtruck": {
      // The name rides on the truck's roof: on the kitchen shed behind, the truck would hide it.
      const truck = layout(3.0, 1.7, 1.8, -1.7, 1.62, 1.7, 0.34, plain);
      truck.sign.x = -0.25;
      truck.sign.z = 1.2;
      return truck;
    }
    case "factory": {
      const w = 3.2 * s;
      const h = 2.4 * m;
      return layout(w, h, 2.4, -0.8, h - 0.48, Math.min(2.2, w * 0.62), 0.38, { face: "#f4ead8", ink: "#5a3a26", border: "#5a3a26" });
    }
    case "store": {
      const w = 3.8 * s;
      const h = 2.4 * m;
      return layout(w, h, 2.8, -0.6, h - 0.5, Math.min(2.2, w * 0.55), 0.4, { face: MART_BLUE, ink: WHITE, border: "#1f3f8a" });
    }
  }
}

// ── PITC Payroll office ─────────────────────────────────────────────────────

/** The payroll office's walls, set back so the queue has the front yard. */
export const PAYROLL = { w: 3.6, h: 2.5, d: 2.0, z: -1.4 };

/** Waiting spots in the payroll office's front yard, lot coordinates, nearest the door first. */
const QUEUE_SPOTS: [number, number][] = [0, 1].flatMap((row) =>
  [0, 1, 2, 3, 4, 5].map((col) => [-1.9 + col * 0.76, 1.15 + row * 0.95] as [number, number]),
);

// ── Signs ───────────────────────────────────────────────────────────────────

/** A home's garden signboard, lot coordinates: centre of the board. */
export const SIGNBOARD = { x: -1.9, z: 2.5 };

/** Where a lot's post-mounted sign stands (vacant lots and the land plot): the board's centre. */
export const POST_SIGN = { x: 1.7, y: 0.78, z: 2.0, w: 1.15, h: 0.42 };

/**
 * The name board on a lot, in lot coordinates (y from the lot surface, z the
 * face). The kit draws its frame from this; the scene paints the face and
 * the words onto it, so the two can't disagree. Homes have none: their
 * garden signboard (`poster`) carries the name and balance instead.
 */
export function lotSign(model: LotModel, name: string): TextSign | null {
  switch (model.kind) {
    case "house":
      return null;
    case "gym": {
      const gym = gymLayout(model.tier);
      const look = model.tier === 0 ? { face: "#e6e2da", ink: "#5b5f6b", border: "#5b5f6b" } : { face: WHITE, ink: "#3a3f55", border: "#3a3f55" };
      return { x: 0, y: gym.sign.y, z: gym.z + gym.d / 2 + 0.12, w: gym.sign.w, h: gym.sign.h, text: "GYM", ...look };
    }
    case "shop":
      return { ...shopLayout(model.theme, model.s, model.color).sign, text: name.toUpperCase() };
    case "payroll":
      return {
        x: 0,
        y: PAYROLL.h - 0.56,
        z: PAYROLL.z + PAYROLL.d / 2 + 0.12,
        w: 2.4,
        h: 0.4,
        text: "PITC PAYROLL",
        face: WHITE,
        ink: "#1f6b66",
        border: "#2b9c95",
      };
    case "land":
      // Once the house is built it's simply yours: no sign.
      if (model.paid >= 17) return null;
      return { ...POST_SIGN, text: model.paid <= 0 ? "FOR SALE" : "SOLD", face: WHITE, ink: model.paid <= 0 ? "#c23b3b" : "#2e7d4a", border: SIGN_FRAME };
    case "vacant":
      return { ...POST_SIGN, text: model.label.toUpperCase(), face: WHITE, ink: shade(model.color, -0.45), border: SIGN_FRAME };
  }
}

// ── Money flows and routes ──────────────────────────────────────────────────

/** Wild Pokémon roaming at once, Snorlax aside: a few, not a crowd. */
const MAX_WILD = 8;
/** Kinds that roam, the first entries of `SPECIES` in town-scene.tsx. */
const WILD_SPECIES = 4;
/** Snorlax, the entry after them: only ever one, asleep on the largest plot. */
const SNORLAX = 4;

/**
 * Scatters a few Pokémon over the empty plots. Deterministic, so they don't
 * jump about when the town rebuilds. Every third one stands; the rest pace.
 */
function placeWild(plots: { x: number; z: number; w: number }[]): WildPokemon[] {
  if (plots.length === 0) return [];
  // Snorlax takes one end of the largest plot; the others get what's left of it.
  // On a tie, the last wins: the street nearest the camera, on the right.
  const largest = plots.reduce((a, b) => (b.w >= a.w - 0.01 ? b : a));
  const wild: WildPokemon[] = [{ x: largest.x - largest.w / 2 + 1.3, z: largest.z, species: SNORLAX, range: 0, phase: 0 }];
  const open = plots.map((p) => (p === largest ? { ...p, x: p.x + 1.2, w: p.w - 2.4 } : p)).filter((p) => p.w >= 2);
  for (let n = 0; n < MAX_WILD && open.length > 0; n++) {
    const plot = open[n % open.length];
    const dx = (hash(n, plot.x, 11) - 0.5) * (plot.w - 1.6);
    const room = plot.w / 2 - 0.8 - Math.abs(dx);
    wild.push({
      x: plot.x + dx,
      z: plot.z + (hash(n, plot.z, 12) - 0.5) * 3.6,
      species: n % WILD_SPECIES,
      range: n % 3 === 0 ? 0 : Math.min(1.3, Math.max(0, room)),
      phase: hash(n, 3, 13) * Math.PI * 2,
    });
  }
  return wild;
}

/** Vehicles on screen at once, across every route — the phone's frame budget. */
export const MAX_VEHICLES = 16;
/** No single route hogs the street. */
const MAX_PER_ROUTE = 2;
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
  const terrain: Block[] = [];
  const props: Prop[] = [];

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
  // In twentieths, so the kit reuses a lot it has built before rather than one per peso.
  const sizeOf = (amount: number) => Math.round(scaled(amount, maxFlow, 0.8, 1.2) * 20) / 20;

  type Entry = { make: (x: number, z: number) => void };
  const groups: Entry[][] = [];

  // Back street: workplaces (they're the tallest, so they never hide a house).
  groups.push(
    inc.map((c, i) => ({
      make: (x, z) => {
        const theme = themeFor(c.category, "income");
        const color = CATEGORY_PALETTES.blue[i % CATEGORY_PALETTES.blue.length];
        const vacant = !!roster && c.amount === 0;
        buildings.push({
          id: `income:${c.category}`,
          kind: "income",
          name: c.category,
          amount: c.amount,
          share: totalIncome > 0 ? c.amount / totalIncome : null,
          color,
          style: vacant ? "For lease" : THEMES[theme],
          subs: c.subs,
          x,
          z,
          vacant,
          model: vacant
            ? { kind: "vacant", color, label: "For lease" }
            : { kind: "shop", theme, s: sizeOf(c.amount), color, work: true },
        });
      },
    })),
  );

  // The end of the workplaces street: the PITC Payroll office, its queue of
  // unpaid invoices waiting outside.
  if (payroll) {
    groups[0].push({
      make: (x, z) => {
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
          unpaid: payroll,
          model: { kind: "payroll" },
        });
      },
    });
  }

  // Middle street: a home per account.
  groups.push(
    accounts.map((a, i) => ({
      make: (x, z) => {
        const tier = houseTier(a.balance);
        const roof = HOUSE_ROOFS[i % HOUSE_ROOFS.length];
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
          vacant,
          model: vacant
            ? { kind: "vacant", color: roof, label: "For sale" }
            : { kind: "house", tier, wall: HOUSE_WALLS[i % HOUSE_WALLS.length], roof, seed: i },
        });
      },
    })),
  );

  // The end of the homes street: the Gym (the town hall), then the land plot.
  if (civic) {
    groups[groups.length - 1].push(
      {
        make: (x, z) => {
          const tier = townHallTier(civic.netWorth);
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
            goal: civic.goal,
            model: { kind: "gym", tier, progress: civic.goal && civic.goal > 0 ? civic.netWorth / civic.goal : null },
          });
        },
      },
      {
        make: (x, z) => {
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
            land: civic.land,
            model: { kind: "land", paid: Math.max(0, Math.min(17, civic.land.paidCount)) },
          });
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
        const vacant = !!roster && c.amount === 0;
        buildings.push({
          id: `expense:${c.category}`,
          kind: "expense",
          name: c.category,
          amount: c.amount,
          share: totalExpense > 0 ? c.amount / totalExpense : null,
          color,
          style: vacant ? "For lease" : THEMES[theme],
          subs: c.subs,
          x,
          z,
          vacant,
          model: vacant
            ? { kind: "vacant", color, label: "For lease" }
            : { kind: "shop", theme, s: sizeOf(c.amount), color, work: false },
        });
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

  // ── Ground: a grass slab with a soil edge, like a diorama base ──
  const minZ = z0 - LOT_D / 2 - 1.2;
  const maxZ = (roadZs.length > 0 ? roadZs[roadZs.length - 1] : z0 + LOT_D / 2) + ROAD / 2 + SIDEWALK + 1.2;
  const midZ = (minZ + maxZ) / 2;
  const halfD = (maxZ - minZ) / 2;
  const slab = (x: number, y0: number, z: number, sx: number, sy: number, sz: number, color: string) =>
    terrain.push({ x, y: y0 + sy / 2, z, sx, sy, sz, color });
  slab(0, -0.5, midZ, halfW * 2, 0.5, halfD * 2, GROUND);
  slab(0, -1.6, midZ, halfW * 2 - 0.2, 1.1, halfD * 2 - 0.2, SOIL);
  slab(0, -2.2, midZ, halfW * 2 - 0.8, 0.6, halfD * 2 - 0.8, ROCK);

  // Streets: sandy paths with a slightly darker edge where the sand meets the grass.
  const crossX = -halfW + 1.6;
  const top = minZ + 0.6;
  const border = (x0: number, x1: number, zA: number, zB: number) =>
    slab((x0 + x1) / 2, 0, (zA + zB) / 2, x1 - x0, 0.035, zB - zA, STREET_EDGE);
  for (const rz of roadZs) {
    slab(0, 0, rz, halfW * 2, 0.04, ROAD, STREET);
    // Both edges, broken where the cross path meets the street.
    for (const [zA, zB] of [[rz - ROAD / 2 - EDGE, rz - ROAD / 2], [rz + ROAD / 2, rz + ROAD / 2 + EDGE]]) {
      border(-halfW, crossX - ROAD / 2, zA, zB);
      border(crossX + ROAD / 2, halfW, zA, zB);
    }
  }
  // A cross path down the left side joins them up, edged between the streets and across its top end.
  if (roadZs.length > 0) {
    const bottom = roadZs[roadZs.length - 1] + ROAD / 2;
    slab(crossX, 0.005, (top + bottom) / 2, ROAD, 0.04, bottom - top, STREET);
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
      const x = (i - row.length / 2) * pitchX;
      const z = front + (SIDEWALK - EDGE) / 2;
      props.push(i % 2 === 0 ? { kind: "tree", x, z, s: 0.42 } : { kind: "signpost", x, z });
    }
    row.forEach((_, i) => {
      const x = (i - (row.length - 1) / 2) * pitchX;
      for (const side of [-1, 1]) props.push({ kind: "flowers", x: x + side * 2.45, z: front + 0.3, n: 3, spread: 0.6 });
    });
    const verge = roadZs[r] + ROAD / 2 + EDGE + 0.1;
    if (r === rows.length - 1) return;
    for (let x = crossX + ROAD / 2 + EDGE + 0.4; x < halfW - 0.4; x += 0.75) {
      if (hash(x, verge, 9) < 0.35) continue;
      props.push({ kind: "flowers", x: x + (hash(verge, x) - 0.5) * 0.3, z: verge, n: 1, spread: 0.1 });
    }
  });

  // White picket fences along the town's open sides: the front, past the
  // last street, and the left, beside the cross path — each broken where a
  // street runs out of town.
  const fence = (x0: number, z0f: number, x1: number, z1: number) => props.push({ kind: "fence", x: x0, z: z0f, x1, z1 });
  const frontFence = roadZs.length > 0 ? roadZs[roadZs.length - 1] + ROAD / 2 + EDGE + 0.3 : maxZ - 1.2;
  fence(-halfW + 0.3, frontFence, halfW - 0.3, frontFence);
  // Behind the cross path's top end, where the wall of trees stops short of it.
  fence(-halfW + 0.3, minZ + 0.3, -halfW + 2.9, minZ + 0.3);
  let fenceFrom = minZ + 0.3;
  for (const rz of roadZs) {
    fence(-halfW + 0.3, fenceFrom, -halfW + 0.3, rz - ROAD / 2 - EDGE - 0.2);
    fenceFrom = rz + ROAD / 2 + EDGE + 0.2;
  }
  if (frontFence > fenceFrom) fence(-halfW + 0.3, fenceFrom, -halfW + 0.3, frontFence);

  // A wall of round trees along the back and right-hand edges, with tall
  // grass and flowers in the gaps.
  for (let x = -halfW + 3.4; x < halfW - 0.6; x += 1.15) {
    props.push({ kind: "tree", x, z: minZ + 0.6, s: 0.72 + hash(x, 0, 2) * 0.2 });
  }
  const onStreet = (z: number) => roadZs.some((rz) => Math.abs(z - rz) < ROAD / 2 + SIDEWALK + 0.3);
  for (let z = minZ + 1.8; z < maxZ - 0.6; z += 1.15) {
    // The streets run out to the edge; leave their ends open.
    if (onStreet(z)) continue;
    props.push({ kind: "tree", x: halfW - 0.6, z, s: 0.7 + hash(z, 0, 4) * 0.2 });
    if (hash(z, halfW, 5) < 0.55) props.push({ kind: "tallGrass", x: halfW - 1.9, z });
    else if (hash(z, halfW, 6) < 0.5) props.push({ kind: "flowers", x: halfW - 1.9, z, n: 4, spread: 0.6 });
  }
  // Along the front edge, past the fence.
  for (let x = -halfW + 1.2; x < halfW - 2.4; x += 1.3) {
    if (hash(x, maxZ, 7) < 0.45) props.push({ kind: "tallGrass", x, z: maxZ - 0.7 });
    else if (hash(x, maxZ, 8) < 0.6) props.push({ kind: "flowers", x, z: maxZ - 0.7, n: 4, spread: 0.6 });
    else props.push({ kind: "bush", x, z: maxZ - 0.7, s: 0.6 });
  }

  // The empty plots: what's left of each row past its lots, and vacant lots.
  const plots: { x: number; z: number; w: number }[] = [];
  rows.forEach((row, r) => {
    const z = z0 + r * ROW_PITCH;
    const half = (row.length * pitchX - LOT_GAP) / 2 + 0.4;
    const right = halfW - 2.6;
    const left = crossX + ROAD / 2 + 0.6;
    if (-half - left > 2.5) plots.push({ x: (left - half) / 2, z, w: -half - left });
    if (right - half > 2.5) plots.push({ x: (half + right) / 2, z, w: right - half });
  });
  for (const b of buildings) if (b.vacant) plots.push({ x: b.x, z: b.z, w: LOT_W - 1 });
  const wild = placeWild(plots);

  // Clouds drifting high over the back corners.
  const radius = Math.max(halfW, halfD);
  const clouds: Cloud[] = [
    [-0.8, 9, -1.1],
    [0.7, 11, -1.0],
    [1.15, 8, 0.2],
  ].map(([fx, y, fz], i) => ({ x: fx * halfW, y, z: midZ + fz * halfD, w: 3 + hash(i, 3) * 2 }));

  // Centre everything on z = 0 for the camera.
  for (const b of terrain) b.z -= midZ;
  for (const p of props) {
    p.z -= midZ;
    if (p.kind === "fence") p.z1 -= midZ;
  }
  for (const c of clouds) c.z -= midZ;
  for (const p of wild) p.z -= midZ;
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

  // Signs, in world coordinates. Homes: the face of the garden signboard,
  // where the scene paints the name and balance. Everything else: its name
  // board, wherever `lotSign` says this lot's board is.
  for (const b of buildings) {
    if (b.kind === "home" && !b.vacant) {
      // Just in front of the board's frame (G + 0.5 to G + 1.34, 0.08 thick).
      b.poster = { x: b.x + SIGNBOARD.x, y: G + 0.92, z: b.z + SIGNBOARD.z + 0.05, w: 1.46, h: 0.7 };
      continue;
    }
    const sign = b.model ? lotSign(b.model, b.name) : null;
    if (sign) b.sign = { ...sign, x: b.x + sign.x, y: G + sign.y, z: b.z + sign.z };
  }

  // The payroll queue: one townsperson per unpaid invoice, oldest nearest the
  // door, facing it (-z). Two rows of six fill the yard; the panel lists the rest.
  const office = buildings.find((b) => b.kind === "payroll");
  const waiters: Waiter[] = (office?.unpaid ?? []).slice(0, QUEUE_SPOTS.length).map((inv, i) => ({
    x: office!.x + QUEUE_SPOTS[i][0],
    z: office!.z + QUEUE_SPOTS[i][1],
    heading: Math.PI / 2,
    pastDue: inv.pastDue,
  }));

  return { buildings, terrain, props, clouds, halfW, halfD, radius, roads, flows: resolved, routes, waiters, wild };
}
