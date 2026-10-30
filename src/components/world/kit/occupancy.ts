import * as THREE from "three";
import { G, type Prop } from "@/lib/world";

// ── What's standing where ───────────────────────────────────────────────────
// A top-down grid of the ground, so something dragged round the town can tell
// whether it fits. Testing rays against the merged lots on every pointer move
// would mean every triangle of every lot, each time; this looks at them once.

const CELL = 0.2;
/** Anything lower than this above a lot's surface can be stood on: paths, tufts, flowers. */
const TALL = 0.3;

const footprints = new WeakMap<THREE.BufferGeometry, Int16Array>();

/** The cells under anything tall in a merged lot, as (x, z) pairs from the lot's origin. Lots are shared, so this is kept. */
function tallCells(geometry: THREE.BufferGeometry) {
  const known = footprints.get(geometry);
  if (known) return known;
  const position = geometry.attributes.position.array;
  const seen = new Set<number>();
  const pack = (ix: number, iz: number) => (ix + 512) * 1024 + (iz + 512);
  for (let i = 0; i + 8 < position.length; i += 9) {
    if (Math.max(position[i + 1], position[i + 4], position[i + 7]) < G + TALL) continue;
    const ix0 = Math.floor(Math.min(position[i], position[i + 3], position[i + 6]) / CELL);
    const ix1 = Math.floor(Math.max(position[i], position[i + 3], position[i + 6]) / CELL);
    const iz0 = Math.floor(Math.min(position[i + 2], position[i + 5], position[i + 8]) / CELL);
    const iz1 = Math.floor(Math.max(position[i + 2], position[i + 5], position[i + 8]) / CELL);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) seen.add(pack(ix, iz));
  }
  const cells = new Int16Array(seen.size * 2);
  let n = 0;
  for (const key of seen) {
    cells[n++] = Math.floor(key / 1024) - 512;
    cells[n++] = (key % 1024) - 512;
  }
  footprints.set(geometry, cells);
  return cells;
}

export interface Occupancy {
  /** Whether a rectangle of half-size (hx, hz) centred on (x, z) is on the ground and clear of everything. */
  free: (x: number, z: number, hx: number, hz: number) => boolean;
}

interface OccupancyInput {
  halfW: number;
  halfD: number;
  lots: { x: number; z: number; geometry: THREE.BufferGeometry }[];
  props: Prop[];
  /** Anyone else who stands or paces on the ground: [x, z, half-width along x, half-depth along z]. */
  others: [number, number, number, number][];
}

export function buildOccupancy({ halfW, halfD, lots, props, others }: OccupancyInput): Occupancy {
  const cols = Math.ceil((halfW * 2) / CELL) + 1;
  const rows = Math.ceil((halfD * 2) / CELL) + 1;
  const grid = new Uint8Array(cols * rows);
  const col = (x: number) => Math.floor((x + halfW) / CELL);
  const row = (z: number) => Math.floor((z + halfD) / CELL);
  const stamp = (x0: number, z0: number, x1: number, z1: number) => {
    const c1 = Math.min(cols - 1, col(x1));
    const r1 = Math.min(rows - 1, row(z1));
    for (let r = Math.max(0, row(z0)); r <= r1; r++) grid.fill(1, r * cols + Math.max(0, col(x0)), r * cols + c1 + 1);
  };

  for (const { x, z, geometry } of lots) {
    const cells = tallCells(geometry);
    for (let i = 0; i < cells.length; i += 2) {
      const cx = x + cells[i] * CELL;
      const cz = z + cells[i + 1] * CELL;
      stamp(cx, cz, cx + CELL, cz + CELL);
    }
  }
  for (const p of props) {
    if (p.kind === "fence") stamp(Math.min(p.x, p.x1) - 0.1, Math.min(p.z, p.z1) - 0.1, Math.max(p.x, p.x1) + 0.1, Math.max(p.z, p.z1) + 0.1);
    else if (p.kind === "tree") stamp(p.x - 0.7 * p.s, p.z - 0.7 * p.s, p.x + 0.7 * p.s, p.z + 0.7 * p.s);
    else if (p.kind === "bush") stamp(p.x - 0.5 * p.s, p.z - 0.4 * p.s, p.x + 0.5 * p.s, p.z + 0.4 * p.s);
    else if (p.kind === "signpost") stamp(p.x - 0.35, p.z - 0.1, p.x + 0.35, p.z + 0.15);
    else if (p.kind === "tallGrass") stamp(p.x - 0.3, p.z - 0.3, p.x + 0.3, p.z + 0.3);
  }
  for (const [x, z, hx, hz] of others) stamp(x - hx, z - hz, x + hx, z + hz);

  return {
    free: (x, z, hx, hz) => {
      if (Math.abs(x) + hx > halfW || Math.abs(z) + hz > halfD) return false;
      const c0 = col(x - hx);
      const c1 = col(x + hx);
      for (let r = row(z - hz); r <= row(z + hz); r++) {
        for (let c = c0; c <= c1; c++) if (grid[r * cols + c]) return false;
      }
      return true;
    },
  };
}
