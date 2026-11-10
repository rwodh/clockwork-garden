import * as THREE from 'three';
import { MACHINE_POSITIONS } from '../config.js';
import { makeToonRamp } from './toonRamp.js';

const ramp = makeToonRamp();
export const gardenUniforms = {
  uTime: { value: 0 },
  uWaveCenter: { value: [...MACHINE_POSITIONS, [0, 0, 0]].map((p) => new THREE.Vector3(p[0], p[1], p[2])) },
  uWaveRadius: { value: [0, 0, 0, 0] },
  uWaveGlow: { value: [0, 0, 0, 0] },
  uRimColor: { value: new THREE.Color(0xffc96d) },
  uSway: { value: 0.28 },
  uDebugMask: { value: 0 },
};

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

function injectGardenShader(shader) {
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

export function updateGardenUniforms(time, state) {
  gardenUniforms.uTime.value = time;
  for (let i = 0; i < 4; i++) {
    gardenUniforms.uWaveRadius.value[i] = state.waveRadius[i];
    gardenUniforms.uWaveGlow.value[i] = state.waveGlow[i];
  }
}
