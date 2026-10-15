"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { Block, World } from "@/lib/world";
import { shade } from "@/lib/world";

interface TownSceneProps {
  world: World;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

/** A tap that moved further than this (px) was an orbit drag, not a selection. */
const TAP_SLOP = 6;

const GROW_SECONDS = 0.7;
const GROW_STAGGER = 0.035;

const box = new THREE.BoxGeometry(1, 1, 1);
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
      <meshLambertMaterial transparent={opacity < 1} opacity={opacity} />
    </instancedMesh>
  );
}

/**
 * Every building part in one instanced mesh. Picking reads the instance id
 * back to its building; selection dims everything else rather than adding
 * meshes, so a tap costs no extra draw calls.
 */
function Buildings({ world, selectedId, onSelect }: TownSceneProps) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  const [hovered, setHovered] = useState<number | null>(null);
  const { blocks, buildings } = world;
  const capacity = capacityFor(blocks.length);
  const selected = selectedId === null ? -1 : buildings.findIndex((b) => b.id === selectedId);

  // Rise out of the ground whenever the data changes, a building at a time.
  const growStart = useRef<number | null>(null);
  const reducedMotion = useMemo(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    // Final matrices first: the bounding sphere (used for picking and culling)
    // must hold the finished buildings, not the half-grown ones.
    blocks.forEach((b, i) => writeMatrix(mesh, i, b));
    mesh.count = blocks.length;
    mesh.computeBoundingSphere();
    mesh.instanceMatrix.needsUpdate = true;
    growStart.current = reducedMotion ? null : -1;
    invalidate();
  }, [blocks, reducedMotion, invalidate]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    blocks.forEach((b, i) => {
      scratchColor.set(b.color);
      if (selected >= 0 && b.building !== selected) scratchColor.set(shade(b.color, 0.55));
      else if (b.building === hovered) scratchColor.set(shade(b.color, 0.25));
      mesh.setColorAt(i, scratchColor);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    invalidate();
  }, [blocks, selected, hovered, invalidate]);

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
      <meshLambertMaterial />
    </instancedMesh>
  );
}

function SelectedLabel({ world, selectedId }: Omit<TownSceneProps, "onSelect">) {
  const building = world.buildings.find((b) => b.id === selectedId);
  if (!building) return null;
  const top = building.height + 0.9;
  return (
    <Html position={[building.x, top, building.z]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
      <div className="whitespace-nowrap rounded-full bg-[var(--text-primary)] px-2.5 py-1 text-xs font-semibold text-white shadow-lg">
        {building.name}
      </div>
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
  const distance = Math.max(
    (halfW * 0.9 + halfD * 0.25) / (halfTan * aspect),
    (halfD * 0.72 + halfW * 0.1 + 3.5) / halfTan,
  );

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
      maxDistance={distance * 1.35}
      // Never under the ground, never straight down onto the roofs.
      minPolarAngle={0.35}
      maxPolarAngle={1.2}
      minAzimuthAngle={-Math.PI * 0.6}
      maxAzimuthAngle={Math.PI * 0.6}
      rotateSpeed={0.7}
    />
  );
}

export default function TownScene({ world, selectedId, onSelect }: TownSceneProps) {
  const down = useRef<{ x: number; y: number } | null>(null);
  const shadowReach = world.radius + 4;

  return (
    <Canvas
      shadows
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
      <hemisphereLight args={["#ffffff", "#c9b894", 1.6]} />
      <directionalLight
        position={[world.radius * 0.8, world.radius * 1.6, world.radius * 0.5]}
        intensity={1.9}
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
      <Buildings world={world} selectedId={selectedId} onSelect={onSelect} />
      <SelectedLabel world={world} selectedId={selectedId} />
      <CameraRig halfW={world.halfW} halfD={world.halfD} />
    </Canvas>
  );
}
