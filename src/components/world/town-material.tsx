"use client";

import * as THREE from "three";

// ── Material: GBA-style toon shading ────────────────────────────────────────
// Shared by Money Town and Finders Keepers. Only the 3D scenes import this,
// and both load through next/dynamic, so three.js stays off every other page.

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
export function TownMaterial({ opacity = 1 }: { opacity?: number }) {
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
