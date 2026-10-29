import * as THREE from "three";
import { G, LOT_D, LOT_W, SIDEWALK, SIGNBOARD, gymLayout, shade, type LotModel } from "@/lib/world";
import { B, Bb, ball, coneGeo, cyl, forMerge, grp, merge, put, root, seed, torusGeo, type Group } from "./core";
import {
  GLASS,
  GOLD,
  LAWN,
  PATH,
  TIMBER,
  WATER,
  WHITE,
  barrel,
  beam,
  bush,
  car,
  chimney,
  crate,
  door,
  emblem,
  fence,
  flowers,
  hedge,
  lampPost,
  logs,
  path,
  roof,
  signBoard,
  tree,
  tufts,
  walls,
  win,
} from "./parts";

// ── What stands on each lot, ported from the approved mockup ────────────────
// Lot coordinates: x across, z towards the street (+z), y up from the lot
// surface. The front of every lot is z = LOT_D / 2.

const FRONT = LOT_D / 2;

/** The lot plate: a rounded slab whose top is the lot surface. Part of the lot's mesh, so tapping the yard selects it. */
function plate(g: Group, color: string) {
  B(g, LOT_W, 0.16, LOT_D, color, 0, G - 0.08, 0, 0.06);
}

/** The front path's last stretch, across the verge to the street (on the grass, outside the lot). */
function vergePath(g: Group, x: number, w: number, color = PATH) {
  Bb(g, w, 0.035, SIDEWALK, color, x, 0, FRONT + SIDEWALK / 2, 0.012);
}

/** The home's garden signboard: two wooden posts and a dark frame. The scene paints the name and balance on it. */
function signboard(c: Group) {
  for (const px of [-2.5, -1.3]) Bb(c, 0.1, 1.0, 0.1, "#7a4a26", px, 0, SIGNBOARD.z, 0.03);
  B(c, 1.62, 0.84, 0.08, "#2f3448", SIGNBOARD.x, 0.92, SIGNBOARD.z, 0.04);
}

// ── Homes ──

function hut(c: Group, r: Group) {
  const z = -0.5;
  const d = 2.0;
  const w = 2.4;
  const h = 1.5;
  const zf = z + d / 2;
  walls(c, { z, w, d, h, c: "#c99a62", corners: false });
  for (let y = 0.45; y < h; y += 0.22) Bb(c, w + 0.04, 0.03, d + 0.04, "#a7784a", 0, y, z, 0.01);
  roof(c, { y: h, z, w, d, h: 0.95, color: "#8c7a62", wall: "#c99a62", trim: "#6e5238" });
  door(c, -0.45, zf + 0.02, { c: "#7a5232", w: 0.64, h: 1.12, lamp: false });
  win(c, 0.6, 0.95, zf + 0.02, { w: 0.48, h: 0.48, shut: "#7a5232" });
  win(c, w / 2 + 0.02, 0.95, z, { w: 0.44, h: 0.44, ry: Math.PI / 2 });
  path(c, -0.45, zf + 0.4, FRONT, 0.7);
  vergePath(r, -0.45, 0.7);
  barrel(c, 1.55, 0.85);
  crate(c, 1.55, 1.45);
  crate(c, 1.95, 1.1, 0.34);
  logs(c, -1.7, -0.2);
  tree(c, -2.1, -1.6, 0.9);
  bush(c, 2.2, -1.5, 0.9);
  flowers(c, 1.0, 2.0, 5);
  for (let i = 0; i < 6; i++) {
    put(c, coneGeo(0.07, 0.42, 5), "#3c9a46", 2.3 + (i % 3) * 0.16, 0.2, 1.8 + Math.floor(i / 3) * 0.18);
  }
}

function cottage(c: Group, r: Group, wall: string, red: string) {
  const z = -0.6;
  const w = 3.0;
  const d = 2.3;
  const h = 1.8;
  const zf = z + d / 2;
  walls(c, { z, w, d, h, c: wall });
  for (const yy of [0.98, h - 0.06]) Bb(c, w + 0.04, 0.1, 0.07, TIMBER, 0, yy, zf + 0.02, 0.02);
  for (const xx of [-1.45, -0.62, 0.62, 1.45]) Bb(c, 0.1, h - 0.4, 0.07, TIMBER, xx, 0.36, zf + 0.02, 0.02);
  beam(c, -1.45, 1.0, -0.62, 1.7, zf + 0.02);
  beam(c, 1.45, 1.0, 0.62, 1.7, zf + 0.02);
  roof(c, { y: h, z, w, d, h: 1.35, color: red, wall, trim: TIMBER });
  chimney(c, 0.95, 2.1, -1.0);
  door(c, 0, zf + 0.02, { c: "#2f6e4a" });
  for (const s of [-1, 1]) win(c, s * 1.04, 0.62, zf + 0.02, { w: 0.42, h: 0.5, shut: "#4f8a52", box: true });
  for (const s of [-1, 1]) Bb(c, 0.08, 1.4, 0.08, WHITE, s * 0.62, 0, zf + 0.85, 0.02);
  roof(c, { y: 1.42, z: zf + 0.42, w: 1.3, d: 0.86, h: 0.4, color: red, oh: 0.12 });
  path(c, 0, zf + 0.45, FRONT, 0.8);
  vergePath(r, 0, 0.8);
  // The picket fence runs along the very front, past the garden signboard.
  const fz = FRONT - 0.15;
  fence(c, -2.9, fz, -0.6, fz);
  fence(c, 0.6, fz, 2.9, fz);
  for (const s of [-1, 1]) {
    Bb(c, 0.14, 0.62, 0.14, WHITE, s * 0.6, 0, fz, 0.03);
    ball(c, 0.1, WHITE, s * 0.6, 0.7, fz, 10);
  }
  flowers(c, -1.9, 1.75, 5, 0.9);
  flowers(c, 1.8, 2.2, 7, 1.2);
  tree(c, -2.2, -1.7, 0.95);
  bush(c, 2.25, -0.4, 1);
  bush(c, -2.3, 0.6, 0.8);
}

function playerHouse(c: Group, r: Group, wall: string, blue: string) {
  const z = -0.6;
  const w = 3.4;
  const d = 2.6;
  const h = 3.0;
  const zf = z + d / 2;
  walls(c, { z, w, d, h, c: wall });
  Bb(c, w + 0.08, 0.12, d + 0.08, "#e2d6bc", 0, 1.5, z, 0.03);
  roof(c, { y: h, z, w, d, h: 1.55, color: blue, wall });
  chimney(c, -1.0, 3.3, -1.1, 1.2);
  door(c, 0, zf + 0.02, { c: "#b2442e" });
  roof(c, { y: 1.58, z: zf + 0.3, w: 1.2, d: 0.6, h: 0.32, color: blue, oh: 0.1 });
  for (const s of [-1, 1]) win(c, s * 1.08, 0.95, zf + 0.02, { shut: blue });
  for (const xx of [-1.08, 0, 1.08]) win(c, xx, 2.32, zf + 0.02, { w: 0.52, h: 0.6, shut: blue, box: xx !== 0 });
  for (const s of [-1, 1]) for (const yy of [0.95, 2.32]) win(c, s * (w / 2 + 0.02), yy, z, { w: 0.5, h: 0.6, ry: (s * Math.PI) / 2 });
  // The back gets windows too: the town orbits all the way round.
  for (const xx of [-1.08, 1.08]) for (const yy of [0.95, 2.32]) win(c, xx, yy, z - d / 2 - 0.02, { w: 0.5, h: 0.6, ry: Math.PI });
  path(c, 0, zf + 0.45, FRONT, 0.85);
  vergePath(r, 0, 0.85);
  // A red mailbox on a post by the path.
  cyl(c, 0.04, 0.04, 0.85, "#6b6b6b", 1.7, 0, 2.2, 8);
  Bb(c, 0.3, 0.26, 0.44, "#d23c30", 1.7, 0.85, 2.2, 0.12);
  Bb(c, 0.03, 0.2, 0.06, GOLD, 1.86, 0.95, 2.1, 0.01);
  for (const xx of [-2.4, -1.7, 1.15]) bush(c, xx, 1.0, 0.75, "#3f9a48");
  flowers(c, -2.0, 1.8, 6, 1.0);
  tree(c, -2.3, -1.9, 1.05);
  tree(c, 2.35, -1.8, 0.9);
}

function villa(c: Group, r: Group, wall: string, terra: string) {
  const z = -0.7;
  const w = 3.4;
  const d = 2.8;
  const h = 3.2;
  const zf = z + d / 2;
  walls(c, { x: -0.8, z, w, d, h, c: wall });
  Bb(c, w + 0.08, 0.12, d + 0.08, "#e4d6bd", -0.8, 1.55, z, 0.03);
  roof(c, { x: -0.8, y: h, z, w, d, h: 1.6, color: terra, wall });
  chimney(c, -1.9, 3.6, -1.3, 1.1);
  // The garage wing, with a roller door.
  const gz = -0.5;
  const gd = 2.4;
  const gzf = gz + gd / 2;
  const garage = shade(wall, -0.05);
  walls(c, { x: 2.05, z: gz, w: 1.9, d: gd, h: 1.85, c: garage });
  roof(c, { x: 2.05, y: 1.85, z: gz, w: 1.9, d: gd, h: 0.85, color: terra, wall: garage });
  Bb(c, 1.45, 1.35, 0.06, "#d9dde2", 2.05, 0, gzf + 0.02, 0.03);
  for (let yy = 0.2; yy < 1.3; yy += 0.18) Bb(c, 1.4, 0.03, 0.03, "#b8bec6", 2.05, yy, gzf + 0.06, 0.01);
  door(c, -0.8, zf + 0.02, { c: "#5a3a26", double: true, w: 1.0 });
  for (const xx of [-2.0, 0.4]) win(c, xx, 0.95, zf + 0.02, { w: 0.7, h: 0.8, shut: "#7a4e2c" });
  for (const xx of [-2.0, 0.4]) win(c, xx, 2.45, zf + 0.02, { w: 0.6, h: 0.7, arch: true });
  for (const xx of [-2.0, 0.4]) for (const yy of [0.95, 2.45]) win(c, xx, yy, z - d / 2 - 0.02, { w: 0.6, h: 0.7, ry: Math.PI });
  // The balcony over the door: a glass door, a slab, white balusters and a rail.
  door(c, -0.8, zf + 0.02, { y0: 1.62, w: 0.7, h: 1.1, c: GLASS, lamp: false, step: false, glass: true });
  Bb(c, 1.7, 0.1, 0.7, "#e8dfcd", -0.8, 1.6, zf + 0.35, 0.03);
  for (let xx = -1.6; xx <= 0.01; xx += 0.2) Bb(c, 0.04, 0.42, 0.04, WHITE, xx, 1.7, zf + 0.66, 0.01);
  Bb(c, 1.72, 0.05, 0.06, WHITE, -0.8, 2.1, zf + 0.66, 0.015);
  path(c, -0.8, zf + 0.45, FRONT, 1.0);
  vergePath(r, -0.8, 1.0);
  path(c, 2.05, gzf + 0.1, FRONT, 1.5, "#ddd6c6");
  vergePath(r, 2.05, 1.5, "#ddd6c6");
  car(c, 2.05, 1.9, "#3a7bd5", Math.PI / 2);
  hedge(c, -3.0, 0.2, 0.4, 5.0);
  hedge(c, 3.0, -0.9, 0.4, 3.6);
  // The lamp stands between the path and the drive, clear of the signboard.
  lampPost(c, 0.45, 2.45);
  flowers(c, -2.3, 1.8, 6, 0.9);
  tree(c, -2.5, -2.3, 1.0);
}

function mansion(c: Group, r: Group, wall: string, slate: string) {
  const z = -1.2;
  const zf = z + 1.2;
  walls(c, { z, w: 2.8, d: 2.4, h: 3.8, c: wall });
  roof(c, { y: 3.8, z, w: 2.8, d: 2.4, h: 1.5, color: slate, wall });
  for (const s of [-1, 1]) {
    walls(c, { x: s * 2.2, z, w: 1.6, d: 2.2, h: 2.7, c: wall });
    roof(c, { x: s * 2.2, y: 2.7, z, w: 1.6, d: 2.2, h: 1.0, color: slate, wall });
    for (const yy of [0.95, 2.05]) {
      win(c, s * 2.2, yy, z + 1.12, { w: 0.55, h: 0.7, shut: slate, box: yy < 1 });
      win(c, s * 2.2, yy, z - 1.12, { w: 0.55, h: 0.7, ry: Math.PI });
    }
    Bb(c, 1.66, 0.1, 2.26, GOLD, s * 2.2, 2.6, z, 0.02);
  }
  for (const xx of [-0.75, 0.75]) {
    win(c, xx, 3.15, zf + 0.02, { w: 0.5, h: 0.62, arch: true });
    for (const yy of [1.1, 2.4]) win(c, xx, yy, z - 1.22, { w: 0.5, h: 0.62, ry: Math.PI });
  }
  // The portico: four columns, an entablature, a pediment with the Poké Ball in it.
  for (const xx of [-1.05, -0.35, 0.35, 1.05]) {
    cyl(c, 0.11, 0.12, 2.5, WHITE, xx, 0.12, zf + 0.9, 16);
    Bb(c, 0.32, 0.12, 0.32, "#e8e2d6", xx, 0, zf + 0.9, 0.03);
    Bb(c, 0.3, 0.1, 0.3, "#e8e2d6", xx, 2.62, zf + 0.9, 0.03);
  }
  Bb(c, 2.9, 0.18, 1.3, WHITE, 0, 2.72, zf + 0.5, 0.04);
  const ped = new THREE.Shape();
  ped.moveTo(-1.45, 0);
  ped.lineTo(1.45, 0);
  ped.lineTo(0, 0.62);
  ped.closePath();
  const pediment = new THREE.ExtrudeGeometry(ped, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  put(c, forMerge(pediment), WHITE, 0, 2.9, zf + 0.9);
  Bb(c, 2.95, 0.07, 0.06, GOLD, 0, 2.86, zf + 1.17, 0.02);
  emblem(c, 0, 3.12, zf + 1.17, 0.18);
  door(c, 0, zf + 0.02, { c: GOLD, double: true, w: 1.0, h: 1.5 });
  for (let k = 0; k < 3; k++) Bb(c, 2.6 - k * 0.3, 0.1, 0.35, "#e2dccf", 0, k * 0.1, zf + 1.45 - k * 0.12, 0.03);
  path(c, 0, zf + 1.5, FRONT, 1.2, "#e2dccf");
  vergePath(r, 0, 1.2, "#e2dccf");
  // The fountain, on the drive.
  const fz = 2.05;
  cyl(c, 0.95, 1.0, 0.38, "#e8e2d6", 0, 0, fz, 28);
  cyl(c, 0.86, 0.86, 0.04, WATER, 0, 0.34, fz, 28);
  cyl(c, 0.12, 0.16, 0.85, "#e8e2d6", 0, 0.3, fz, 12);
  cyl(c, 0.42, 0.3, 0.12, "#e8e2d6", 0, 1.1, fz, 20);
  cyl(c, 0.36, 0.36, 0.03, WATER, 0, 1.185, fz, 20);
  ball(c, 0.09, "#bfe6fb", 0, 1.32, fz, 10);
  for (const s of [-1, 1]) {
    lampPost(c, s * 0.95, 2.75);
    put(c, coneGeo(0.32, 0.9, 12), "#2f8a3e", s * 2.9, 0.45, 1.6);
    ball(c, 0.3, "#3a9a48", s * 2.9, 0.3, 0.9, 14);
    hedge(c, s * 2.1, 2.75, 1.6, 0.4);
  }
}

// ── The Gym (town hall) ──

/** The flag climbs its pole as net worth closes on the month's goal: green once reached, white with no goal. */
function flagpole(c: Group, progress: number | null) {
  const pole = 3.4;
  cyl(c, 0.05, 0.05, pole, "#c9ccd1", -2.8, 0, 2.2, 8);
  ball(c, 0.08, GOLD, -2.8, pole + 0.05, 2.2, 8);
  const p = progress === null ? 1 : Math.max(0, Math.min(1, progress));
  const flag = progress === null ? WHITE : p >= 1 ? "#2e9e5b" : "#2a78d6";
  B(c, 0.7, 0.44, 0.04, flag, -2.42, 0.3 + p * (pole - 0.8) + 0.22, 2.2, 0.01);
}

function gym(c: Group, r: Group, tier: number, progress: number | null) {
  const { w, d, h, z, sign } = gymLayout(tier);
  const zf = z + d / 2;
  if (tier === 0) {
    // A closed gym: a grey stone shed, its doors boarded up.
    const grey = "#b9b2a6";
    walls(c, { z, w, d, h, c: grey });
    roof(c, { y: h, z, w, d, h: 1.0, color: "#7d8590", wall: grey });
    door(c, 0, zf + 0.02, { c: "#8b7a66", w: 0.9, h: 1.1, lamp: false });
    for (const s of [-1, 1]) beam(c, -0.55, 0.35 + (s + 1) * 0.25, 0.55, 0.6 + (s + 1) * 0.2, zf + 0.12, "#a07650");
    signBoard(c, 0, sign.y, zf + 0.04, sign.w, sign.h, "#e6e2da", "#5b5f6b");
    path(c, 0, zf + 0.45, FRONT, 1.2, "#cfc8ba");
    vergePath(r, 0, 1.2, "#cfc8ba");
    flagpole(c, progress);
    bush(c, 2.3, 0.6, 0.8);
    return;
  }
  // The mockup's Gym is the City gym (w 4.7–5); lower tiers are narrower and lower, the roof in proportion.
  const stone = "#e4dccb";
  const slate = "#5d6f94";
  const k = w / 5;
  const rh = 1.7 * k;
  const gold = tier >= 4;
  walls(c, { z, w, d, h, c: stone });
  for (const yy of [0.95, 1.8]) if (yy < h - 0.3) Bb(c, w + 0.04, 0.05, d + 0.04, "#cfc5b0", 0, yy, z, 0.01);
  if (gold) Bb(c, w + 0.08, 0.1, d + 0.08, GOLD, 0, h - 0.1, z, 0.02);
  roof(c, { y: h, z, w, d, h: rh, color: slate, wall: stone, trim: gold ? GOLD : WHITE });
  const doorW = Math.min(1.5, w * 0.34);
  door(c, 0, zf + 0.02, { c: "#6b4a2e", double: true, w: doorW, h: Math.min(1.75, h - 0.95), lamp: false });
  signBoard(c, 0, sign.y, zf + 0.04, sign.w, sign.h, WHITE, "#3a3f55");
  emblem(c, 0, h + 0.6 * k, zf + 0.52, 0.38 * k);
  const side = w / 2 - 0.6;
  const bannerX = doorW / 2 + 0.36;
  // Banners either side of the doors, red and blue — where there's room between the doors and the windows.
  const banners = bannerX + 0.18 < side - 0.44;
  for (const s of [-1, 1]) {
    win(c, s * side, Math.min(1.2, h * 0.45), zf + 0.02, { w: 0.7, h: Math.min(0.9, h * 0.33), arch: true });
    win(c, s * side, Math.min(1.2, h * 0.45), z - d / 2 - 0.02, { w: 0.7, h: Math.min(0.9, h * 0.33), ry: Math.PI });
    if (banners) Bb(c, 0.36, 1.1, 0.04, s < 0 ? "#d8402f" : "#3b6ccc", s * bannerX, 1.0, zf + 0.06, 0.02);
    // Poké Ball statues on pedestals, either side of the path.
    Bb(c, 0.6, 0.65, 0.6, "#cfc8ba", s * 1.3, 0, zf + 1.1, 0.04);
    ball(c, 0.27, "#aab2be", s * 1.3, 0.92, zf + 1.1, 18);
    put(c, torusGeo(0.27, 0.03, 8, 24), "#7a8494", s * 1.3, 0.92, zf + 1.1, Math.PI / 2);
    Bb(c, 0.34, 0.12, 0.04, GOLD, s * 1.3, 0.3, zf + 1.41, 0.01);
    bush(c, s * 2.6, 0.95, 0.85);
  }
  if (tier >= 5) {
    // Pokémon League: a tower at each front corner, gold-capped.
    for (const s of [-1, 1]) {
      // Out past the corners, so they don't cover the windows.
      const tx = s * (w / 2 + 0.3);
      const tz = zf - 0.35;
      walls(c, { x: tx, z: tz, w: 0.9, d: 0.9, h: h + 1.1, c: stone });
      roof(c, { x: tx, y: h + 1.1, z: tz, w: 0.9, d: 0.9, h: 0.75, color: slate, wall: stone, oh: 0.16, trim: GOLD });
      ball(c, 0.12, GOLD, tx, h + 1.1 + 0.86, tz, 10);
      win(c, tx, h + 0.45, tz + 0.47, { w: 0.34, h: 0.46, arch: true });
    }
  }
  path(c, 0, zf + 0.45, FRONT, 1.8, "#cfc8ba");
  vergePath(r, 0, 1.8, "#cfc8ba");
  flagpole(c, progress);
}

// ── Building a lot ──

function build(model: LotModel) {
  const r = root();
  // Everything on the lot stands on its surface; the verge path and plate are placed from the grass.
  const c = grp(r, 0, G, 0);
  if (model.kind === "house") {
    seed(101 + model.seed * 17 + model.tier * 7);
    plate(r, LAWN);
    tufts(c, LOT_W, LOT_D);
    signboard(c);
    const { wall, roof: roofColor } = model;
    if (model.tier === 1) hut(c, r);
    else if (model.tier === 2) cottage(c, r, wall, roofColor);
    else if (model.tier === 3) playerHouse(c, r, wall, roofColor);
    else if (model.tier === 4) villa(c, r, wall, roofColor);
    else mansion(c, r, wall, roofColor);
  } else {
    seed(170 + model.tier);
    plate(r, "#ddd6c6");
    gym(c, r, model.tier, model.progress);
  }
  return merge(r.parts);
}

/** The flag only moves in twentieths, so a month-to-month replay reuses lots. */
function settled(model: LotModel): LotModel {
  if (model.kind !== "gym" || model.progress === null) return model;
  return { ...model, progress: Math.round(Math.max(0, Math.min(1, model.progress)) * 20) / 20 };
}

function keyOf(model: LotModel) {
  return model.kind === "house"
    ? `house:${model.tier}:${model.wall}:${model.roof}:${model.seed}`
    : `gym:${model.tier}:${model.progress ?? "none"}`;
}

const lots = new Map<string, THREE.BufferGeometry>();

/**
 * One merged geometry for everything on a lot, cached by what it shows, so
 * the time-lapse swaps in a lot it has built before instead of rebuilding it.
 * Shared between meshes: never dispose what this returns.
 */
export function lotGeometry(described: LotModel): THREE.BufferGeometry {
  const model = settled(described);
  const key = keyOf(model);
  let geometry = lots.get(key);
  if (!geometry) {
    geometry = build(model);
    lots.set(key, geometry);
  }
  return geometry;
}
