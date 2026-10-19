"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { Block, Building, Route, SignPlacement, Waiter, World } from "@/lib/world";
import { GLOW_COLORS, shade } from "@/lib/world";
import { formatCurrency } from "@/lib/format";
import { pixelFont } from "./pixel-font";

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

const box = new THREE.BoxGeometry(1, 1, 1);
const WHITE_HEX = "#ffffff";
const scratch = new THREE.Object3D();
const scratchColor = new THREE.Color();

function writeMatrix(mesh: THREE.InstancedMesh, i: number, b: Block, grow = 1) {
  scratch.position.set(b.x, b.y * grow, b.z);
  scratch.scale.set(b.sx, Math.max(1e-3, b.sy * grow), b.sz);
  scratch.updateMatrix();
  mesh.setMatrixAt(i, scratch.matrix);
}

/** Room for `n` instances, rounded up so small data changes reuse the same mesh. */
function capacityFor(n: number) {
  return Math.max(64, Math.ceil(n / 256) * 256);
}

// ── Material: GBA-style toon shading ────────────────────────────────────────

/**
 * Toon shading in four crisp bands of dot(N, L) — sunlit tops, faces turned
 * to the sun, side faces, faces turned away — so every face of a box takes
 * one clean, flat tone, the way a GBA tile does. Tuned with the sun in
 * TownScene: tops, fronts and right-hand sides each land in their own band.
 */
const TOON_BANDS = (() => {
  const n = 32;
  const data = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const c = (i + 0.5) / n;
    data[i] = Math.round(255 * (c >= 0.86 ? 1 : c >= 0.68 ? 0.82 : c >= 0.52 ? 0.62 : 0.32));
  }
  const texture = new THREE.DataTexture(data, n, 1, THREE.RedFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
})();

/**
 * Instance colours above 1.0 glow: at night the lit windows are pushed past
 * 1, and the excess is added as light of their own, so they shine however
 * dim the moonlight (there is no per-instance emissive to set instead).
 * The fragment shader only sees USE_COLOR — three defines
 * USE_INSTANCING_COLOR for the vertex stage alone.
 */
const addGlow: THREE.Material["onBeforeCompile"] = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <color_fragment>",
    "#include <color_fragment>\n#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )\n\ttotalEmissiveRadiance += max( vColor.rgb - 1.0, vec3( 0.0 ) );\n#endif",
  );
};
const glowCacheKey = () => "money-town-glow";

/** The one material every box in town uses. */
function TownMaterial({ opacity = 1 }: { opacity?: number }) {
  return (
    <meshToonMaterial
      gradientMap={TOON_BANDS}
      transparent={opacity < 1}
      opacity={opacity}
      onBeforeCompile={addGlow}
      customProgramCacheKey={glowCacheKey}
    />
  );
}

/** Static boxes — ground, streets, trees, clouds. One draw call each. */
function StaticBlocks({ blocks, shadows = true, opacity = 1 }: { blocks: Block[]; shadows?: boolean; opacity?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const capacity = capacityFor(blocks.length);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    blocks.forEach((b, i) => {
      writeMatrix(mesh, i, b);
      mesh.setColorAt(i, scratchColor.set(b.color));
    });
    mesh.count = blocks.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [blocks]);

  return (
    <instancedMesh
      key={capacity}
      ref={ref}
      args={[box, undefined, capacity]}
      castShadow={shadows}
      receiveShadow={shadows}
      raycast={() => null}
    >
      <TownMaterial opacity={opacity} />
    </instancedMesh>
  );
}

/**
 * Every building part in one instanced mesh. Picking reads the instance id
 * back to its building; selection dims everything else rather than adding
 * meshes, so a tap costs no extra draw calls.
 */
function Buildings({ world, selectedId, onSelect, animate, night }: Omit<TownSceneProps, "traffic" | "hideAmounts">) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  const [hovered, setHovered] = useState<number | null>(null);
  const { blocks, buildings } = world;
  const capacity = capacityFor(blocks.length);
  const selected = selectedId === null ? -1 : buildings.findIndex((b) => b.id === selectedId);

  // Rise out of the ground whenever the data changes, a building at a time.
  const growStart = useRef<number | null>(null);
  const reducedMotion = useMemo(prefersReducedMotion, []);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    // Final matrices first: the bounding sphere (used for picking and culling)
    // must hold the finished buildings, not the half-grown ones.
    blocks.forEach((b, i) => writeMatrix(mesh, i, b));
    mesh.count = blocks.length;
    mesh.computeBoundingSphere();
    mesh.instanceMatrix.needsUpdate = true;
    growStart.current = reducedMotion || !animate ? null : -1;
    invalidate();
    // `animate` is read at the moment the data changes, not reacted to:
    // flipping it must not replay the grow on the current town.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks, reducedMotion, invalidate]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    blocks.forEach((b, i) => {
      scratchColor.set(b.color);
      if (selected >= 0 && b.building !== selected) scratchColor.set(shade(b.color, 0.55));
      else if (b.building === hovered) scratchColor.set(shade(b.color, 0.25));
      // At night the glass lights up: a warm colour pushed past 1.0, and the
      // material turns the excess into light of its own (see addGlow).
      if (night && GLOW_COLORS.includes(b.color)) scratchColor.setRGB(1.85, 1.6, 1.15);
      mesh.setColorAt(i, scratchColor);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    invalidate();
  }, [blocks, selected, hovered, night, invalidate]);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh || growStart.current === null) return;
    if (growStart.current < 0) growStart.current = clock.elapsedTime;
    const t = clock.elapsedTime - growStart.current;
    let done = true;
    blocks.forEach((b, i) => {
      const local = (t - (b.building ?? 0) * GROW_STAGGER) / GROW_SECONDS;
      const p = Math.min(1, Math.max(0, local));
      if (p < 1) done = false;
      // Ease out with a small overshoot, like a block popping into place.
      const s = 1.4;
      const grow = p === 1 ? 1 : 1 + (s + 1) * Math.pow(p - 1, 3) + s * Math.pow(p - 1, 2);
      writeMatrix(mesh, i, b, grow);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (done) growStart.current = null;
    else invalidate();
  });

  const pick = (e: ThreeEvent<PointerEvent | MouseEvent>) =>
    e.instanceId === undefined ? null : (blocks[e.instanceId]?.building ?? null);

  return (
    <instancedMesh
      key={capacity}
      ref={ref}
      args={[box, undefined, capacity]}
      castShadow
      receiveShadow
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        e.stopPropagation();
        const index = pick(e);
        setHovered(index);
        document.body.style.cursor = index === null ? "" : "pointer";
      }}
      onPointerOut={() => {
        setHovered(null);
        document.body.style.cursor = "";
      }}
      onClick={(e) => {
        if (e.delta > TAP_SLOP) return;
        e.stopPropagation();
        const index = pick(e);
        if (index !== null) onSelect(buildings[index].id);
      }}
    >
      <TownMaterial />
    </instancedMesh>
  );
}

// ── Traffic: townsfolk walking the money between lots ───────────────────────

/** Walking speed, in tiles per second. */
const SPEED = 1.8;
/** Distance over which a walker grows out of (and shrinks into) its lot. */
const RAMP = 0.8;
/** Walkers are drawn bigger than life against the houses, so they read at the default zoom. */
const WALKER_SCALE = 1.5;
const ROAD_Y = 0.03;

/** Someone in the walker mesh: carrying money along a route, or waiting at the payroll office. */
type Walker =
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
  ...[...EARNERS, ...SHOPPERS, ...WAITING_PAST_DUE, POKE_BALL].map((parts) => parts.length),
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

function Traffic({ routes, waiters, selectedId, enabled, animate, night }: TrafficProps) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  // Waiters first, so "waiters only" is simply a shorter count.
  const walkers = useMemo<Walker[]>(
    () => [
      ...waiters.map(
        (waiter, i): Walker => ({
          kind: "waiter",
          waiter,
          parts: (waiter.pastDue ? WAITING_PAST_DUE : EARNERS)[i % 2],
        }),
      ),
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
    [routes, waiters],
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
        (w.kind === "mover" ? w.from === selectedId || w.to === selectedId : selectedId === "civic:payroll");
      for (let p = 0; p < PARTS_PER_VEHICLE; p++) {
        const slot = i * PARTS_PER_VEHICLE + p;
        if (p >= w.parts.length) {
          // A smaller species leaves its spare slots at zero scale for good.
          scratch.position.set(0, -10, 0);
          scratch.scale.set(0, 0, 0);
          scratch.updateMatrix();
          mesh.setMatrixAt(slot, scratch.matrix);
          mesh.setColorAt(slot, scratchColor.set(WHITE_HEX));
          continue;
        }
        // Off-route walkers fade towards white rather than vanishing.
        mesh.setColorAt(slot, scratchColor.set(touches ? w.parts[p].color : shade(w.parts[p].color, 0.7)));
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
      walkers.forEach((w, i) => w.kind === "waiter" && writeWalker(mesh, i, w, 0, presence.current));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.count = enabled && presence.current > 0 ? waiters.length * PARTS_PER_VEHICLE : 0;
    } else {
      mesh.count = walkers.length * PARTS_PER_VEHICLE;
    }
    invalidate();
  }, [walkers, waiters.length, enabled, animate, night, invalidate]);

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
      args={[box, undefined, capacity]}
      castShadow
      frustumCulled={false}
      raycast={() => null}
    >
      <TownMaterial />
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

// ── Signs: names that are part of the buildings ─────────────────────────────

/**
 * Every sign is a flat quad in the scene, textured from one shared atlas:
 * hotel-style letters mounted on the top of each workplace's, store's and the
 * payroll office's front wall, and a painted face on each home's garden
 * signboard (name and balance). Being real geometry, they sit in perspective,
 * hide behind whatever stands in front of them, turn with the town, and
 * vanish from behind (front faces only). All of them together are ONE mesh —
 * one draw call — rebuilt only when the town or privacy mode changes.
 */
const SLOT_W = 512;
const SLOT_H = 128;
const ATLAS_COLS = 2;
/** A garden signboard's painted face, in atlas pixels — matched to the board's 1.46 × 0.7 face. */
const POSTER_W = 268;
/** GBA-style pixel lettering; the atlas is redrawn once it has loaded (see SignMesh). */
const LETTER_FONT = `${pixelFont.style.fontFamily}, "Arial Black", "Segoe UI", system-ui, sans-serif`;

interface SignDraw {
  place: SignPlacement;
  /** Atlas pixels used, centred in the slot. The quad keeps this aspect, so letters are as big as the facade allows. */
  usedW: number;
  usedH: number;
}

/**
 * By day the letters are dark, in a deep shade of the lot's colour with a
 * white rim, so they read on cream and pastel walls alike (like the dark
 * letters on a hotel facade). At night they're redrawn lit: bright fill,
 * dark rim.
 */
function letterColors(hex: string, night: boolean): { fill: string; rim: string } {
  return night ? { fill: shade(hex, 0.35), rim: "#1d2236" } : { fill: shade(hex, -0.55), rim: "#ffffff" };
}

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

/** Draws a building's name as mounted letters; returns the box it used, centred in the slot. */
function drawLetters(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  name: string,
  { fill, rim }: { fill: string; rim: string },
): { usedW: number; usedH: number } {
  const lines = letterLines(name.toUpperCase());
  // As big as fits: one line can use the whole slot height, two lines half each.
  let size = lines.length === 1 ? 88 : 52;
  ctx.font = `700 ${size}px ${LETTER_FONT}`;
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const fit = (SLOT_W - 24) / widest;
  if (fit < 1) {
    size = Math.floor(size * fit);
    ctx.font = `700 ${size}px ${LETTER_FONT}`;
  }
  const width = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const lineH = size * 1.08;
  const cx = x + SLOT_W / 2;
  const top = y + SLOT_H / 2 - (lineH * lines.length) / 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // A rim round each letter, like the returns on mounted channel letters.
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(4, size * 0.14);
  lines.forEach((line, i) => {
    const cy = top + lineH * (i + 0.5);
    ctx.strokeStyle = rim;
    ctx.strokeText(line, cx, cy);
    ctx.fillStyle = fill;
    ctx.fillText(line, cx, cy);
  });
  return { usedW: Math.min(SLOT_W, width + 20), usedH: Math.min(SLOT_H, lineH * lines.length + 12) };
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
function buildSigns(buildings: Building[], hideAmounts: boolean, night: boolean, anisotropy: number) {
  const signs = buildings.filter((b) => b.poster || b.led);
  const rows = Math.max(1, Math.ceil(signs.length / ATLAS_COLS));
  const canvas = document.createElement("canvas");
  canvas.width = SLOT_W * ATLAS_COLS;
  canvas.height = SLOT_H * rows;
  const ctx = canvas.getContext("2d")!;

  const draws: SignDraw[] = signs.map((b, i) => {
    const x = (i % ATLAS_COLS) * SLOT_W;
    const y = Math.floor(i / ATLAS_COLS) * SLOT_H;
    if (b.poster) {
      // Privacy mode reaches in here: the balance is painted as **** instead.
      const balance = hideAmounts ? "₱ ****" : formatCurrency(b.amount);
      drawBoardFace(ctx, x, y, b.name, balance, !hideAmounts && b.amount < 0, b.color);
      return { place: b.poster, usedW: POSTER_W, usedH: SLOT_H };
    }
    return { place: b.led!, ...drawLetters(ctx, x, y, b.name, letterColors(b.color, night)) };
  });

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  draws.forEach(({ place, usedW, usedH }, i) => {
    // Fit the used part of the slot inside the placement, keeping its aspect.
    const aspect = usedW / usedH;
    let h = place.h;
    let w = h * aspect;
    if (w > place.w) {
      w = place.w;
      h = w / aspect;
    }
    const { x, y, z } = place;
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
  texture.colorSpace = THREE.SRGBColorSpace;
  // Signs are mostly seen at a slant; anisotropic filtering keeps the letters crisp.
  texture.anisotropy = anisotropy;
  return { geometry, texture };
}

function SignMesh({ buildings, hideAmounts, night }: { buildings: Building[]; hideAmounts: boolean; night: boolean }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  // A canvas draws with whatever font is ready, and never redraws by itself:
  // repaint the atlas once the pixel face has loaded.
  const [fontReady, setFontReady] = useState(false);
  useEffect(() => {
    let live = true;
    const ready = () => live && setFontReady(true);
    document.fonts.load(`700 88px ${LETTER_FONT}`).then(ready, ready);
    return () => {
      live = false;
    };
  }, []);
  const { geometry, texture } = useMemo(
    () => buildSigns(buildings, hideAmounts, night, gl.capabilities.getMaxAnisotropy()),
    // fontReady isn't read inside: it is here to rebuild the atlas in the loaded font.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [buildings, hideAmounts, night, gl, fontReady],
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
      {/* Unlit, so the letters stay bright at night — they read as lit signs then. */}
      <meshBasicMaterial map={texture} transparent alphaTest={0.05} toneMapped={false} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

function SelectedLabel({ world, selectedId }: Pick<TownSceneProps, "world" | "selectedId">) {
  const building = world.buildings.find((b) => b.id === selectedId);
  if (!building) return null;
  const top = building.height + 0.9;
  return (
    <Html position={[building.x, top, building.z]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
      <div className="rpg-window whitespace-nowrap px-2.5 py-0.5 text-[13px] font-semibold leading-5">{building.name}</div>
    </Html>
  );
}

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
      minDistance={distance * 0.4}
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
      // No tone mapping: the palette lands on screen as written, as saturated as a GBA's.
      flat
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
        Day: bright, even daylight. Sky and sun are balanced so a sunlit top
        shows its colour exactly as written, a shadow falls about half as
        bright, and the toon bands keep tops, fronts and sides apart. The
        sun sits front-right, so the facades facing the camera are lit.
        Night: dim blue moonlight, so the lit windows and signs carry the scene.
      */}
      <hemisphereLight
        color={night ? "#7f95dd" : "#ffffff"}
        groundColor={night ? "#1f2645" : "#b8ae94"}
        intensity={night ? 0.6 : 1.57}
      />
      <directionalLight
        position={[world.radius * 0.6, world.radius * 1.7, world.radius * 0.9]}
        color={night ? "#b9c6ff" : "#fffaf0"}
        intensity={night ? 0.5 : 1.57}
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
      <StaticBlocks blocks={world.terrain} />
      <StaticBlocks blocks={world.clouds} shadows={false} opacity={0.92} />
      <Buildings world={world} selectedId={selectedId} onSelect={onSelect} animate={animate} night={night} />
      <Traffic
        routes={world.routes}
        waiters={world.waiters}
        selectedId={selectedId}
        enabled={traffic}
        animate={traffic && onScreen && !reducedMotion}
        night={night}
      />
      <SignMesh buildings={world.buildings} hideAmounts={hideAmounts} night={night} />
      <SelectedLabel world={world} selectedId={selectedId} />
      <CameraRig halfW={world.halfW} halfD={world.halfD} />
    </Canvas>
    </div>
  );
}
