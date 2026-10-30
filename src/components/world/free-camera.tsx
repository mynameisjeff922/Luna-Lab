"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

/** What the button over a scene can do to its camera. */
export interface ViewControls {
  /** Back to the view the scene opened on. */
  reset: () => void;
}

interface FreeCameraProps {
  halfW: number;
  halfD: number;
  /** How close you can get to the ground. */
  minDistance: number;
  /** Filled in with the view's controls, for the button over the scene. */
  view?: RefObject<ViewControls | null>;
}

/** The band round the ground's edge that counts as outside it: the trees, fences and borders. */
const EDGE_BAND = 1.5;

const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const hit = new THREE.Vector3();

/**
 * The camera both 3D scenes use. It opens straight on, looking down the
 * streets. A drag that starts on the ground moves over it like a map; one
 * that starts on the outer edge, or off the ground altogether, turns and
 * tilts the view, a full 360°. Scroll or pinch zooms (a scroll towards the
 * cursor), and right-drag or two fingers always turn. The point it looks at
 * stays over the ground, so you can't lose the scene.
 */
export function FreeCamera({ halfW, halfD, minDistance, view }: FreeCameraProps) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const controls = useRef<OrbitControlsImpl>(null);
  const aspect = size.width / Math.max(1, size.height);
  const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  // Far enough that the width fits a narrow phone, and the height (plus the
  // tallest tower) a wide desktop. The front edge is nearer the camera, so it
  // spreads a little wider on screen than the ground's true width.
  const fit = (w: number, d: number) =>
    Math.max((w * 1.02 + d * 0.22) / (halfTan * aspect), (d * 0.72 + w * 0.1 + 3.5) / halfTan);
  const distance = fit(halfW, halfD);
  // The same framing from the side, once the camera has turned round 90°.
  const sideOn = fit(halfD, halfW);

  const frame = () => {
    camera.position.copy(new THREE.Vector3(0, 0.8, 1).normalize().multiplyScalar(distance));
    controls.current?.target.set(0, 0, 0);
    camera.lookAt(0, 0, 0);
    controls.current?.update();
    invalidate();
  };

  // Only re-frame when the ground itself changes size, not on every resize.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(frame, [halfW, halfD, camera]);

  useEffect(() => {
    if (!view) return;
    view.current = { reset: frame };
    return () => {
      view.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, distance]);

  // Where a drag starts decides what it does. This runs in the capture phase,
  // ahead of OrbitControls, which reads the mapping when the pointer goes down.
  useEffect(() => {
    const decide = (e: PointerEvent) => {
      const c = controls.current;
      if (!c || e.target !== gl.domElement) return;
      const rect = gl.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const at = ray.ray.intersectPlane(ground, hit);
      const inside = at !== null && Math.abs(at.x) < halfW - EDGE_BAND && Math.abs(at.z) < halfD - EDGE_BAND;
      c.mouseButtons.LEFT = inside ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
      c.touches.ONE = inside ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    };
    window.addEventListener("pointerdown", decide, { capture: true });
    return () => window.removeEventListener("pointerdown", decide, { capture: true });
  }, [gl, camera, halfW, halfD]);

  const lo = useMemo(() => new THREE.Vector3(-halfW, 0, -halfD), [halfW, halfD]);
  const hi = useMemo(() => new THREE.Vector3(halfW, 3, halfD), [halfW, halfD]);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={[0, 0, 0]}
      mouseButtons={{ LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }}
      touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }}
      enablePan
      // Dragging slides over the ground, not up the screen into the sky.
      screenSpacePanning={false}
      zoomToCursor
      enableDamping
      dampingFactor={0.12}
      minDistance={minDistance}
      // Room to zoom out far enough that it all fits side-on too.
      maxDistance={Math.max(distance, sideOn) * 1.35}
      // Nearly overhead to nearly level, and all the way round: no azimuth limits.
      minPolarAngle={0.15}
      maxPolarAngle={1.5}
      rotateSpeed={0.7}
      zoomSpeed={1.4}
      onChange={() => {
        const c = controls.current;
        if (!c) return;
        // Stay over the ground: camera and target move together, so the view doesn't tilt at the edge.
        const before = c.target.clone();
        c.target.clamp(lo, hi);
        if (!before.equals(c.target)) camera.position.add(c.target.clone().sub(before));
      }}
    />
  );
}
