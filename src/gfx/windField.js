// Wind field: a 64x64 RGBA8 texture covering the island, computed once at load. Every breeze effect reads it
// (vegetation in the vertex shader, pollen on the CPU), so the air has one consistent shape.
//   R,G = local wind velocity (x, z), encoded;  B = turbulence 0..1;  A = shelter 0..1 (1 = inside an obstacle).
// Velocity is 2D potential flow: a uniform stream plus one doublet per obstacle (circle), or the Joukowski-mapped
// equivalent for the greenhouse ellipse, so the air bends around obstacles and speeds up at their sides.
// A slow turbulent wake is then painted behind each obstacle.
import * as THREE from 'three';
import { MACHINE_POSITIONS, HEART_TREE_POSITION } from '../config.js';

// Texture resolution (texels per side) and half-size of the covered square, metres: x,z in [-16, 16].
export const WIND_SIZE = 64;
export const WIND_EXTENT = 16;
// Largest speed the R,G channels can store. Byte = 128 + v / WIND_RANGE * 127, so calm air is exactly 128.
export const WIND_RANGE = 2.2;
// Base wind: fixed direction (x, z), speed 1. Change both numbers to turn the wind.
const dirLength = Math.hypot(1, 0.35);
export const WIND_DIR = [1 / dirLength, 0.35 / dirLength];
// Potential flow reaches 2x at the side of a cylinder; capped here (safe 1.3-2).
const MAX_SPEEDUP = 1.6;
// Wake: speed multiplier on its centreline, and length as a multiple of the obstacle's cross-wind width.
const WAKE_SPEED = 0.4;
const WAKE_LENGTH = 3;
// Island rim (r > 12): the stream is squeezed over the edge, x1.3. Under the Heart Tree canopy: x0.7.
const RIM_SPEED = 1.3;
const CANOPY_SPEED = 0.7;
const CANOPY_RADIUS = 2.55;
// Calm-air turbulence everywhere (safe 0-0.2).
const AMBIENT_TURBULENCE = 0.08;

// Shared uniforms (same objects in every material that samples the wind).
export const windUniforms = {
  uWindTex: { value: null },
  // Global wind strength (safe 0-2; 0 = no breeze anywhere).
  uWindStrength: { value: 1 },
};

// GLSL helper shared by every wind shader. sampleWind(worldXZ) -> direction, speed, turbulence, shelter.
// windGust(worldXZ, time) -> 0.35..1: a slow wave travelling along the base direction
// (phase = dot(p, dir) * 0.25 - t * 0.8) mixed 60/40 with smooth value noise in time.
export const windGLSL = `
uniform sampler2D uWindTex;
uniform float uWindStrength;
const vec2 WIND_DIR = vec2(${WIND_DIR[0].toFixed(6)}, ${WIND_DIR[1].toFixed(6)});
struct WindSample { vec2 dir; float speed; float turbulence; float shelter; };
WindSample sampleWind(vec2 worldXZ) {
  vec4 texel = texture2D(uWindTex, worldXZ / ${(WIND_EXTENT * 2).toFixed(1)} + 0.5);
  vec2 velocity = (texel.rg * 255.0 - 128.0) * ${(WIND_RANGE / 127).toFixed(8)};
  float len = length(velocity);
  WindSample wind;
  wind.dir = len > 0.001 ? velocity / len : WIND_DIR;
  wind.speed = len * uWindStrength;
  wind.turbulence = texel.b;
  wind.shelter = texel.a;
  return wind;
}
float windHash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float windNoise(float x) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(windHash(i), windHash(i + 1.0), f);
}
float windGust(vec2 worldXZ, float time) {
  float along = dot(worldXZ, WIND_DIR);
  float across = dot(worldXZ, vec2(-WIND_DIR.y, WIND_DIR.x));
  float wave = 0.5 + 0.5 * sin(along * 0.25 - time * 0.8);
  float noise = windNoise(time * 0.45 + across * 0.11 + along * 0.03);
  return 0.35 + 0.65 * clamp(mix(wave, noise, 0.4), 0.0, 1.0);
}
`;

// JavaScript copies of the GLSL gust functions (used by the CPU-advected pollen).
const fract = (x) => x - Math.floor(x);
const windHash = (n) => fract(Math.sin(n * 127.1) * 43758.5453);
function windNoise(x) {
  const i = Math.floor(x);
  let f = x - i;
  f = f * f * (3 - 2 * f);
  return windHash(i) + (windHash(i + 1) - windHash(i)) * f;
}
export function windGust(x, z, time) {
  const along = x * WIND_DIR[0] + z * WIND_DIR[1];
  const across = -x * WIND_DIR[1] + z * WIND_DIR[0];
  const wave = 0.5 + 0.5 * Math.sin(along * 0.25 - time * 0.8);
  const noise = windNoise(time * 0.45 + across * 0.11 + along * 0.03);
  return 0.35 + 0.65 * Math.min(1, Math.max(0, wave + (noise - wave) * 0.4));
}

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Obstacles as seen by the wind. Circles: radius r. The greenhouse (5 x 3.6 m rectangle) is an axis-aligned
// ellipse, 1.3x the rectangle's half-sizes so only the corners poke out. height = how high pollen collides.
function makeObstacles(withHeartTree) {
  const [windmill, fountain, greenhouse] = MACHINE_POSITIONS;
  const list = [
    { name: 'windmill', x: windmill[0], z: windmill[2], a: 1.3, b: 1.3, height: 8 },
    { name: 'fountain', x: fountain[0], z: fountain[2], a: 1.9, b: 1.9, height: 1 },
    { name: 'greenhouse', x: greenhouse[0], z: greenhouse[2], a: 2.5 * 1.3, b: 1.8 * 1.3, height: 3.7 },
  ];
  if (withHeartTree) list.push({ name: 'heartTree', x: HEART_TREE_POSITION[0], z: HEART_TREE_POSITION[2], a: 0.4, b: 0.4, height: 3.2 });
  return list;
}

// Velocity change caused by one obstacle at the point (px, pz) relative to its centre, for a unit stream along
// WIND_DIR. Points inside the obstacle are moved to its surface, where the flow is tangent to it.
function obstaclePerturbation(obstacle, px, pz, out) {
  const { a, b } = obstacle;
  const q = (px / a) ** 2 + (pz / b) ** 2;
  if (q < 1) { const k = 1 / Math.sqrt(Math.max(q, 1e-6)); px *= k; pz *= k; }
  const [ux, uz] = WIND_DIR;
  if (Math.abs(a - b) < 1e-6) {
    // Circle: uniform stream + doublet. v = U + (a^2 / r^2) * (U - 2 (U . rhat) rhat).
    const r2 = Math.max(px * px + pz * pz, 1e-6);
    const along = (ux * px + uz * pz) / r2;
    const k = (a * a) / r2;
    out[0] = k * (ux - 2 * along * px);
    out[1] = k * (uz - 2 * along * pz);
    return;
  }
  // Ellipse (a along x, b along z, a > b): the Joukowski map z = zeta + c^2 / zeta turns a circle of radius
  // R = (a + b) / 2 into the ellipse, with c^2 = (a^2 - b^2) / 4. In the zeta plane the flow is the circle
  // solution; the physical velocity is  u - i v = (e^(-i alpha) - R^2 e^(i alpha) / zeta^2) / (1 - c^2 / zeta^2).
  const c2 = (a * a - b * b) / 4;
  const R = (a + b) / 2;
  // zeta = (z + sqrt(z^2 - 4 c^2)) / 2, taking the root that lies outside the circle.
  const sRe = px * px - pz * pz - 4 * c2;
  const sIm = 2 * px * pz;
  const sMod = Math.hypot(sRe, sIm);
  let rootRe = Math.sqrt(Math.max(0, (sMod + sRe) / 2));
  let rootIm = Math.sqrt(Math.max(0, (sMod - sRe) / 2)) * (sIm < 0 ? -1 : 1);
  if (rootRe * px + rootIm * pz < 0) { rootRe = -rootRe; rootIm = -rootIm; }
  const zetaRe = (px + rootRe) / 2;
  const zetaIm = (pz + rootIm) / 2;
  // 1 / zeta^2
  const z2Re = zetaRe * zetaRe - zetaIm * zetaIm;
  const z2Im = 2 * zetaRe * zetaIm;
  const z2Mod = Math.max(z2Re * z2Re + z2Im * z2Im, 1e-9);
  const invRe = z2Re / z2Mod;
  const invIm = -z2Im / z2Mod;
  // numerator = e^(-i alpha) - R^2 e^(i alpha) / zeta^2, with e^(i alpha) = ux + i uz
  const numRe = ux - R * R * (ux * invRe - uz * invIm);
  const numIm = -uz - R * R * (ux * invIm + uz * invRe);
  const denRe = 1 - c2 * invRe;
  const denIm = -c2 * invIm;
  const denMod = Math.max(denRe * denRe + denIm * denIm, 1e-9);
  const wRe = (numRe * denRe + numIm * denIm) / denMod;
  const wIm = (numIm * denRe - numRe * denIm) / denMod;
  out[0] = wRe - ux;
  out[1] = -wIm - uz;
}

// Wake strength 0..1 behind one obstacle: starts at its rear, fades along WAKE_LENGTH x its cross-wind width,
// and widens as it goes (Gaussian across the stream).
function wakeStrength(obstacle, px, pz) {
  const [ux, uz] = WIND_DIR;
  const along = px * ux + pz * uz;
  const across = -px * uz + pz * ux;
  const halfAlong = Math.hypot(obstacle.a * ux, obstacle.b * uz);
  const halfAcross = Math.hypot(obstacle.a * uz, obstacle.b * ux);
  const length = WAKE_LENGTH * 2 * halfAcross;
  const t = Math.min(1, Math.max(0, (along - halfAlong) / length));
  const start = smoothstep(0.2 * halfAlong, halfAlong, along);
  const fade = (1 - t) ** 1.2;
  const sigma = halfAcross * (0.8 + 1.0 * t);
  return start * fade * Math.exp(-((across / sigma) ** 2));
}

// Builds the field. heartTree: false leaves the trunk and canopy out (used with ?tree=0).
export function createWindField({ heartTree = true } = {}) {
  const obstacles = makeObstacles(heartTree);
  const count = WIND_SIZE * WIND_SIZE;
  // Float copies for CPU sampling; the texture stores the same values in 8 bits.
  const velocityX = new Float32Array(count);
  const velocityZ = new Float32Array(count);
  const turbulence = new Float32Array(count);
  const shelter = new Float32Array(count);
  const bytes = new Uint8Array(count * 4);
  const delta = [0, 0];
  let maxSpeed = 0;
  for (let j = 0; j < WIND_SIZE; j++) {
    for (let i = 0; i < WIND_SIZE; i++) {
      // Texel centre in world space.
      const x = -WIND_EXTENT + (i + 0.5) / WIND_SIZE * WIND_EXTENT * 2;
      const z = -WIND_EXTENT + (j + 0.5) / WIND_SIZE * WIND_EXTENT * 2;
      let vx = WIND_DIR[0], vz = WIND_DIR[1];
      let inside = false;
      let wakeSpeed = 1;
      let turb = AMBIENT_TURBULENCE;
      for (const obstacle of obstacles) {
        const px = x - obstacle.x, pz = z - obstacle.z;
        obstaclePerturbation(obstacle, px, pz, delta);
        vx += delta[0];
        vz += delta[1];
        if ((px / obstacle.a) ** 2 + (pz / obstacle.b) ** 2 < 1) inside = true;
        const wake = wakeStrength(obstacle, px, pz);
        wakeSpeed *= 1 + (WAKE_SPEED - 1) * wake;
        turb = Math.max(turb, wake);
      }
      // Cap the side speed-up, then apply wake, canopy and rim factors.
      let speed = Math.hypot(vx, vz);
      if (speed > MAX_SPEEDUP) { vx *= MAX_SPEEDUP / speed; vz *= MAX_SPEEDUP / speed; }
      wakeSpeed = Math.max(wakeSpeed, 0.3);
      const canopy = heartTree
        ? 1 + (CANOPY_SPEED - 1) * (1 - smoothstep(CANOPY_RADIUS - 0.6, CANOPY_RADIUS + 0.4, Math.hypot(x - HEART_TREE_POSITION[0], z - HEART_TREE_POSITION[2])))
        : 1;
      const rim = 1 + (RIM_SPEED - 1) * smoothstep(11.5, 13, Math.hypot(x, z));
      const factor = wakeSpeed * canopy * rim;
      vx *= factor;
      vz *= factor;
      speed = Math.hypot(vx, vz);
      maxSpeed = Math.max(maxSpeed, speed);
      const index = j * WIND_SIZE + i;
      velocityX[index] = vx;
      velocityZ[index] = vz;
      turbulence[index] = Math.min(1, turb);
      shelter[index] = inside ? 1 : Math.min(0.9, 1 - wakeSpeed * canopy);
      bytes[index * 4] = 128 + Math.round(Math.max(-1, Math.min(1, vx / WIND_RANGE)) * 127);
      bytes[index * 4 + 1] = 128 + Math.round(Math.max(-1, Math.min(1, vz / WIND_RANGE)) * 127);
      bytes[index * 4 + 2] = Math.round(turbulence[index] * 255);
      bytes[index * 4 + 3] = Math.round(shelter[index] * 255);
    }
  }
  const texture = new THREE.DataTexture(bytes, WIND_SIZE, WIND_SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  windUniforms.uWindTex.value = texture;

  // Bilinear CPU sample (same filtering as the GPU). out = { x, z, turbulence, shelter }; x,z = velocity.
  function sample(x, z, out = {}) {
    const fx = Math.min(WIND_SIZE - 1, Math.max(0, (x + WIND_EXTENT) / (WIND_EXTENT * 2) * WIND_SIZE - 0.5));
    const fz = Math.min(WIND_SIZE - 1, Math.max(0, (z + WIND_EXTENT) / (WIND_EXTENT * 2) * WIND_SIZE - 0.5));
    const i0 = Math.floor(fx), j0 = Math.floor(fz);
    const i1 = Math.min(WIND_SIZE - 1, i0 + 1), j1 = Math.min(WIND_SIZE - 1, j0 + 1);
    const tx = fx - i0, tz = fz - j0;
    const a = j0 * WIND_SIZE + i0, b = j0 * WIND_SIZE + i1, c = j1 * WIND_SIZE + i0, d = j1 * WIND_SIZE + i1;
    const wa = (1 - tx) * (1 - tz), wb = tx * (1 - tz), wc = (1 - tx) * tz, wd = tx * tz;
    out.x = velocityX[a] * wa + velocityX[b] * wb + velocityX[c] * wc + velocityX[d] * wd;
    out.z = velocityZ[a] * wa + velocityZ[b] * wb + velocityZ[c] * wc + velocityZ[d] * wd;
    out.turbulence = turbulence[a] * wa + turbulence[b] * wb + turbulence[c] * wc + turbulence[d] * wd;
    out.shelter = shelter[a] * wa + shelter[b] * wb + shelter[c] * wc + shelter[d] * wd;
    return out;
  }

  let debug = null;
  return {
    texture,
    uniforms: windUniforms,
    obstacles,
    dir: WIND_DIR,
    maxSpeed,
    sample,
    gust: windGust,
    // ?wind=1 overlay (also __cg.wind.showDebug(scene) from the console).
    showDebug(scene, timeUniform) {
      if (!debug) { debug = createWindDebug(timeUniform); scene.add(debug); }
      debug.visible = true;
      return debug;
    },
    hideDebug() { if (debug) debug.visible = false; },
    get debug() { return debug; },
  };
}

// Debug overlay: one flat arrow per second texel (1 m grid), all in one instanced draw call. The vertex shader
// samples the field itself, so the overlay shows exactly what the GPU reads: arrows point along the local wind,
// their length follows speed x gust, they wobble where turbulence is high, and colour = local speed
// (blue slow -> green 1.0 -> yellow -> red 1.6+). Arrows inside obstacles are hidden.
function createWindDebug(timeUniform = { value: 0 }) {
  // Arrow in the XZ plane pointing +X, length 1 (x -0.5..0.5): a shaft quad and a head triangle. It is stored
  // twice: a wider dark copy first (y = 0 marks it as the outline), then the coloured arrow (y = 1) on top.
  const arrow = (shaft, head, grow, flag) => [
    -0.5 - grow, flag, -shaft, 0.1, flag, -shaft, 0.1, flag, shaft,
    -0.5 - grow, flag, -shaft, 0.1, flag, shaft, -0.5 - grow, flag, shaft,
    0.1 - grow, flag, -head, 0.5 + grow * 1.6, flag, 0, 0.1 - grow, flag, head,
  ];
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute([...arrow(0.095, 0.27, 0.05, 0), ...arrow(0.055, 0.2, 0, 1)], 3));
  const cells = [];
  const step = WIND_EXTENT * 2 / WIND_SIZE;
  for (let j = 0; j < WIND_SIZE; j += 2) for (let i = 0; i < WIND_SIZE; i += 2) {
    const x = -WIND_EXTENT + (i + 0.5) * step, z = -WIND_EXTENT + (j + 0.5) * step;
    // Keep the island and a little of the rim.
    if (Math.hypot(x, z) < 15.2) cells.push(x, z);
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', base.getAttribute('position'));
  geometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(cells), 2));
  geometry.instanceCount = cells.length / 2;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...windUniforms, uTime: timeUniform },
    side: THREE.DoubleSide,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      attribute vec2 aCell;
      uniform float uTime;
      varying vec3 vColor;
      ${windGLSL}
      vec3 speedRamp(float s) {
        vec3 c = mix(vec3(0.16, 0.22, 0.95), vec3(0.10, 0.80, 0.95), smoothstep(0.35, 0.65, s));
        c = mix(c, vec3(0.25, 0.95, 0.30), smoothstep(0.65, 0.9, s));
        c = mix(c, vec3(1.00, 0.90, 0.10), smoothstep(1.05, 1.3, s));
        return mix(c, vec3(1.00, 0.20, 0.12), smoothstep(1.3, 1.6, s));
      }
      void main() {
        WindSample wind = sampleWind(aCell);
        float gust = windGust(aCell, uTime);
        float wobble = wind.turbulence * 0.7 * sin(uTime * 7.0 + aCell.x * 3.1 + aCell.y * 4.7);
        vec2 d = vec2(wind.dir.x * cos(wobble) - wind.dir.y * sin(wobble), wind.dir.x * sin(wobble) + wind.dir.y * cos(wobble));
        float len = (0.3 + 0.42 * min(wind.speed * gust, 1.6)) * step(wind.shelter, 0.95);
        vec2 xz = aCell + d * position.x * len + vec2(-d.y, d.x) * position.z * (0.6 + 0.4 * len);
        vColor = speedRamp(wind.speed) * mix(0.12, 1.0, position.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(xz.x, 0.45, xz.y, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      void main() {
        gl_FragColor = vec4(vColor, 0.95);
        #include <colorspace_fragment>
      }
    `,
  });
  const arrows = new THREE.Mesh(geometry, material);
  arrows.name = 'windDebug';
  arrows.frustumCulled = false;
  arrows.renderOrder = 50;
  return arrows;
}
