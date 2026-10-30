import * as THREE from "three";
import { G, LOT_D, LOT_W, SIDEWALK, shade } from "@/lib/world";
import {
  B,
  Bb,
  ball,
  coneGeo,
  cyl,
  cylinderGeo,
  forMerge,
  grp,
  plainBox,
  put,
  rbox,
  rnd,
  type Group,
} from "./core";

// ── The kit's parts, ported from docs/mockups/money-town-buildings.html ─────
// Every part is built facing +z (the street) at the lot's origin, y = 0 on
// the lot surface, the way the mockup drew them.

export const LAWN = "#55903f";
export const PATH = "#ecd6a4";
export const GLASS = "#86c3ee";
export const WHITE = "#ffffff";
export const GOLD = "#f2c14e";
export const TIMBER = "#7a4e2c";
export const LEAF = ["#2f8a3e", "#3a9a48", "#4cad55"];
export const FLOWER = ["#f05a3c", "#f8d238", "#5a86f0", "#f59ac5"];
export const LAMP = "#ffe7a3";
export const WATER = "#6ec6f0";
export const IRON = "#2f3440";
export const STONE_STEP = "#cfc8ba";

/** The front edge of every lot, in lot coordinates. */
export const FRONT = LOT_D / 2;

/** The lot plate: a rounded slab whose top is the lot surface. Part of the lot's mesh, so tapping the yard selects it. */
export function plate(g: Group, color: string) {
  B(g, LOT_W, 0.16, LOT_D, color, 0, G - 0.08, 0, 0.06);
}

/** The front path's last stretch, across the verge to the street (on the grass, outside the lot; `g` is the lot's root). */
export function vergePath(g: Group, x: number, w: number, color = PATH) {
  Bb(g, w, 0.035, SIDEWALK, color, x, 0, FRONT + SIDEWALK / 2, 0.012);
}

// ── Roofs: shingle tiles laid in staggered rows down both slopes ──

const TILE_W = 0.31;

interface RoofOptions {
  x?: number;
  y: number;
  z?: number;
  w: number;
  d: number;
  h: number;
  color: string;
  /** Overhang past the walls. */
  oh?: number;
  /** Fill the gable ends with this wall colour (a roof on a house rather than a porch canopy). */
  wall?: string | null;
  trim?: string;
}

/** A gable roof along x: a dark core, staggered tiles down both slopes, a ridge roll and barge boards. */
export function roof(g: Group, { x = 0, y, z = 0, w, d, h, color, oh = 0.32, wall = null, trim = WHITE }: RoofOptions) {
  const D = d / 2 + oh;
  const W = w + 2 * oh;
  const L = Math.hypot(h, D);
  const a = Math.atan2(h, D);
  const y0 = y - (oh * h) / D;
  if (wall) {
    const s = new THREE.Shape();
    s.moveTo(-d / 2, 0);
    s.lineTo(d / 2, 0);
    s.lineTo(0, y0 + h - y);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: w - 0.02, bevelEnabled: false });
    geo.translate(0, 0, -(w - 0.02) / 2);
    geo.rotateY(Math.PI / 2);
    put(g, forMerge(geo), wall, x, y, z);
  }
  const s2 = new THREE.Shape();
  s2.moveTo(-D, 0);
  s2.lineTo(D, 0);
  s2.lineTo(0, h);
  s2.closePath();
  const depth = wall ? w - 0.04 : W - 0.06;
  const core = new THREE.ExtrudeGeometry(s2, { depth, bevelEnabled: false });
  core.translate(0, 0, -depth / 2);
  core.rotateY(Math.PI / 2);
  put(g, forMerge(core), shade(color, -0.35), x, y0 - 0.02, z);

  // A solid deck under the tiles on each slope, so nothing shows through
  // under the overhang, where the core stops at the walls.
  for (const side of [1, -1]) put(g, plainBox(W, 0.03, L), shade(color, -0.35), x, y0 + h / 2, z + (side * D) / 2, side * a);

  const rows = Math.max(3, Math.round(L / 0.19));
  for (const side of [1, -1]) {
    for (let i = 0; i < rows; i++) {
      const t = (i + 0.5) / rows;
      const zz = side * D * (1 - t);
      const yy = y0 + h * t;
      const nz = (side * h) / L;
      const ny = D / L;
      // Every row runs edge to edge: a staggered row starts on a half tile and
      // the last tile is cut to fit, so the ends of the rows leave no notches.
      let x0 = -W / 2;
      for (let j = 0; x0 < W / 2 - 0.01; j++) {
        const width = Math.min(j === 0 && i % 2 ? TILE_W / 2 : TILE_W, W / 2 - x0);
        const tint = shade(color, (rnd() - 0.6) * 0.16 - (rows - i) * 0.006);
        put(g, plainBox(width + 0.03, 0.05, 0.3), tint, x + x0 + width / 2, yy + ny * 0.045, z + zz + nz * 0.045, side * a);
        x0 += width;
      }
    }
  }
  put(g, cylinderGeo(0.09, 0.09, W + 0.06, 12), shade(color, -0.4), x, y0 + h + 0.05, z, 0, 0, Math.PI / 2);
  for (const sx of [-1, 1]) {
    for (const side of [1, -1]) {
      put(g, rbox(0.07, 0.1, L + 0.04, 0.02), trim, x + sx * (W / 2 + 0.03), y0 + h / 2 + (D / L) * 0.08, z + (side * D) / 2 + ((side * h) / L) * 0.08, side * a);
    }
  }
  for (const side of [1, -1]) B(g, W, 0.08, 0.07, trim, x, y0 + 0.03, z + side * (D + 0.01), 0.02);
}

// ── Walls, stone foundations, timber ──

/** Two courses of irregular stones along one face, at the foot of a wall. */
export function stoneFace(g: Group, cx: number, cz: number, width: number, ry: number, y0 = 0, hgt = 0.36) {
  const o = grp(g, cx, y0, cz, ry);
  for (let row = 0; row < 2; row++) {
    let x = -width / 2 + (row ? 0.14 : 0);
    while (x < width / 2 - 0.05) {
      // Widths come in 2cm steps, so the town shares a handful of stone shapes instead of one per stone.
      const wv = Math.round(Math.min(0.22 + rnd() * 0.22, width / 2 - x) * 50) / 50;
      if (wv > 0.07) B(o, wv - 0.035, hgt / 2 - 0.035, 0.08, shade("#a9a296", (rnd() - 0.5) * 0.22), x + wv / 2, row * (hgt / 2) + hgt / 4, 0.03, 0.03);
      x += wv;
    }
  }
}

interface WallOptions {
  x?: number;
  z?: number;
  w: number;
  d: number;
  h: number;
  c: string;
  y0?: number;
  stone?: boolean;
  corners?: boolean;
}

/** A block of walls on a stone foundation, with darker corner posts. */
export function walls(g: Group, { x = 0, z = 0, w, d, h, c, y0 = 0, stone = true, corners = true }: WallOptions) {
  Bb(g, w, h, d, c, x, y0, z, 0.06);
  if (stone) {
    stoneFace(g, x, z + d / 2, w, 0, y0);
    stoneFace(g, x, z - d / 2, w, Math.PI, y0);
    stoneFace(g, x - w / 2, z, d, -Math.PI / 2, y0);
    stoneFace(g, x + w / 2, z, d, Math.PI / 2, y0);
  }
  if (corners) {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) Bb(g, 0.14, h - 0.36, 0.14, shade(c, -0.12), x + (sx * w) / 2, y0 + 0.36, z + (sz * d) / 2, 0.04);
    }
  }
}

export function beam(g: Group, x0: number, y0: number, x1: number, y1: number, z: number, c = TIMBER) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  put(g, rbox(len, 0.1, 0.07, 0.02), c, (x0 + x1) / 2, (y0 + y1) / 2, z, 0, 0, Math.atan2(y1 - y0, x1 - x0));
}

// ── Windows and doors (built facing +z, turned with ry) ──

interface WindowOptions {
  w?: number;
  h?: number;
  ry?: number;
  /** Shutter colour; none without. */
  shut?: string | null;
  /** A flower box under the sill. */
  box?: boolean;
  arch?: boolean;
}

/** A white-framed window, glass split by a cross, a sill; shutters, flower box or arch optional. */
export function win(g: Group, x: number, y: number, z: number, { w = 0.6, h = 0.72, ry = 0, shut = null, box = false, arch = false }: WindowOptions = {}) {
  const o = grp(g, x, y, z, ry);
  B(o, w + 0.14, h + 0.14, 0.08, WHITE, 0, 0, 0, 0.03);
  B(o, w, h, 0.06, GLASS, 0, 0, 0.03, 0.02, 1);
  B(o, 0.045, h, 0.04, WHITE, 0, 0, 0.07, 0.01);
  B(o, w, 0.045, 0.04, WHITE, 0, h * 0.08, 0.07, 0.01);
  if (arch) {
    put(o, cylinderGeo(w / 2 + 0.07, w / 2 + 0.07, 0.08, 20, -Math.PI / 2, Math.PI), WHITE, 0, h / 2, 0, Math.PI / 2);
  }
  B(o, w + 0.28, 0.07, 0.2, "#efebe2", 0, -h / 2 - 0.1, 0.07, 0.02);
  if (shut) {
    for (const s of [-1, 1]) {
      const sx = s * (w / 2 + w * 0.22 + 0.1);
      B(o, w * 0.44, h + 0.1, 0.05, shut, sx, 0, 0.02, 0.02);
      for (let k = -1; k <= 1; k++) B(o, w * 0.34, 0.03, 0.02, shade(shut, -0.28), sx, k * h * 0.28, 0.055, 0.005);
    }
  }
  if (box) {
    B(o, w + 0.14, 0.16, 0.2, "#8a5530", 0, -h / 2 - 0.23, 0.14, 0.03);
    for (let k = 0; k < 5; k++) {
      const fx = -w / 2 + 0.06 + (k * (w - 0.12)) / 4;
      ball(o, 0.065, "#3a9a48", fx, -h / 2 - 0.13, 0.13, 8);
      ball(o, 0.055, FLOWER[k % 4], fx + 0.02, -h / 2 - 0.08, 0.2, 8);
    }
  }
  return o;
}

interface DoorOptions {
  c?: string;
  w?: number;
  h?: number;
  ry?: number;
  y0?: number;
  lamp?: boolean;
  double?: boolean;
  step?: boolean;
  /** Glass doors light up at night, like windows. */
  glass?: boolean;
}

/** A panelled door in a white frame on a stone step, a brass knob, and a wall lantern beside it. */
export function door(g: Group, x: number, z: number, { c = "#9a5a30", w = 0.72, h = 1.28, ry = 0, y0 = 0, lamp = true, double = false, step = true, glass = false }: DoorOptions = {}) {
  const o = grp(g, x, y0, z, ry);
  if (step) Bb(o, w + 0.42, 0.08, 0.46, STONE_STEP, 0, 0, 0.2, 0.03);
  Bb(o, w + 0.18, h + 0.12, 0.08, WHITE, 0, 0.06, 0, 0.03);
  for (const s of double ? [-1, 1] : [0]) {
    const lw = double ? w / 2 - 0.03 : w;
    const lx = (s * w) / 4;
    Bb(o, lw, h, 0.08, c, lx, 0.08, 0.03, 0.025, glass ? 1 : 0);
    for (const yy of [0.25, 0.8]) Bb(o, lw * 0.66, 0.36, 0.03, shade(c, -0.18), lx, yy, 0.08, 0.015);
    ball(o, 0.045, GOLD, double ? s * 0.07 : w * 0.3, 0.08 + h * 0.48, 0.1, 8);
  }
  if (lamp) {
    const lx = w / 2 + 0.32;
    Bb(o, 0.06, 0.14, 0.14, IRON, lx, h * 0.78, 0.06, 0.01);
    B(o, 0.16, 0.2, 0.16, LAMP, lx, h * 0.78 + 0.18, 0.15, 0.03, 2);
    Bb(o, 0.21, 0.05, 0.21, IRON, lx, h * 0.78 + 0.28, 0.15, 0.01);
  }
  return o;
}

export function slidingDoors(g: Group, x: number, z: number, w = 1.8, h = 1.4) {
  Bb(g, w + 0.16, h + 0.1, 0.1, "#d7dbe0", x, 0, z, 0.03);
  for (const s of [-1, 1]) Bb(g, w / 2 - 0.06, h - 0.08, 0.06, GLASS, x + (s * w) / 4, 0.04, z + 0.04 + s * 0.005, 0.02, 1);
  Bb(g, 0.05, h - 0.08, 0.07, "#d7dbe0", x, 0.04, z + 0.05, 0.01);
  Bb(g, 0.5, 0.08, 0.06, "#3a3f4a", x, h + 0.02, z + 0.07, 0.02);
}

// ── Emblems ──

const POKE_RED = "#e3352f";
const POKE_INK = "#2f2f35";

/** A Poké Ball emblem facing +z, in geometry: red top, white bottom, dark band and button. */
export function emblem(g: Group, x: number, y: number, z: number, r: number) {
  put(g, cylinderGeo(r + 0.05, r + 0.05, 0.1, 36), POKE_INK, x, y, z, Math.PI / 2);
  // Turned to face +z, a cylinder's θ = π/2…3π/2 is its top half.
  put(g, cylinderGeo(r, r, 0.02, 36, Math.PI / 2, Math.PI), POKE_RED, x, y, z + 0.055, Math.PI / 2);
  put(g, cylinderGeo(r, r, 0.02, 36, -Math.PI / 2, Math.PI), WHITE, x, y, z + 0.055, Math.PI / 2);
  B(g, 2 * r, 0.19 * r, 0.02, POKE_INK, x, y, z + 0.07, 0.005);
  put(g, cylinderGeo(r * 0.33, r * 0.33, 0.03, 24), POKE_INK, x, y, z + 0.075, Math.PI / 2);
  put(g, cylinderGeo(r * 0.21, r * 0.21, 0.03, 20), WHITE, x, y, z + 0.09, Math.PI / 2);
}

// ── Garden and street props ──

/** Grass tufts scattered over a lawn. */
export function tufts(g: Group, w: number, d: number, n = 26, avoid?: (x: number, z: number) => boolean) {
  for (let i = 0; i < n; i++) {
    const tx = (rnd() - 0.5) * (w - 0.4);
    const tz = (rnd() - 0.5) * (d - 0.4);
    if (avoid?.(tx, tz)) continue;
    put(g, coneGeo(0.035, 0.14, 5), "#3f8a38", tx, 0.06, tz);
  }
}

export function path(g: Group, x: number, z0: number, z1: number, w = 0.85, c = PATH) {
  Bb(g, w, 0.03, z1 - z0, c, x, 0, (z0 + z1) / 2, 0.012);
}

/** A round tree: a trunk under four leafy balls. `seg` lowers the detail for the dozens round the town's edge. */
export function tree(g: Group, x: number, z: number, s = 1, seg = 16) {
  cyl(g, 0.12 * s, 0.19 * s, 0.95 * s, "#8a5a32", x, 0, z, 10);
  ball(g, 0.78 * s, LEAF[0], x, 1.28 * s, z, seg);
  ball(g, 0.56 * s, LEAF[1], x + 0.38 * s, 1.18 * s, z + 0.16 * s, seg - 2);
  ball(g, 0.52 * s, LEAF[1], x - 0.33 * s, 1.22 * s, z - 0.2 * s, seg - 2);
  ball(g, 0.5 * s, LEAF[2], x + 0.05 * s, 1.8 * s, z + 0.06 * s, seg - 2);
}

export function bush(g: Group, x: number, z: number, s = 1, c = "#3f9a48") {
  ball(g, 0.34 * s, c, x, 0.27 * s, z, 12);
  ball(g, 0.27 * s, shade(c, 0.12), x + 0.25 * s, 0.22 * s, z + 0.1 * s, 12);
  ball(g, 0.25 * s, shade(c, -0.06), x - 0.24 * s, 0.2 * s, z - 0.05 * s, 12);
}

export function flowers(g: Group, x: number, z: number, n = 6, spread = 0.55, seg = 8) {
  for (let k = 0; k < n; k++) {
    const fx = x + (rnd() - 0.5) * spread;
    const fz = z + (rnd() - 0.5) * spread * 0.6;
    cyl(g, 0.012, 0.012, 0.2, "#3a8a3a", fx, 0, fz, 5);
    ball(g, 0.06, FLOWER[(k + Math.floor(rnd() * 4)) % 4], fx, 0.22, fz, seg);
  }
}

/** Tall grass: a clump of pointed blades. */
export function tallGrass(g: Group, x: number, z: number) {
  for (let i = 0; i < 6; i++) {
    put(g, coneGeo(0.07, 0.42, 5), i % 2 ? "#3c9a46" : "#2f8a3e", x + ((i % 3) - 1) * 0.16, 0.2, z + (Math.floor(i / 3) - 0.5) * 0.18);
  }
}

/** A thin rod from (x0, y0) to (x1, y1) at depth z: bike frames, railings, rafters. */
export function rod(g: Group, x0: number, y0: number, x1: number, y1: number, z: number, c: string, t = 0.05) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  put(g, rbox(len, t, t, t * 0.3), c, (x0 + x1) / 2, (y0 + y1) / 2, z, 0, 0, Math.atan2(y1 - y0, x1 - x0));
}

/** A town signpost: a wooden post under a white board in a dark frame, leaning back a touch. */
export function signpost(g: Group, x: number, z: number) {
  cyl(g, 0.05, 0.06, 0.62, "#8a5a32", x, 0, z, 8);
  put(g, rbox(0.7, 0.42, 0.07, 0.03), "#2f3448", x, 0.68, z + 0.04, -0.15);
  put(g, rbox(0.6, 0.32, 0.03, 0.01), "#fbfaf4", x, 0.68, z + 0.08, -0.15);
}

/** White pickets on two rails, along x or z. */
export function fence(g: Group, x0: number, z0: number, x1: number, z1: number, c = WHITE) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
  const count = Math.max(1, Math.round(len / 0.3));
  for (const yy of [0.17, 0.38]) B(g, alongX ? len : 0.05, 0.05, alongX ? 0.05 : len, c, (x0 + x1) / 2, yy, (z0 + z1) / 2, 0.015);
  for (let i = 0; i <= count; i++) {
    const px = x0 + ((x1 - x0) * i) / count;
    const pz = z0 + ((z1 - z0) * i) / count;
    Bb(g, 0.08, 0.48, 0.08, c, px, 0, pz, 0.02);
    put(g, coneGeo(0.06, 0.08, 4), c, px, 0.52, pz, 0, Math.PI / 4);
  }
}

export function hedge(g: Group, x: number, z: number, w: number, d: number) {
  Bb(g, w, 0.55, d, "#2f8a3e", x, 0, z, 0.14);
  Bb(g, w - 0.06, 0.08, d - 0.06, "#45a552", x, 0.53, z, 0.04);
}

export function lampPost(g: Group, x: number, z: number) {
  cyl(g, 0.05, 0.08, 1.7, IRON, x, 0, z, 10);
  cyl(g, 0.12, 0.14, 0.1, IRON, x, 0, z, 10);
  B(g, 0.2, 0.26, 0.2, LAMP, x, 1.85, z, 0.03, 2);
  put(g, coneGeo(0.2, 0.16, 4), IRON, x, 2.05, z, 0, Math.PI / 4);
}

export function bench(g: Group, x: number, z: number, ry = 0) {
  const o = grp(g, x, 0, z, ry);
  for (const sx of [-0.45, 0.45]) Bb(o, 0.07, 0.32, 0.36, "#4a4f5a", sx, 0, 0, 0.02);
  for (let k = 0; k < 3; k++) Bb(o, 1.1, 0.05, 0.1, "#b07a46", 0, 0.32, -0.12 + k * 0.12, 0.02);
  for (let k = 0; k < 2; k++) Bb(o, 1.1, 0.08, 0.04, "#b07a46", 0, 0.48 + k * 0.13, -0.19, 0.015);
}

export function barrel(g: Group, x: number, z: number) {
  cyl(g, 0.22, 0.2, 0.52, "#9a6a3a", x, 0, z, 14);
  for (const yy of [0.1, 0.38]) cyl(g, 0.228, 0.228, 0.04, "#4a4a4a", x, yy, z, 14);
}

export function crate(g: Group, x: number, z: number, s = 0.42, y0 = 0) {
  Bb(g, s, s, s, "#c08a50", x, y0, z, 0.03);
  for (const yy of [0.1, 0.9]) Bb(g, s + 0.02, 0.05, s + 0.02, "#9a6a36", x, y0 + s * yy, z, 0.01);
}

export function pot(g: Group, x: number, z: number, s = 1) {
  cyl(g, 0.2 * s, 0.15 * s, 0.3 * s, "#c46a3c", x, 0, z, 14);
  ball(g, 0.24 * s, "#3f9a48", x, 0.42 * s, z, 12);
}

export function car(g: Group, x: number, z: number, color: string, ry = 0) {
  const o = grp(g, x, 0, z, ry);
  Bb(o, 1.9, 0.42, 0.98, color, 0, 0.16, 0, 0.16);
  Bb(o, 1.05, 0.42, 0.9, color, -0.12, 0.52, 0, 0.14);
  Bb(o, 1.07, 0.26, 0.92, GLASS, -0.12, 0.6, 0, 0.08);
  for (const sx of [-0.62, 0.62]) for (const sz of [-0.48, 0.48]) put(o, cylinderGeo(0.2, 0.2, 0.16, 18), "#2a2a30", sx, 0.2, sz, Math.PI / 2);
  for (const sz of [-0.3, 0.3]) B(o, 0.06, 0.1, 0.18, LAMP, 0.95, 0.38, sz, 0.02, 2);
}

export function chimney(g: Group, x: number, y0: number, z: number, h = 1.3) {
  Bb(g, 0.44, h, 0.44, "#b5634b", x, y0, z, 0.04);
  for (let yy = 0.25; yy < h; yy += 0.25) Bb(g, 0.46, 0.025, 0.46, "#9a503c", x, y0 + yy, z, 0.005);
  Bb(g, 0.54, 0.12, 0.54, "#6b6b6b", x, y0 + h, z, 0.03);
}

export function awning(g: Group, x: number, y: number, z: number, w: number, colors: readonly string[], count = 8) {
  const sw = w / count;
  for (let i = 0; i < count; i++) {
    const c = colors[i % colors.length];
    const sx = x - w / 2 + sw * (i + 0.5);
    put(g, rbox(sw, 0.05, 0.75, 0.015), c, sx, y, z + 0.33, 0.42);
    Bb(g, sw, 0.18, 0.04, c, sx, y - 0.3, z + 0.68, 0.015);
    ball(g, sw * 0.42, c, sx, y - 0.31, z + 0.68, 10);
  }
}

/** A log pile: four logs lying along x. */
export function logs(g: Group, x: number, z: number) {
  for (let i = 0; i < 4; i++) {
    put(g, cylinderGeo(0.1, 0.1, 0.9, 10), "#a57446", x, 0.1 + (i % 2) * 0.17 + (i > 1 ? 0.17 : 0), z + (i % 2) * 0.2 - (i > 1 ? 0.1 : 0), 0, 0, Math.PI / 2);
  }
}

/**
 * The roof overhang over a wall that carries a name board. The mockup's
 * 0.32 hides a board under it from the town's camera; this short one leaves
 * it in view.
 */
export const SIGN_EAVE = 0.15;
