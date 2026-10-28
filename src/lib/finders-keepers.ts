/**
 * Finders Keepers — a hidden-object scene in Money Town's voxel style.
 *
 * Plain data, no three.js and no "use client", like `buildWorld()`: the scene
 * renders these boxes, and the HUD reads the same `items` list, so what the
 * list asks for and what stands in the square can't disagree.
 *
 * Coordinates as in Money Town: x runs left→right, z back→front (towards the
 * camera), y up with the grass at 0 and the paving at G.
 *
 * Everything is built with Money Town's own helpers (trees, walls, roofs,
 * windows, flowers), so the square looks like a corner of the same town.
 */
import {
  CENTER_RED,
  FENCE,
  G,
  GLASS,
  GOLD,
  HOUSE_ROOFS,
  HOUSE_WALLS,
  MART_BLUE,
  PATH,
  PATH_EDGE,
  SPECKLE,
  STONE,
  STONE_DARK,
  STUCCO,
  WHITE,
  WINDOW,
  GRASS,
  awning,
  door,
  flowers,
  gable,
  hash,
  pickets,
  shade,
  tallGrass,
  tree,
  walls,
  windows,
  type Block,
  type Put,
} from "@/lib/world";

/** What a tap on a box means. Scenery has no tag: tapping it is a miss. */
export type SeekTag = { kind: "item" | "coin" | "container"; index: number };

export interface SeekBlock extends Block {
  tag?: SeekTag;
  /**
   * Moves when this container opens: offset by `d`, and sized by `s` (a
   * multiplier per axis). Boxes can't rotate, so a lid that swings open is a
   * thin slab that becomes a thin slab the other way round.
   */
  opens?: { container: number; d: [number, number, number]; s?: [number, number, number] };
}

export interface SeekItem {
  name: string;
  /** Who lost it and where to look, as a riddle rather than a map. */
  clue: string;
  /** Centre of its boxes, for the hint beam and the tap allowance. */
  x: number;
  y: number;
  z: number;
  /** Shut away inside this container until it is opened. */
  inside?: number;
}

export interface SeekCoin {
  x: number;
  y: number;
  z: number;
  inside?: number;
}

export interface SeekContainer {
  name: string;
}

export interface SeekScene {
  title: string;
  difficulty: string;
  blocks: SeekBlock[];
  items: SeekItem[];
  /** Bonus gold coins: each one found earns a hint charm. */
  coins: SeekCoin[];
  containers: SeekContainer[];
  halfW: number;
  halfD: number;
  radius: number;
}

// ── Rules for the hard level ────────────────────────────────────────────────

/** Seconds added to the clock for a tap on nothing. Stops tapping everything in sight. */
export const MISS_PENALTY = 10;
/** Seconds added to the final time per hint used. */
export const HINT_PENALTY = 30;
export const START_HINTS = 2;
/** How close (world units) a tap must land to an item's centre to count, for fingers on small things. */
export const TAP_ALLOWANCE = 0.22;

/** Final time (seconds, penalties included) → rank. */
export const RANKS: { rank: string; max: number }[] = [
  { rank: "S", max: 5 * 60 },
  { rank: "A", max: 8 * 60 },
  { rank: "B", max: 12 * 60 },
  { rank: "C", max: Infinity },
];

export function rankFor(seconds: number): string {
  return RANKS.find((r) => seconds <= r.max)!.rank;
}

// ── Builder ─────────────────────────────────────────────────────────────────

class Builder {
  blocks: SeekBlock[] = [];
  items: (Omit<SeekItem, "x" | "y" | "z">)[] = [];
  coins: { inside?: number }[] = [];
  containers: SeekContainer[] = [];

  /** Draws in world coordinates; `y0` is the box's bottom. */
  put(extra: Partial<SeekBlock> = {}, dy = 0): Put {
    return (x, y0, z, sx, sy, sz, color) =>
      this.blocks.push({ x, y: y0 + dy + sy / 2, z, sx, sy, sz, color, ...extra });
  }

  item(name: string, clue: string, inside?: number): Put {
    const index = this.items.push({ name, clue, inside }) - 1;
    return this.put({ tag: { kind: "item", index } });
  }

  coin(x: number, y: number, z: number, inside?: number) {
    const index = this.coins.push({ inside }) - 1;
    const put = this.put({ tag: { kind: "coin", index } });
    put(x, y, z, 0.15, 0.03, 0.15, GOLD);
    put(x, y + 0.03, z, 0.08, 0.012, 0.08, shade(GOLD, -0.22));
  }

  /** A new container: `body` is tappable to open it, `moving(d, s)` draws a part that moves when it does. */
  container(name: string) {
    const index = this.containers.push({ name }) - 1;
    const tag: SeekTag = { kind: "container", index };
    return {
      index,
      body: this.put({ tag }),
      moving: (d: [number, number, number], s?: [number, number, number]) =>
        this.put({ tag, opens: { container: index, d, s } }),
    };
  }
}

/**
 * For Money Town's helpers on the grass: they draw from the lot surface (G),
 * so this drops them by G. Everything else here draws straight from y = 0.
 */
function lowered(put: Put): Put {
  return (x, y0, z, sx, sy, sz, color) => put(x, y0 - G, z, sx, sy, sz, color);
}

// ── Palette ─────────────────────────────────────────────────────────────────

const INK = "#2f2f35";
const SKIN = "#f6d0a8";
const WOOD = "#b07a46";
const WOOD_DARK = "#8a5a32";
const CRATE = "#c89a5a";
const IRON = "#3a3f4a";
const WATER = "#5aa9e6";
const SPRAY = "#bfe6ff";
const RIM = "#e9e3d6";
const TARMAC = "#a6a196";
const RED = "#d8353a";
const SKY_BLUE = "#6fc0f0";
const NAVY = "#2a3f8f";
const SUNFLOWER = "#f7cf38";
const BRASS = "#c9a227";

// ── Props ───────────────────────────────────────────────────────────────────

type Facing = "+x" | "-x" | "+z" | "-z";
const FACING: Record<Facing, [number, number]> = { "+x": [1, 0], "-x": [-1, 0], "+z": [0, 1], "-z": [0, -1] };

interface Outfit {
  top: string;
  legs: string;
  hair: string;
  cap?: string;
  long?: boolean;
}

/**
 * A standing townsperson in Money Town's Gen 3 proportions — the walkers'
 * part list, minus the walk. Parts are given as (forward, centre height,
 * side) offsets and sizes, then turned to face the way asked.
 */
function person(put: Put, x: number, z: number, facing: Facing, o: Outfit, k = 1.4, y = G) {
  const [fx, fz] = FACING[facing];
  const alongX = fx !== 0;
  const part = (f: number, py: number, s: number, sf: number, sy: number, ss: number, color: string) =>
    put(
      x + (f * fx - s * fz) * k,
      y + (py - sy / 2) * k,
      z + (f * fz + s * fx) * k,
      (alongX ? sf : ss) * k,
      sy * k,
      (alongX ? ss : sf) * k,
      color,
    );
  part(0, 0.13, -0.075, 0.12, 0.26, 0.1, o.legs);
  part(0, 0.13, 0.075, 0.12, 0.26, 0.1, o.legs);
  part(0, 0.38, 0, 0.2, 0.28, 0.3, o.top);
  part(0, 0.37, -0.19, 0.1, 0.26, 0.08, o.top);
  part(0, 0.37, 0.19, 0.1, 0.26, 0.08, o.top);
  part(0.01, 0.67, 0, 0.3, 0.32, 0.32, SKIN);
  part(-0.01, 0.85, 0, 0.33, 0.09, 0.35, o.cap ?? o.hair);
  part(-0.14, o.long ? 0.6 : 0.7, 0, 0.07, o.long ? 0.34 : 0.22, 0.34, o.hair);
  if (o.cap) part(0.21, 0.81, 0, 0.14, 0.03, 0.28, o.cap);
  else part(0.155, 0.79, 0, 0.03, 0.07, 0.32, o.hair);
  part(0.165, 0.67, -0.07, 0.02, 0.08, 0.045, INK);
  part(0.165, 0.67, 0.07, 0.02, 0.08, 0.045, INK);
}

const FOLK: Outfit[] = [
  { top: "#3a78d4", legs: "#38415c", hair: "#5a3a22", cap: "#24488f" },
  { top: "#ef6f8e", legs: SKIN, hair: "#7a4a2a", long: true },
  { top: "#4caf6a", legs: "#3d3d4a", hair: "#2f2a26" },
  { top: "#f2a43a", legs: "#5a4a3a", hair: "#3a2a1e", long: true },
  { top: "#8e6ad8", legs: "#38415c", hair: "#c9a25a", cap: "#f4f2ea" },
  { top: WHITE, legs: "#3d3d4a", hair: "#2f2a26", cap: RED },
];

/** A pigeon pecking about, pointing along ±x. */
function pigeon(put: Put, x: number, z: number, dir: 1 | -1) {
  put(x, G, z - 0.03, 0.02, 0.06, 0.02, "#e08a8a");
  put(x, G, z + 0.03, 0.02, 0.06, 0.02, "#e08a8a");
  put(x, G + 0.05, z, 0.22, 0.12, 0.13, "#9aa0ab");
  put(x - 0.14 * dir, G + 0.11, z, 0.1, 0.04, 0.09, "#6f7580");
  put(x + 0.11 * dir, G + 0.14, z, 0.1, 0.1, 0.1, "#7a8190");
  put(x + 0.1 * dir, G + 0.12, z, 0.06, 0.04, 0.115, "#5e9b8a");
  put(x + 0.18 * dir, G + 0.17, z, 0.05, 0.025, 0.03, "#e0a030");
}

/** A street lamp: iron post, a pale lantern under a flat cap. */
function lamp(put: Put, x: number, z: number) {
  put(x, G, z, 0.3, 0.15, 0.3, IRON);
  put(x, G, z, 0.12, 2.3, 0.12, IRON);
  put(x, G + 2.3, z, 0.34, 0.32, 0.34, "#fff3b0");
  for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(x + cx * 0.17, G + 2.3, z + cz * 0.17, 0.04, 0.32, 0.04, IRON);
  put(x, G + 2.62, z, 0.44, 0.08, 0.44, IRON);
  put(x, G + 2.7, z, 0.12, 0.12, 0.12, IRON);
}

/** A brown teddy bear sitting facing +z; `bow` ties a ribbon round its neck. */
function teddy(put: Put, x: number, y: number, z: number, fur: string, bow?: string) {
  const light = shade(fur, 0.35);
  put(x - 0.07, y, z + 0.04, 0.07, 0.07, 0.12, fur);
  put(x + 0.07, y, z + 0.04, 0.07, 0.07, 0.12, fur);
  put(x, y, z, 0.2, 0.2, 0.15, fur);
  put(x, y + 0.04, z + 0.07, 0.1, 0.1, 0.02, light);
  put(x - 0.13, y + 0.06, z, 0.06, 0.12, 0.07, fur);
  put(x + 0.13, y + 0.06, z, 0.06, 0.12, 0.07, fur);
  put(x, y + 0.2, z, 0.19, 0.17, 0.16, fur);
  put(x, y + 0.22, z + 0.08, 0.08, 0.06, 0.04, light);
  put(x, y + 0.26, z + 0.1, 0.03, 0.025, 0.02, INK);
  put(x - 0.08, y + 0.37, z, 0.06, 0.06, 0.05, fur);
  put(x + 0.08, y + 0.37, z, 0.06, 0.06, 0.05, fur);
  put(x - 0.045, y + 0.3, z + 0.081, 0.025, 0.03, 0.01, INK);
  put(x + 0.045, y + 0.3, z + 0.081, 0.025, 0.03, 0.01, INK);
  if (bow) {
    put(x, y + 0.18, z + 0.08, 0.05, 0.04, 0.03, bow);
    put(x - 0.05, y + 0.18, z + 0.08, 0.05, 0.06, 0.02, bow);
    put(x + 0.05, y + 0.18, z + 0.08, 0.05, 0.06, 0.02, bow);
  }
}

/** A cup on its saucer, handle to +x. Saucer is optional, because a mug has none. */
function cup(put: Put, x: number, y: number, z: number, color: string, saucer = true, size = 1) {
  const k = size;
  if (saucer) put(x, y, z, 0.16, 0.012, 0.16, WHITE);
  const base = y + (saucer ? 0.012 : 0);
  put(x, base, z, 0.09 * k, 0.1 * k, 0.09 * k, color);
  put(x, base + 0.1 * k - 0.005, z, 0.07 * k, 0.01, 0.07 * k, "#6b4226");
  put(x + 0.06 * k, base + 0.025 * k, z, 0.03 * k, 0.055 * k, 0.025 * k, color);
}

/** A market stall facing +z: a wooden counter under a striped canopy on four posts. */
function stall(put: Put, cx: number, cz: number, canopy: readonly string[]) {
  put(cx, G, cz, 2.6, 0.75, 1.0, WOOD);
  put(cx, G + 0.08, cz + 0.505, 2.5, 0.08, 0.01, WOOD_DARK);
  put(cx, G + 0.4, cz + 0.505, 2.5, 0.06, 0.01, WOOD_DARK);
  put(cx, G + 0.75, cz, 2.7, 0.06, 1.1, WOOD_DARK);
  for (const sx of [-1.3, 1.3]) for (const sz of [-0.55, 0.55]) put(cx + sx, G, cz + sz, 0.09, 1.95, 0.09, WOOD_DARK);
  const n = 6;
  const w = 3.0 / n;
  for (let i = 0; i < n; i++) {
    const x = cx - 1.5 + w * (i + 0.5);
    put(x, G + 1.95, cz, w, 0.1, 1.6, canopy[i % canopy.length]);
    put(x, G + 1.8, cz + 0.79, w, 0.15, 0.03, canopy[i % canopy.length]);
  }
}

/** A heap of round fruit in a tray: a 4×3 layer with a 3×2 layer on top. */
function fruitTray(put: Put, cx: number, y: number, cz: number, color: string, size = 0.12) {
  put(cx, y, cz, 0.6, 0.06, 0.46, CRATE);
  const s = size;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) {
      const c = hash(cx + i, cz + j, 3) > 0.7 ? shade(color, -0.15) : color;
      put(cx - 0.21 + i * 0.14, y + 0.06, cz - 0.14 + j * 0.14, s, s, s, c);
    }
  }
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) put(cx - 0.14 + i * 0.14, y + 0.06 + s, cz - 0.07 + j * 0.14, s, s, s, shade(color, 0.08));
  }
}

/** A tin bucket of cut flowers: stems, and a head on each. */
function bucket(put: Put, cx: number, y: number, cz: number, head: string, heads: [number, number, number][]) {
  put(cx, y, cz, 0.32, 0.26, 0.32, "#aab2bc");
  put(cx, y + 0.24, cz, 0.35, 0.03, 0.35, shade("#aab2bc", -0.2));
  for (const [dx, h, dz] of heads) {
    put(cx + dx, y + 0.2, cz + dz, 0.03, h, 0.03, "#3a8a3a");
    put(cx + dx, y + 0.2 + h, cz + dz, 0.12, 0.05, 0.12, head);
    put(cx + dx, y + 0.24 + h, cz + dz, 0.05, 0.02, 0.05, shade(head, 0.4));
  }
}

const BUNCH: [number, number, number][] = [
  [-0.08, 0.32, -0.06],
  [0.08, 0.38, -0.05],
  [0, 0.45, 0.06],
  [-0.09, 0.4, 0.08],
  [0.09, 0.3, 0.09],
];

/** A park bench along x, facing +z: three seat slats with gaps, two back slats. */
function bench(put: Put, cx: number, cz: number) {
  for (const sx of [-0.65, 0.65]) {
    put(cx + sx, 0, cz - 0.15, 0.07, 0.42, 0.07, IRON);
    put(cx + sx, 0, cz + 0.17, 0.07, 0.42, 0.07, IRON);
    put(cx + sx, 0.42, cz - 0.3, 0.07, 0.48, 0.06, IRON);
  }
  for (const dz of [-0.17, 0, 0.17]) put(cx, 0.42, cz + dz, 1.6, 0.05, 0.12, WOOD);
  for (const y of [0.58, 0.76]) put(cx, y, cz - 0.31, 1.6, 0.1, 0.04, WOOD);
}

/** A café table with two chairs either side along x. */
function cafeTable(put: Put, cx: number, cz: number) {
  put(cx, G, cz, 0.3, 0.03, 0.3, IRON);
  put(cx, G, cz, 0.08, 0.55, 0.08, IRON);
  put(cx, G + 0.55, cz, 0.8, 0.05, 0.8, WHITE);
  for (const s of [-1, 1]) {
    const x = cx + s * 0.62;
    for (const [lx, lz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) put(x + lx, G, cz + lz, 0.04, 0.34, 0.04, IRON);
    put(x, G + 0.34, cz, 0.36, 0.05, 0.36, "#3aa860");
    put(x + s * 0.17, G + 0.39, cz, 0.04, 0.38, 0.36, "#3aa860");
  }
}

/** A raised planter of wildflowers, stone-edged, on the paving. */
function planter(put: Put, cx: number, cz: number) {
  put(cx, G, cz, 1.0, 0.35, 1.0, STONE_DARK);
  put(cx, G + 0.35, cz, 0.9, 0.02, 0.9, "#6b4a2a");
  flowers((x, y0, z, sx, sy, sz, c) => put(x, y0 + 0.31, z, sx, sy, sz, c), cx, cz, cx * 3 + cz);
  flowers((x, y0, z, sx, sy, sz, c) => put(x, y0 + 0.31, z, sx, sy, sz, c), cx + 0.1, cz + 0.3, cz);
}

/** A line of bunting between two points along x or z at height y: little flags hanging off a string. */
function bunting(put: Put, x0: number, z0: number, x1: number, z1: number, y: number) {
  const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
  const len = Math.hypot(x1 - x0, z1 - z0);
  put((x0 + x1) / 2, y, (z0 + z1) / 2, alongX ? len : 0.02, 0.02, alongX ? 0.02 : len, "#f4f2ea");
  const colors = [RED, SUNFLOWER, "#3a78d4", "#4caf6a", "#f29cc0"];
  const n = Math.floor(len / 0.4);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = x0 + (x1 - x0) * t;
    const z = z0 + (z1 - z0) * t;
    const c = colors[i % colors.length];
    put(x, y - 0.14, z, alongX ? 0.2 : 0.02, 0.14, alongX ? 0.02 : 0.2, c);
    put(x, y - 0.22, z, alongX ? 0.09 : 0.02, 0.08, alongX ? 0.02 : 0.09, c);
  }
}

/** A bicycle parked along x: two wheels, a frame, a saddle and handlebars. */
function bike(put: Put, x: number, z: number, frame: string) {
  for (const dx of [-0.36, 0.36]) {
    put(x + dx, G, z, 0.46, 0.46, 0.04, INK);
    put(x + dx, G + 0.17, z, 0.12, 0.12, 0.05, "#c9ccd2");
  }
  put(x, G + 0.36, z, 0.6, 0.05, 0.04, frame);
  put(x - 0.1, G + 0.2, z, 0.05, 0.2, 0.04, frame);
  put(x - 0.12, G + 0.56, z, 0.16, 0.04, 0.08, INK);
  put(x + 0.3, G + 0.38, z, 0.04, 0.24, 0.04, frame);
  put(x + 0.3, G + 0.6, z, 0.04, 0.04, 0.34, INK);
}

/** A burlap sack, tied at the neck. */
function sack(put: Put, x: number, z: number, y = G) {
  put(x, y, z, 0.36, 0.42, 0.3, "#c8a874");
  put(x, y + 0.42, z, 0.22, 0.08, 0.18, "#b8965e");
  put(x, y + 0.5, z, 0.12, 0.06, 0.1, "#c8a874");
}

/** A watch lying on a counter: strap along z, a face on top. A decoy for the lost one. */
function watch(put: Put, x: number, y: number, z: number, strap: string, face: string) {
  put(x, y, z, 0.07, 0.025, 0.32, strap);
  put(x, y + 0.02, z, 0.13, 0.035, 0.13, face);
  put(x, y + 0.05, z, 0.09, 0.012, 0.09, WHITE);
}

// ── The square ──────────────────────────────────────────────────────────────

/**
 * Market Day — the hard level. Twelve lost things in a busy square, each
 * hidden a different way: behind a building (orbit round), under a bench
 * (look from low down), on a roof (zoom in), inside something (tap it open),
 * or in plain sight among things that look just like it.
 */
export function buildMarketDay(): SeekScene {
  const b = new Builder();
  const put = b.put();
  const grass = lowered(put);

  const halfW = 15.5;
  const halfD = 14;

  // Ground, the paved square with its darker border, and the sand speckle.
  put(0, -0.3, 0, halfW * 2, 0.3, halfD * 2, GRASS);
  put(0.5, 0, 0.75, 17.3, G * 0.8, 17.3, PATH_EDGE);
  put(0.5, 0, 0.75, 17, G, 17, PATH);
  for (let i = 0; i < 160; i++) {
    const x = -7.8 + hash(i, 1, 9) * 16.6;
    const z = -7.6 + hash(i, 2, 9) * 16.6;
    put(x, G, z, 0.09, 0.008, 0.09, SPECKLE);
  }
  // Parking off the square's right side.
  put(12.3, 0, 7, 5.4, G, 9, TARMAC);
  for (const z of [5.1, 8.1, 11.1]) put(12.3, G, z, 2.8, 0.008, 0.08, WHITE);

  // ── Back row: house, market hall, café ──
  {
    const x = -8;
    const z = -9.6;
    put(x, 0, z, 5, G, 4, "#4ab45e");
    walls(put, x, G, z, 4.2, 2.0, 3.2, HOUSE_WALLS[0]);
    gable(put, x, G + 2.0, z, 4.2, 3.2, HOUSE_ROOFS[0]);
    windows(put, x, z + 1.63, 4.2, G, G + 2.0, WINDOW, true);
    windows(put, x, z - 1.63, 4.2, G, G + 2.0, WINDOW, false, true);
    door(put, x, z + 1.63);
    put(x - 1.2, G + 2.0, z - 0.6, 0.45, 1.5, 0.45, STONE_DARK);
  }
  {
    const z = -9.8;
    put(0, 0, z, 6.8, G, 4.4, STONE);
    walls(put, 0, G, z, 6, 2.4, 3.6, STUCCO);
    gable(put, 0, G + 2.4, z, 6, 3.6, MART_BLUE, 4);
    windows(put, 0, z + 1.83, 6, G, G + 2.4, WINDOW, true);
    windows(put, 0, z - 1.83, 6, G, G + 2.4, WINDOW, false, true);
    door(put, 0, z + 1.83);
    awning(put, 0, G + 1.45, z + 1.8, 4.6, [WHITE, MART_BLUE], 8);
    put(0, G + 1.95, z + 1.83, 3, 0.36, 0.06, shade(MART_BLUE, -0.4));
    put(0, G + 1.99, z + 1.85, 2.8, 0.28, 0.06, MART_BLUE);
    // A magpie's nest on the ridge — a decoy for the watch at the other end.
    const ridge = G + 2.4 + 0.1 + 4 * 0.28;
    put(-1.9, ridge, z, 0.36, 0.08, 0.36, "#7a5a3a");
    put(-1.9, ridge + 0.08, z, 0.3, 0.05, 0.08, "#8a6a44");
    put(-1.9, ridge + 0.08, z, 0.08, 0.05, 0.3, "#8a6a44");
    put(-1.95, ridge + 0.08, z + 0.04, 0.07, 0.07, 0.06, "#e8f0f0");
    put(-1.84, ridge + 0.08, z - 0.03, 0.07, 0.07, 0.06, "#cfe0e6");
    put(2.6, ridge, z, 0.05, 0.6, 0.05, IRON);
    put(2.6, ridge + 0.5, z, 0.4, 0.04, 0.04, IRON);
  }
  {
    const x = 8;
    const z = -9.6;
    put(x, 0, z - 0.4, 5.2, G, 4.8, STONE);
    walls(put, x, G, z, 4.4, 2.0, 3.2, "#f7ead6");
    gable(put, x, G + 2.0, z, 4.4, 3.2, CENTER_RED);
    windows(put, x, z + 1.63, 4.4, G, G + 2.0, WINDOW, true);
    door(put, x, z + 1.63);
    awning(put, x, G + 1.35, z + 1.6, 4.0, [WHITE, "#3aa860"], 8);
    // Round the back, where customers never go: bins, a red bucket, the umbrella.
    const back = z - 1.6;
    for (const bx of [6.6, 7.4]) {
      put(bx, G, back - 0.4, 0.66, 0.85, 0.6, "#3b7a4a");
      put(bx, G + 0.85, back - 0.4, 0.7, 0.07, 0.64, shade("#3b7a4a", -0.3));
    }
    put(8.5, G, back - 0.3, 0.3, 0.28, 0.3, RED);
    put(8.5, G + 0.28, back - 0.3, 0.33, 0.03, 0.33, shade(RED, -0.3));
    put(9.0, G, back - 0.12, 0.08, 1.9, 0.08, shade(RED, -0.15));
  }

  // The umbrella: furled, standing against the café's back wall.
  {
    const it = b.item("Red umbrella", "Mr. Abe left it leaning where the café's customers never go.");
    const x = 9.55;
    const z = -9.6 - 1.6 - 0.12;
    it(x, G, z, 0.04, 0.12, 0.04, INK);
    it(x, G + 0.12, z, 0.15, 0.55, 0.15, "#e2343c");
    it(x, G + 0.38, z, 0.17, 0.05, 0.17, "#7a1a1e");
    it(x, G + 0.67, z, 0.04, 0.2, 0.04, INK);
    it(x, G + 0.87, z, 0.05, 0.05, 0.05, "#6a4426");
    it(x + 0.06, G + 0.84, z, 0.1, 0.05, 0.05, "#6a4426");
    it(x + 0.1, G + 0.78, z, 0.05, 0.08, 0.05, "#6a4426");
  }

  // The watch, flown to the market hall's ridge.
  {
    const it = b.item("Wristwatch", "A magpie fancied it, and flew it to the highest ridge on the square.");
    const y = G + 2.4 + 0.1 + 4 * 0.28;
    const x = 1.7;
    const z = -9.8;
    it(x, y, z, 0.07, 0.025, 0.34, INK);
    it(x, y + 0.02, z, 0.14, 0.04, 0.14, GOLD);
    it(x, y + 0.055, z, 0.1, 0.012, 0.1, WHITE);
  }

  // ── Café terrace ──
  cafeTable(put, 6.0, -6.6);
  cafeTable(put, 7.9, -6.6);
  cafeTable(put, 6.95, -5.2);
  {
    const top = G + 0.6;
    cup(put, 5.85, top, -6.75, WHITE);
    cup(put, 6.15, top, -6.45, WHITE);
    put(6.1, top, -6.8, 0.14, 0.15, 0.14, WHITE);
    put(6.1, top + 0.15, -6.8, 0.08, 0.04, 0.08, NAVY);
    put(6.2, top + 0.06, -6.8, 0.1, 0.03, 0.03, WHITE);
    cup(put, 7.75, top, -6.5, RED);
    cup(put, 8.05, top, -6.75, NAVY);
    put(7.95, top, -6.4, 0.2, 0.012, 0.2, WHITE);
    put(7.95, top + 0.012, -6.4, 0.1, 0.07, 0.08, "#f2b8c6");
    cup(put, 6.8, top, -5.05, "#4caf6a");
    cup(put, 7.15, top, -5.4, WHITE);
    put(6.85, top, -5.4, 0.26, 0.012, 0.18, "#e4e4e4");
    put(6.85, top + 0.012, -5.4, 0.22, 0.004, 0.02, "#8a8f98");
  }
  {
    const it = b.item("Sky-blue mug", "One cup on the café terrace isn't the café's. Its owner's mug is the colour of a clear sky.");
    cup(it, 7.12, G + 0.6, -5.05, SKY_BLUE, false, 1.15);
  }

  // ── Fountain ──
  {
    const cx = 0;
    const cz = 0.5;
    const half = 1.6;
    put(cx, G, cz - half + 0.125, half * 2, 0.45, 0.25, STONE);
    put(cx, G, cz + half - 0.125, half * 2, 0.45, 0.25, STONE);
    put(cx - half + 0.125, G, cz, 0.25, 0.45, half * 2 - 0.5, STONE);
    put(cx + half - 0.125, G, cz, 0.25, 0.45, half * 2 - 0.5, STONE);
    put(cx, G + 0.45, cz - half + 0.125, half * 2 + 0.06, 0.05, 0.31, RIM);
    put(cx, G + 0.45, cz + half - 0.125, half * 2 + 0.06, 0.05, 0.31, RIM);
    put(cx - half + 0.125, G + 0.45, cz, 0.31, 0.05, half * 2 - 0.5, RIM);
    put(cx + half - 0.125, G + 0.45, cz, 0.31, 0.05, half * 2 - 0.5, RIM);
    put(cx, G, cz, half * 2 - 0.5, 0.3, half * 2 - 0.5, WATER);
    put(cx, G, cz, 0.6, 1.2, 0.6, STONE);
    put(cx, G + 1.2, cz, 1.4, 0.2, 1.4, STONE);
    put(cx, G + 1.4, cz, 1.2, 0.04, 1.2, WATER);
    put(cx, G + 1.4, cz, 0.24, 0.5, 0.24, STONE);
    put(cx, G + 1.9, cz, 0.36, 0.2, 0.36, SPRAY);
    put(cx, G + 2.1, cz, 0.2, 0.15, 0.2, SPRAY);
    // Wishing coins on the bottom: silver and copper, and one bonus gold.
    const wishes: [number, number, string][] = [
      [-0.8, -0.6, "#c9ccd2"], [0.7, 0.9, "#c9ccd2"], [-0.5, 0.95, "#c8794a"], [0.95, -0.3, "#c8794a"],
      [-1.0, 0.3, "#c9ccd2"], [0.45, -0.85, "#c9ccd2"], [-0.15, -1.0, "#c8794a"],
    ];
    for (const [dx, dz, c] of wishes) put(cx + dx, G + 0.3, cz + dz, 0.15, 0.03, 0.15, c);
    b.coin(cx + 0.85, G + 0.3, cz + 0.55);
  }
  {
    const it = b.item("Reading glasses", "Lola Nena took them off to splash her face, on the side of the fountain that looks away from you.");
    const y = G + 0.5;
    const z = 0.5 - 1.6 + 0.125;
    const x = 0.75;
    for (const s of [-1, 1]) {
      it(x + s * 0.075, y, z, 0.11, 0.02, 0.09, INK);
      it(x + s * 0.075, y + 0.005, z, 0.07, 0.02, 0.05, "#cfe8f5");
      it(x + s * 0.125, y, z - 0.1, 0.015, 0.018, 0.15, INK);
    }
    it(x, y + 0.005, z + 0.02, 0.05, 0.015, 0.02, INK);
  }

  // ── Stalls ──
  stall(put, -4.5, -3.5, [RED, WHITE]);
  stall(put, 4.5, -3.5, ["#f2a43a", WHITE]);
  stall(put, -4.5, 4.5, [MART_BLUE, SUNFLOWER]);
  stall(put, 4.5, 4.5, ["#8e6ad8", WHITE]);
  const counter = G + 0.81;

  // Fruit: apples, oranges, lemons, grapes.
  fruitTray(put, -5.55, counter, -3.6, RED);
  fruitTray(put, -4.85, counter, -3.6, "#f08a24");
  fruitTray(put, -4.15, counter, -3.6, "#f2d23a", 0.11);
  fruitTray(put, -3.45, counter, -3.6, "#7a3fa0", 0.09);
  for (let i = 0; i < 4; i++) put(-5.5 + i * 0.7, counter, -3.15, 0.18, 0.12, 0.12, "#6cc04a");

  // Crates beside the fruit stall: apples, the wallet under straw, onions.
  const crateAt = (x: number, z: number, lidTo: 1 | -1, fill: (inside: number) => void) => {
    const c = b.container("crate");
    const s = 0.62;
    c.body(x, G, z, s, 0.05, s, shade(CRATE, -0.2));
    c.body(x, G, z - s / 2 + 0.03, s, 0.48, 0.06, CRATE);
    c.body(x, G, z + s / 2 - 0.03, s, 0.48, 0.06, CRATE);
    c.body(x - s / 2 + 0.03, G, z, 0.06, 0.48, s - 0.12, CRATE);
    c.body(x + s / 2 - 0.03, G, z, 0.06, 0.48, s - 0.12, CRATE);
    c.body(x, G + 0.2, z + s / 2, s + 0.02, 0.07, 0.02, shade(CRATE, -0.3));
    // The lid slides off and lands flat on the ground behind (or in front).
    const lid = c.moving([0, -0.46, 0.68 * lidTo]);
    lid(x, G + 0.48, z, s + 0.04, 0.05, s + 0.04, shade(CRATE, 0.12));
    lid(x, G + 0.53, z, s - 0.1, 0.012, 0.06, shade(CRATE, -0.25));
    fill(c.index);
  };
  crateAt(-6.5, -3.0, -1, () => {
    put(-6.5, G + 0.05, -3.0, 0.5, 0.3, 0.5, shade(RED, -0.35));
    for (let i = 0; i < 9; i++) put(-6.65 + (i % 3) * 0.15, G + 0.05 + 0.3, -3.15 + Math.floor(i / 3) * 0.15, 0.13, 0.13, 0.13, RED);
  });
  crateAt(-7.2, -3.0, -1, (inside) => {
    for (let i = 0; i < 6; i++) put(-7.38 + (i % 3) * 0.18, G + 0.05, -3.2 + Math.floor(i / 3) * 0.3, 0.14, 0.06, 0.2, "#e6d27a");
    const it = b.item("Brown wallet", "The fruit seller packed it away by mistake, under a lid, on a bed of straw.", inside);
    it(-7.2, G + 0.11, -3.0, 0.3, 0.06, 0.22, "#5a3a22");
    it(-7.2, G + 0.17, -3.0, 0.3, 0.012, 0.06, "#7a5232");
    it(-7.12, G + 0.17, -2.95, 0.12, 0.01, 0.09, "#3a7bd5");
  });
  crateAt(-6.85, -2.3, 1, () => {
    put(-6.85, G + 0.05, -2.3, 0.5, 0.28, 0.5, shade("#d9b48a", -0.3));
    for (let i = 0; i < 9; i++) put(-7.0 + (i % 3) * 0.15, G + 0.33, -2.45 + Math.floor(i / 3) * 0.15, 0.13, 0.12, 0.13, "#d9b48a");
  });

  // Flowers: red, sunflowers, blue, pink, white — and the ring on a sunflower.
  const heads: [string, number][] = [[RED, 3.45], ["#5a8be0", 3.95], ["#f29cc0", 5.05], [WHITE, 5.55]];
  for (const [c, x] of heads) bucket(put, x, counter, -3.6, c, BUNCH);
  {
    const x = 4.5;
    bucket(put, x, counter, -3.6, SUNFLOWER, BUNCH);
    // A brown face on every sunflower, like the real thing.
    for (const [dx, h, dz] of BUNCH) put(x + dx, counter + 0.25 + h, -3.6 + dz, 0.06, 0.015, 0.06, "#6a3f1e");
    const it = b.item("Gold ring", "Gold among gold, resting on a flower's face.");
    const [dx, h, dz] = BUNCH[2];
    const y = counter + 0.265 + h;
    const rx = x + dx;
    const rz = -3.6 + dz;
    it(rx, y, rz - 0.04, 0.1, 0.02, 0.022, GOLD);
    it(rx, y, rz + 0.04, 0.1, 0.02, 0.022, GOLD);
    it(rx - 0.04, y, rz, 0.022, 0.02, 0.06, GOLD);
    it(rx + 0.04, y, rz, 0.022, 0.02, 0.06, GOLD);
    it(rx, y + 0.01, rz + 0.045, 0.03, 0.03, 0.03, "#eaf6ff");
  }
  for (const [x, z] of [[2.75, -4.2], [2.75, -2.8], [6.25, -2.75]]) {
    put(x, G, z, 0.3, 0.25, 0.3, "#b8643a");
    put(x, G + 0.25, z, 0.36, 0.2, 0.36, "#3a8a3a");
    put(x, G + 0.45, z, 0.12, 0.05, 0.12, "#f29cc0");
  }

  // Toys: blocks, toy cars, balls, two teddies with no bows.
  {
    const y = counter;
    teddy(put, -5.55, y, 4.4, "#9a6a3a");
    teddy(put, -3.4, y, 4.55, "#8a5e34");
    for (let i = 0; i < 6; i++) {
      const c = [RED, "#f2d23a", "#3a78d4", "#4caf6a", "#f2a43a", "#8e6ad8"][i];
      put(-4.9 + (i % 3) * 0.17, y + Math.floor(i / 3) * 0.15, 4.3 + (i % 2) * 0.05, 0.15, 0.15, 0.15, c);
    }
    put(-4.3, y, 4.75, 0.3, 0.1, 0.16, "#3a78d4");
    put(-4.3, y + 0.1, 4.75, 0.16, 0.07, 0.14, GLASS);
    put(-4.0, y, 4.3, 0.3, 0.1, 0.16, RED);
    put(-4.0, y + 0.1, 4.3, 0.16, 0.07, 0.14, GLASS);
    // A red-and-blue ball: close to the lost one, but not it.
    put(-3.75, y, 4.85, 0.17, 0.085, 0.17, "#3a78d4");
    put(-3.75, y + 0.085, 4.85, 0.17, 0.085, 0.17, RED);
    put(-3.75, y + 0.075, 4.85, 0.18, 0.02, 0.18, INK);
    put(-5.0, y, 4.85, 0.16, 0.16, 0.16, RED);
    put(-4.6, y, 4.9, 0.14, 0.14, 0.14, WHITE);
  }

  // Bakery: loaves, baguettes, cakes, and a barrel beside it.
  {
    const y = counter;
    for (let i = 0; i < 5; i++) {
      put(3.5 + i * 0.25, y, 4.3, 0.22, 0.12, 0.14, "#b7793a");
      put(3.5 + i * 0.25, y + 0.12, 4.3, 0.16, 0.03, 0.1, shade("#b7793a", 0.2));
    }
    for (let i = 0; i < 3; i++) put(4.6, y, 4.65 + i * 0.1, 0.9, 0.07, 0.07, "#d29a52");
    for (const [x, c] of [[5.3, "#f2b8c6"], [5.6, "#f7e3b0"]] as const) {
      put(x, y, 4.4, 0.26, 0.15, 0.26, c);
      put(x, y + 0.15, 4.4, 0.26, 0.03, 0.26, WHITE);
      put(x, y + 0.18, 4.4, 0.05, 0.05, 0.05, RED);
    }
  }
  {
    // The barrel: four staves, iron hoops, a lid that slides off to the side.
    const c = b.container("barrel");
    const x = 6.55;
    const z = 4.4;
    const r = 0.32;
    c.body(x, G, z, r * 2, 0.05, r * 2, shade(WOOD, -0.2));
    c.body(x, G, z - r + 0.04, r * 1.4, 0.75, 0.08, WOOD);
    c.body(x, G, z + r - 0.04, r * 1.4, 0.75, 0.08, WOOD);
    c.body(x - r + 0.04, G, z, 0.08, 0.75, r * 1.4, WOOD);
    c.body(x + r - 0.04, G, z, 0.08, 0.75, r * 1.4, WOOD);
    for (const y of [0.12, 0.6]) {
      c.body(x, G + y, z + r - 0.03, r * 1.45, 0.05, 0.03, IRON);
      c.body(x - r + 0.03, G + y, z, 0.03, 0.05, r * 1.45, IRON);
    }
    const lid = c.moving([0.72, -0.75, 0]);
    lid(x, G + 0.75, z, r * 1.6, 0.05, r * 1.6, shade(WOOD, 0.15));
    lid(x, G + 0.8, z, 0.06, 0.012, r * 1.2, WOOD_DARK);
    put(x - 0.12, G + 0.05, z + 0.1, 0.14, 0.12, 0.14, "#e6d27a");
    b.coin(x + 0.08, G + 0.05, z - 0.08, c.index);
  }

  // Antiques: clocks, vases, books — and a brass key, two watches and dark glasses that aren't the lost ones.
  stall(put, -4.5, 0.5, ["#6a4426", "#f2c14e"]);
  {
    const y = counter;
    const z = 0.4;
    put(-5.6, y, z, 0.24, 0.3, 0.14, WOOD_DARK);
    put(-5.6, y + 0.1, z + 0.075, 0.15, 0.15, 0.01, WHITE);
    put(-5.6, y + 0.17, z + 0.08, 0.015, 0.06, 0.01, INK);
    put(-5.25, y, z - 0.1, 0.12, 0.26, 0.12, "#3a78d4");
    put(-5.25, y + 0.26, z - 0.1, 0.07, 0.08, 0.07, "#3a78d4");
    put(-5.05, y, z + 0.15, 0.12, 0.2, 0.12, "#f4f2ea");
    for (let i = 0; i < 3; i++) put(-4.7, y + i * 0.06, z, 0.26, 0.06, 0.2 - i * 0.02, ["#8a3a3a", "#3a6a4a", "#d8c08c"][i]);
    // Brass key, like the lost one.
    put(-4.35, y, z + 0.25, 0.09, 0.02, 0.09, BRASS);
    put(-4.25, y, z + 0.25, 0.14, 0.02, 0.03, BRASS);
    put(-4.2, y, z + 0.28, 0.025, 0.02, 0.04, BRASS);
    watch(put, -4.0, y, z - 0.05, "#6a4426", "#c9ccd2");
    watch(put, -3.85, y, z + 0.2, INK, "#c9ccd2");
    // Sunglasses: dark lenses where the lost pair has clear ones.
    for (const s of [-1, 1]) put(-3.55 + s * 0.075, y, z + 0.15, 0.11, 0.025, 0.09, INK);
    put(-3.55, y + 0.005, z + 0.17, 0.05, 0.02, 0.02, INK);
    put(-3.55, y, z - 0.2, 0.1, 0.3, 0.1, GOLD);
    put(-3.55, y + 0.3, z - 0.2, 0.25, 0.18, 0.25, "#f2d6a0");
  }

  // Vegetables: tomatoes, carrots, cabbages, aubergines, potatoes.
  stall(put, 4.5, 0.5, ["#4caf6a", WHITE]);
  fruitTray(put, 3.45, counter, 0.4, "#e2342c", 0.11);
  fruitTray(put, 4.15, counter, 0.4, "#c8a874", 0.12);
  fruitTray(put, 5.55, counter, 0.4, "#6a3a8a", 0.12);
  put(4.85, counter, 0.4, 0.6, 0.06, 0.46, CRATE);
  for (let i = 0; i < 5; i++) put(4.85, counter + 0.06 + (i % 2) * 0.06, 0.22 + i * 0.09, 0.42, 0.06, 0.06, "#f08a24");
  for (let i = 0; i < 4; i++) {
    put(3.55 + i * 0.6, counter, 0.85, 0.24, 0.2, 0.24, "#7ac25a");
    put(3.55 + i * 0.6, counter + 0.2, 0.85, 0.16, 0.06, 0.16, "#a8dc84");
  }
  for (const [x, z] of [[6.3, 0.0], [6.4, 0.6], [2.75, 0.9]]) sack(put, x, z);
  sack(put, -2.8, -2.6);
  sack(put, -2.7, -2.0);

  // Bunting along the back and down the left of the square, a balloon seller out front.
  bunting(put, -7.5, -6.6, 2.8, -6.6, 2.55);
  bunting(put, -7.5, -6.6, -7.5, 8.6, 2.55);
  {
    const x = -1.6;
    const z = 6.3;
    person(put, x, z, "+z", { top: SUNFLOWER, legs: "#3d3d4a", hair: "#7a4a2a", cap: "#3a78d4" });
    const colors = [RED, "#3a78d4", SUNFLOWER, "#4caf6a", "#f29cc0", WHITE, "#8e6ad8"];
    colors.forEach((c, i) => {
      const bx = x + 0.3 + ((i % 3) - 1) * 0.28;
      const bz = z + 0.1 + (Math.floor(i / 3) - 1) * 0.24;
      const top = 1.9 + (i % 3) * 0.22 + Math.floor(i / 3) * 0.12;
      put(bx, 0.75, bz, 0.012, top - 0.75, 0.012, "#f4f2ea");
      put(bx, top, bz, 0.26, 0.3, 0.26, c);
      put(bx, top + 0.3, bz, 0.14, 0.05, 0.14, shade(c, 0.3));
    });
  }
  bike(put, -2.6, -7.3, RED);
  bike(put, -2.6, -6.8, "#3a78d4");
  bike(put, 3.4, -7.3, "#4caf6a");

  // A few more townsfolk and pigeons, and litter on the sand.
  person(put, -4.5, -0.6, "+z", { top: "#6a4426", legs: "#3d3d4a", hair: "#c9ccd2" });
  person(put, -3.9, 2.1, "-z", FOLK[3]);
  person(put, 4.5, -0.6, "+z", FOLK[0]);
  person(put, 5.0, 2.1, "-z", FOLK[1]);
  person(put, -2.4, -0.4, "+x", FOLK[5]);
  person(put, 1.4, 6.6, "-x", FOLK[2], 1.0);
  person(put, 6.6, -2.0, "-z", FOLK[4]);
  for (const [x, z, d] of [[-1, 5, 1], [1.5, 5.5, -1], [-6, 6.5, 1], [6, -1.2, -1], [-2.5, -5.5, 1], [3, -5, -1]] as const) {
    pigeon(put, x, z, d);
  }
  for (let i = 0; i < 18; i++) {
    const x = -7 + hash(i, 4, 11) * 15;
    const z = -6 + hash(i, 5, 11) * 14;
    const c = ["#f4f2ea", "#d8c08c", "#9c7a4a"][i % 3];
    put(x, G, z, 0.12 + hash(i, 6, 11) * 0.08, 0.01, 0.1, c);
  }

  // ── Bins at the square's front: rubbish (the toy ball) and recycling (bottles). ──
  const bin = (x: number, z: number, color: string, fill: (inside: number) => void) => {
    const c = b.container(color === "#3b6e4a" ? "rubbish bin" : "recycling bin");
    const s = 0.62;
    const h = 0.8;
    c.body(x, G, z, s, 0.05, s, shade(color, -0.3));
    c.body(x, G, z - s / 2 + 0.03, s, h, 0.06, color);
    c.body(x, G, z + s / 2 - 0.03, s, h, 0.06, color);
    c.body(x - s / 2 + 0.03, G, z, 0.06, h, s - 0.12, color);
    c.body(x + s / 2 - 0.03, G, z, 0.06, h, s - 0.12, color);
    c.body(x, G + 0.55, z + s / 2, s * 0.6, 0.12, 0.02, WHITE);
    // The lid flips back on its hinge and stands up behind the bin.
    const lid = c.moving([0, 0.29, -0.34], [1, 10.33, 0.097]);
    lid(x, G + h, z, s + 0.04, 0.06, s + 0.04, shade(color, 0.15));
    fill(c.index);
  };
  bin(2.6, 8.1, "#3b6e4a", (inside) => {
    put(2.5, G + 0.05, 8.0, 0.4, 0.3, 0.4, "#e4e4e4");
    put(2.7, G + 0.35, 8.2, 0.16, 0.1, 0.14, "#e4e4e4");
    put(2.45, G + 0.35, 8.25, 0.2, 0.04, 0.06, "#f2d23a");
    const it = b.item("Toy ball", "A red-and-white ball, thrown out with the rubbish by someone who didn't look.", inside);
    const x = 2.55;
    const y = G + 0.35;
    const z = 7.95;
    it(x, y, z, 0.18, 0.09, 0.18, WHITE);
    it(x, y + 0.09, z, 0.18, 0.09, 0.18, RED);
    it(x, y + 0.08, z, 0.19, 0.02, 0.19, INK);
    it(x, y + 0.06, z + 0.09, 0.06, 0.06, 0.02, WHITE);
  });
  bin(3.35, 8.1, "#3a78d4", () => {
    for (const [dx, dz, c] of [[-0.12, -0.1, "#5ab06a"], [0.1, -0.05, "#bfe6ff"], [0, 0.12, "#8a5a32"]] as const) {
      put(3.35 + dx, G + 0.05, 8.1 + dz, 0.1, 0.32, 0.1, c);
      put(3.35 + dx, G + 0.37, 8.1 + dz, 0.05, 0.1, 0.05, c);
    }
  });

  // ── The post box (the key) ──
  {
    const c = b.container("post box");
    const x = 8.6;
    const z = 6.2;
    c.body(x, G, z, 0.4, 0.3, 0.35, IRON);
    c.body(x, G + 0.3, z, 0.6, 0.06, 0.5, RED);
    c.body(x, G + 0.3, z - 0.22, 0.6, 0.9, 0.06, RED);
    c.body(x - 0.27, G + 0.3, z, 0.06, 0.9, 0.5, RED);
    c.body(x + 0.27, G + 0.3, z, 0.06, 0.9, 0.5, RED);
    c.body(x, G + 0.3, z + 0.22, 0.6, 0.15, 0.06, RED);
    c.body(x, G + 1.2, z, 0.66, 0.1, 0.56, shade(RED, -0.25));
    c.body(x, G + 1.3, z, 0.4, 0.08, 0.36, shade(RED, -0.25));
    // The front door drops open on its bottom hinge, out into the square.
    const flap = c.moving([0, -0.35, 0.37], [1, 0.08, 15]);
    flap(x, G + 0.45, z + 0.225, 0.56, 0.75, 0.05, RED);
    for (const [dx, dz] of [[-0.1, -0.05], [0.1, -0.1]]) put(x + dx, G + 0.36, z + dz, 0.16, 0.012, 0.22, "#f4f2ea");
    const it = b.item("Brass key", "Posted by mistake, along with the morning's letters.", c.index);
    const ky = G + 0.38;
    const kz = z + 0.07;
    it(x - 0.08, ky, kz, 0.09, 0.02, 0.09, BRASS);
    it(x - 0.08, ky + 0.004, kz, 0.04, 0.02, 0.04, shade(BRASS, -0.45));
    it(x + 0.03, ky, kz, 0.14, 0.02, 0.03, BRASS);
    it(x + 0.08, ky, kz + 0.03, 0.025, 0.02, 0.04, BRASS);
    it(x + 0.03, ky, kz + 0.03, 0.025, 0.02, 0.04, BRASS);
  }

  // ── Parking: a red car, and a teal one with a boot that opens (the notebook) ──
  const carBody = (p: Put, x: number, z: number, color: string, withBoot: boolean) => {
    for (const wx of [x - 0.8, x + 0.8]) for (const s of [-1, 1]) p(wx, G, z + s * 0.58, 0.34, 0.34, 0.12, INK);
    p(x, G + 0.12, z, 2.3, 0.14, 1.1, INK);
    const front0 = withBoot ? x - 0.5 : x - 1.2;
    const len = x + 1.2 - front0;
    p(front0 + len / 2, G + 0.25, z, len, 0.45, 1.2, color);
    p(x + 0.15, G + 0.7, z, 1.3, 0.5, 1.1, GLASS);
    p(x + 0.15, G + 1.2, z, 1.36, 0.07, 1.16, color);
    p(x + 1.21, G + 0.4, z - 0.38, 0.03, 0.12, 0.2, "#fff3b0");
    p(x + 1.21, G + 0.4, z + 0.38, 0.03, 0.12, 0.2, "#fff3b0");
  };
  carBody(put, 12.4, 6.6, "#d8453a", false);
  put(11.19, G + 0.4, 6.22, 0.03, 0.12, 0.2, RED);
  put(11.19, G + 0.4, 6.98, 0.03, 0.12, 0.2, RED);
  {
    const c = b.container("car boot");
    const x = 12.4;
    const z = 9.6;
    const color = "#2b9c95";
    carBody(c.body, x, z, color, true);
    // The boot: an open tray behind the cabin, its lid hinged at the front edge.
    const bx = x - 0.85;
    c.body(bx, G + 0.25, z, 0.7, 0.05, 1.2, shade(color, -0.35));
    c.body(bx, G + 0.25, z - 0.575, 0.7, 0.45, 0.05, color);
    c.body(bx, G + 0.25, z + 0.575, 0.7, 0.45, 0.05, color);
    c.body(x - 1.175, G + 0.25, z, 0.05, 0.45, 1.2, color);
    c.body(x - 1.21, G + 0.4, z - 0.38, 0.03, 0.12, 0.2, RED);
    c.body(x - 1.21, G + 0.4, z + 0.38, 0.03, 0.12, 0.2, RED);
    const lid = c.moving([0.32, 0.36, 0], [0.083, 12, 1]);
    lid(bx, G + 0.7, z, 0.72, 0.06, 1.22, color);
    put(bx - 0.1, G + 0.3, z - 0.3, 0.3, 0.2, 0.2, RED);
    put(bx - 0.1, G + 0.5, z - 0.3, 0.12, 0.04, 0.04, IRON);
    put(bx + 0.15, G + 0.3, z + 0.35, 0.08, 0.28, 0.08, "#bfe6ff");
    const it = b.item("Green notebook", "Left in the boot of a parked car — not the red one.", c.index);
    it(bx - 0.05, G + 0.3, z + 0.08, 0.24, 0.04, 0.32, "#3f9a5a");
    it(bx - 0.05, G + 0.3, z + 0.08, 0.22, 0.034, 0.3, "#f4f2ea");
    it(bx - 0.05, G + 0.34, z + 0.08, 0.24, 0.006, 0.32, "#3f9a5a");
  }

  // ── Lamps (one with a coin on its cap), planters, pigeons ──
  lamp(put, -7.5, -6.6);
  lamp(put, -7.5, 8.6);
  lamp(put, 8.6, 8.6);
  lamp(put, 2.8, -6.6);
  b.coin(2.95, G + 2.7, -6.48);
  planter(put, -6.8, -6.4);
  planter(put, 4.0, -6.6);
  planter(put, -6.8, 8.2);
  planter(put, 6.4, 8.2);
  pigeon(put, 1.9, 2.6, -1);
  pigeon(put, -1.8, 2.9, 1);
  pigeon(put, 2.2, -1.6, 1);
  pigeon(put, -2.3, -1.4, -1);
  pigeon(put, 0.4, 3.0, 1);
  pigeon(put, -0.6, -1.7, -1);
  pigeon(put, -3.6, -7.4, 1);

  // ── People ──
  person(put, -4.5, -4.5, "+z", FOLK[0]);
  person(put, -4.1, -2.2, "-z", FOLK[1]);
  person(put, 4.5, -4.5, "+z", FOLK[2]);
  person(put, 5.2, -2.2, "-z", FOLK[3]);
  person(put, -4.5, 3.5, "+z", FOLK[4]);
  person(put, -4.9, 5.8, "-z", FOLK[5], 1.0);
  person(put, -4.2, 5.9, "-z", FOLK[1], 1.0);
  person(put, 4.5, 3.5, "+z", FOLK[3]);
  person(put, 4.0, 5.9, "-z", FOLK[0]);
  person(put, 7.2, -7.5, "+z", { top: WHITE, legs: INK, hair: "#2f2a26" });
  person(put, 2.0, 1.2, "-x", FOLK[4]);
  person(put, -9.2, 2.2, "+x", FOLK[2], 1.4, 0);
  person(put, 10.6, 8.3, "-x", FOLK[5]);

  // ── The park, front left ──
  {
    bench(put, -11.5, 4.0);
    bench(put, -11.5, 7.2);
    // A book left on the second bench — a decoy for the notebook.
    put(-11.2, 0.47, 7.2, 0.24, 0.05, 0.3, "#3a78d4");
    const it = b.item("Phone", "It slipped between the slats of a park bench, and fell to the grass beneath.");
    it(-11.3, 0, 4.0, 0.3, 0.03, 0.16, INK);
    it(-11.3, 0.03, 4.0, 0.25, 0.006, 0.12, WINDOW);
  }
  {
    // Tall grass you can part: two patches, one with the teddy in it.
    const patch = (cx: number, cz: number, cols: number, rows: number, fill?: (inside: number) => void) => {
      const c = b.container("tall grass");
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const dx = (i - (cols - 1) / 2) * 0.2;
          const dz = (j - (rows - 1) / 2) * 0.2;
          const h = 0.48 + hash(cx + i, cz + j, 5) * 0.14;
          const color = hash(cx + i, cz + j, 6) > 0.5 ? "#2a8239" : "#34964a";
          // Parting: each blade leans out from the middle and flattens down.
          const len = Math.hypot(dx, dz) || 1;
          const blade = c.moving([(dx / len) * 0.3, -h * 0.35, (dz / len) * 0.3], [1, 0.3, 1]);
          blade(cx + dx, 0, cz + dz, 0.2, h, 0.2, color);
        }
      }
      fill?.(c.index);
    };
    patch(-13.2, 9.6, 8, 6, (inside) => {
      const it = b.item("Teddy with a blue bow", "A toddler dropped it where the grass grows tall enough to hide in.", inside);
      teddy(it, -13.15, 0, 9.55, "#a0703e", "#3a78d4");
    });
    patch(-9.6, 11.4, 6, 5, () => {
      put(-9.6, 0, 11.4, 0.2, 0.12, 0.16, "#8a8f98");
      put(-9.4, 0, 11.3, 0.14, 0.08, 0.12, "#9aa0ab");
    });
    // Picnic: a checked blanket, a basket, a thermos.
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 4; j++) put(-12.0 + i * 0.32, 0, 12.0 + j * 0.32, 0.32, 0.02, 0.32, (i + j) % 2 ? WHITE : RED);
    }
    put(-11.6, 0.02, 12.4, 0.5, 0.3, 0.36, "#b8843e");
    put(-11.6, 0.32, 12.4, 0.05, 0.2, 0.36, "#8a5e2a");
    put(-10.9, 0.02, 12.6, 0.12, 0.34, 0.12, "#3a78d4");
    tree(grass, -9.4, 0.8, 1.3, 1);
    tree(grass, -13.6, 2.2, 1.2, 2);
    tree(grass, -13.9, 6.0, 1.45, 3);
    tree(grass, -9.1, 9.0, 1.1, 4);
    for (const [x, z] of [[-10.5, 1.8], [-12.6, 5.7], [-9.0, 6.0], [-12.0, 10.5], [-14.4, 11.6], [-9.6, 13.0]]) flowers(grass, x, z, x * z);
    for (const [x, z] of [[-14.4, 4.4], [-10.0, 5.6], [-12.8, 8.0]]) tallGrass(grass, x, z, x + z);
  }

  // ── Laundry line on the left, by the house (the scarf) ──
  {
    const x = -13.0;
    for (const z of [-6.6, -2.4]) {
      put(x, 0, z, 0.12, 1.75, 0.12, "#8a8f98");
      put(x, 1.7, z, 0.12, 0.06, 0.4, "#8a8f98");
    }
    put(x, 1.68, -4.5, 0.03, 0.03, 4.2, "#e8e8e8");
    const hang = (z: number, w: number, h: number, stripe: (k: number) => string, bands: number) => {
      for (let k = 0; k < bands; k++) put(x, 1.68 - (h / bands) * (k + 1), z, 0.05, h / bands, w, stripe(k));
      put(x, 1.64, z - w / 2 + 0.05, 0.07, 0.08, 0.04, WOOD);
      put(x, 1.64, z + w / 2 - 0.05, 0.07, 0.08, 0.04, WOOD);
    };
    hang(-6.0, 0.55, 0.6, () => WHITE, 1);
    put(x, 1.38, -6.0 - 0.36, 0.05, 0.2, 0.18, WHITE);
    put(x, 1.38, -6.0 + 0.36, 0.05, 0.2, 0.18, WHITE);
    hang(-5.4, 0.12, 0.3, () => "#8a8f98", 1);
    hang(-5.2, 0.12, 0.3, () => "#8a8f98", 1);
    hang(-4.7, 0.55, 0.7, (k) => (k % 2 ? WHITE : "#3a78d4"), 7);
    hang(-3.45, 0.5, 0.78, (k) => (k === 2 ? WHITE : "#f29cc0"), 6);
    // A checked tablecloth: red and white, like the scarf, but square.
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) put(x, 1.68 - 0.13 * (j + 1), -2.9 + (i - 1.5) * 0.13, 0.05, 0.13, 0.13, (i + j) % 2 ? WHITE : RED);
    }
    const it = b.item("Striped scarf", "Washed by mistake and hung out with a stranger's laundry. Red and white, and much longer than it is wide.");
    for (let k = 0; k < 10; k++) it(x, 1.68 - 0.085 * (k + 1), -4.05, 0.05, 0.085, 0.16, k % 2 ? WHITE : RED);
    it(x, 1.68 - 0.85 - 0.06, -4.05, 0.05, 0.06, 0.14, shade(RED, -0.15));
  }

  // ── Edges: trees round the back and sides, a picket fence along the front ──
  for (let x = -14.5; x <= 14.6; x += 1.45) tree(grass, x, -13.2 + hash(x, 1, 7) * 0.3, 1.3 + hash(x, 2, 7) * 0.4, x);
  for (let z = -11.6; z <= 12; z += 1.45) {
    tree(grass, -15.0, z, 1.25 + hash(z, 3, 7) * 0.4, z);
    if (z < 2 || z > 12.5) tree(grass, 15.0, z, 1.25 + hash(z, 4, 7) * 0.4, z + 50);
  }
  for (let z = 2.6; z <= 12.5; z += 0.9) flowers(grass, 15.1, z, z);
  pickets(grass, -15.3, halfD - 0.3, -1.0, halfD - 0.3, FENCE);
  pickets(grass, 1.0, halfD - 0.3, 15.3, halfD - 0.3, FENCE);
  for (const [x, z] of [[-3.0, -11.6], [3.6, -12.0], [12.4, -11.7], [11.6, -3.0], [12.8, 0.6], [-10.0, -10.0]]) {
    flowers(grass, x, z, x - z);
  }
  for (const [x, z] of [[11.0, -1.0], [13.5, -6.0], [-11.0, -12.0]]) tallGrass(grass, x, z, x);

  // Items' centres, from their boxes.
  const centre = (kind: SeekTag["kind"], index: number) => {
    const own = b.blocks.filter((k) => k.tag?.kind === kind && k.tag.index === index);
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const k of own) {
      const half = [k.sx / 2, k.sy / 2, k.sz / 2];
      [k.x, k.y, k.z].forEach((v, a) => {
        lo[a] = Math.min(lo[a], v - half[a]);
        hi[a] = Math.max(hi[a], v + half[a]);
      });
    }
    return { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2 };
  };

  return {
    title: "Market Day",
    difficulty: "Hard",
    blocks: b.blocks,
    items: b.items.map((it, i) => ({ ...it, ...centre("item", i) })),
    coins: b.coins.map((c, i) => ({ ...c, ...centre("coin", i) })),
    containers: b.containers,
    halfW,
    halfD,
    radius: Math.max(halfW, halfD),
  };
}
