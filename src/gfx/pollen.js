// Pollen: about 300 soft warm-white points carried by the wind field. Unlike the ballistic particles in
// particles.js, these have no formula for their path: every frame the CPU reads the wind at each point
// (bilinear sample of the field + gust + turbulence) and moves it one Euler step, so the pollen streams around
// the greenhouse and swirls in its wake. One THREE.Points = one draw call. Visible only where the garden is
// restored (same mask as the grass).
import * as THREE from 'three';
import { gardenUniforms, gardenDeclarations } from './gardenMaterial.js';
import { WIND_DIR } from './windField.js';

// Particle count (safe 100-800; all advected on the CPU). Low-quality mode draws and moves half.
const COUNT = 300;
// Pollen leaves the air volume at this radius and is re-spawned on the up-wind side.
const RADIUS = 16;
// Metres per second at wind speed 1 (safe 0.8-3).
const SPEED = 1.7;
// Height range, metres. Spawn heights are biased low, where the obstacles shape the flow.
const MIN_Y = 0.3;
const MAX_Y = 6;
// Seconds before a point is recycled even if it never left (nothing can get stuck for good).
const MAX_AGE = 90;

function seeded(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createPollen(scene, wind) {
  const random = seeded(4242);
  const positions = new Float32Array(COUNT * 3);
  const fades = new Float32Array(COUNT);
  const seeds = new Float32Array(COUNT);
  const baseY = new Float32Array(COUNT);
  const ages = new Float32Array(COUNT);
  const pickHeight = () => MIN_Y + (MAX_Y - MIN_Y) * random() ** 1.8;
  // Up-wind respawn: a random lane across the wind, placed just inside the up-wind edge of the circle,
  // so the stream is evenly filled across the island.
  function respawn(i) {
    const lane = (random() * 2 - 1) * (RADIUS - 1);
    const back = -Math.sqrt((RADIUS - 0.4) ** 2 - lane * lane);
    positions[i * 3] = WIND_DIR[0] * back - WIND_DIR[1] * lane;
    positions[i * 3 + 2] = WIND_DIR[1] * back + WIND_DIR[0] * lane;
    baseY[i] = pickHeight();
    positions[i * 3 + 1] = baseY[i];
    ages[i] = 0;
  }
  for (let i = 0; i < COUNT; i++) {
    // Start spread over the whole disc (already "in flight"), not all at the edge.
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random()) * (RADIUS - 1);
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
    baseY[i] = pickHeight();
    positions[i * 3 + 1] = baseY[i];
    seeds[i] = random();
    ages[i] = 2 + random() * MAX_AGE * 0.5;
  }
  const geometry = new THREE.BufferGeometry();
  const positionAttribute = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  const fadeAttribute = new THREE.BufferAttribute(fades, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positionAttribute);
  geometry.setAttribute('aFade', fadeAttribute);
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      ...gardenUniforms,
      // Point diameter in metres (safe 0.04-0.2) and the canvas height in pixels (for the metres -> pixels scale).
      uSize: { value: 0.11 },
      uViewHeight: { value: 768 },
      // Warm white, hex RGB.
      uColor: { value: new THREE.Color(0xfff3cf) },
    },
    // Vertex: alpha = fade (spawn / edge) x restoration mask at the point x a slow twinkle. Size in pixels =
    // metres x projection scale / distance, never below 2.5 px so distant pollen stays visible.
    vertexShader: `
      attribute float aFade;
      attribute float aSeed;
      uniform float uSize;
      uniform float uViewHeight;
      varying float vAlpha;
      ${gardenDeclarations}
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float twinkle = 0.75 + 0.25 * sin(uTime * 3.0 + aSeed * 50.0);
        vAlpha = aFade * gardenMaskAt(position.xz) * twinkle;
        float pixels = uSize * (0.7 + 0.6 * aSeed) * projectionMatrix[1][1] * uViewHeight * 0.5 / max(0.1, -mv.z);
        gl_PointSize = vAlpha > 0.003 ? max(pixels, 2.5) : 0.0;
      }
    `,
    // Fragment: soft round sprite from gl_PointCoord (bright core, feathered edge).
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float soft = pow(1.0 - smoothstep(0.0, 1.0, r), 1.4);
        if (soft * vAlpha < 0.004) discard;
        gl_FragColor = vec4(uColor, soft * vAlpha * 0.92);
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'pollen';
  points.frustumCulled = false;
  // Drawn after the water and glass so pollen in front of them is not hidden.
  points.renderOrder = 2;
  scene.add(points);

  let active = COUNT;
  const sample = { x: 0, z: 0, turbulence: 0, shelter: 0 };
  // One Euler step for every point. dt and time are the scene clock, so pollen stops while Story is paused.
  function update(dt, time, viewHeight) {
    if (viewHeight) material.uniforms.uViewHeight.value = viewHeight;
    const strength = wind.uniforms.uWindStrength.value;
    for (let i = 0; i < active; i++) {
      const k = i * 3;
      let x = positions[k], z = positions[k + 2];
      const y = positions[k + 1];
      const seed = seeds[i];
      wind.sample(x, z, sample);
      // Above the roofs the 2D field relaxes to the undisturbed stream (pollen may pass over the greenhouse).
      const lift = smoothstep(3.6, 5.2, y);
      const flowX = sample.x + (WIND_DIR[0] - sample.x) * lift;
      const flowZ = sample.z + (WIND_DIR[1] - sample.z) * lift;
      const turbulence = sample.turbulence * (1 - lift);
      const gust = wind.gust(x, z, time);
      // Turbulence: a velocity that rotates in time (opposite ways for half the points), so slow wake air
      // carries the pollen round in eddies about 0.5-1 m wide.
      const spin = (seed > 0.5 ? 1 : -1) * (1.6 + seed * 1.4);
      const eddy = time * spin + seed * 6.283 + x * 0.9 + z * 0.7;
      // 0.25 x turbulence of extra down-wind drift (turbulent mixing): eddies wander down the wake instead of
      // circling for ever at the still point behind an obstacle.
      const drift = 0.25 * turbulence;
      const velocityX = ((flowX + WIND_DIR[0] * drift) * gust + turbulence * 0.9 * Math.cos(eddy)) * SPEED * strength;
      const velocityZ = ((flowZ + WIND_DIR[1] * drift) * gust + turbulence * 0.9 * Math.sin(eddy)) * SPEED * strength;
      x += velocityX * dt;
      z += velocityZ * dt;
      // Slow bob, plus a faster one in turbulent air.
      const nextY = Math.min(MAX_Y, Math.max(MIN_Y, baseY[i] + 0.22 * Math.sin(time * 0.7 + seed * 40) + turbulence * 0.35 * Math.sin(time * 2.3 + seed * 90)));
      // Keep out of solid obstacles (the texture is only 0.5 m per texel): push back to the surface.
      for (const obstacle of wind.obstacles) {
        if (nextY > obstacle.height + 0.3) continue;
        const px = x - obstacle.x, pz = z - obstacle.z;
        const q = (px / (obstacle.a + 0.15)) ** 2 + (pz / (obstacle.b + 0.15)) ** 2;
        if (q < 1) { const push = 1 / Math.sqrt(Math.max(q, 1e-4)); x = obstacle.x + px * push; z = obstacle.z + pz * push; }
      }
      positions[k] = x;
      positions[k + 1] = nextY;
      positions[k + 2] = z;
      ages[i] += dt;
      const radius = Math.hypot(x, z);
      if (radius > RADIUS || ages[i] > MAX_AGE) { respawn(i); fades[i] = 0; continue; }
      // Fade in after a respawn, fade out near the edge and at the end of life (no popping).
      fades[i] = Math.min(1, ages[i] / 1.5) * (1 - smoothstep(RADIUS - 1.5, RADIUS, radius)) * (1 - smoothstep(MAX_AGE - 2, MAX_AGE, ages[i]));
    }
    positionAttribute.needsUpdate = true;
    fadeAttribute.needsUpdate = true;
  }

  return {
    points,
    update,
    positions,
    get count() { return active; },
    // Low-quality mode: half the points (drawn and simulated).
    setLowQuality(low) { active = low ? Math.floor(COUNT / 2) : COUNT; geometry.setDrawRange(0, active); },
  };
}
