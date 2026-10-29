"use client";

import * as THREE from "three";

// ── Money Town's materials ──────────────────────────────────────────────────
// Soft, matte standard shading, as in the approved mockup. The scene renders
// with linear output and hex colours are used as written (`asWritten`), which
// is how the mockup's three r128 drew them, so a lot looks the way it did there.
// Finders Keepers keeps its own toon material (town-material.tsx).

const ROUGHNESS = 0.82;
/** Warm lamplight: lit windows and lanterns. */
const LAMPLIGHT = "vec3(1.0, 0.78, 0.42)";

/** Sets a colour from hex exactly as written, with no sRGB conversion (the canvas outputs linear). */
export function asWritten(target: THREE.Color, hex: string) {
  return target.setStyle(hex, THREE.LinearSRGBColorSpace);
}

export interface LotMaterial {
  material: THREE.MeshStandardMaterial;
  /** 0 = as built; towards 1 = faded to white (another lot is selected), or a touch lighter (hovered). */
  dim: { value: number };
  /** 0 = day, 1 = night: lit windows and brighter lamps. */
  night: { value: number };
}

/**
 * The material for one merged lot. Colours come from the vertices; the
 * `glow` attribute marks window glass (lit at night) and lamps (always a
 * little, brighter at night). Each lot gets its own material so its dim and
 * night uniforms are its own — every one shares the same compiled program.
 */
export function makeLotMaterial(): LotMaterial {
  const dim = { value: 0 };
  const night = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: ROUGHNESS, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDim = dim;
    shader.uniforms.uNight = night;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float glow;\nvarying float vGlow;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = glow;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uDim;\nuniform float uNight;\nvarying float vGlow;")
      .replace(
        "#include <color_fragment>",
        // glow: 0 none, ~0.5 window glass, 1 lamp.
        `#include <color_fragment>
        float lit = vGlow > 0.75 ? mix(0.55, 1.3, uNight) : vGlow * 2.0 * uNight;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), uDim);
        totalEmissiveRadiance += lit * ${LAMPLIGHT};`,
      );
  };
  material.customProgramCacheKey = () => "money-town-lot";
  return { material, dim, night };
}

/** The townsfolk's material (an instanced mesh with per-instance colours): the same matte shading as the lots. */
export function WalkerMaterial() {
  return <meshStandardMaterial roughness={ROUGHNESS} metalness={0} />;
}
