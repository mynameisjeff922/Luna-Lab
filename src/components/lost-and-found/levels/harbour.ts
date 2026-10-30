import { G, shopLayout, shade } from "@/lib/world";
import type { LevelInfo } from "@/lib/lost-and-found";
import { B, Bb, ball, coneGeo, cyl, cylinderGeo, grp, put, rbox, rnd, seed, torusGeo, type Group } from "@/components/world/kit/core";
import { GLASS, GOLD, IRON, LAMP, WHITE, barrel, bench, bush, crate, flowers, lampPost, logs, tallGrass, tree } from "@/components/world/kit/parts";
import {
  BLUE,
  FOLK,
  INK,
  RED,
  SUN,
  WOOD,
  WOOD_DARK,
  barrelBox,
  bollard,
  chestBox,
  crateBox,
  diorama,
  lifebuoyStand,
  person,
  pigeon,
  stall,
} from "./props";
import { Stage } from "./stage";

/** The land stands this high above the water. */
const LAND = 0.3;
const SEA = "#4fa8d8";
const SAND = "#ecd9a8";
const QUAY = "#c9c2b4";
const QUAY_TOP = LAND + 0.04;

/** A fish lying on its side, pointing along x. */
function fish(g: Group, x: number, y: number, z: number, color: string, ry = 0) {
  const f = grp(g, x, y, z, ry);
  put(f, rbox(0.28, 0.05, 0.1, 0.02), color, 0, 0.025, 0);
  put(f, coneGeo(0.06, 0.1, 4), shade(color, -0.2), -0.18, 0.025, 0, 0, 0, -Math.PI / 2);
  ball(f, 0.01, INK, 0.1, 0.05, 0.02, 4);
}

function floatBall(g: Group, x: number, z: number) {
  ball(g, 0.15, SUN, x, 0.08, z, 10);
  B(g, 0.05, 0.1, 0.05, shade(SUN, -0.3), x, 0.24, z, 0.01);
}

/** A wooden boat seen from above: a rounded hull, a deck, a small cabin and a mast. */
function boat(g: Group, x: number, z: number, hull: string, cabin = true) {
  Bb(g, 1.9, 0.62, 5, hull, x, -0.12, z, 0.28);
  Bb(g, 1.92, 0.08, 5.02, WHITE, x, 0.34, z, 0.04);
  Bb(g, 1.66, 0.05, 4.7, WOOD, x, 0.49, z, 0.02);
  put(g, coneGeo(0.96, 1.0, 4), hull, x, 0.18, z + 3.0, Math.PI / 2, Math.PI / 4);
  if (cabin) {
    Bb(g, 1.1, 0.8, 1.2, WHITE, x, 0.54, z - 1.0, 0.05);
    Bb(g, 1.2, 0.08, 1.3, hull, x, 1.34, z - 1.0, 0.03);
    B(g, 0.8, 0.34, 0.03, GLASS, x, 1.05, z - 0.39, 0.01, 1);
    cyl(g, 0.04, 0.05, 2.2, WOOD_DARK, x, 0.54, z + 0.4, 8);
    B(g, 0.9, 0.04, 0.04, WOOD_DARK, x, 2.2, z + 0.4, 0.01);
  }
}

/** A sandcastle: a mound with `towers` round turrets. `top` is the height of the tallest. */
function sandcastle(g: Group, x: number, z: number, towers: number, height: number) {
  const c = "#dcc58f";
  Bb(g, 1.1, 0.24, 1.1, c, x, 0, z, 0.08);
  for (let i = 0; i < towers; i++) {
    const a = (i / towers) * Math.PI * 2;
    const h = height * (0.7 + 0.1 * (i % 2));
    const tx = x + Math.cos(a) * 0.32;
    const tz = z + Math.sin(a) * 0.32;
    cyl(g, 0.11, 0.14, h, c, tx, 0.24, tz, 10);
    for (let k = 0; k < 6; k++) Bb(g, 0.04, 0.05, 0.04, c, tx + Math.cos(k) * 0.09, 0.24 + h, tz + Math.sin(k) * 0.09, 0.008);
  }
  cyl(g, 0.15, 0.2, height, c, x, 0.24, z, 12);
}

function beachUmbrella(g: Group, x: number, z: number, color: string) {
  cyl(g, 0.02, 0.025, 1.7, "#e8e2d6", x, 0, z, 6);
  for (let k = 0; k < 8; k++) put(g, coneGeo(0.85, 0.4, 8, true, (k * Math.PI) / 4, Math.PI / 4), k % 2 ? WHITE : color, x, 1.7, z);
}

function towel(g: Group, x: number, z: number, a: string, b: string) {
  for (let i = 0; i < 5; i++) Bb(g, 0.24, 0.015, 1.1, i % 2 ? a : b, x - 0.48 + i * 0.24, 0, z, 0.003);
}

/** The lighthouse: red and white bands up to a railed gallery, a lit lamp room and a red cap. `galleryTop` is its floor. */
const GALLERY = 5.4;
function lighthouse(g: Group, x: number, z: number) {
  const bands = [RED, WHITE, RED, WHITE, RED];
  const h = GALLERY / bands.length;
  const radius = (y: number) => 1.15 - (y / GALLERY) * 0.45;
  bands.forEach((c, i) => cyl(g, radius((i + 1) * h), radius(i * h), h, c, x, i * h, z, 20));
  cyl(g, 1.05, 0.72, 0.14, "#3a3f4a", x, GALLERY - 0.14, z, 22);
  put(g, torusGeo(0.98, 0.022, 5, 28), IRON, x, GALLERY + 0.42, z, Math.PI / 2);
  for (let i = 0; i < 12; i++) Bb(g, 0.03, 0.42, 0.03, IRON, x + Math.cos((i / 12) * 6.283) * 0.98, GALLERY, z + Math.sin((i / 12) * 6.283) * 0.98, 0.005);
  cyl(g, 0.46, 0.46, 0.9, GLASS, x, GALLERY, z, 16);
  ball(g, 0.3, LAMP, x, GALLERY + 0.45, z, 10);
  put(g, coneGeo(0.62, 0.62, 16), RED, x, GALLERY + 1.21, z);
  ball(g, 0.08, GOLD, x, GALLERY + 1.56, z, 8);
  B(g, 0.5, 1.0, 0.1, "#7a5232", x, 0.5, z + 1.13, 0.03);
  for (const a of [0.4, 1.7, 2.9, 4.1, 5.3]) ball(g, 0.5, "#8a8478", x + Math.cos(a) * 1.3, 0.12, z + Math.sin(a) * 1.3, 8);
}

/** The quay crane: a lattice post, an arm out over the water and a hook. Its flat cap is at y = 4.3. */
function crane(g: Group, x: number, z: number) {
  Bb(g, 0.9, 0.2, 0.9, IRON, x, 0, z, 0.03);
  Bb(g, 0.3, 4.2, 0.3, "#d4a93a", x, 0.2, z, 0.03);
  for (let y = 0.6; y < 4; y += 0.7) B(g, 0.34, 0.06, 0.34, IRON, x, y, z, 0.01);
  B(g, 0.2, 0.2, 3.4, "#d4a93a", x, 3.6, z + 1.2, 0.03);
  B(g, 0.2, 0.2, 0.8, IRON, x, 3.6, z - 0.9, 0.03);
  Bb(g, 0.44, 0.12, 0.44, IRON, x, 4.3, z, 0.02);
  cyl(g, 0.012, 0.012, 1.6, "#55585f", x, 2.0, z + 2.6, 4);
  put(g, torusGeo(0.08, 0.02, 5, 10, Math.PI * 1.4), IRON, x, 1.94, z + 2.6);
}

/** A beach hut, facing +z: hollow, so the door can open on what's inside. Returns nothing the scene needs. */
function hutWalls(g: Group, x: number, z: number, c: string, roofColor: string, doorGap: boolean) {
  const w = 1.6;
  const d = 1.5;
  const h = 1.8;
  const o = grp(g, x, 0, z);
  Bb(o, w + 0.1, 0.1, d + 0.1, WOOD, 0, 0, 0, 0.02);
  Bb(o, w, h, 0.07, c, 0, 0.1, -d / 2, 0.015);
  for (const side of [-1, 1]) Bb(o, 0.07, h, d, c, side * (w / 2), 0.1, 0, 0.015);
  if (doorGap) {
    for (const side of [-1, 1]) Bb(o, 0.34, h, 0.07, c, side * 0.63, 0.1, d / 2, 0.015);
    Bb(o, 0.94, 0.4, 0.07, c, 0, 1.5, d / 2, 0.015);
  } else {
    Bb(o, w, h, 0.07, c, 0, 0.1, d / 2, 0.015);
    Bb(o, 0.7, 1.26, 0.03, shade(c, -0.25), 0, 0.1, d / 2 + 0.04, 0.01);
    ball(o, 0.03, GOLD, 0.22, 0.75, d / 2 + 0.07, 6);
  }
  for (const side of [1, -1]) put(o, rbox(w + 0.3, 0.06, 1.1, 0.015), roofColor, 0, 2.15, (side * d) / 3.4, side * 0.42);
  B(o, w + 0.3, 0.08, 0.1, shade(roofColor, -0.25), 0, 2.36, 0, 0.02);
}

export function harbour(info: LevelInfo) {
  seed(23);
  const s = new Stage(info, 15.5, 13);
  const { r } = s;

  // The sea is the diorama's top; everything else stands on land above it.
  diorama(s, SEA);
  const land = grp(r, 0, LAND, 0);
  const quay = grp(r, 0, QUAY_TOP, 0);
  Bb(r, 31, LAND, 14, "#4b8139", 0, 0, -6, 0.04); // grass
  Bb(r, 14.5, LAND, 12, SAND, -8.25, 0, 7, 0.03); // the beach
  Bb(r, 16.5, QUAY_TOP, 3.6, QUAY, 7.25, 0, -0.8, 0.02); // the quay
  Bb(r, 16.5, 0.34, 0.14, "#8a8478", 7.25, 0, 1.0, 0.02);
  for (let i = 0; i < 90; i++) B(land, 0.08, 0.006, 0.08, "#d6c188", -15 + rnd() * 13.5, 0.003, 1.6 + rnd() * 10.8, 0.001);
  for (let x = -0.4; x < 15.4; x += 1.3) B(quay, 0.04, 0.006, 3.4, "#b4ad9f", x, 0.003, -0.8, 0.001);

  // ── Back row ──
  s.lot({ kind: "house", tier: 3, wall: "#f4ecd2", roof: "#4a6fa8", seed: 2 }, "Skipper's", -11, -8.7, LAND);
  const market = { kind: "shop", theme: "warehouse", s: 1, color: "#3f7fa8", work: false } as const;
  s.lot(market, "Fish Market", -3.2, -8.7, LAND);
  const office = { kind: "shop", theme: "travel", s: 1, color: "#2a7fb4", work: false } as const;
  s.lot(office, "Ferries", 3.6, -8.7, LAND);
  lighthouse(land, 11.5, -8.8);

  // Behind the fish market: yellow boots drying upside down on a rack, and one red.
  const M = shopLayout("warehouse", 1, "#3f7fa8");
  const rackZ = -8.7 + M.z - M.d / 2 - 0.42;
  const rack = grp(land, -3.2, G, rackZ);
  Bb(rack, 3.0, 0.08, 0.1, WOOD_DARK, 0, 1.1, 0, 0.02);
  for (const side of [-1, 1]) Bb(rack, 0.09, 1.2, 0.09, WOOD_DARK, side * 1.5, 0, 0, 0.02);
  const bootAt = (g: Group, x: number, c: string) => {
    Bb(g, 0.16, 0.42, 0.14, c, x, 0.66, 0, 0.05);
    Bb(g, 0.16, 0.13, 0.26, c, x, 0.56, 0.05, 0.05);
  };
  for (let i = 0; i < 9; i++) if (i !== 6) bootAt(rack, -1.2 + i * 0.3, "#f2c830");
  bootAt(grp(s.item("boot"), -3.2, LAND + G, rackZ), -1.2 + 6 * 0.3, "#d8353a");

  // Round the back of the ferry office: a notice board, papers, and the ticket.
  {
    const O = shopLayout("travel", 1, "#2a7fb4");
    const bz = -8.7 + O.z - O.d / 2 - 0.08;
    const board = grp(land, 3.6, G + 0.9, bz);
    B(board, 1.5, 1.0, 0.05, "#8a5a32", 0, 0, 0, 0.015);
    B(board, 1.36, 0.86, 0.02, "#c9a06a", 0, 0, -0.03, 0.005);
    for (const [x, y, w, h, c] of [[-0.45, 0.2, 0.3, 0.36, "#f4f2ea"], [0.05, 0.22, 0.26, 0.2, "#e6e2c8"], [0.45, -0.1, 0.34, 0.3, "#f4f2ea"], [-0.1, -0.2, 0.3, 0.22, "#dfe6ee"]] as const) {
      B(board, w, h, 0.01, c, x, y, -0.05, 0.002);
      ball(board, 0.015, RED, x, y + h / 2 - 0.03, -0.06, 5);
    }
    const it = grp(s.item("ticket"), 3.6 + 0.42, LAND + G + 1.2, bz - 0.055);
    B(it, 0.3, 0.13, 0.012, "#f5b5c8", 0, 0, 0, 0.002);
    B(it, 0.02, 0.13, 0.014, WHITE, 0.08, 0, 0, 0.001);
    ball(it, 0.015, "#3a78d4", 0, 0.05, -0.01, 5);
  }

  // The spyglass on the gallery, on the back of the tower.
  {
    const it = grp(s.item("spyglass"), 11.5 + 0.1, LAND + GALLERY + 0.05, -8.8 - 0.74);
    put(it, cylinderGeo(0.04, 0.04, 0.34, 10), GOLD, 0, 0, 0, 0, 0, Math.PI / 2);
    put(it, cylinderGeo(0.03, 0.03, 0.3, 10), "#6a4426", 0.28, 0, 0, 0, 0, Math.PI / 2);
  }

  // ── The quay ──
  // A fish stall, the charm lying among the fish on the ice.
  stall(quay, 0.8, -1.1, [BLUE, WHITE]);
  {
    const y = 0.81;
    Bb(quay, 2.3, 0.08, 0.8, "#dff0f6", 0.8, y, -1.2, 0.02);
    for (let i = 0; i < 22; i++) {
      const c = ["#8fa8b8", "#b8c4cc", "#7f96a8", "#c98a6a"][i % 4];
      fish(quay, -0.2 + (i % 6) * 0.4, y + 0.08, -1.45 + Math.floor(i / 6) * 0.2, c, (i % 3) * 0.3);
    }
    const it = grp(s.item("charm"), 1.45, QUAY_TOP + y + 0.09, -0.86);
    put(it, rbox(0.24, 0.035, 0.09, 0.015), "#eef2f6", 0, 0.02, 0);
    put(it, coneGeo(0.05, 0.08, 4), "#d6dee6", -0.15, 0.02, 0, 0, 0, -Math.PI / 2);
    put(it, torusGeo(0.022, 0.006, 5, 10), GOLD, 0.14, 0.03, 0);
  }
  // Crab pots in a row: one has the keyring.
  for (const [x, z, has] of [[11.6, -1.9, false], [12.3, -1.9, true], [13.0, -1.9, false], [13.7, -1.9, false]] as const) {
    crateBox(s, x, QUAY_TOP, z, "crab pot", (inside, body) => {
      for (const k of [-0.2, 0, 0.2]) B(body, 0.015, 0.45, 0.63, "#5a6a5a", x + k, QUAY_TOP + 0.24, z, 0.002);
      if (!has) return;
      const it = grp(s.item("anchor", inside), x, QUAY_TOP + 0.08, z + 0.05);
      Bb(it, 0.03, 0.2, 0.03, "#8f98a8", 0, 0, 0, 0.006);
      put(it, torusGeo(0.09, 0.015, 5, 12, Math.PI), "#8f98a8", 0, 0.08, 0, 0, 0, Math.PI);
      put(it, torusGeo(0.03, 0.009, 5, 10), GOLD, 0, 0.23, 0);
    });
  }
  crane(quay, 8.6, -1.6);
  {
    const it = grp(s.item("cap"), 8.6, QUAY_TOP + 4.42, -1.6);
    cyl(it, 0.15, 0.13, 0.09, "#24406f", 0, 0, 0, 14);
    cyl(it, 0.17, 0.17, 0.03, WHITE, 0, 0.09, 0, 14);
    B(it, 0.22, 0.02, 0.1, INK, 0, 0.015, 0.16, 0.008);
  }
  for (const x of [1.0, 4.0, 10.6, 13.4]) bollard(quay, x, 0.7);
  s.coin(13.4, QUAY_TOP + 0.41, 0.7);
  lifebuoyStand(quay, 3.0, -2.3);
  lifebuoyStand(quay, 10.4, -2.3);
  barrel(quay, 6.0, -2.1);
  barrel(quay, 6.5, -2.2);
  barrelBox(s, 7.0, QUAY_TOP, -1.9, "barrel", (inside) => s.coin(7.0, QUAY_TOP + 0.06, -1.9, inside));
  crate(quay, 5.2, -2.1, 0.5);
  crate(quay, 5.2, -2.1, 0.36, 0.5);
  logs(quay, 3.9, -1.4);
  lampPost(quay, -0.4, 0.5);
  lampPost(quay, 14.8, 0.5);
  // Nets drying.
  for (let i = 0; i < 6; i++) B(quay, 0.9, 0.02 + (i % 2) * 0.01, 0.1, "#6f8a6a", 11 + (i % 2) * 0.1, 0.02 + i * 0.015, -0.3 + i * 0.12, 0.004);

  // ── The pier: planks on legs, a boat either side ──
  for (let z = 1.15; z < 11; z += 0.42) Bb(r, 2.4, 0.09, 0.38, shade(WOOD, (rnd() - 0.5) * 0.14), 6, LAND - 0.07, z, 0.012);
  for (let z = 1.8; z < 11; z += 1.8) {
    for (const x of [4.95, 7.05]) cyl(r, 0.1, 0.11, LAND + 0.7, "#7a5a3a", x, -0.2, z, 8);
  }
  bollard(r, 5.1, 10.4, LAND);
  s.coin(7.05, LAND + 0.52, 10.8);
  cyl(r, 0.1, 0.11, LAND + 0.7, "#7a5a3a", 7.05, -0.2, 10.8, 8);
  bench(grp(r, 0, LAND, 0), 6.9, 6.4, -Math.PI / 2);
  person(grp(r, 0, LAND, 0), 5.5, 8.0, 0.4, FOLK[3]);
  // The bottle, stuck among the legs under the planks.
  {
    const it = grp(s.item("bottle"), 7.12, 0.08, 5.3);
    put(it, cylinderGeo(0.05, 0.05, 0.2, 10), "#5ab06a", 0, 0, 0, 0, 0.7, Math.PI / 2);
    put(it, cylinderGeo(0.022, 0.04, 0.09, 8), "#5ab06a", 0.12, 0, -0.09, 0, 0.7, Math.PI / 2);
    B(it, 0.1, 0.012, 0.03, "#f4f2ea", 0, 0.055, 0, 0.003);
  }
  boat(r, 9.9, 6.2, "#2f5fa8");
  boat(r, 2.4, 6.6, "#c9473a");
  chestBox(s, 9.9, 0.54, 7.6, "sea chest", (inside) => {
    const it = grp(s.item("compass", inside), 9.86, 0.62, 7.6);
    cyl(it, 0.09, 0.09, 0.04, "#c9a227", 0, 0, 0, 14);
    cyl(it, 0.07, 0.07, 0.045, "#f4f2ea", 0, 0, 0, 14);
    B(it, 0.1, 0.01, 0.015, RED, 0, 0.05, 0, 0.002);
  });
  barrel(grp(r, 0, 0.54, 0), 9.4, 5.9);
  crate(grp(r, 0, 0.54, 0), 10.4, 8.0, 0.4);
  for (let i = 0; i < 4; i++) B(r, 0.5, 0.03 + (i % 2) * 0.02, 0.1, "#6f8a6a", 2.4 + (i - 1.5) * 0.08, 0.57, 7 + i * 0.1, 0.004);
  // Yellow floats across the harbour mouth, a rope between them, and the duck.
  B(r, 15, 0.02, 0.02, "#e8e2d6", 7.5, 0.06, 12.2, 0.004);
  for (let x = 0.4; x < 15; x += 1.25) if (Math.abs(x - 9.15) > 0.2) floatBall(r, x, 12.2);
  {
    const it = grp(s.item("duck"), 9.15, 0.06, 12.2);
    ball(it, 0.13, SUN, 0, 0.06, 0, 10);
    ball(it, 0.085, SUN, 0.09, 0.2, 0, 10);
    B(it, 0.06, 0.02, 0.05, "#f08a24", 0.18, 0.2, 0, 0.008);
    ball(it, 0.012, INK, 0.13, 0.23, 0.05, 5);
  }

  // ── The beach ──
  for (const [x, c, rf, door] of [[-13.2, "#f29cc0", "#c9473a", false], [-10.8, "#8fc8e8", "#3f6096", true], [-8.4, "#f2d67a", "#3a9a5a", false]] as const) {
    hutWalls(land, x, 2.9, c, rf, door);
  }
  {
    const c = s.container("beach hut door");
    const door = c.part(-10.8 - 0.46, LAND + 0.1, 2.9 + 0.75, { ry: -1.9 });
    for (let i = 0; i < 6; i++) Bb(door, 0.92 / 6, 1.4, 0.05, i % 2 ? WHITE : RED, (0.92 / 6) * (i + 0.5), 0, 0, 0.005);
    ball(door, 0.03, GOLD, 0.8, 0.72, 0.04, 6);
    // Round the inside: a towel rail, a bucket, the necklace on its hook.
    Bb(land, 0.5, 0.3, 0.3, "#c46a3c", -11.2, 0.1, 2.4, 0.04);
    const it = grp(s.item("necklace", c.index), -10.6, LAND + 1.2, 2.9 - 0.68);
    put(it, torusGeo(0.15, 0.012, 5, 18, Math.PI), "#e8d8c0", 0, 0, 0, 0, 0, Math.PI);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      ball(it, 0.03, i % 2 ? "#f4c8c0" : "#f8f2e6", Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0.01, 6);
    }
  }
  // The upturned rowing boat: it tips up from one end.
  {
    const c = s.container("rowing boat");
    const x = -5;
    const z = 8.2;
    const hull = c.part(x, LAND, z - 1.1, { rx: -1.1 });
    Bb(hull, 1.0, 0.36, 2.2, "#3f8a6a", 0, 0, 1.1, 0.16);
    Bb(hull, 0.08, 0.06, 2.1, "#2e6a50", 0, 0.36, 1.1, 0.02);
    for (let i = 0; i < 3; i++) Bb(hull, 1.02, 0.03, 0.05, "#e8e2d6", 0, 0.2, 0.5 + i * 0.6, 0.008);
    const it = grp(s.item("tackle", c.index), x, LAND, z);
    Bb(it, 0.46, 0.22, 0.3, "#2f6fb4", 0, 0, 0, 0.03);
    Bb(it, 0.48, 0.05, 0.32, "#24568c", 0, 0.22, 0, 0.012);
    Bb(it, 0.16, 0.03, 0.03, "#c9ccd2", 0, 0.27, 0, 0.006);
  }
  sandcastle(land, -9, 10, 4, 0.5);
  sandcastle(land, -12.6, 8, 3, 0.42);
  sandcastle(land, -2.6, 11, 4, 0.72);
  {
    // On the tallest tower: the mound's 0.24, then its 0.72.
    const it = grp(s.item("sunhat"), -2.6, LAND + 0.24 + 0.72 + 0.02, 11);
    cyl(it, 0.24, 0.26, 0.02, "#e6cf8a", 0, 0, 0, 16);
    cyl(it, 0.1, 0.12, 0.1, "#e6cf8a", 0, 0.02, 0, 12);
    cyl(it, 0.121, 0.121, 0.03, RED, 0, 0.02, 0, 12);
  }
  beachUmbrella(land, -13, 5.8, RED);
  beachUmbrella(land, -7, 5.4, BLUE);
  beachUmbrella(land, -3.4, 5.6, "#3a9a5a");
  beachUmbrella(land, -11, 11.2, "#f2a43a");
  towel(land, -12.2, 6.2, RED, WHITE);
  towel(land, -6.2, 5.9, BLUE, WHITE);
  towel(land, -2.5, 6.2, "#3a9a5a", SUN);
  towel(land, -10, 11.4, "#f2a43a", WHITE);
  for (let i = 0; i < 26; i++) {
    const x = -14.8 + rnd() * 13.4;
    const z = 4 + rnd() * 8.6;
    if (i % 3 === 0) put(land, coneGeo(0.05, 0.1, 7), i % 2 ? "#f4c8c0" : "#f8f2e6", x, 0.04, z, 1.2, i);
    else ball(land, 0.04, "#d8c8a8", x, 0.03, z, 5);
  }
  // A crab, a bucket and spade.
  ball(land, 0.08, "#d8453a", -5.8, 0.07, 11.4, 7);
  for (const side of [-1, 1]) B(land, 0.08, 0.02, 0.02, "#d8453a", -5.8 + side * 0.1, 0.05, 11.45, 0.004);
  cyl(land, 0.11, 0.08, 0.16, RED, -8.0, 0, 9.2, 10);
  Bb(land, 0.05, 0.3, 0.02, BLUE, -7.7, 0, 9.3, 0.008);

  // ── Townsfolk and gulls ──
  const q = Math.PI / 2;
  person(quay, 0.8, -2.0, 0, FOLK[2]);
  person(quay, 1.3, 0.1, Math.PI, FOLK[1]);
  person(quay, 3.2, 0.3, -q, FOLK[3]);
  person(quay, 7.5, -0.4, q, FOLK[0]);
  person(quay, 11.9, -0.6, Math.PI, FOLK[5]);
  person(land, -6.6, 2.6, q, FOLK[4]);
  person(land, -12.6, 6.9, 0, FOLK[1]);
  person(land, -3.8, 7.6, -q, FOLK[2], 1.0);
  person(land, -8.2, 8.8, 1, FOLK[3], 1.0);
  person(land, -14, 0.6, q, FOLK[0]);
  for (const [x, z, ry] of [[1.8, 0.4, 1], [5.2, -0.4, 3], [9.4, 0.2, 0], [12.2, 0.3, 2], [-1.2, 1.9, 2], [-4.6, 3.2, 1]]) {
    const gull = grp(r, x, z > 1.3 || x < -1 ? LAND : QUAY_TOP, z);
    pigeon(gull, 0, 0, ry);
  }

  // ── Edges ──
  for (let x = -14.5; x <= 14.6; x += 1.45) tree(land, x, -12.6 + rnd() * 0.2, 1.0 + rnd() * 0.25, 9);
  for (let z = -11.2; z <= 0; z += 1.45) tree(land, -15, z, 1.0 + rnd() * 0.25, 9);
  for (let z = -11.2; z <= -3.4; z += 1.45) tree(land, 15, z, 1.0 + rnd() * 0.25, 9);
  for (const [x, z] of [[-14.2, -2.6], [-7.8, -3.4], [-1.6, -3.6], [7.2, -4.4], [8.9, -6.2], [14, -3.2]]) flowers(land, x, z, 6);
  for (const [x, z] of [[-13.0, -3.6], [-5.2, -4.0], [7.6, -3.6], [13.3, -4.2]]) tallGrass(land, x, z);
  bush(land, -9.4, -3.8);
  bush(land, 1.8, -4.0);
  bush(land, 9.2, -4.2);

  return s.finish();
}
