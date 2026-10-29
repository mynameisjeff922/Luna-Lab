import { PAYROLL, gymLayout, shade } from "@/lib/world";
import { B, Bb, ball, cyl, cylinderGeo, grp, put, torusGeo, type Group } from "./core";
import { cottage } from "./homes";
import {
  FRONT,
  SIGN_EAVE,
  GOLD,
  WHITE,
  beam,
  bench,
  bush,
  door,
  emblem,
  fence,
  lampPost,
  path,
  rod,
  roof,
  tallGrass,
  tree,
  tufts,
  vergePath,
  walls,
  win,
} from "./parts";

// ── The Gym, the PITC Payroll office, the land plot and vacant lots ─────────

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

export function gym(c: Group, r: Group, tier: number, progress: number | null) {
  const { w, d, h, z } = gymLayout(tier);
  const zf = z + d / 2;
  if (tier === 0) {
    // A closed gym: a grey stone shed, its doors boarded up.
    const grey = "#b9b2a6";
    walls(c, { z, w, d, h, c: grey });
    roof(c, { y: h, z, w, d, h: 1.0, color: "#7d8590", wall: grey, oh: SIGN_EAVE });
    door(c, 0, zf + 0.02, { c: "#8b7a66", w: 0.9, h: 1.1, lamp: false });
    for (const s of [-1, 1]) beam(c, -0.55, 0.35 + (s + 1) * 0.25, 0.55, 0.6 + (s + 1) * 0.2, zf + 0.12, "#a07650");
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
  roof(c, { y: h, z, w, d, h: rh, color: slate, wall: stone, trim: gold ? GOLD : WHITE, oh: SIGN_EAVE });
  const doorW = Math.min(1.5, w * 0.34);
  door(c, 0, zf + 0.02, { c: "#6b4a2e", double: true, w: doorW, h: Math.min(1.75, h - 0.95), lamp: false });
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


// ── PITC Payroll office ──

/** A small office under a teal tiled roof, set back so the queue has the front yard, an invoice drop-box by the door. */
export function payroll(c: Group, r: Group) {
  const { w, h, d, z } = PAYROLL;
  const zf = z + d / 2;
  const teal = "#2b9c95";
  const wall = "#f6eedb";
  walls(c, { z, w, d, h, c: wall });
  roof(c, { y: h, z, w, d, h: 1.2, color: teal, wall, oh: SIGN_EAVE });
  door(c, 0, zf + 0.02, { c: "#1f6b66" });
  for (const side of [-1, 1]) {
    win(c, side * 1.15, 1.0, zf + 0.02, { shut: teal });
    win(c, side * 0.9, 1.1, z - d / 2 - 0.02, { w: 0.6, h: 0.7, ry: Math.PI });
    win(c, side * (w / 2 + 0.02), 1.1, z, { w: 0.5, h: 0.6, ry: (side * Math.PI) / 2 });
  }
  Bb(c, 0.4, 0.7, 0.34, teal, 1.5, 0, zf + 0.3, 0.06);
  B(c, 0.44, 0.08, 0.38, shade(teal, -0.25), 1.5, 0.74, zf + 0.3, 0.03);
  B(c, 0.26, 0.04, 0.02, "#2f2f35", 1.5, 0.58, zf + 0.48, 0.01);
  bench(c, 2.75, -0.3, -Math.PI / 2);
  path(c, 0, zf + 0.45, FRONT, 1.4, "#d8cfb8");
  vergePath(r, 0, 1.4, "#d8cfb8");
  lampPost(c, 2.8, 2.6);
  tree(c, -2.6, -2.3, 0.85);
  tree(c, 2.6, -2.4, 0.8);
}

// ── Vacant lots and the land plot ──

/** Time-lapse only: bare earth, a few stones and weeds. Its "For sale" / "For lease" board is drawn from `lotSign`. */
export function vacant(c: Group) {
  for (const [x, z, s] of [[-1.4, -1.2, 0.5], [0.6, -1.8, 0.35], [-0.4, 0.9, 0.28]]) {
    Bb(c, s, s * 0.5, s * 0.8, shade("#a39e94", s - 0.4), x, 0, z, 0.08);
  }
  tallGrass(c, -2.2, -2.1);
  tallGrass(c, 2.3, -0.6);
  tufts(c, 6.2, 5.6, 10);
}

/** The house the land plot builds towards, in the stages its payments buy. */
const SITE = { w: 3.2, d: 2.6, z: -0.8 };

/**
 * The land purchase builds up one stage per paid payment: a survey, six
 * fence sections, foundation, walls, roof, and a finished house on the 17th.
 */
export function land(c: Group, r: Group, paid: number) {
  if (paid >= 17) {
    cottage(c, r, "#fbe8c8", "#c0583f");
    return;
  }
  if (paid <= 0) {
    vacant(c);
    return;
  }
  // Survey stakes at the corners, orange-tipped.
  for (const [x, z] of [[-2.9, -2.6], [2.9, -2.6], [-2.9, 2.6], [2.9, 2.6]]) {
    cyl(c, 0.04, 0.04, 0.5, "#c79a6b", x, 0, z, 6);
    ball(c, 0.07, "#f2994a", x, 0.52, z, 8);
  }
  // Six fence sections, one per payment from the 2nd to the 7th.
  const hw = 3.05;
  const hd = 2.8;
  const sections: [number, number, number, number][] = [
    [-hw, -hd, 0, -hd],
    [0, -hd, hw, -hd],
    [-hw, -hd, -hw, hd],
    [hw, -hd, hw, hd],
    [-hw, hd, -0.6, hd],
    [0.6, hd, hw, hd],
  ];
  sections.slice(0, Math.min(6, paid - 1)).forEach(([x0, z0, x1, z1]) => fence(c, x0, z0, x1, z1));

  const { w, d, z } = SITE;
  if (paid >= 8) {
    Bb(c, w + 0.3, 0.1 * Math.min(3, paid - 7), d + 0.3, "#b7b2a8", 0, 0, z, 0.03);
    // Building materials until the roof is on.
    for (let i = 0; i < 6; i++) Bb(c, 0.3, 0.12, 0.16, "#b5634b", -2.2 + (i % 3) * 0.32, Math.floor(i / 3) * 0.12, 1.4, 0.02);
    Bb(c, 0.5, 0.18, 0.34, "#e2dccf", -2.0, 0, 2.1, 0.06);
    Bb(c, 0.6, 0.22, 0.42, "#6b7480", 2.2, 0.18, 1.6, 0.05);
    put(c, cylinderGeo(0.14, 0.14, 0.06, 14), "#2f2f35", 2.55, 0.14, 1.6, 0, 0, Math.PI / 2);
    for (const sz of [-0.15, 0.15]) rod(c, 1.95, 0.25, 1.6, 0.5, 1.6 + sz, "#6b7480", 0.04);
  }
  const floor = 0.3;
  if (paid >= 11) {
    const h = 2.0 * Math.min(1, (paid - 10) / 4);
    const wall = "#fbe8c8";
    Bb(c, w, h, 0.18, wall, 0, floor, z - d / 2 + 0.09, 0.03);
    for (const side of [-1, 1]) {
      Bb(c, 0.18, h, d, wall, side * (w / 2 - 0.09), floor, z, 0.03);
      // The front wall in two pieces either side of the doorway.
      Bb(c, w / 2 - 0.4, h, 0.18, wall, side * (w / 4 + 0.2), floor, z + d / 2 - 0.09, 0.03);
    }
    // Scaffolding round the walls while they go up and the roof goes on.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) cyl(c, 0.03, 0.03, 2.7, "#8f8a80", sx * (w / 2 + 0.3), 0, z + sz * (d / 2 + 0.3), 6);
      Bb(c, 0.3, 0.05, d + 0.6, "#b07a46", sx * (w / 2 + 0.3), 1.3, z, 0.01);
    }
  }
  if (paid === 15) {
    // Bare rafters.
    for (let i = 0; i < 6; i++) {
      const x = -w / 2 + 0.15 + ((w - 0.3) * i) / 5;
      const g = grp(c, x, floor + 2.0, z, Math.PI / 2);
      rod(g, -d / 2 - 0.2, 0, 0, 1.2, 0, "#a57446", 0.08);
      rod(g, 0, 1.2, d / 2 + 0.2, 0, 0, "#a57446", 0.08);
    }
  }
  if (paid >= 16) roof(c, { y: floor + 2.0, z, w, d, h: 1.2, color: "#c0583f", wall: "#fbe8c8" });
}
