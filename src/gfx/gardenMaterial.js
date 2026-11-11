// The 'garden' material: MeshToonMaterial with GLSL injected via onBeforeCompile. It adds (1) the frozen -> colour
// restoration wave (a world-space distance mask), (2) a glowing rim on the wave front, (3) vertex-shader wind that
// follows the wind field (gfx/windField.js) and (4) bloom-by-scale for flowers.
import * as THREE from 'three';
import { MACHINE_POSITIONS } from '../config.js';
import { makeToonRamp } from './toonRamp.js';
import { windUniforms, windGLSL } from './windField.js';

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
  // Grass bend strength (safe 0-0.6; 0 = still grass, 0.5+ = stormy). Multiplies the wind-field speed.
  uSway: { value: 0.28 },
  // Debug mask switch (unused by the shaders).
  uDebugMask: { value: 0 },
  // Wind field texture and strength (gfx/windField.js), shared so every garden shader can sample the wind.
  ...windUniforms,
};

// GLSL shared by both shaders: the uniforms and gardenMaskAt(), which is 1 inside any wave radius and 0 outside,
// with a 1.5 m soft edge (smoothstep).
export const gardenDeclarations = `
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

// Vertex-only GLSL, compiled only into the variants that move with the wind (grass, soft sway, custom):
// the shared wind helpers plus gardenToLocal(), which turns a world-space offset into the mesh's local
// (pre-instance) space. It divides by each instance axis, so it is exact for any rotation + scale.
const windDeclarations = `
#if defined(GARDEN_SWAY) || defined(GARDEN_WIND_SOFT) || defined(GARDEN_WIND_CUSTOM)
${windGLSL}
vec3 gardenToLocal(vec3 worldOffset) {
  #ifdef USE_INSTANCING
    mat3 m = mat3(instanceMatrix);
    return vec3(dot(m[0], worldOffset) / dot(m[0], m[0]), dot(m[1], worldOffset) / dot(m[1], m[1]), dot(m[2], worldOffset) / dot(m[2], m[2]));
  #else
    return worldOffset;
  #endif
}
#endif
`;

// Vertex code placed after <begin_vertex>. Every wind offset is multiplied by the restoration mask, so the
// frozen garden is perfectly still.
// GARDEN_BLOOM: flowers grow from zero as the wave arrives.
// GARDEN_SWAY (grass): the blade bends along the local wind direction. Lean = speed x gust, modulated by a
// ripple that travels down-wind (wavelength 3.7 m); turbulence adds a faster jitter along and across the wind.
// The offset grows with (local height)^2 so the base stays planted; 2.2 = gain on uSway; the blade top is
// lowered a little so a bent blade does not get longer.
// GARDEN_WIND_SOFT (toon tree crowns, flowers): one wind sample at the instance origin so the whole plant moves
// together; about 6 cm at wind speed 1, growing with ((y - Y0) / H)^2 so trunks and stem bases stay fixed.
const vertexChunk = `
    vec4 gardenLocal = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      gardenLocal = instanceMatrix * gardenLocal;
    #endif
    vec3 gwp = (modelMatrix * gardenLocal).xyz;
    vGardenWorldPos = gwp;
    #ifdef GARDEN_BLOOM
      transformed *= gardenMaskAt(gwp.xz);
    #endif
    #ifdef GARDEN_SWAY
    {
      WindSample wind = sampleWind(gwp.xz);
      float gust = windGust(gwp.xz, uTime);
      vec2 side = vec2(-wind.dir.y, wind.dir.x);
      float ripple = sin(dot(gwp.xz, wind.dir) * 1.7 - uTime * 2.4 + dot(gwp.xz, side) * 0.45);
      float lean = wind.speed * gust * (0.55 + 0.45 * ripple);
      float jitterAlong = sin(uTime * 6.7 + gwp.x * 3.1 + gwp.z * 2.3);
      float jitterAcross = cos(uTime * 5.3 + gwp.x * 2.7 - gwp.z * 3.3);
      vec2 bend = wind.dir * (lean + wind.turbulence * 0.3 * jitterAlong) + side * (wind.turbulence * 0.35 * jitterAcross + 0.06 * ripple);
      float gardenHeight = max(position.y, 0.0);
      #ifdef USE_INSTANCING
        float gardenScale = length(instanceMatrix[1].xyz);
      #else
        float gardenScale = 1.0;
      #endif
      float amount = gardenHeight * gardenHeight * gardenScale * uSway * 2.2 * gardenMaskAt(gwp.xz);
      vec3 bendLocal = gardenToLocal(vec3(bend.x, 0.0, bend.y) * amount);
      transformed += bendLocal;
      transformed.y -= dot(bendLocal, bendLocal) / (2.0 * max(gardenHeight, 0.05));
    }
    #endif
    #ifdef GARDEN_WIND_SOFT
    {
      vec4 originLocal = vec4(0.0, 0.0, 0.0, 1.0);
      #ifdef USE_INSTANCING
        originLocal = instanceMatrix * originLocal;
      #endif
      vec2 origin = (modelMatrix * originLocal).xz;
      WindSample wind = sampleWind(origin);
      float gust = windGust(origin, uTime);
      vec2 side = vec2(-wind.dir.y, wind.dir.x);
      float phase = dot(origin, vec2(0.37, 0.29));
      float sway = 0.5 + 0.5 * sin(uTime * 1.3 + phase);
      float cross = sin(uTime * 0.9 + phase * 1.7 + 1.3);
      float flutter = wind.turbulence * sin(uTime * 4.1 + phase * 3.0);
      float weight = clamp((gwp.y - GARDEN_WIND_Y0) / GARDEN_WIND_H, 0.0, 1.0);
      float amount = 0.055 * min(wind.speed * gust, 1.2) * weight * weight * gardenMaskAt(origin);
      vec2 offset = (wind.dir * (0.35 + 0.65 * sway + 0.25 * flutter) + side * 0.3 * cross) * amount;
      transformed += gardenToLocal(vec3(offset.x, 0.0, offset.y));
    }
    #endif
`;

// Patches a built-in three.js shader. Vertex: world position, bloom scale and wind (see vertexChunk above).
// Fragment: frozen = cool-tinted luminance (grey), mixed to the real colour by the mask, plus the rim glow
// (0.55 m wide). Options: depth = vertex part only (for shadow depth materials); vertexPars / vertexMain = extra
// GLSL appended after the garden declarations / garden vertex code (the Heart Tree adds its own sway there).
export function injectGardenShader(shader, { depth = false, vertexPars = '', vertexMain = '' } = {}) {
  Object.assign(shader.uniforms, gardenUniforms);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${gardenDeclarations}\n${windDeclarations}\n${vertexPars}`);
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertexChunk}\n${vertexMain}`);
  if (depth) return;
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${gardenDeclarations}`);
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

// Shader variant switches -> #defines. wind = { y0, height } turns on the soft sway: no movement at or below
// world height y0, full movement at y0 + height.
function gardenDefines({ exempt = false, sway = false, bloom = false, wind = null } = {}) {
  const defines = {};
  if (exempt) defines.GARDEN_EXEMPT = 1;
  if (sway) defines.GARDEN_SWAY = 1;
  if (bloom) defines.GARDEN_BLOOM = 1;
  if (wind) {
    defines.GARDEN_WIND_SOFT = 1;
    defines.GARDEN_WIND_Y0 = wind.y0.toFixed(3);
    defines.GARDEN_WIND_H = wind.height.toFixed(3);
  }
  return defines;
}
const gardenKey = ({ exempt = false, sway = false, bloom = false, wind = null } = {}) =>
  `${Number(exempt)}:${Number(sway)}:${Number(bloom)}:${wind ? `${wind.y0}/${wind.height}` : '-'}`;

// Factory. exempt = never frozen (Tiko), sway = grass wind, bloom = grow from 0 (flowers), wind = soft sway
// (tree crowns, flowers). Defines create separate shader variants; customProgramCacheKey keeps them apart.
export function makeGardenMaterial(color, options = {}) {
  const material = new THREE.MeshToonMaterial({ color, gradientMap: ramp, defines: gardenDefines(options) });
  material.onBeforeCompile = (shader) => injectGardenShader(shader);
  material.customProgramCacheKey = () => `garden:${gardenKey(options)}`;
  return material;
}

// Shadow-pass twin of a moving garden material: a MeshDepthMaterial with the same vertex code, set as
// mesh.customDepthMaterial so the shadow moves with the mesh (and a swaying mesh does not shadow itself wrongly).
// extra = { defines, vertexPars, vertexMain, key } for materials that add their own vertex code (Heart Tree).
export function makeGardenDepthMaterial(options = {}, extra = {}) {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.defines = { ...gardenDefines(options), ...(extra.defines ?? {}) };
  material.onBeforeCompile = (shader) => injectGardenShader(shader, { depth: true, vertexPars: extra.vertexPars, vertexMain: extra.vertexMain });
  material.customProgramCacheKey = () => `gardenDepth:${gardenKey(options)}:${extra.key ?? ''}`;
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
