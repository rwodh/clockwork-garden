// GPU particle systems: one THREE.Points per effect. Motion is computed in the vertex shader as a ballistic path
// (p = p0 + v*t + 0.5*g*t^2), so the CPU only updates a time uniform each frame.
import * as THREE from 'three';

// Deterministic random number generator (LCG), so the effects look the same every run.
function seeded(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

// Shader material for one emitter. Defaults: life 1.2 s, size 0.16, gravity 3.2 m/s^2. Additive blending glows.
function makeParticleMaterial(color, { life = 1.2, size = 0.16, rate = 1, gravity = 3.2, continuous = false, additive = true } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uBurstTime: { value: 0 },
      uLife: { value: continuous ? 0 : life },
      uActive: { value: continuous ? 1 : 0 },
      uSize: { value: size },
      uRate: { value: rate },
      uGravity: { value: gravity },
      uColor: { value: new THREE.Color(color) },
      uContinuous: { value: continuous ? 1 : 0 },
    },
    // Vertex shader: age = time since the burst (or looped per seed for a continuous jet); position from velocity and
    // gravity; point size shrinks with distance (280 = size scale); fades out over its life.
    vertexShader: `
      attribute float aSeed;
      attribute vec3 aVelocity;
      uniform float uTime;
      uniform float uBurstTime;
      uniform float uLife;
      uniform float uActive;
      uniform float uSize;
      uniform float uRate;
      uniform float uGravity;
      uniform float uContinuous;
      varying float vAlpha;
      void main() {
        float age = uContinuous > 0.5 ? fract(uTime * uRate + aSeed) * max(uLife, 0.001) : uTime - uBurstTime;
        float alive = uContinuous > 0.5 ? step(0.02, uLife) : step(0.0, age) * (1.0 - step(uLife, age)) * uActive;
        vec3 p = position + aVelocity * age + vec3(0.0, -uGravity, 0.0) * age * age * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(0.0, uSize * (280.0 / max(1.0, -mv.z)) * alive);
        vAlpha = alive * (uContinuous > 0.5 ? 0.8 : clamp(1.0 - age / max(uLife, 0.001), 0.0, 1.0));
      }
    `,
    // Fragment shader: a soft round sprite from gl_PointCoord; nearly transparent pixels are discarded.
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float r = length(p) * 2.0;
        float soft = 1.0 - smoothstep(0.45, 1.0, r);
        if (soft <= 0.01 || vAlpha <= 0.001) discard;
        gl_FragColor = vec4(uColor, soft * vAlpha);
      }
    `,
  });
}

// Builds count particles with random velocities: sideways 0.35..(0.35 + spread) m/s, upward 1.0-2.8 m/s.
function createEmitter(parent, count, color, options = {}) {
  const random = seeded(options.seed ?? 91);
  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    seeds[i] = random();
    const theta = random() * Math.PI * 2;
    const spread = options.spread ?? 1;
    velocities[i * 3] = Math.cos(theta) * (0.35 + random() * spread);
    velocities[i * 3 + 1] = options.upward ? 1.2 + random() * 1.8 : 1.0 + random() * 1.8;
    velocities[i * 3 + 2] = Math.sin(theta) * (0.35 + random() * spread);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aVelocity', new THREE.BufferAttribute(velocities, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  const material = makeParticleMaterial(color, options);
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  parent.add(points);
  let time = 0;
  let bursts = 0;

  return {
    points,
    update(nextTime) { time = nextTime; material.uniforms.uTime.value = time; },
    setLife(value) { material.uniforms.uLife.value = value; },
    lifeValue() { return material.uniforms.uLife.value; },
    burst(position) {
      bursts++;
      points.position.set(...position);
      material.uniforms.uBurstTime.value = time;
      material.uniforms.uActive.value = 1;
    },
    clear() { material.uniforms.uActive.value = 0; },
    count() { return bursts; },
  };
}

// Gold sparks at the work spot on each punch: 24 particles (safe 10-80), 0.72 s life, gravity 4.8.
export function createRepairSparks(scene, workSpots) {
  const emitter = createEmitter(scene, 24, 0xffd36f, { size: 0.17, life: 0.72, gravity: 4.8, spread: 2.2, additive: true, seed: 7 });
  return {
    burst(id) {
      const position = [...workSpots[id]];
      position[1] += 0.9;
      emitter.burst(position);
      emitter.points.userData.machineId = id;
    },
    clear: emitter.clear,
    count: emitter.count,
    update: emitter.update,
  };
}

// Continuous fountain jet: 56 particles (safe 20-150), life 1.5 s, rate 0.8, gravity 1.25 (lower = taller jet).
export function createFountainSpray(parent) {
  const emitter = createEmitter(parent, 56, 0xbce9ec, { continuous: true, life: 1.5, size: 0.12, rate: 0.8, gravity: 1.25, spread: 0.34, upward: true, additive: false, seed: 23 });
  // v1.0 regression: once the water shader compiled, the opaque-ish water disc (alpha 0.9, drawn after the
  // spray) covered the jet, and its origin (y 0.58) sat under the surface. Start above the full water line
  // (y 0.68) and draw after the water so the m4 spray shows again.
  emitter.points.position.y = 0.72;
  emitter.points.renderOrder = 1;
  emitter.setLife(0);
  return emitter;
}

// Pink petal burst: 48 particles (safe 20-150), 2.6 s life, spread 3.1. Default origin = the greenhouse.
export function createPetalBurst(scene, origin = [0.5, 1.5, 7.5]) {
  const emitter = createEmitter(scene, 48, 0xf0a6a0, { size: 0.2, life: 2.6, gravity: 1.2, spread: 3.1, additive: false, seed: 37 });
  return { ...emitter, burst: () => emitter.burst(origin) };
}
