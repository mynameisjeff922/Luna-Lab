import * as THREE from "three";
import { G, lotSign, shopLayout, type Cloud, type LotModel, type Prop, type TextSign, type World } from "@/lib/world";
import { B, Bb, ball, grp, merge, root, seed, type Group } from "./core";
import { LAWN, bush, fence, flowers, plate, signpost, tallGrass, tree, tufts } from "./parts";
import { cottage, hut, mansion, playerHouse, signboard, tent, villa } from "./homes";
import { gym, land, payroll, vacant } from "./civic";
import { buildShop } from "./shops";

// ── Building a lot: one merged geometry per lot, cached ─────────────────────

const DIRT = "#d8c08c";
const WORK_PAVING = "#d9d3c4";
const SHOP_PAVING = "#e8dcb8";

/**
 * The frame behind a name board (the scene paints its face and words, see
 * SignMesh), on two posts when it stands in the yard rather than on a wall.
 */
function signFrame(c: Group, sign: TextSign, posts: boolean) {
  B(c, sign.w + 0.12, sign.h + 0.12, 0.08, sign.border, sign.x, sign.y, sign.z - 0.05, 0.03);
  if (!posts) return;
  for (const side of [-1, 1]) Bb(c, 0.09, sign.y, 0.09, "#7a4a26", sign.x + side * (sign.w / 2 - 0.12), 0, sign.z - 0.1, 0.02);
}

/** Deterministic per-lot randomness: the same lot always gets the same stones, tiles and flowers. */
function seedFor(text: string) {
  let n = 7;
  for (let i = 0; i < text.length; i++) n = (n * 31 + text.charCodeAt(i)) | 0;
  seed(n);
}

/** Draws a whole lot into `r`, with its origin at the lot's centre. */
export function drawLot(r: Group, model: LotModel) {
  // Everything on the lot stands on its surface; the plate and the verge path are placed from the grass.
  const c = grp(r, 0, G, 0);
  seedFor(JSON.stringify(model));
  switch (model.kind) {
    case "house": {
      plate(r, model.tier === 0 ? DIRT : LAWN);
      if (model.tier > 0) tufts(c, 6.5, 6);
      signboard(c);
      const { wall, roof } = model;
      if (model.tier === 0) tent(c);
      else if (model.tier === 1) hut(c, r);
      else if (model.tier === 2) cottage(c, r, wall, roof);
      else if (model.tier === 3) playerHouse(c, r, wall, roof);
      else if (model.tier === 4) villa(c, r, wall, roof);
      else mansion(c, r, wall, roof);
      break;
    }
    case "gym":
      plate(r, "#ddd6c6");
      gym(c, r, model.tier, model.progress);
      break;
    case "shop":
      plate(r, model.work ? WORK_PAVING : SHOP_PAVING);
      buildShop(c, r, model.theme, shopLayout(model.theme, model.s, model.color), model.s, model.color);
      break;
    case "payroll":
      plate(r, SHOP_PAVING);
      payroll(c, r);
      break;
    case "land":
      plate(r, model.paid >= 17 ? LAWN : DIRT);
      if (model.paid >= 17) tufts(c, 6.5, 6);
      land(c, r, model.paid);
      break;
    case "vacant":
      plate(r, DIRT);
      vacant(c);
      break;
  }
  const sign = lotSign(model, "");
  if (sign) signFrame(c, sign, model.kind === "land" || model.kind === "vacant");
}

function build(model: LotModel) {
  const r = root();
  drawLot(r, model);
  return merge(r.parts);
}

/** The flag only moves in twentieths, so a month-to-month replay reuses lots. */
function settled(model: LotModel): LotModel {
  if (model.kind !== "gym" || model.progress === null) return model;
  return { ...model, progress: Math.round(Math.max(0, Math.min(1, model.progress)) * 20) / 20 };
}

const lots = new Map<string, THREE.BufferGeometry>();

/**
 * One merged geometry for everything on a lot, cached by what it shows, so
 * the time-lapse swaps in a lot it has built before instead of rebuilding it.
 * Shared between meshes: never dispose what this returns.
 */
export function lotGeometry(described: LotModel): THREE.BufferGeometry {
  const model = settled(described);
  const key = JSON.stringify(model);
  let geometry = lots.get(key);
  if (!geometry) {
    geometry = build(model);
    lots.set(key, geometry);
  }
  return geometry;
}

// ── The ground, streets and scenery: one merged mesh; the clouds: another ──

function prop(g: Group, p: Prop) {
  switch (p.kind) {
    case "tree":
      // Lower detail than a lot's trees: there are dozens round the town's edge.
      return tree(g, p.x, p.z, p.s, 10);
    case "bush":
      return bush(g, p.x, p.z, p.s);
    case "flowers":
      return flowers(g, p.x, p.z, p.n, p.spread, 6);
    case "tallGrass":
      return tallGrass(g, p.x, p.z);
    case "signpost":
      return signpost(g, p.x, p.z);
    case "fence":
      return fence(g, p.x, p.z, p.x1, p.z1);
  }
}

/** The town's ground slab, streets and every prop off the lots, merged. Built once per town layout. */
export function terrainGeometry({ terrain, props }: Pick<World, "terrain" | "props">) {
  const r = root();
  seed(7);
  // The diorama base gets soft edges; streets and their borders stay crisp.
  for (const b of terrain) B(r, b.sx, b.sy, b.sz, b.color, b.x, b.y, b.z, b.sy >= 0.3 ? 0.15 : 0.012);
  for (const p of props) prop(r, p);
  return merge(r.parts);
}

/** Clouds as clusters of soft white puffs. */
export function cloudGeometry(clouds: Cloud[]) {
  const r = root();
  for (const { x, y, z, w } of clouds) {
    const k = w / 4;
    ball(r, 0.9 * k, "#ffffff", x, y, z, 12);
    ball(r, 0.7 * k, "#ffffff", x - 0.9 * k, y - 0.15 * k, z + 0.1 * k, 12);
    ball(r, 0.75 * k, "#ffffff", x + 0.95 * k, y - 0.1 * k, z - 0.1 * k, 12);
    ball(r, 0.55 * k, "#f4f8fb", x + 0.35 * k, y + 0.55 * k, z, 10);
    ball(r, 0.5 * k, "#f4f8fb", x - 1.6 * k, y - 0.3 * k, z, 10);
  }
  return merge(r.parts);
}
