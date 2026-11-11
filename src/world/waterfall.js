// Waterfall, fed by a stream from the pond.
//  1. Stream: a flat ribbon swept along the stream spline (streamPath.js), lying on a darker, wider bed with
//     instanced bank rocks. Water look = the pond's palette; highlights scroll along the curve (flow). Per
//     fragment, the restoration mask turns it from still ice into flowing water as the wave passes.
//  2. Fall: a double ribbon (front and back sheet = some thickness) that follows the projectile arc of water
//     leaving the lip at 1.5 m/s horizontally with g = 9.8. Its noise streaks are sampled at (time of flight -
//     flow clock), so they move with the water at its real local speed: slow at the lip, fast lower down. Foam at
//     the lip; ragged noisy edges; it thins into strands and fades out above the cloud sea. Frozen: still, pale
//     blue ice, with icicles at the lip.
//  3. Spray and mist: one THREE.Points, stateless like gfx/particles.js (positions from a formula of age).
//     Spray leaves the lip and the fall and drifts with the wind at the lip; big soft mist puffs at the bottom
//     sink into the cloud sea. A faint rainbow appears in them where the view ray is 52-60 deg from the
//     anti-solar direction (violet inside, red outside): an artistic offset from the physical 40-42 deg, so the
//     bow shows from the usual Explore views above the island (the sun is 53 deg high). Only when restored.
// Everything runs on the shared scene clock (gardenUniforms.uTime / scene dt), so Story pause freezes it.
import * as THREE from 'three';
import { gardenUniforms, gardenDeclarations, makeGardenMaterial } from '../gfx/gardenMaterial.js';
import { windGust, windUniforms } from '../gfx/windField.js';
import { WATERFALL_ANGLE, STREAM_WIDTH } from '../config.js';
import { streamCurve } from './streamPath.js';

// Projectile: horizontal speed at the lip (m/s), gravity (m/s^2), flight time shown (s) -> 11 m drop, 2.25 m out.
const LIP_SPEED = 1.5;
const GRAVITY = 9.8;
const FALL_TIME = 1.5;
// Fall width at the lip and at the bottom, metres (it narrows a little as the water speeds up).
const WIDTH_TOP = 1.4;
const WIDTH_BOTTOM = 1.05;
// Rainbow window: inner (violet) angle and width in degrees from the anti-solar point. Physical primary bow:
// 40 and 2. Offset to 52 and 8 so the bow falls on the mist from normal Explore cameras (measured: mist at
// 52-61 deg, spray 60-65 deg from the start camera).
const RAINBOW_INNER_DEG = 52;
const RAINBOW_WIDTH_DEG = 8;

// Stream half-width at curve parameter s: constant, then over the last 15 % it widens to meet the fall's lip.
export function streamHalfWidth(width, s) {
  return 0.5 * width * (1 + (WIDTH_TOP / STREAM_WIDTH - 1) * smoothstep(0.85, 1, s));
}
// Spray + mist points (every 7th is a mist puff). Low quality draws half.
const PARTICLES = 168;

const OUT = new THREE.Vector3(Math.sin(WATERFALL_ANGLE), 0, Math.cos(WATERFALL_ANGLE));
const ACROSS = new THREE.Vector3(Math.cos(WATERFALL_ANGLE), 0, -Math.sin(WATERFALL_ANGLE));
const UP = new THREE.Vector3(0, 1, 0);
// Lip: on the rim (radius 13.96, just inside the disc edge at 14), at the stream's surface height.
const LIP = OUT.clone().multiplyScalar(13.96).setY(0.02);

// Position on the arc after `tau` seconds of flight.
function fallPoint(tau, target = new THREE.Vector3()) {
  return target.copy(LIP).addScaledVector(OUT, LIP_SPEED * tau).addScaledVector(UP, -0.5 * GRAVITY * tau * tau);
}

function seeded(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Value noise shared by the stream, fall and particle shaders.
const noiseGLSL = `
float wfHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wfNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wfHash(i), wfHash(i + vec2(1.0, 0.0)), f.x), mix(wfHash(i + vec2(0.0, 1.0)), wfHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

// Ribbon swept along the stream curve: u across (0..1), v = arc length in metres. Widens over the last 15 %.
function streamRibbon(width, y, segments = 90) {
  const positions = [], uvs = [], indices = [];
  const length = streamCurve.getLength();
  const point = new THREE.Vector3(), tangent = new THREE.Vector3(), side = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const s = i / segments;
    streamCurve.getPointAt(s, point);
    streamCurve.getTangentAt(s, tangent);
    side.set(-tangent.z, 0, tangent.x).normalize();
    const w = 2 * streamHalfWidth(width, s);
    for (const k of [-0.5, 0.5]) {
      positions.push(point.x + side.x * w * k, y, point.z + side.z * w * k);
      uvs.push(k + 0.5, s * length);
    }
    // Counter-clockwise seen from above, so the face (and its normal) points up.
    if (i < segments) { const a = i * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Stream water: same palette and Fresnel tint as the pond (gfx/water.js), but the highlight bands and ripples
// travel along the stream (v = metres along the curve) and only where the restoration mask is 1.
function makeStreamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...gardenUniforms },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      ${gardenDeclarations}
      ${noiseGLSL}
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        float alive = gardenMaskAt(vWorld.xz);
        float rim = 0.0;
        for (int i = 0; i < 4; i++) rim = max(rim, uWaveGlow[i] * (1.0 - smoothstep(0.0, 0.55, abs(distance(vWorld.xz, uWaveCenter[i].xz) - uWaveRadius[i]))));
        // Flow: 1.1 m/s along the curve. Frozen fragments use time 0, so the ice pattern is still.
        float t = uTime * alive;
        float along = vUv.y - t * 1.1;
        float ripple = sin(along * 3.1) * cos(vUv.x * 6.0 + t * 0.7);
        float highlight = pow(max(0.0, sin(vUv.x * 4.0 + along * 7.0 + ripple * 1.5)), 10.0) * alive;
        float edge = min(vUv.x, 1.0 - vUv.x);
        float foam = (1.0 - smoothstep(0.0, 0.16, edge)) * (0.5 + 0.5 * wfNoise(vec2(vUv.x * 9.0, along * 5.0))) * alive;
        float fresnel = 1.0 - abs(normalize(cameraPosition - vWorld).y);
        vec3 ice = vec3(0.61, 0.68, 0.70) + 0.03 * wfNoise(vUv * vec2(6.0, 3.0));
        vec3 water = vec3(0.19, 0.48, 0.58) + ripple * 0.05;
        vec3 color = mix(ice, water, alive) + highlight * vec3(0.42, 0.7, 0.74) + foam * vec3(0.3, 0.36, 0.36)
          + fresnel * alive * vec3(0.08, 0.16, 0.18) + uRimColor * rim;
        gl_FragColor = vec4(color, mix(0.8, 0.88, alive) * smoothstep(0.0, 0.06, edge));
        #include <colorspace_fragment>
      }`,
  });
}

// Fall geometry: rows at equal steps of flight time; two sheets. Attributes: uv = (across 0..1, fraction of the
// drop fallen 0..1), aTau = time of flight (s), aLayer = 0 front / 1 back.
function fallRibbon(rows = 56) {
  const positions = [], uvs = [], taus = [], layers = [], indices = [];
  const point = new THREE.Vector3(), normal = new THREE.Vector3();
  const depth = 0.5 * GRAVITY * FALL_TIME * FALL_TIME;
  for (const layer of [0, 1]) {
    const base = positions.length / 3;
    for (let i = 0; i <= rows; i++) {
      const tau = (i / rows) * FALL_TIME;
      const fallen = (0.5 * GRAVITY * tau * tau) / depth;
      fallPoint(tau, point);
      // Normal of the arc in the vertical plane (perpendicular to the velocity, pointing out and up).
      normal.copy(OUT).multiplyScalar(GRAVITY * tau).addScaledVector(UP, LIP_SPEED).normalize();
      // Back sheet: 0.16 m behind the front one (less lower down), and a little narrower.
      if (layer === 1) point.addScaledVector(normal, -0.16 * (1 - 0.5 * fallen));
      const width = (WIDTH_TOP + (WIDTH_BOTTOM - WIDTH_TOP) * fallen) * (layer ? 0.86 : 1);
      for (const k of [-0.5, 0.5]) {
        positions.push(point.x + ACROSS.x * width * k, point.y, point.z + ACROSS.z * width * k);
        uvs.push(k + 0.5, fallen);
        taus.push(tau);
        layers.push(layer);
      }
      if (i < rows) { const a = base + i * 2; indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aTau', new THREE.Float32BufferAttribute(taus, 1));
  geometry.setAttribute('aLayer', new THREE.Float32BufferAttribute(layers, 1));
  geometry.setIndex(indices);
  return geometry;
}

function makeFallMaterial(sunDir) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uFlow: { value: 0 }, uThaw: { value: 0 }, uSunDir: sunDir },
    vertexShader: `
      attribute float aTau;
      attribute float aLayer;
      varying vec2 vUv;
      varying float vTau;
      varying float vLayer;
      void main() {
        vUv = uv;
        vTau = aTau;
        vLayer = aLayer;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    // Streaks: noise at (across, (time of flight - flow clock) x 7 and x 16). Edges: a noise-jittered smoothstep.
    // Fade: from 30 % of the drop, offset by noise so the sheet breaks into strands; zero by the bottom.
    fragmentShader: `
      uniform float uFlow;
      uniform float uThaw;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying float vTau;
      varying float vLayer;
      ${noiseGLSL}
      void main() {
        float tauS = vTau - uFlow;
        float s1 = wfNoise(vec2(vUv.x * 9.0 + vLayer * 13.1, tauS * 7.0));
        float s2 = wfNoise(vec2(vUv.x * 27.0 + 5.3 + vLayer * 7.7, tauS * 16.0));
        float streak = s1 * 0.6 + s2 * 0.4;
        float ragged = wfNoise(vec2(vUv.x * 11.0 + 2.0 + vLayer * 3.0, tauS * 5.0));
        float edge = smoothstep(0.02, 0.2, min(vUv.x, 1.0 - vUv.x) + (ragged - 0.5) * 0.16 * (0.4 + vUv.y));
        float fade = (1.0 - smoothstep(0.3, 0.95, vUv.y + (s1 - 0.5) * 0.35)) * (1.0 - smoothstep(0.88, 1.0, vUv.y));
        float foam = (1.0 - smoothstep(0.0, 0.16, vTau)) * (0.6 + 0.4 * s2);
        vec3 water = mix(vec3(0.05, 0.30, 0.50), vec3(0.36, 0.74, 0.92), smoothstep(0.3, 0.8, streak));
        water = mix(water, vec3(0.94, 0.99, 1.0), clamp(smoothstep(0.72, 0.92, streak) * 0.65 + foam + vUv.y * 0.35, 0.0, 1.0));
        water *= mix(1.0, 0.72, vLayer);
        float alphaWater = edge * fade * (0.5 + 0.38 * streak + 0.3 * foam) * mix(1.0, 0.55, vLayer);
        vec3 ice = mix(vec3(0.62, 0.72, 0.78), vec3(0.84, 0.91, 0.95), streak) * mix(1.0, 0.85, vLayer);
        float alphaIce = edge * fade * mix(0.82, 0.5, vLayer);
        // Sunlit sheets read a little brighter (the arc faces the sun from this side of the island).
        vec3 color = mix(ice, water, uThaw) * (0.9 + 0.15 * max(uSunDir.y, 0.0));
        float alpha = mix(alphaIce, alphaWater, uThaw);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }`,
  });
}

// Spray + mist + rainbow. Per point: aSeed (age offset), aRand (3 randoms), aKind (0 spray, 1 mist).
function makeParticleMaterial(sunDir) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: gardenUniforms.uTime,
      uThaw: { value: 0 },
      uWind: { value: new THREE.Vector3() },
      uViewHeight: { value: 768 },
      uSunDir: sunDir,
      uLip: { value: LIP.clone() },
      uOut: { value: OUT.clone() },
      uAcross: { value: ACROSS.clone() },
    },
    // Spray (life 0.9-1.6 s): starts on the fall (mostly near the lip), keeps 45 % of the water's velocity, is
    // thrown out and sideways, drifts with the wind (x0.8), light gravity 3.6 (air drag). 7-15 cm, growing.
    // Mist (life 6-9 s): starts in the lower quarter of the drop, drifts with the wind (x0.45) and outward and
    // sinks 0.35 m/s into the cloud sea; 2 -> 5 m; fades out below y -12.5.
    vertexShader: `
      attribute float aSeed;
      attribute vec3 aRand;
      attribute float aKind;
      uniform float uTime;
      uniform float uThaw;
      uniform vec3 uWind;
      uniform float uViewHeight;
      uniform vec3 uLip;
      uniform vec3 uOut;
      uniform vec3 uAcross;
      varying float vAlpha;
      varying float vKind;
      varying vec3 vCenter;
      varying float vSize;
      vec3 fallPoint(float tau) { return uLip + uOut * (${LIP_SPEED.toFixed(2)} * tau) - vec3(0.0, ${(0.5 * GRAVITY).toFixed(2)} * tau * tau, 0.0); }
      void main() {
        vec3 p;
        float size;
        float alpha;
        if (aKind < 0.5) {
          float life = 0.9 + aRand.x * 0.7;
          float age = fract(uTime / life + aSeed) * life;
          float tau0 = ${FALL_TIME.toFixed(2)} * pow(aRand.y, 1.7);
          float width = mix(${WIDTH_TOP.toFixed(2)}, ${WIDTH_BOTTOM.toFixed(2)}, tau0 / ${FALL_TIME.toFixed(2)});
          vec3 origin = fallPoint(tau0) + uAcross * (aRand.z - 0.5) * width;
          vec3 velocity = (uOut * ${LIP_SPEED.toFixed(2)} - vec3(0.0, ${GRAVITY.toFixed(2)} * tau0, 0.0)) * 0.45
            + uOut * (0.3 + aRand.x * 0.9) + uAcross * (aRand.z - 0.5) * 1.4 + vec3(0.0, 0.4 + aRand.y * 0.8, 0.0) + uWind * 0.8;
          p = origin + velocity * age - vec3(0.0, 1.8 * age * age, 0.0);
          size = (0.07 + 0.08 * aRand.x) * (1.0 + age);
          alpha = sin(3.14159 * age / life) * 0.7;
        } else {
          float life = 6.0 + aRand.x * 3.0;
          float age = fract(uTime / life + aSeed) * life;
          vec3 origin = fallPoint(${FALL_TIME.toFixed(2)} * (0.75 + 0.25 * aRand.y)) + uAcross * (aRand.z - 0.5) * 2.5 + uOut * aRand.x * 1.2;
          p = origin + (uWind * 0.45 + uOut * 0.35 - vec3(0.0, 0.35, 0.0)) * age;
          size = 2.0 + 3.0 * age / life;
          alpha = pow(sin(3.14159 * age / life), 1.5) * 0.2 * smoothstep(-16.0, -12.5, p.y);
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vAlpha = alpha * uThaw;
        vKind = aKind;
        vCenter = p;
        vSize = size;
        float pixels = size * projectionMatrix[1][1] * uViewHeight * 0.5 / max(0.1, -mv.z);
        gl_PointSize = vAlpha > 0.003 ? clamp(pixels, 1.5, 256.0) : 0.0;
      }`,
    // Rainbow: rebuild the world point under this pixel from the sprite centre and the camera's right/up axes,
    // take its view ray, and measure the angle to the anti-solar direction (-sun). Band: RAINBOW_INNER_DEG
    // (violet) to + RAINBOW_WIDTH_DEG (red); physically 40-42 deg, offset for visibility (see the constants).
    // Hue from that angle, low saturation, mixed in at most 50 % = faint, never neon.
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform float uThaw;
      varying float vAlpha;
      varying float vKind;
      varying vec3 vCenter;
      varying float vSize;
      vec3 hsv(float h, float s, float v) {
        vec3 k = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
        return v * mix(vec3(1.0), k, s);
      }
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float r = length(q) * 2.0;
        float shape = vKind < 0.5 ? pow(max(0.0, 1.0 - r), 2.0) : exp(-r * r * 3.5) * (1.0 - smoothstep(0.8, 1.0, r));
        float alpha = shape * vAlpha;
        if (alpha < 0.003) discard;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 world = vCenter + (right * q.x - up * q.y) * vSize;
        float angle = degrees(acos(clamp(dot(normalize(world - cameraPosition), -uSunDir), -1.0, 1.0)));
        float k = (angle - ${RAINBOW_INNER_DEG.toFixed(1)}) / ${RAINBOW_WIDTH_DEG.toFixed(1)};
        float band = smoothstep(-0.4, 0.1, k) * (1.0 - smoothstep(0.9, 1.4, k));
        vec3 spectrum = hsv(mix(0.76, 0.0, clamp(k, 0.0, 1.0)), 0.6, 1.0);
        vec3 color = vKind < 0.5 ? vec3(0.9, 0.96, 1.0) : vec3(0.93, 0.95, 0.98);
        color = mix(color, spectrum, band * 0.5 * uThaw);
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }`,
  });
}

// Restoration mask at a ground point, in JavaScript: the same formula as gardenMaskAt() in the shaders, read
// from the shared uniforms (so the start-screen preview wave thaws the waterfall too).
function maskAt(x, z) {
  let mask = 0;
  const centers = gardenUniforms.uWaveCenter.value, radii = gardenUniforms.uWaveRadius.value;
  for (let i = 0; i < 4; i++) mask = Math.max(mask, 1 - smoothstep(radii[i] - 1.5, radii[i], Math.hypot(x - centers[i].x, z - centers[i].z)));
  return mask;
}

export function createWaterfall(scene, { sunDir = { value: new THREE.Vector3(0, 1, 0) }, wind = null } = {}) {
  const group = new THREE.Group();
  group.name = 'Waterfall';
  scene.add(group);

  // 1. Stream: bed (wet earth, garden material so it greys when frozen), water, bank rocks.
  // No polygon offset: 12 mm above the ground is enough depth precision here, and an offset pulled the bed in
  // front of the water (18 mm higher) at grazing angles from far away.
  const bedMaterial = makeGardenMaterial(0x5f5242);
  const bed = new THREE.Mesh(streamRibbon(STREAM_WIDTH + 0.4, 0.012), bedMaterial);
  bed.receiveShadow = true;
  bed.name = 'streamBed';
  const stream = new THREE.Mesh(streamRibbon(STREAM_WIDTH, 0.03), makeStreamMaterial());
  stream.name = 'stream';
  stream.renderOrder = 1;
  const random = seeded(808);
  const rockMatrices = [];
  const dummy = new THREE.Object3D();
  const point = new THREE.Vector3(), tangent = new THREE.Vector3();
  // Bank rocks: about every 0.4 m on each bank, 8-17 cm, half sunk, random turn.
  const length = streamCurve.getLength();
  for (let d = 0.2; d < length - 0.3; d += 0.4) {
    for (const side of [-1, 1]) {
      if (random() < 0.15) continue;
      const s = Math.min(1, (d + random() * 0.2) / length);
      streamCurve.getPointAt(s, point);
      streamCurve.getTangentAt(s, tangent);
      const offset = streamHalfWidth(STREAM_WIDTH, s) + 0.08 + random() * 0.14;
      dummy.position.set(point.x - tangent.z * offset * side, 0.01, point.z + tangent.x * offset * side);
      dummy.rotation.set(random() * 3, random() * 3, random() * 3);
      const size = 0.08 + random() * 0.09;
      dummy.scale.set(size * 1.3, size * 0.8, size);
      dummy.updateMatrix();
      rockMatrices.push(dummy.matrix.clone());
    }
  }
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), makeGardenMaterial(0x8e867b), rockMatrices.length);
  rockMatrices.forEach((matrix, index) => rocks.setMatrixAt(index, matrix));
  rocks.instanceMatrix.needsUpdate = true;
  rocks.receiveShadow = true;
  rocks.name = 'streamRocks';
  group.add(bed, stream, rocks);

  // 2. Fall.
  const fallMaterial = makeFallMaterial(sunDir);
  const fall = new THREE.Mesh(fallRibbon(), fallMaterial);
  fall.name = 'fall';
  fall.frustumCulled = false;
  fall.renderOrder = 1;
  group.add(fall);

  // Icicles (frozen only): 7 cones, 0.35-0.95 m, hanging just in front of the frozen sheet and drawn after it so
  // they read against it; they shrink up into the lip as it thaws.
  const icicleGeometry = new THREE.ConeGeometry(0.07, 1, 6);
  icicleGeometry.rotateX(Math.PI);
  icicleGeometry.translate(0, -0.5, 0);
  const icicleMaterial = new THREE.MeshToonMaterial({ color: 0xbcdcec, transparent: true, opacity: 0.95 });
  const icicles = new THREE.InstancedMesh(icicleGeometry, icicleMaterial, 7);
  for (let i = 0; i < 7; i++) {
    dummy.position.copy(ACROSS).multiplyScalar((i / 6 - 0.5) * WIDTH_TOP * 0.95).addScaledVector(OUT, 0.16 + random() * 0.08);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 0.35 + random() * 0.6, 1);
    dummy.updateMatrix();
    icicles.setMatrixAt(i, dummy.matrix);
  }
  icicles.instanceMatrix.needsUpdate = true;
  icicles.renderOrder = 2;
  icicles.frustumCulled = false;
  const icicleGroup = new THREE.Group();
  icicleGroup.position.copy(LIP);
  icicleGroup.add(icicles);
  group.add(icicleGroup);

  // 3. Spray + mist (+ rainbow).
  const seeds = new Float32Array(PARTICLES), rands = new Float32Array(PARTICLES * 3), kinds = new Float32Array(PARTICLES);
  for (let i = 0; i < PARTICLES; i++) {
    seeds[i] = random();
    rands.set([random(), random(), random()], i * 3);
    kinds[i] = i % 7 === 0 ? 1 : 0;
  }
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PARTICLES * 3), 3));
  particleGeometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  particleGeometry.setAttribute('aRand', new THREE.BufferAttribute(rands, 3));
  particleGeometry.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
  const particleMaterial = makeParticleMaterial(sunDir);
  const particles = new THREE.Points(particleGeometry, particleMaterial);
  particles.name = 'spray';
  particles.frustumCulled = false;
  particles.renderOrder = 2;
  group.add(particles);

  // Anchor for the positional waterfall sound: a third of the way down the arc.
  const soundAnchor = new THREE.Object3D();
  soundAnchor.name = 'waterfallSound';
  fallPoint(FALL_TIME * 0.45, soundAnchor.position);
  group.add(soundAnchor);

  let flow = 0;
  let thaw = 0;
  const windSample = { x: 0, z: 0, turbulence: 0, shelter: 0 };
  return {
    group,
    mesh: fall,
    material: fallMaterial,
    stream,
    particles,
    icicles: icicleGroup,
    soundAnchor,
    get thaw() { return thaw; },
    get flow() { return flow; },
    // dt and time are the scene clock (0 / frozen while Story is paused). viewHeight = canvas height in pixels.
    update(dt, time, viewHeight) {
      thaw = maskAt(LIP.x, LIP.z);
      // The flow clock advances only as fast as the lip has thawed: ice stands still.
      flow += dt * thaw;
      fallMaterial.uniforms.uFlow.value = flow;
      fallMaterial.uniforms.uThaw.value = thaw;
      particleMaterial.uniforms.uThaw.value = thaw;
      if (viewHeight) particleMaterial.uniforms.uViewHeight.value = viewHeight;
      particles.visible = thaw > 0.01;
      icicleGroup.scale.y = Math.max(0.001, 1 - thaw);
      icicleGroup.visible = thaw < 0.98;
      // Spray drifts with the wind field at the lip, scaled by the same gust the grass uses.
      if (wind) {
        wind.sample(LIP.x, LIP.z, windSample);
        const gust = windGust(LIP.x, LIP.z, time) * windUniforms.uWindStrength.value;
        particleMaterial.uniforms.uWind.value.set(windSample.x * gust, 0, windSample.z * gust);
      }
    },
    setLowQuality(low) { particleGeometry.setDrawRange(0, low ? PARTICLES / 2 : PARTICLES); },
  };
}
