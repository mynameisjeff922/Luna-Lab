/**
 * Money Island — turns balances and category totals into a little voxel town.
 *
 * Plain data, no three.js and no "use client": the scene renders whatever
 * this produces as unit boxes, and the page's HTML panel reads the same
 * `Building` list, so the 3D view and the text can't disagree.
 *
 * Coordinates: x runs left→right, z runs back→front (towards the camera),
 * y is up with the grass surface at 0. One unit = one terrain tile.
 */
import {
  condenseCategories,
  type AssetBalance,
  type CategorySpending,
  type SubCategoryAmount,
} from "@/lib/finance";
import { CATEGORY_PALETTES } from "@/lib/insights-colors";

export type BuildingKind = "vault" | "income" | "expense";

export interface Building {
  id: string;
  kind: BuildingKind;
  name: string;
  amount: number;
  /** Share of total income, total spending, or total positive balances. Null for an account in debt. */
  share: number | null;
  color: string;
  /** Subcategories; for a folded "Other", the categories it folded. */
  subs: SubCategoryAmount[];
  x: number;
  z: number;
  height: number;
}

/** One box. Position is the box's centre. `building` indexes `World.buildings`; decoration has none. */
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

export interface World {
  buildings: Building[];
  /** Building parts, one instanced mesh, pickable. */
  blocks: Block[];
  /** Island, roads and trees — one instanced mesh, static. */
  terrain: Block[];
  clouds: Block[];
  /** Half-extent of the island, for camera framing and the shadow frustum. */
  radius: number;
}

// Categories beyond these fold into "Other", so the town stays readable.
const MAX_INCOME = 6;
const MAX_EXPENSE = 9;

/** Distance between plot centres. Every building's footprint stays under this. */
const SPACING = 3;

const VAULT_BAND = "#1e3a6e";
const VAULT_BODY = "#e9edf5";
const VAULT_DEBT_BODY = "#f6d6d6";
const GOLD = "#f2c14e";
const STONE = "#c9c4b8";
const DOOR = "#5a4632";
const WINDOW = "#fdf6dc";
const GRASS = ["#9fd38a", "#93cb7e", "#a8d993"];
const PATH = "#e8dcc0";
const DIRT = ["#b98b5e", "#a87c52"];
const ROCK = ["#9a948a", "#8a8479"];
const LEAVES = ["#6fb36a", "#5ea65c", "#7cbf6f"];
const TRUNK = "#8a6440";
const CLOUD = "#ffffff";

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

/** Deterministic 0–1 noise per tile, so the island looks the same on every load. */
function hash(x: number, z: number, seed = 0): number {
  const s = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Square-root scale: small amounts stay visible beside a big one, order is preserved. */
function scaled(amount: number, max: number, lo: number, hi: number): number {
  if (max <= 0) return lo;
  return lo + (hi - lo) * Math.sqrt(Math.max(0, amount) / max);
}

/** Windows on the front (+z) face: one row per storey, as many columns as fit. */
function windows(x: number, z: number, width: number, height: number, from: number, building: number): Block[] {
  const out: Block[] = [];
  const cols = Math.max(1, Math.floor(width / 0.55));
  const rows = Math.floor((height - from - 0.2) / 0.7);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push({
        x: x - width / 2 + (width / cols) * (c + 0.5),
        y: from + 0.45 + r * 0.7,
        z,
        sx: 0.24,
        sy: 0.3,
        sz: 0.06,
        color: WINDOW,
        building,
      });
    }
  }
  return out;
}

function vaultBlocks(b: Building, index: number): Block[] {
  const w = 1.7;
  const inDebt = b.amount < 0;
  const body = inDebt ? VAULT_DEBT_BODY : VAULT_BODY;
  const band = inDebt ? "#b83636" : VAULT_BAND;
  const out: Block[] = [
    { x: b.x, y: 0.1, z: b.z, sx: w + 0.5, sy: 0.2, sz: w + 0.5, color: STONE, building: index },
    { x: b.x, y: 0.2 + b.height / 2, z: b.z, sx: w, sy: b.height, sz: w, color: body, building: index },
    // Door, centred on the front face.
    { x: b.x, y: 0.55, z: b.z + w / 2 + 0.02, sx: 0.5, sy: 0.7, sz: 0.06, color: DOOR, building: index },
  ];
  // A band every storey — reads as a stack of vault floors.
  for (let y = 1.1; y < b.height; y += 1.1) {
    out.push({ x: b.x, y: 0.2 + y, z: b.z, sx: w + 0.12, sy: 0.14, sz: w + 0.12, color: band, building: index });
  }
  const top = 0.2 + b.height;
  out.push({ x: b.x, y: top + 0.1, z: b.z, sx: w + 0.2, sy: 0.2, sz: w + 0.2, color: band, building: index });
  // Gold on the roof for money in the bank; nothing to show for a debt.
  if (!inDebt) {
    out.push({ x: b.x, y: top + 0.45, z: b.z, sx: 0.7, sy: 0.5, sz: 0.7, color: GOLD, building: index });
  }
  return out;
}

function producerBlocks(b: Building, index: number, width: number): Block[] {
  const d = width * 0.8;
  const roof = shade(b.color, -0.3);
  return [
    { x: b.x, y: 0.1, z: b.z, sx: width + 0.4, sy: 0.2, sz: d + 0.4, color: STONE, building: index },
    { x: b.x, y: 0.2 + b.height / 2, z: b.z, sx: width, sy: b.height, sz: d, color: b.color, building: index },
    { x: b.x, y: 0.2 + b.height + 0.1, z: b.z, sx: width + 0.15, sy: 0.2, sz: d + 0.15, color: roof, building: index },
    // Chimney at the back corner — the "producing" read.
    {
      x: b.x + width / 2 - 0.3,
      y: 0.2 + b.height + 0.5,
      z: b.z - d / 2 + 0.3,
      sx: 0.36,
      sy: 1,
      sz: 0.36,
      color: "#8f8a80",
      building: index,
    },
    { x: b.x - width / 4, y: 0.55, z: b.z + d / 2 + 0.02, sx: 0.45, sy: 0.7, sz: 0.06, color: DOOR, building: index },
    ...windows(b.x, b.z + d / 2 + 0.02, width, b.height, 0.6, index),
  ];
}

function shopBlocks(b: Building, index: number, width: number): Block[] {
  const d = width * 0.85;
  const roof = shade(b.color, -0.35);
  const out: Block[] = [
    { x: b.x, y: 0.1, z: b.z, sx: width + 0.4, sy: 0.2, sz: d + 0.4, color: STONE, building: index },
    { x: b.x, y: 0.2 + b.height / 2, z: b.z, sx: width, sy: b.height, sz: d, color: b.color, building: index },
    // Striped awning over the shop door.
    { x: b.x, y: 1.05, z: b.z + d / 2 + 0.18, sx: width * 0.8, sy: 0.1, sz: 0.36, color: "#ffffff", building: index },
    { x: b.x, y: 0.55, z: b.z + d / 2 + 0.02, sx: 0.45, sy: 0.7, sz: 0.06, color: DOOR, building: index },
    ...windows(b.x, b.z + d / 2 + 0.02, width, b.height, 1.2, index),
  ];
  // Stepped roof, narrowing towards the ridge — the blocky gable.
  const top = 0.2 + b.height;
  [1.05, 0.7, 0.35].forEach((f, step) => {
    out.push({ x: b.x, y: top + 0.12 + step * 0.24, z: b.z, sx: width * f, sy: 0.24, sz: d + 0.1, color: roof, building: index });
  });
  return out;
}

/** `count` plot centres in a grid of `cols` columns, filling row by row. */
function grid(count: number, cols: number, place: (col: number, row: number) => [number, number]): [number, number][] {
  return Array.from({ length: count }, (_, i) => place(i % cols, Math.floor(i / cols)));
}

export function buildWorld(
  assets: AssetBalance[],
  income: CategorySpending[],
  expenses: CategorySpending[],
): World {
  const buildings: Building[] = [];

  // Vaults: the back of the island, centred, rows running away from the camera.
  // An account at exactly zero is a closed one — no tower for it.
  const accounts = assets.filter((a) => Math.abs(a.balance) >= 1);
  const positiveTotal = accounts.reduce((sum, a) => sum + Math.max(0, a.balance), 0);
  const maxBalance = Math.max(0, ...accounts.map((a) => Math.abs(a.balance)));
  const vaultCols = accounts.length <= 4 ? Math.max(1, accounts.length) : Math.ceil(accounts.length / 2);
  grid(accounts.length, vaultCols, (c, r) => [(c - (vaultCols - 1) / 2) * SPACING, -2.5 - r * SPACING]).forEach(
    ([x, z], i) => {
      const a = accounts[i];
      buildings.push({
        id: `vault:${a.asset}`,
        kind: "vault",
        name: a.asset,
        amount: a.balance,
        share: a.balance > 0 && positiveTotal > 0 ? a.balance / positiveTotal : null,
        color: a.balance < 0 ? CATEGORY_PALETTES.red[0] : VAULT_BAND,
        subs: [],
        x,
        z,
        // A debt gets a stub, not a tower — height is wealth.
        height: a.balance < 0 ? 0.9 : scaled(a.balance, maxBalance, 1.2, 7.5),
      });
    },
  );

  // Income and spending share one scale, so a salary dwarfs a coffee habit honestly.
  const inc = condenseCategories(income, MAX_INCOME);
  const exp = condenseCategories(expenses, MAX_EXPENSE);
  const maxFlow = Math.max(0, ...inc.map((c) => c.amount), ...exp.map((c) => c.amount));
  const totalIncome = income.reduce((sum, c) => sum + c.amount, 0);
  const totalExpense = expenses.reduce((sum, c) => sum + c.amount, 0);

  // Producers: front-left, two columns out from the central road.
  grid(inc.length, 2, (c, r) => [-2.2 - c * SPACING, 2.3 + r * SPACING]).forEach(([x, z], i) => {
    const c = inc[i];
    buildings.push({
      id: `income:${c.category}`,
      kind: "income",
      name: c.category,
      amount: c.amount,
      share: totalIncome > 0 ? c.amount / totalIncome : null,
      color: CATEGORY_PALETTES.blue[i % CATEGORY_PALETTES.blue.length],
      subs: c.subs,
      x,
      z,
      height: scaled(c.amount, maxFlow, 0.9, 3.8),
    });
  });

  // Districts: front-right, three columns.
  grid(exp.length, 3, (c, r) => [2.2 + c * SPACING, 2.3 + r * SPACING]).forEach(([x, z], i) => {
    const c = exp[i];
    buildings.push({
      id: `expense:${c.category}`,
      kind: "expense",
      name: c.category,
      amount: c.amount,
      share: totalExpense > 0 ? c.amount / totalExpense : null,
      color: CATEGORY_PALETTES.red[i % CATEGORY_PALETTES.red.length],
      subs: c.subs,
      x,
      z,
      height: scaled(c.amount, maxFlow, 0.8, 3.2),
    });
  });

  // Centre the town on the origin. Roads sit at x = 0 and z = 0 before the shift.
  const xs = buildings.map((b) => b.x);
  const zs = buildings.map((b) => b.z);
  const minX = Math.min(-SPACING, ...xs);
  const maxX = Math.max(SPACING, ...xs);
  const minZ = Math.min(-SPACING, ...zs);
  const maxZ = Math.max(SPACING, ...zs);
  const cx = Math.round((minX + maxX) / 2);
  const cz = Math.round((minZ + maxZ) / 2);
  for (const b of buildings) {
    b.x -= cx;
    b.z -= cz;
  }
  const roadX = -cx;
  const roadZ = -cz;

  const blocks: Block[] = [];
  buildings.forEach((b, i) => {
    if (b.kind === "vault") blocks.push(...vaultBlocks(b, i));
    else if (b.kind === "income") blocks.push(...producerBlocks(b, i, scaled(b.amount, maxFlow, 1.3, 2.3)));
    else blocks.push(...shopBlocks(b, i, scaled(b.amount, maxFlow, 1.1, 2.2)));
  });

  // The island: a rounded slab that tapers underneath into a floating rock.
  const a = (maxX - minX) / 2 + 3.5;
  const bz = (maxZ - minZ) / 2 + 3.5;
  const inside = (x: number, z: number, shrink: number) =>
    Math.pow(Math.abs(x) / (a * shrink), 2.6) + Math.pow(Math.abs(z) / (bz * shrink), 2.6) <= 1;
  const occupied = (x: number, z: number) => buildings.some((b) => Math.abs(b.x - x) < 1.7 && Math.abs(b.z - z) < 1.7);
  const isRoad = (x: number, z: number) =>
    (Math.abs(x - roadX) < 0.6 && z > roadZ - 0.6) || Math.abs(z - roadZ) < 0.6;

  const terrain: Block[] = [];
  const reach = Math.ceil(Math.max(a, bz)) + 1;
  for (let x = -reach; x <= reach; x++) {
    for (let z = -reach; z <= reach; z++) {
      // A little edge noise so the outline isn't a perfect lozenge.
      const wobble = 0.94 + hash(x, z) * 0.1;
      if (!inside(x, z, wobble)) continue;
      const road = isRoad(x, z);
      terrain.push({
        x,
        y: -0.5,
        z,
        sx: 1,
        sy: 1,
        sz: 1,
        color: road ? PATH : GRASS[Math.floor(hash(x, z, 1) * GRASS.length)],
      });

      // Layers underneath, shrinking: dirt first, then rock, down to a point.
      for (let k = 1; k <= 6; k++) {
        const shrink = wobble * (1 - k * 0.15) + (hash(x, z, k + 2) - 0.5) * 0.12;
        if (shrink <= 0 || !inside(x, z, shrink)) break;
        const palette = k <= 2 ? DIRT : ROCK;
        terrain.push({ x, y: -0.5 - k, z, sx: 1, sy: 1, sz: 1, color: palette[Math.floor(hash(x, z, k) * palette.length)] });
      }

      // Trees on free grass, thinning out towards the middle of town.
      if (!road && !occupied(x, z) && inside(x, z, 0.92) && hash(x, z, 9) < 0.16) {
        const leaves = LEAVES[Math.floor(hash(x, z, 10) * LEAVES.length)];
        const tall = 0.8 + hash(x, z, 11) * 0.5;
        terrain.push(
          { x, y: tall / 2, z, sx: 0.22, sy: tall, sz: 0.22, color: TRUNK },
          { x, y: tall + 0.3, z, sx: 0.8, sy: 0.65, sz: 0.8, color: leaves },
          { x, y: tall + 0.8, z, sx: 0.45, sy: 0.4, sz: 0.45, color: shade(leaves, 0.12) },
        );
      }
    }
  }

  // A few clouds drifting around the island's waist.
  const radius = Math.max(a, bz);
  const clouds: Block[] = [];
  [
    [-1.25, -2.5, 0.2],
    [1.2, -3.5, -0.6],
    [0.3, -1.5, 1.25],
    [-0.9, 1.5, -1.2],
  ].forEach(([fx, y, fz], i) => {
    const x = fx * radius;
    const z = fz * radius;
    const w = 2 + hash(i, 3) * 1.5;
    clouds.push(
      { x, y, z, sx: w, sy: 0.6, sz: w * 0.6, color: CLOUD },
      { x: x + w * 0.2, y: y + 0.45, z, sx: w * 0.55, sy: 0.5, sz: w * 0.4, color: CLOUD },
    );
  });

  return { buildings, blocks, terrain, clouds, radius };
}
