// The 'garden' material: MeshToonMaterial with GLSL injected via onBeforeCompile. It adds (1) the frozen -> colour
// restoration wave (a world-space distance mask), (2) a glowing rim on the wave front, (3) vertex-shader wind sway
// and (4) bloom-by-scale for flowers.
import * as THREE from 'three';
import { MACHINE_POSITIONS } from '../config.js';
import { makeToonRamp } from './toonRamp.js';
import { windUniforms } from './windField.js';

// 4-step toon ramp texture: lighting is quantised into bands (cel shading).
const ramp = makeToonRamp();
// Shared uniforms: one object used by every garden material, so one update per frame drives the whole scene.
export const gardenUniforms = {
  uTime: { value: 0 },
  // Wave centres: the 3 machines plus the island centre (finale).
  uWaveCenter: { value: [...MACHINE_POSITIONS, [0, 0, 0]].map((p) => new THREE.Vector3(p[0], p[1], p[2])) },
  uWaveRadius: { value: [0, 0, 0, 0] },
  uWaveGlow: { value: [0, 0, 0, 0] },
  // Wave-front rim colour (warm gold, hex RGB).
  uRimColor: { value: new THREE.Color(0xffc96d) },
  // Wind sway strength (safe 0-0.6; 0 = still grass, 0.5+ = stormy).
  uSway: { value: 0.28 },
  // Debug mask switch (unused by the shaders).
  uDebugMask: { value: 0 },
  // Wind field texture and strength (gfx/windField.js), shared so every garden shader can sample the wind.
  ...windUniforms,
};

// GLSL shared by both shaders: the uniforms and gardenMaskAt(), which is 1 inside any wave radius and 0 outside,
// with a 1.5 m soft edge (smoothstep).
const declarations = `
uniform float uTime;
uniform vec3 uWaveCenter[4];
uniform float uWaveRadius[4];
uniform float uWaveGlow[4];
uniform vec3 uRimColor;
uniform float uSway;
varying vec3 vGardenWorldPos;
float gardenMaskAt(vec2 p) {
  float mask = 0.0;
  for (int i = 0; i < 4; i++) {
    float d = distance(p, uWaveCenter[i].xz);
    mask = max(mask, 1.0 - smoothstep(uWaveRadius[i] - 1.5, uWaveRadius[i], d));
  }
  return mask;
}
`;

// Patches the built-in toon shader. Vertex: world position, wind sway (offset grows with height^2, only where
// restored; 1.45 = wind speed, 0.62/0.37 = gust spacing) and bloom scale. Fragment: frozen = cool-tinted
// luminance (grey), mixed to the real colour by the mask, plus the rim glow (0.55 m wide).
export function injectGardenShader(shader) {
  Object.assign(shader.uniforms, gardenUniforms);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${declarations}`);
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vec4 gardenLocal = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      gardenLocal = instanceMatrix * gardenLocal;
    #endif
    vec3 gwp = (modelMatrix * gardenLocal).xyz;
    vGardenWorldPos = gwp;
    #ifdef GARDEN_SWAY
      float gardenHeight = max(transformed.y, 0.0);
      float gardenMask = gardenMaskAt(gwp.xz);
      float wind = sin(uTime * 1.45 + gwp.x * 0.62 + gwp.z * 0.37);
      transformed.x += wind * gardenHeight * gardenHeight * uSway * gardenMask;
      transformed.z += cos(uTime * 1.1 + gwp.x * 0.3) * gardenHeight * gardenHeight * uSway * 0.35 * gardenMask;
    #endif
    #ifdef GARDEN_BLOOM
      transformed *= gardenMaskAt(gwp.xz);
    #endif
  `);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${declarations}`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
    #ifndef GARDEN_EXEMPT
      float mask = 0.0;
      float rim = 0.0;
      for (int i = 0; i < 4; i++) {
        float d = distance(vGardenWorldPos.xz, uWaveCenter[i].xz);
        mask = max(mask, 1.0 - smoothstep(uWaveRadius[i] - 1.5, uWaveRadius[i], d));
        rim = max(rim, uWaveGlow[i] * (1.0 - smoothstep(0.0, 0.55, abs(d - uWaveRadius[i]))));
      }
      float lum = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      vec3 frozen = mix(vec3(lum), lum * vec3(0.78, 0.84, 0.95), 0.6);
      gl_FragColor.rgb = mix(frozen, gl_FragColor.rgb, mask) + uRimColor * rim;
    #endif
  `);
}

// Factory. exempt = never frozen (Tiko), sway = wind (grass, stems), bloom = grow from 0 (flowers).
// Defines create separate shader variants; customProgramCacheKey keeps them apart.
export function makeGardenMaterial(color, { exempt = false, sway = false, bloom = false } = {}) {
  const defines = {};
  if (exempt) defines.GARDEN_EXEMPT = 1;
  if (sway) defines.GARDEN_SWAY = 1;
  if (bloom) defines.GARDEN_BLOOM = 1;
  const material = new THREE.MeshToonMaterial({ color, gradientMap: ramp, defines });
  material.onBeforeCompile = injectGardenShader;
  material.customProgramCacheKey = () => `garden:${Number(exempt)}:${Number(sway)}:${Number(bloom)}`;
  return material;
}

// Copies the tweened wave state into the uniforms once per frame.
export function updateGardenUniforms(time, state) {
  gardenUniforms.uTime.value = time;
  for (let i = 0; i < 4; i++) {
    gardenUniforms.uWaveRadius.value[i] = state.waveRadius[i];
    gardenUniforms.uWaveGlow.value[i] = state.waveGlow[i];
  }
}
