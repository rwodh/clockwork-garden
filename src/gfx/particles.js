import * as THREE from 'three';

function seeded(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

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

export function createPetalBurst(scene, origin = [0.5, 1.5, 7.5]) {
  const emitter = createEmitter(scene, 48, 0xf0a6a0, { size: 0.2, life: 2.6, gravity: 1.2, spread: 3.1, additive: false, seed: 37 });
  return { ...emitter, burst: () => emitter.burst(origin) };
}
