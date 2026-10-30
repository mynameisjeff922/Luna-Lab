"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { Building, Route, TextSign, Waiter, WildPokemon, World } from "@/lib/world";
import { shade } from "@/lib/world";
import { formatCurrency } from "@/lib/format";
import { cloudGeometry, lotGeometry, terrainGeometry } from "./kit/buildings";
import { rbox } from "./kit/core";
import { WalkerMaterial, asWritten, makeLotMaterial } from "./kit/material";

interface TownSceneProps {
  world: World;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** The Townsfolk on/off toggle. Still nothing moves under prefers-reduced-motion. */
  traffic: boolean;
  /**
   * Whether a data change replays the pop-up grow. Off in the time-lapse, so
   * each month swaps in place rather than every lot rising from zero again.
   */
  animate: boolean;
  /** Night: moonlight, lit windows, and everyone goes inside until morning. */
  night: boolean;
  /**
   * Privacy mode. The garden signboards paint each balance into the scene,
   * out of reach of the `.amount` CSS mask, so they paint "****" instead.
   */
  hideAmounts: boolean;
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** A tap that moved further than this (px) was an orbit drag, not a selection. */
const TAP_SLOP = 6;

const GROW_SECONDS = 0.7;
const GROW_STAGGER = 0.035;

/** How far building `index` has grown `t` seconds into the grow animation: 0 → 1, with a small overshoot. */
function growth(t: number, index: number) {
  const p = Math.min(1, Math.max(0, (t - index * GROW_STAGGER) / GROW_SECONDS));
  // Ease out with a small overshoot, like a block popping into place.
  const s = 1.4;
  return p === 1 ? 1 : 1 + (s + 1) * Math.pow(p - 1, 3) + s * Math.pow(p - 1, 2);
}

/** Whether every building up to `last` has finished growing by `t`. */
function grown(t: number, last: number) {
  return t >= last * GROW_STAGGER + GROW_SECONDS;
}

/** Every walker part is one of these, scaled per part: a soft rounded block, so heads read round and bodies as capsules. */
const PART = rbox(1, 1, 1, 0.3);
const WHITE_HEX = "#ffffff";
const scratch = new THREE.Object3D();
const scratchColor = new THREE.Color();

/** Room for `n` instances, rounded up so small data changes reuse the same mesh. */
function capacityFor(n: number) {
  return Math.max(64, Math.ceil(n / 256) * 256);
}

// ── The ground, streets and scenery ─────────────────────────────────────────

/**
 * The ground slab, streets and everything round the lots — trees, flowers,
 * fences, signposts — as one merged mesh, and the clouds as another: two
 * draw calls. The terrain depends only on where the lots are, so it is
 * rebuilt only when the layout changes, not every month of the time-lapse.
 */
function Terrain({ world, night }: { world: World; night: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const layout = `${world.halfW},${world.halfD}:${world.buildings.map((b) => `${b.x},${b.z}`).join(";")}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ground = useMemo(() => terrainGeometry(world), [layout]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const clouds = useMemo(() => cloudGeometry(world.clouds), [layout]);
  useEffect(
    () => () => {
      ground.dispose();
      clouds.dispose();
    },
    [ground, clouds],
  );
  const groundLook = useMemo(makeLotMaterial, []);
  const cloudLook = useMemo(makeLotMaterial, []);
  useEffect(
    () => () => {
      groundLook.material.dispose();
      cloudLook.material.dispose();
    },
    [groundLook, cloudLook],
  );
  useLayoutEffect(() => {
    groundLook.night.value = night ? 1 : 0;
    cloudLook.night.value = night ? 1 : 0;
    invalidate();
  }, [groundLook, cloudLook, night, invalidate]);

  return (
    <>
      <mesh geometry={ground} material={groundLook.material} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={clouds} material={cloudLook.material} raycast={() => null} />
    </>
  );
}

// ── Lots built by the kit: one merged mesh each ─────────────────────────────

interface KitLotProps {
  building: Building;
  index: number;
  geometry: THREE.BufferGeometry;
  /** How far towards white: another lot is selected (0.55), or this one is hovered (0.25). */
  dim: number;
  night: boolean;
  /** Changes on every rebuild of the town; with `animate`, the lot grows again. */
  world: World;
  animate: boolean;
  onSelect: (id: string) => void;
  onHover: (index: number | null) => void;
}

/**
 * Everything on one lot — plate, building, garden, props — as ONE mesh, so
 * a lot is a single draw call however many parts it has. Selection and
 * night are uniforms on its own material, so a tap adds nothing to draw.
 */
function KitLot({ building, index, geometry, dim, night, world, animate, onSelect, onHover }: KitLotProps) {
  const ref = useRef<THREE.Mesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  const lot = useMemo(makeLotMaterial, []);
  useEffect(() => () => lot.material.dispose(), [lot]);

  useLayoutEffect(() => {
    lot.dim.value = dim;
    lot.night.value = night ? 1 : 0;
    invalidate();
  }, [lot, dim, night, invalidate]);

  // Rise out of the ground with the rest of the town whenever the data changes.
  const growStart = useRef<number | null>(null);
  const reducedMotion = useMemo(prefersReducedMotion, []);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    growStart.current = reducedMotion || !animate ? null : -1;
    mesh.scale.y = growStart.current === null ? 1 : 1e-3;
    invalidate();
    // As with the boxes, `animate` is read when the data changes, not reacted to.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, reducedMotion, invalidate]);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh || growStart.current === null) return;
    if (growStart.current < 0) growStart.current = clock.elapsedTime;
    const t = clock.elapsedTime - growStart.current;
    mesh.scale.y = Math.max(1e-3, growth(t, index));
    if (grown(t, index)) growStart.current = null;
    else invalidate();
  });

  return (
    <mesh
      ref={ref}
      position={[building.x, 0, building.z]}
      geometry={geometry}
      material={lot.material}
      castShadow
      receiveShadow
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        e.stopPropagation();
        onHover(index);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        onHover(null);
        document.body.style.cursor = "";
      }}
      onClick={(e) => {
        if (e.delta > TAP_SLOP) return;
        e.stopPropagation();
        onSelect(building.id);
      }}
    />
  );
}

function KitLots({ world, selectedId, onSelect, animate, night }: Omit<TownSceneProps, "traffic" | "hideAmounts">) {
  const [hovered, setHovered] = useState<number | null>(null);
  const lots = useMemo(
    () => world.buildings.map((building, index) => ({ building, index, geometry: lotGeometry(building.model) })),
    [world.buildings],
  );
  const selected = selectedId === null ? -1 : world.buildings.findIndex((b) => b.id === selectedId);
  return lots.map(({ building, index, geometry }) => (
    <KitLot
      key={building.id}
      building={building}
      index={index}
      geometry={geometry}
      dim={selected >= 0 && index !== selected ? 0.55 : hovered === index ? 0.25 : 0}
      night={night}
      world={world}
      animate={animate}
      onSelect={onSelect}
      onHover={setHovered}
    />
  ));
}

// ── Traffic: townsfolk walking the money between lots ───────────────────────

/** Walking speed, in tiles per second. */
const SPEED = 1.8;
/** Distance over which a walker grows out of (and shrinks into) its lot. */
const RAMP = 0.8;
/** Walkers are drawn bigger than life against the houses, so they read at the default zoom. */
const WALKER_SCALE = 1.5;
const ROAD_Y = 0.03;

/** Someone in the walker mesh: carrying money along a route, waiting at the payroll office, or a wild Pokémon. */
type Walker =
  | { kind: "wild"; wild: WildPokemon; parts: Part[]; scale: number }
  | { kind: "mover"; route: Route; phase: number; parts: Part[]; from: string; to: string }
  | { kind: "waiter"; waiter: Waiter; parts: Part[] };

interface Part {
  /** Offset in walker space: x forward, y up, z to the side. */
  o: [number, number, number];
  s: [number, number, number];
  color: string;
  /** Swings forward (1) or back (-1) with each step: legs, arms, and whatever the hand holds. */
  swing?: number;
}

const SKIN = "#f6d0a8";
const INK = "#2f2f35";

interface Outfit {
  top: string;
  /** Trousers — or skin, under shorts or a dress. */
  legs: string;
  hair: string;
  /** A cap in this colour; without one, the hair and its fringe show. */
  cap?: string;
  /** Hair down to the shoulders at the back. */
  long?: boolean;
  /** What the right hand carries: a coin pouch for income, a shopping bag for spending. */
  bag: string;
  bagTrim: string;
}

/**
 * A Gen 3 overworld townsperson in boxes: a big head on a short body, legs
 * and arms that swing as they walk, something carried in the right hand.
 * Thirteen parts whatever the outfit.
 */
function townsperson(o: Outfit): Part[] {
  return [
    { o: [0, 0.13, -0.075], s: [0.12, 0.26, 0.1], color: o.legs, swing: 1 },
    { o: [0, 0.13, 0.075], s: [0.12, 0.26, 0.1], color: o.legs, swing: -1 },
    { o: [0, 0.38, 0], s: [0.2, 0.28, 0.3], color: o.top },
    { o: [0, 0.37, -0.19], s: [0.1, 0.26, 0.08], color: o.top, swing: -1 },
    { o: [0, 0.37, 0.19], s: [0.1, 0.26, 0.08], color: o.top, swing: 1 },
    { o: [0.01, 0.67, 0], s: [0.3, 0.32, 0.32], color: SKIN },
    // Cap or hair on top, hair down the back, then a brim or a fringe in front.
    { o: [-0.01, 0.85, 0], s: [0.33, 0.09, 0.35], color: o.cap ?? o.hair },
    { o: [-0.14, o.long ? 0.6 : 0.7, 0], s: [0.07, o.long ? 0.34 : 0.22, 0.34], color: o.hair },
    o.cap
      ? { o: [0.21, 0.81, 0], s: [0.14, 0.03, 0.28], color: o.cap }
      : { o: [0.155, 0.79, 0], s: [0.03, 0.07, 0.32], color: o.hair },
    { o: [0.165, 0.67, -0.07], s: [0.02, 0.08, 0.045], color: INK },
    { o: [0.165, 0.67, 0.07], s: [0.02, 0.08, 0.045], color: INK },
    { o: [0.03, 0.19, 0.27], s: [0.16, 0.17, 0.1], color: o.bag, swing: 1 },
    { o: [0.03, 0.29, 0.27], s: [0.1, 0.05, 0.105], color: o.bagTrim, swing: 1 },
  ];
}

const COIN_POUCH = "#f2c14e";
const POUCH_TIE = "#9a6a2a";
const SHOPPING_BAG = "#f7f2e6";
const SHOP_RED = "#e0483c";

/** Income walks home in blue, a coin pouch in hand — two looks, so a busy street isn't all twins. */
const EARNERS: Part[][] = [
  townsperson({ top: "#3a78d4", legs: "#38415c", hair: "#5a3a22", cap: "#24488f", bag: COIN_POUCH, bagTrim: POUCH_TIE }),
  townsperson({ top: "#5b9be6", legs: SKIN, hair: "#3a2a1e", long: true, bag: COIN_POUCH, bagTrim: POUCH_TIE }),
];

/** Spending heads out to the shops in red, a shopping bag in hand. */
const SHOPPERS: Part[][] = [
  townsperson({ top: SHOP_RED, legs: "#3d3d4a", hair: "#2f2a26", cap: "#f4f2ea", bag: SHOPPING_BAG, bagTrim: SHOP_RED }),
  townsperson({ top: "#ef6f8e", legs: SKIN, hair: "#7a4a2a", long: true, bag: SHOPPING_BAG, bagTrim: SHOP_RED }),
];

/** Transfers between your own accounts: a Poké Ball rolling across. */
const POKE_BALL: Part[] = [
  { o: [0, 0.12, 0], s: [0.3, 0.12, 0.3], color: "#ffffff" },
  { o: [0, 0.25, 0], s: [0.3, 0.13, 0.3], color: "#e3352f" },
  { o: [0, 0.185, 0], s: [0.32, 0.03, 0.32], color: INK },
  { o: [0.155, 0.185, 0], s: [0.02, 0.08, 0.08], color: "#ffffff" },
];

const HIGHLIGHT_RED = "#e3352f";

/** The rounded-block models. Order matches `species` from world.ts. */
const SPECIES_PARTS: Part[][] = [
  // Pikachu: yellow, black-tipped ears, red cheeks, a zigzag tail.
  [
    { o: [0, 0.2, 0], s: [0.24, 0.3, 0.26], color: "#f8d238" },
    { o: [0.03, 0.46, 0], s: [0.32, 0.28, 0.36], color: "#f8d238" },
    { o: [0, 0.66, -0.12], s: [0.06, 0.2, 0.07], color: "#f8d238" },
    { o: [0, 0.66, 0.12], s: [0.06, 0.2, 0.07], color: "#f8d238" },
    { o: [0, 0.78, -0.12], s: [0.065, 0.07, 0.075], color: INK },
    { o: [0, 0.78, 0.12], s: [0.065, 0.07, 0.075], color: INK },
    { o: [0.19, 0.5, -0.09], s: [0.02, 0.06, 0.05], color: INK },
    { o: [0.19, 0.5, 0.09], s: [0.02, 0.06, 0.05], color: INK },
    { o: [0.18, 0.42, -0.15], s: [0.02, 0.06, 0.06], color: HIGHLIGHT_RED },
    { o: [0.18, 0.42, 0.15], s: [0.02, 0.06, 0.06], color: HIGHLIGHT_RED },
    { o: [0.04, 0.04, -0.09], s: [0.14, 0.08, 0.1], color: "#f8d238", swing: 1 },
    { o: [0.04, 0.04, 0.09], s: [0.14, 0.08, 0.1], color: "#f8d238", swing: -1 },
    { o: [-0.2, 0.3, 0], s: [0.2, 0.06, 0.04], color: "#a8703a" },
    { o: [-0.3, 0.42, 0], s: [0.08, 0.2, 0.04], color: "#f8d238" },
  ],
  // Bulbasaur: teal on four legs, a green bulb on its back.
  [
    { o: [0, 0.18, 0], s: [0.4, 0.26, 0.3], color: "#7fcfb0" },
    { o: [0.24, 0.3, 0], s: [0.28, 0.24, 0.3], color: "#7fcfb0" },
    { o: [-0.06, 0.4, 0], s: [0.28, 0.28, 0.28], color: "#3f9a48" },
    { o: [-0.06, 0.56, 0], s: [0.1, 0.1, 0.1], color: "#55b860" },
    { o: [0.385, 0.33, -0.09], s: [0.02, 0.06, 0.05], color: "#c23b3b" },
    { o: [0.385, 0.33, 0.09], s: [0.02, 0.06, 0.05], color: "#c23b3b" },
    { o: [0.13, 0.05, -0.1], s: [0.1, 0.12, 0.1], color: "#5fb896", swing: 1 },
    { o: [0.13, 0.05, 0.1], s: [0.1, 0.12, 0.1], color: "#5fb896", swing: -1 },
    { o: [-0.13, 0.05, -0.1], s: [0.1, 0.12, 0.1], color: "#5fb896", swing: -1 },
    { o: [-0.13, 0.05, 0.1], s: [0.1, 0.12, 0.1], color: "#5fb896", swing: 1 },
  ],
  // Charmander: orange, a cream belly, a flame on its tail.
  [
    { o: [0, 0.22, 0], s: [0.22, 0.3, 0.24], color: "#f08a3c" },
    { o: [0.1, 0.2, 0], s: [0.06, 0.22, 0.18], color: "#f8e0a8" },
    { o: [0.04, 0.46, 0], s: [0.28, 0.26, 0.28], color: "#f08a3c" },
    { o: [0.18, 0.49, -0.08], s: [0.02, 0.07, 0.05], color: INK },
    { o: [0.18, 0.49, 0.08], s: [0.02, 0.07, 0.05], color: INK },
    { o: [0.02, 0.26, -0.15], s: [0.07, 0.15, 0.07], color: "#f08a3c", swing: -1 },
    { o: [0.02, 0.26, 0.15], s: [0.07, 0.15, 0.07], color: "#f08a3c", swing: 1 },
    { o: [0.03, 0.04, -0.08], s: [0.13, 0.08, 0.1], color: "#f08a3c", swing: 1 },
    { o: [0.03, 0.04, 0.08], s: [0.13, 0.08, 0.1], color: "#f08a3c", swing: -1 },
    { o: [-0.2, 0.16, 0], s: [0.24, 0.08, 0.08], color: "#f08a3c" },
    { o: [-0.33, 0.26, 0], s: [0.09, 0.17, 0.09], color: "#f8a23c" },
    { o: [-0.33, 0.3, 0], s: [0.05, 0.13, 0.05], color: "#f8d238" },
  ],
  // Squirtle: pale blue, a brown shell, a curled tail.
  [
    { o: [-0.06, 0.22, 0], s: [0.22, 0.3, 0.3], color: "#a8703a" },
    { o: [0.04, 0.22, 0], s: [0.2, 0.28, 0.26], color: "#7ec8e8" },
    { o: [0.13, 0.2, 0], s: [0.05, 0.22, 0.18], color: "#f4e6b8" },
    { o: [0.06, 0.46, 0], s: [0.28, 0.26, 0.3], color: "#7ec8e8" },
    { o: [0.2, 0.49, -0.08], s: [0.02, 0.07, 0.05], color: INK },
    { o: [0.2, 0.49, 0.08], s: [0.02, 0.07, 0.05], color: INK },
    { o: [0.04, 0.26, -0.17], s: [0.07, 0.15, 0.07], color: "#7ec8e8", swing: -1 },
    { o: [0.04, 0.26, 0.17], s: [0.07, 0.15, 0.07], color: "#7ec8e8", swing: 1 },
    { o: [0.04, 0.04, -0.09], s: [0.13, 0.08, 0.1], color: "#7ec8e8", swing: 1 },
    { o: [0.04, 0.04, 0.09], s: [0.13, 0.08, 0.1], color: "#7ec8e8", swing: -1 },
    { o: [-0.22, 0.14, 0], s: [0.12, 0.1, 0.08], color: "#7ec8e8" },
  ],
  // Snorlax: asleep sitting up, a great cream belly, eyes shut.
  [
    { o: [0, 0.42, 0], s: [0.7, 0.8, 0.9], color: "#3a6b7e" },
    { o: [0.3, 0.38, 0], s: [0.2, 0.62, 0.68], color: "#f2e3c2" },
    { o: [0.06, 0.86, 0], s: [0.5, 0.34, 0.56], color: "#3a6b7e" },
    { o: [0.28, 0.84, 0], s: [0.06, 0.24, 0.4], color: "#f2e3c2" },
    { o: [0.32, 0.9, -0.1], s: [0.02, 0.025, 0.1], color: INK },
    { o: [0.32, 0.9, 0.1], s: [0.02, 0.025, 0.1], color: INK },
    { o: [0.32, 0.79, 0], s: [0.02, 0.025, 0.16], color: INK },
    { o: [0.04, 1.06, -0.2], s: [0.1, 0.14, 0.1], color: "#3a6b7e" },
    { o: [0.04, 1.06, 0.2], s: [0.1, 0.14, 0.1], color: "#3a6b7e" },
    { o: [0.1, 0.5, -0.5], s: [0.22, 0.3, 0.18], color: "#3a6b7e" },
    { o: [0.1, 0.5, 0.5], s: [0.22, 0.3, 0.18], color: "#3a6b7e" },
    { o: [0.36, 0.1, -0.3], s: [0.3, 0.22, 0.24], color: "#f2e3c2" },
    { o: [0.36, 0.1, 0.3], s: [0.3, 0.22, 0.24], color: "#f2e3c2" },
  ],
];
/** Official heights in metres (PokéAPI / the Pokédex), same order: Pikachu, Bulbasaur, Charmander, Squirtle, Snorlax. */
const SPECIES_METRES = [0.4, 0.7, 0.6, 0.5, 2.1];
/** Index of the one who never moves. */
const SLEEPER = 4;
/** Townsfolk are taken as this tall, which sets the scale for everything alive in town. */
const PERSON_METRES = 1.7;

const topOf = (parts: Part[]) => Math.max(...parts.map((p) => p.o[1] + p.s[1] / 2));
const UNITS_PER_METRE = (topOf(EARNERS[0]) * WALKER_SCALE) / PERSON_METRES;

/** Each species at its real height beside the people: a model's top lands on metres × the town's scale. */
const SPECIES = SPECIES_PARTS.map((parts, i) => ({ parts, scale: (SPECIES_METRES[i] * UNITS_PER_METRE) / topOf(parts) }));

/** Pacing speed, radians of their back-and-forth per second. */
const PACE = 0.5;

/** The trainer-spotted "!": red, in a white bubble, over someone whose invoice is past due. */
const EXCLAIM: Part[] = [
  { o: [0.04, 1.2, 0], s: [0.05, 0.36, 0.28], color: "#ffffff" },
  { o: [0.04, 1.25, 0], s: [0.09, 0.17, 0.08], color: "#e3352f" },
  { o: [0.04, 1.1, 0], s: [0.09, 0.06, 0.08], color: "#e3352f" },
];
/** The payroll queue: earners waiting for their pay, the "!" over the past-due ones. */
const WAITING_PAST_DUE: Part[][] = EARNERS.map((parts) => [...parts, ...EXCLAIM]);

/** Instance slots per walker: the most parts anyone has; smaller ones leave slots at zero scale. */
const PARTS_PER_VEHICLE = Math.max(
  ...[...EARNERS, ...SHOPPERS, ...WAITING_PAST_DUE, ...SPECIES_PARTS, POKE_BALL].map((parts) => parts.length),
);

/** How long everyone takes to go inside at night, or come back out in the morning. */
const HOMEWARD_SECONDS = 1.2;

/** The j-th walker on a route: alternating looks for income and spending, a Poké Ball for a transfer. */
function partsFor(route: Route, j: number) {
  if (route.kind === "transfer") return POKE_BALL;
  return (route.kind === "income" ? EARNERS : SHOPPERS)[j % 2];
}

/** Position and heading along a route at distance `d`. */
function along(route: Route, d: number): [number, number, number] {
  const { points, lengths } = route;
  let k = 1;
  while (k < lengths.length - 1 && lengths[k] < d) k++;
  const [x0, z0] = points[k - 1];
  const [x1, z1] = points[k];
  const seg = lengths[k] - lengths[k - 1] || 1;
  const t = Math.min(1, Math.max(0, (d - lengths[k - 1]) / seg));
  // rotation.y maps local +x to (cos θ, -sin θ) in (x, z), so θ = atan2(-dz, dx).
  return [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, Math.atan2(-(z1 - z0), x1 - x0)];
}

/**
 * Every walker in one instanced mesh, a fixed number of box slots each:
 * the payroll queue first, then the walkers carrying money. Matrices change
 * every frame; colours only when the routes or the selection do. Picking is
 * off so a tap always lands on the lot underneath.
 */
interface TrafficProps {
  routes: Route[];
  waiters: Waiter[];
  wild: WildPokemon[];
  selectedId: string | null;
  /** The Townsfolk on/off toggle. */
  enabled: boolean;
  /** Frames allowed: toggle on, canvas on screen, tab visible, no reduced motion. */
  animate: boolean;
  night: boolean;
}

/** Writes one walker's boxes at time `t`, scaled by `presence` (0 = gone inside). */
function writeWalker(mesh: THREE.InstancedMesh, i: number, w: Walker, t: number, presence: number) {
  let x: number;
  let z: number;
  let heading: number;
  let k: number;
  let bob = 0;
  let stride = 0;
  if (w.kind === "mover") {
    const length = w.route.lengths[w.route.lengths.length - 1];
    const d = (t * SPEED + w.phase * length) % length;
    [x, z, heading] = along(w.route, d);
    k = Math.min(1, d / RAMP, (length - d) / RAMP) * WALKER_SCALE * presence;
    // Walking: legs and arms swing, and the body rises as the legs pass. A Poké Ball just rolls.
    if (w.route.kind !== "transfer") {
      const step = t * 11 + i * 1.7;
      stride = Math.sin(step) * 0.07;
      bob = Math.abs(Math.cos(step)) * 0.04;
    }
  } else if (w.kind === "wild") {
    const { range, phase } = w.wild;
    const pace = t * PACE + phase;
    x = w.wild.x + Math.sin(pace) * range;
    z = w.wild.z;
    k = w.scale * presence;
    if (range > 0) {
      // Pacing to and fro, little steps; rotation.y = π faces -x.
      heading = Math.cos(pace) >= 0 ? 0 : Math.PI;
      const step = t * 9 + i * 1.7;
      stride = Math.sin(step) * 0.03;
      bob = Math.abs(Math.cos(step)) * 0.03;
    } else {
      // Standing, facing the street, with the odd little hop. Snorlax just sleeps.
      heading = -Math.PI / 2;
      if (w.wild.species !== SLEEPER) bob = Math.max(0, Math.sin(t * 1.6 + phase) - 0.9) * 0.8;
    }
  } else {
    ({ x, z, heading } = w.waiter);
    k = WALKER_SCALE * presence;
    // Waiting, not walking: a slow, small fidget.
    bob = Math.abs(Math.sin(t * 2.4 + i * 1.3)) * 0.025;
  }
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  w.parts.forEach((part, p) => {
    const [, oy, oz] = part.o;
    const ox = part.o[0] + (part.swing ?? 0) * stride;
    // Rotate the part's offset by the heading, about y.
    scratch.position.set(x + (ox * cos + oz * sin) * k, ROAD_Y + (oy + bob) * k, z + (-ox * sin + oz * cos) * k);
    scratch.rotation.set(0, heading, 0);
    scratch.scale.set(part.s[0] * k + 1e-3, part.s[1] * k + 1e-3, part.s[2] * k + 1e-3);
    scratch.updateMatrix();
    mesh.setMatrixAt(i * PARTS_PER_VEHICLE + p, scratch.matrix);
  });
  scratch.rotation.set(0, 0, 0);
}

function Traffic({ routes, waiters, wild, selectedId, enabled, animate, night }: TrafficProps) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  // Those who stay put first, so "only them" is simply a shorter count.
  const standing = waiters.length + wild.length;
  const walkers = useMemo<Walker[]>(
    () => [
      ...waiters.map(
        (waiter, i): Walker => ({
          kind: "waiter",
          waiter,
          parts: (waiter.pastDue ? WAITING_PAST_DUE : EARNERS)[i % 2],
        }),
      ),
      ...wild.map((pokemon): Walker => ({ kind: "wild", wild: pokemon, ...SPECIES[pokemon.species] })),
      ...routes.flatMap((route) =>
        Array.from({ length: route.vehicles }, (_, j): Walker => ({
          kind: "mover",
          route,
          phase: j / route.vehicles,
          parts: partsFor(route, j),
          from: route.from,
          to: route.to,
        })),
      ),
    ],
    [routes, waiters, wild],
  );
  const capacity = capacityFor(walkers.length * PARTS_PER_VEHICLE);
  /** 1 = everyone out, 0 = everyone inside for the night. Eased between in useFrame. */
  const presence = useRef(night ? 0 : 1);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    walkers.forEach((w, i) => {
      const touches =
        selectedId === null ||
        (w.kind === "mover" && (w.from === selectedId || w.to === selectedId)) ||
        (w.kind === "waiter" && selectedId === "civic:payroll");
      for (let p = 0; p < PARTS_PER_VEHICLE; p++) {
        const slot = i * PARTS_PER_VEHICLE + p;
        if (p >= w.parts.length) {
          // A smaller species leaves its spare slots at zero scale for good.
          scratch.position.set(0, -10, 0);
          scratch.scale.set(0, 0, 0);
          scratch.updateMatrix();
          mesh.setMatrixAt(slot, scratch.matrix);
          mesh.setColorAt(slot, asWritten(scratchColor, WHITE_HEX));
          continue;
        }
        // Off-route walkers fade towards white rather than vanishing.
        mesh.setColorAt(slot, asWritten(scratchColor, touches ? w.parts[p].color : shade(w.parts[p].color, 0.7)));
      }
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
    invalidate();
  }, [walkers, selectedId, invalidate]);

  // Without frames (toggle off, off screen, reduced motion) nobody moves:
  // the queue stands still and walkers aren't drawn. Day/night snaps instead
  // of easing. With frames, kick one so useFrame picks up the change.
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    if (!animate) {
      presence.current = night ? 0 : 1;
      walkers.forEach((w, i) => w.kind !== "mover" && writeWalker(mesh, i, w, 0, presence.current));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.count = enabled && presence.current > 0 ? standing * PARTS_PER_VEHICLE : 0;
    } else {
      mesh.count = walkers.length * PARTS_PER_VEHICLE;
    }
    invalidate();
  }, [walkers, standing, enabled, animate, night, invalidate]);

  useFrame(({ clock }, delta) => {
    const mesh = ref.current;
    if (!mesh || !animate) return;
    // Night sends everyone inside, morning brings them out — eased, not snapped.
    // delta is capped: after a pause in on-demand rendering it can be seconds.
    const step = Math.min(delta, 0.1) / HOMEWARD_SECONDS;
    presence.current = night ? Math.max(0, presence.current - step) : Math.min(1, presence.current + step);
    if (night && presence.current === 0) {
      // Everyone's in: draw nothing and stop asking for frames until morning.
      mesh.count = 0;
      return;
    }
    mesh.count = walkers.length * PARTS_PER_VEHICLE;
    const t = clock.elapsedTime;
    walkers.forEach((w, i) => writeWalker(mesh, i, w, t, presence.current));
    mesh.instanceMatrix.needsUpdate = true;
    // Continuous frames only while someone's out; the scene goes back to
    // on-demand rendering the moment they're all inside or traffic stops.
    invalidate();
  });

  return (
    <instancedMesh
      key={capacity}
      ref={ref}
      args={[PART, undefined, capacity]}
      castShadow
      frustumCulled={false}
      raycast={() => null}
    >
      <WalkerMaterial />
    </instancedMesh>
  );
}

/**
 * Whether the canvas is worth animating: on screen, and the tab in front.
 * Traffic is the only continuous animation, so this is its whole frame budget.
 */
function useOnScreen(ref: RefObject<HTMLElement | null>) {
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    observer.observe(el);
    const onVisibility = () => setTabVisible(document.visibilityState === "visible");
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ref]);
  return inView && tabVisible;
}

// ── Signs: name boards and garden signboards ────────────────────────────────

/**
 * Every sign's face is a flat quad in the scene, textured from one shared
 * atlas: each lot's name board (where `lotSign` puts it; the kit draws the
 * frame round it) and each home's garden signboard (name and balance).
 * Being real geometry, they sit in perspective, hide behind whatever stands
 * in front of them, turn with the town, and vanish from behind (front faces
 * only). All of them together are ONE mesh — one draw call — rebuilt only
 * when the town or privacy mode changes. Unlit, so at night they glow like
 * lit signs.
 */
const SLOT_W = 512;
const SLOT_H = 128;
const ATLAS_COLS = 2;
/** A garden signboard's painted face, in atlas pixels — matched to the board's 1.46 × 0.7 face. */
const POSTER_W = 268;
/** Plain, heavy system lettering — always installed, so the atlas never waits on a font download. */
const LETTER_FONT = '"Arial Black", "Segoe UI", system-ui, sans-serif';

/**
 * Splits a long name onto two lines at the space nearest its middle, so
 * "GIFTS & DONATIONS" stacks rather than shrinking to a sliver of letters.
 */
function letterLines(text: string): string[] {
  if (text.length <= 11 || !text.includes(" ")) return [text];
  const middle = text.length / 2;
  let best = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === " " && (best < 0 || Math.abs(i - middle) < Math.abs(best - middle))) best = i;
  }
  return [text.slice(0, best), text.slice(best + 1)];
}

/** The part of a slot a board of this shape uses, centred in the slot. */
function boardArea(sign: TextSign) {
  const aspect = sign.w / sign.h;
  return aspect >= SLOT_W / SLOT_H ? { usedW: SLOT_W, usedH: SLOT_W / aspect } : { usedW: SLOT_H * aspect, usedH: SLOT_H };
}

/** Paints a name board: its face colour, and the words as big as fit, on one line or two. */
function drawBoard(ctx: CanvasRenderingContext2D, x: number, y: number, sign: TextSign) {
  const { usedW, usedH } = boardArea(sign);
  const left = x + (SLOT_W - usedW) / 2;
  const top = y + (SLOT_H - usedH) / 2;
  ctx.fillStyle = sign.face;
  ctx.fillRect(left, top, usedW, usedH);
  const lines = letterLines(sign.text);
  let size = usedH * (lines.length === 1 ? 0.64 : 0.4);
  ctx.font = `900 ${size}px ${LETTER_FONT}`;
  const fit = (usedW * 0.88) / Math.max(...lines.map((l) => ctx.measureText(l).width));
  if (fit < 1) {
    size *= fit;
    ctx.font = `900 ${size}px ${LETTER_FONT}`;
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = sign.ink;
  const lineH = size * 1.1;
  lines.forEach((line, i) => ctx.fillText(line, left + usedW / 2, top + usedH / 2 + (i - (lines.length - 1) / 2) * lineH + size * 0.04));
  return { usedW, usedH };
}

function drawBoardFace(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  name: string,
  balance: string,
  negative: boolean,
  border: string,
) {
  // A white face (the board's dark frame shows round it), a thin rule in the home's roof colour.
  const left = x + (SLOT_W - POSTER_W) / 2;
  ctx.fillStyle = "#fbfaf4";
  ctx.fillRect(left, y, POSTER_W, SLOT_H);
  ctx.strokeStyle = border;
  ctx.lineWidth = 5;
  ctx.strokeRect(left + 7, y + 7, POSTER_W - 14, SLOT_H - 14);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const cx = left + POSTER_W / 2;
  let size = 42;
  ctx.font = `700 ${size}px ${LETTER_FONT}`;
  const fit = (POSTER_W - 32) / ctx.measureText(name).width;
  if (fit < 1) {
    size = Math.floor(size * fit);
    ctx.font = `700 ${size}px ${LETTER_FONT}`;
  }
  ctx.fillStyle = "#2f3448";
  ctx.fillText(name, cx, y + SLOT_H * 0.36);
  ctx.font = `600 36px ${LETTER_FONT}`;
  ctx.fillStyle = negative ? "#c23b3b" : "#2f7a3a";
  ctx.fillText(balance, cx, y + SLOT_H * 0.72);
}

/** Builds the atlas texture and one geometry holding every sign's quad. */
function buildSigns(buildings: Building[], hideAmounts: boolean, anisotropy: number) {
  const signs = buildings.filter((b) => b.poster || b.sign);
  const rows = Math.max(1, Math.ceil(signs.length / ATLAS_COLS));
  const canvas = document.createElement("canvas");
  canvas.width = SLOT_W * ATLAS_COLS;
  canvas.height = SLOT_H * rows;
  const ctx = canvas.getContext("2d")!;

  const draws = signs.map((b, i) => {
    const x = (i % ATLAS_COLS) * SLOT_W;
    const y = Math.floor(i / ATLAS_COLS) * SLOT_H;
    if (b.poster) {
      // Privacy mode reaches in here: the balance is painted as **** instead.
      const balance = hideAmounts ? "₱ ****" : formatCurrency(b.amount);
      drawBoardFace(ctx, x, y, b.name, balance, !hideAmounts && b.amount < 0, b.color);
      return { place: b.poster, usedW: POSTER_W, usedH: SLOT_H };
    }
    return { place: b.sign!, ...drawBoard(ctx, x, y, b.sign!) };
  });

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  draws.forEach(({ place, usedW, usedH }, i) => {
    const { x, y, z, w, h } = place;
    positions.push(x - w / 2, y - h / 2, z, x + w / 2, y - h / 2, z, x + w / 2, y + h / 2, z, x - w / 2, y + h / 2, z);
    const sx = (i % ATLAS_COLS) * SLOT_W + (SLOT_W - usedW) / 2;
    const sy = Math.floor(i / ATLAS_COLS) * SLOT_H + (SLOT_H - usedH) / 2;
    const u0 = sx / canvas.width;
    const u1 = (sx + usedW) / canvas.width;
    // Canvas y runs down; the texture's v runs up (flipY).
    const v0 = 1 - (sy + usedH) / canvas.height;
    const v1 = 1 - sy / canvas.height;
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
    const base = i * 4;
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();

  const texture = new THREE.CanvasTexture(canvas);
  // Painted colours show as painted: the canvas outputs linear, like the mockup did.
  texture.colorSpace = THREE.NoColorSpace;
  // Signs are mostly seen at a slant; anisotropic filtering keeps the letters crisp.
  texture.anisotropy = anisotropy;
  return { geometry, texture };
}

function SignMesh({ buildings, hideAmounts }: { buildings: Building[]; hideAmounts: boolean }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const { geometry, texture } = useMemo(
    () => buildSigns(buildings, hideAmounts, gl.capabilities.getMaxAnisotropy()),
    [buildings, hideAmounts, gl],
  );
  useEffect(() => {
    invalidate();
    return () => {
      geometry.dispose();
      texture.dispose();
    };
  }, [geometry, texture, invalidate]);

  return (
    <mesh geometry={geometry} raycast={() => null}>
      {/* Unlit, so the signs stay bright at night — they read as lit signs then. */}
      <meshBasicMaterial map={texture} toneMapped={false} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

function SelectedLabel({ world, selectedId }: Pick<TownSceneProps, "world" | "selectedId">) {
  const building = world.buildings.find((b) => b.id === selectedId);
  if (!building) return null;
  const top = lotGeometry(building.model).boundingBox!.max.y + 0.9;
  return (
    <Html position={[building.x, top, building.z]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
      <div className="whitespace-nowrap rounded-full bg-[var(--text-primary)] px-2.5 py-1 text-xs font-semibold text-white shadow-lg">
        {building.name}
      </div>
    </Html>
  );
}

const written = (hex: string) => asWritten(new THREE.Color(), hex);
const LIGHTS = {
  sky: written("#ffffff"),
  ground: written("#7a9a68"),
  sun: written("#fff3dc"),
  nightSky: written("#7f95dd"),
  nightGround: written("#1f2645"),
  nightSun: written("#b9c6ff"),
};

/** Frames the town for the canvas's shape, and bounds the zoom around that. */
function CameraRig({ halfW, halfD }: { halfW: number; halfD: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const aspect = size.width / Math.max(1, size.height);
  const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  // Far enough that the town's width fits a narrow phone, and its height
  // (plus the tallest tower) fits a wide desktop.
  // Seen at an angle, the depth adds a little to the width on screen, and
  // the width a little to the height.
  const fit = (w: number, d: number) =>
    Math.max((w * 0.9 + d * 0.35) / (halfTan * aspect), (d * 0.72 + w * 0.1 + 3.5) / halfTan);
  const distance = fit(halfW, halfD);
  // The same framing from the side, once the camera has orbited round 90°.
  const sideOn = fit(halfD, halfW);

  useEffect(() => {
    const dir = new THREE.Vector3(0.55, 0.8, 1).normalize();
    camera.position.copy(dir.multiplyScalar(distance));
    camera.lookAt(0, 0, 0);
    // Only re-frame when the town itself changes size, not on every resize.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [halfW, halfD, camera]);

  return (
    <OrbitControls
      makeDefault
      target={[0, 0, 0]}
      enablePan={false}
      enableDamping
      dampingFactor={0.12}
      // Close enough to see a lot's detail: tiles, shutters, flower boxes.
      minDistance={distance * 0.25}
      // Room to zoom out far enough that the town fits side-on too.
      maxDistance={Math.max(distance, sideOn) * 1.35}
      // Never under the ground, never straight down onto the roofs — but all
      // the way round: no azimuth limits, so the town can be viewed 360°.
      minPolarAngle={0.35}
      maxPolarAngle={1.2}
      rotateSpeed={0.7}
    />
  );
}

export default function TownScene({
  world,
  selectedId,
  onSelect,
  traffic,
  animate,
  night,
  hideAmounts,
}: TownSceneProps) {
  const down = useRef<{ x: number; y: number } | null>(null);
  const shadowReach = world.radius + 4;
  const wrapRef = useRef<HTMLDivElement>(null);
  const onScreen = useOnScreen(wrapRef);
  const reducedMotion = useMemo(prefersReducedMotion, []);

  return (
    <div ref={wrapRef} className="h-full w-full">
    <Canvas
      shadows
      // No tone mapping, linear output, colours as written (`asWritten`): the
      // palette lands on screen exactly as the approved mockup drew it.
      flat
      linear
      dpr={[1, 1.5]}
      frameloop="demand"
      camera={{ fov: 35, near: 0.5, far: 400, position: [30, 26, 40] }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY })}
      // A tap on sky or grass closes the panel; a drag that ends there doesn't.
      onPointerMissed={(e) => {
        const start = down.current;
        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP_SLOP) return;
        onSelect(null);
      }}
    >
      {/*
        Day: the mockup's soft daylight — a white sky over green-tinted
        bounce light, and a warm sun front-right, so the facades facing the
        camera are lit. (The mockup's intensities times π: r128's legacy lights.)
        Night: dim blue moonlight, so the lit windows and signs carry the scene.
      */}
      <hemisphereLight
        color={night ? LIGHTS.nightSky : LIGHTS.sky}
        groundColor={night ? LIGHTS.nightGround : LIGHTS.ground}
        intensity={night ? 0.85 : 2.26}
      />
      <directionalLight
        position={[world.radius * 0.6, world.radius * 1.7, world.radius * 0.9]}
        color={night ? LIGHTS.nightSun : LIGHTS.sun}
        intensity={night ? 0.8 : 2.76}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-shadowReach}
        shadow-camera-right={shadowReach}
        shadow-camera-top={shadowReach}
        shadow-camera-bottom={-shadowReach}
        shadow-camera-near={1}
        shadow-camera-far={world.radius * 5}
      />
      <Terrain world={world} night={night} />
      <KitLots world={world} selectedId={selectedId} onSelect={onSelect} animate={animate} night={night} />
      <Traffic
        routes={world.routes}
        waiters={world.waiters}
        wild={world.wild}
        selectedId={selectedId}
        enabled={traffic}
        animate={traffic && onScreen && !reducedMotion}
        night={night}
      />
      <SignMesh buildings={world.buildings} hideAmounts={hideAmounts} />
      <SelectedLabel world={world} selectedId={selectedId} />
      <CameraRig halfW={world.halfW} halfD={world.halfD} />
    </Canvas>
    </div>
  );
}
