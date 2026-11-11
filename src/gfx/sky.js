// Sky: (1) a large inverted sphere (BackSide) with a vertical gradient that blends from cold grey to warm blue as
// the garden is restored, with the sun disc and glow drawn in the same shader; (2) soft procedural clouds: instanced
// quads with an fbm fragment shader in three layers (cloud sea below the island, clouds passing at island height,
// high distant clouds), one draw call per layer; (3) three distant floating mini-islands (one draw call);
// (4) a flock of instanced birds on a spline loop that fades in after the finale (one draw call).
// Everything drifts along the wind direction and runs on the scene clock (stops while Story is paused).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tween } from '../core/tween.js';
import { WIND_DIR } from './windField.js';

// Deterministic random (LCG) so the sky is the same on every load.
function seeded(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Sky gradient shared by the dome, the cloud haze and the mini-island haze, so distant things fade into exactly
// the colour of the sky behind them. Bottom -> top by view height (smoothstep -0.30..0.38), frozen -> warm by uRestore.
const skyGLSL = `
uniform vec3 uTopFrozen;
uniform vec3 uBottomFrozen;
uniform vec3 uTopWarm;
uniform vec3 uBottomWarm;
uniform float uRestore;
vec3 skyGradient(vec3 dir) {
  float h = smoothstep(-0.30, 0.38, dir.y);
  return mix(mix(uBottomFrozen, uTopFrozen, h), mix(uBottomWarm, uTopWarm, h), uRestore);
}
`;

// Tileable value-noise texture (128 x 128, one channel), made once on the CPU: a random 8 x 8 lattice smoothly
// interpolated, plus a 16 x 16 lattice at 35 %. The cloud shader sums three scaled lookups of it (fbm), which
// is much cheaper on an integrated GPU than hashing noise per pixel.
function makeNoiseTexture() {
  const size = 128;
  const random = seeded(2024);
  const lattice = (cells) => Array.from({ length: cells * cells }, () => random());
  const layers = [[8, lattice(8), 1], [16, lattice(16), 0.35]];
  const data = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let value = 0;
      for (const [cells, values, weight] of layers) {
        const fx = x / size * cells, fy = y / size * cells;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = fx - x0, ty = fy - y0;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const at = (i, j) => values[(j % cells) * cells + (i % cells)];
        const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
        const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
        value += (top + (bottom - top) * sy) * weight;
      }
      data[y * size + x] = Math.round(value / 1.35 * 255);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.UnsignedByteType);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  // One bilinear lookup from the nearest mip level (cheaper than trilinear, still no shimmer far away).
  texture.minFilter = THREE.LinearMipmapNearestFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export function createSky(scene) {
  // Uniform objects shared by every sky shader (one update per frame drives them all).
  const shared = {
    // Sky colours: frozen top/bottom and restored (warm) top/bottom. Hex RGB, any values.
    uTopFrozen: { value: new THREE.Color(0xa9bac0) },
    uBottomFrozen: { value: new THREE.Color(0xd1c9b8) },
    uTopWarm: { value: new THREE.Color(0x2f86d6) },
    uBottomWarm: { value: new THREE.Color(0xffd9a8) },
    uRestore: { value: 0 },
    uTime: { value: 0 },
    // Direction towards the sun; main.js sets it from the DirectionalLight (setSunDirection).
    uSunDir: { value: new THREE.Vector3(-9, 19, 11).normalize() },
  };

  // --- Dome -------------------------------------------------------------------------------------------------
  // Sky dome radius 180 m (must stay inside the camera far plane, 500).
  const domeMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      ...shared,
      // Sun colours: pale behind the frozen overcast, warm when restored.
      uSunFrozen: { value: new THREE.Color(0xe6e9ec) },
      uSunWarm: { value: new THREE.Color(0xfff0c4) },
    },
    // Vertex passes the view direction. Fragment: gradient, then the sun from the angle to uSunDir
    // (d = cos of that angle): a disc about 2 degrees in radius and three glow lobes (tight, medium, wide).
    // Sun strength goes from 0.3 (frozen) to 1 (restored). No extra geometry or draw call.
    vertexShader: `varying vec3 vDirection; void main(){ vDirection=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      ${skyGLSL}
      uniform vec3 uSunDir;
      uniform vec3 uSunFrozen;
      uniform vec3 uSunWarm;
      varying vec3 vDirection;
      void main() {
        vec3 dir = normalize(vDirection);
        vec3 color = skyGradient(dir);
        float d = max(dot(dir, uSunDir), 0.0);
        float strength = mix(0.3, 1.0, uRestore);
        vec3 sunColor = mix(uSunFrozen, uSunWarm, uRestore);
        float glow = pow(d, 220.0) * 0.6 + pow(d, 28.0) * 0.22 + pow(d, 5.0) * 0.09;
        color += sunColor * glow * strength;
        float disc = smoothstep(0.99930, 0.99968, d);
        color = mix(color, sunColor * 1.08, disc * mix(0.55, 1.0, uRestore));
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), domeMaterial);
  dome.name = 'skyDome';
  dome.frustumCulled = false;
  scene.add(dome);

  // --- Clouds -----------------------------------------------------------------------------------------------
  // One material for all three layers. Each instance is a quad: camera-facing (a billboard built from the
  // camera's right/up axes) or, for the sheets of the cloud sea, lying flat in the XZ plane.
  // Per instance: aCenter (world), aSize (width, height in metres), aMisc = (seed, flat 0/1, fade, flat rotation).
  const cloudMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      ...shared,
      uNoise: { value: makeNoiseTexture() },
      // Lit top and shaded underside, frozen (grey) and restored (white / grey-blue). Hex RGB.
      uLitFrozen: { value: new THREE.Color(0xc4c8cb) },
      uLitWarm: { value: new THREE.Color(0xfffaf1) },
      uShadeFrozen: { value: new THREE.Color(0x8b939b) },
      uShadeWarm: { value: new THREE.Color(0x93abd0) },
      // Warm rim on the edge that faces the sun.
      uRimColor: { value: new THREE.Color(0xffc98a) },
    },
    vertexShader: `
      attribute vec3 aCenter;
      attribute vec2 aSize;
      attribute vec4 aMisc;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec4 vMisc;
      varying vec2 vSun2d;
      varying float vSunFacing;
      varying float vAspect;
      varying vec3 vWorld;
      void main() {
        vUv = position.xy * 2.0;
        vMisc = aMisc;
        vec3 right;
        vec3 up;
        if (aMisc.y > 0.5) {
          right = vec3(cos(aMisc.w), 0.0, sin(aMisc.w));
          up = vec3(-sin(aMisc.w), 0.0, cos(aMisc.w));
        } else {
          right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        }
        vec3 world = aCenter + right * position.x * aSize.x + up * position.y * aSize.y;
        // Sun direction in the quad's own 2D frame (for the lit side), and how much we look towards the sun.
        vSun2d = vec2(dot(uSunDir, right), dot(uSunDir, up));
        vSunFacing = max(dot(normalize(aCenter - cameraPosition), uSunDir), 0.0);
        vAspect = aSize.x / aSize.y;
        vWorld = world;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,
    // Fragment. fbm = three octaves of the noise texture (weights 0.5, 0.3, 0.2; each octave about twice as fine).
    // density = round falloff of the quad (flatter underside for billboards) x (0.45 + fbm) - 0.3, so the
    // quad's border is always empty and the cloud edge is ragged; alpha = smoothstep(0, 0.25, density) = soft edge.
    // Pixels where the falloff is under 0.2 can never be cloud, so they are discarded before any texture lookup
    // (over half of each quad): this keeps the fill cost low on integrated GPUs.
    // Lighting: top of the quad lit, bottom grey-blue; the coarse density one step towards the sun (one more
    // lookup) is compared with the coarse density here, so the sun side of every billow is brighter. Rim: thin
    // (low-density) edges on the sun side glow warm, more so when the camera looks towards the sun. Far clouds
    // fade into the sky gradient; billboards fade out within 4-14 m of the camera so it can never clip through one.
    fragmentShader: `
      ${skyGLSL}
      uniform sampler2D uNoise;
      uniform float uTime;
      uniform vec3 uLitFrozen;
      uniform vec3 uLitWarm;
      uniform vec3 uShadeFrozen;
      uniform vec3 uShadeWarm;
      uniform vec3 uRimColor;
      varying vec2 vUv;
      varying vec4 vMisc;
      varying vec2 vSun2d;
      varying float vSunFacing;
      varying float vAspect;
      varying vec3 vWorld;
      float cloudShape(vec2 uv) {
        vec2 q = vec2(uv.x, uv.y < 0.0 ? uv.y * mix(1.4, 1.0, vMisc.y) : uv.y);
        return 1.0 - smoothstep(0.2, 1.0, length(q));
      }
      vec2 noiseCoord(vec2 uv) {
        float stretch = sqrt(vAspect);
        vec2 p = vec2(uv.x * stretch, uv.y / stretch * mix(1.35, 1.0, vMisc.y)) * mix(0.25, 0.5, vMisc.y);
        return p + vec2(vMisc.x * 7.31, vMisc.x * 3.17) + vec2(uTime * 0.004, uTime * 0.0015);
      }
      void main() {
        float flatness = vMisc.y;
        float shape = cloudShape(vUv);
        if (shape < 0.2 || vMisc.z < 0.004) discard;
        vec2 p = noiseCoord(vUv);
        float coarse = texture2D(uNoise, p).r;
        float fbm = coarse * 0.5 + texture2D(uNoise, p * 2.03 + 0.37).r * 0.3 + texture2D(uNoise, p * 4.1 + 0.71).r * 0.2;
        float density = shape * (0.45 + fbm) - 0.3;
        float alpha = smoothstep(0.0, 0.25, density) * vMisc.z;
        float distanceToCamera = distance(vWorld, cameraPosition);
        alpha *= mix(smoothstep(4.0, 14.0, distanceToCamera), 1.0, flatness);
        if (alpha < 0.004) discard;
        vec2 sunStep = vSun2d * 0.22;
        float towardSun = cloudShape(vUv + sunStep) * (0.45 + texture2D(uNoise, noiseCoord(vUv + sunStep)).r);
        float sunSide = clamp(0.5 + (shape * (0.45 + coarse) - towardSun) * 1.9, 0.0, 1.0);
        float top = mix(smoothstep(-0.6, 0.45, vUv.y + (density - 0.3) * 0.4), 0.55 + 0.6 * density, flatness);
        float light = clamp(0.12 + 0.55 * top + 0.45 * sunSide, 0.0, 1.0);
        vec3 color = mix(mix(uShadeFrozen, uShadeWarm, uRestore), mix(uLitFrozen, uLitWarm, uRestore), light);
        float edge = 1.0 - smoothstep(0.0, 0.42, density);
        float sunward = clamp(dot(normalize(vUv + 1e-4), normalize(vSun2d + 1e-4)) * 0.5 + 0.5, 0.0, 1.0) * min(1.0, length(vSun2d) * 1.6);
        float rim = edge * mix(sunward, 1.0, vSunFacing * vSunFacing) * (0.25 + 0.75 * vSunFacing);
        color += uRimColor * rim * (0.2 + 0.8 * uRestore) * 0.55;
        vec3 haze = skyGradient(normalize(vWorld - cameraPosition));
        color = mix(color, haze, smoothstep(60.0, 210.0, distanceToCamera) * 0.6);
        gl_FragColor = vec4(color, alpha * mix(0.9, 0.96, uRestore));
        #include <colorspace_fragment>
      }`,
  });

  const random = seeded(77);
  const range = (min, max) => min + random() * (max - min);
  // A cloud drifts down-wind along its own lane: lane = sideways offset from the island centre (metres across
  // the wind), along = start position along the wind, span = half the travel before it wraps round; it fades
  // out over the last fadeEdge metres so wrapping never pops.
  const cloud = (options) => ({ seed: random(), flat: 0, rotation: 0, fadeEdge: 20, ...options });
  // (a) Cloud sea, far below the island (the underside ends at y -8.1): 12 wide flat sheets at y -18..-13.5 and
  // 8 low, wide billboards at y -16..-14.5 whose tops stay below y -8.5, so nothing can touch the island.
  const sea = [];
  for (let i = 0; i < 12; i++) {
    const width = range(85, 120);
    sea.push(cloud({ lane: (i % 3 - 1) * 62 + range(-28, 28), along: -110 + (i + random() * 0.8) * (220 / 12), y: range(-18, -13.5), width, height: width * range(0.75, 1), flat: 1, rotation: random() * Math.PI, speed: range(0.5, 0.7), span: 110 }));
  }
  for (let i = 0; i < 8; i++) {
    sea.push(cloud({ lane: (i % 2 ? -1 : 1) * range(18, 80), along: -95 + (i + random() * 0.8) * (190 / 8), y: range(-16, -14.5), width: range(30, 46), height: range(9, 12), speed: range(0.6, 0.85), span: 95 }));
  }
  // (b) 7 clouds passing at island height: lanes 26-36 m to either side of the island and at most 32 m up- or
  // down-wind, so they stay about 26-48 m from the centre. Widest half-width 9.5 m, so the closest any quad can
  // get to the centre is 16.5 m: outside the island (radius 14).
  const near = [];
  for (let i = 0; i < 7; i++) {
    near.push(cloud({ lane: (i % 2 ? -1 : 1) * range(26, 36), along: -32 + (i + random() * 0.6) * (64 / 7), y: range(-5, 3), width: range(13, 19), height: range(5.5, 8), speed: range(0.8, 1.15), span: 32, fadeEdge: 8 }));
  }
  // (c) 5 high, distant clouds.
  const high = [];
  for (let i = 0; i < 5; i++) {
    high.push(cloud({ lane: (i % 2 ? -1 : 1) * range(45, 100), along: -130 + (i + random() * 0.7) * (260 / 5), y: range(48, 75), width: range(45, 70), height: range(16, 24), speed: range(1.2, 1.8), span: 130, fadeEdge: 25 }));
  }

  const quad = new THREE.PlaneGeometry(1, 1);
  function makeLayer(name, clouds, renderOrder) {
    const count = clouds.length;
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(quad.index);
    geometry.setAttribute('position', quad.getAttribute('position'));
    const centers = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const sizes = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage);
    const misc = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aCenter', centers);
    geometry.setAttribute('aSize', sizes);
    geometry.setAttribute('aMisc', misc);
    geometry.instanceCount = count;
    const mesh = new THREE.Mesh(geometry, cloudMaterial);
    mesh.name = `clouds-${name}`;
    mesh.frustumCulled = false;
    // Negative render order: clouds are drawn before the other transparent objects (water, glass, particles).
    mesh.renderOrder = renderOrder;
    scene.add(mesh);
    const items = clouds.map((item) => ({ item, x: 0, y: item.y, z: 0, fade: 1, distance: 0 }));
    return { name, mesh, geometry, centers, sizes, misc, items, active: [...items] };
  }
  const layers = [makeLayer('sea', sea, -12), makeLayer('high', high, -11), makeLayer('near', near, -10)];

  // Moves every cloud along the wind, then sorts each layer far-to-near from the camera and rewrites the
  // instance buffers in that order (transparent quads must be painted back to front).
  function updateClouds(time, camera) {
    for (const layer of layers) {
      for (const entry of layer.active) {
        const { item } = entry;
        const length = item.span * 2;
        const along = ((((item.along + item.speed * time + item.span) % length) + length) % length) - item.span;
        entry.x = WIND_DIR[0] * along - WIND_DIR[1] * item.lane;
        entry.z = WIND_DIR[1] * along + WIND_DIR[0] * item.lane;
        entry.fade = 1 - smoothstep(item.span - item.fadeEdge, item.span, Math.abs(along));
        entry.distance = camera ? (entry.x - camera.position.x) ** 2 + (entry.y - camera.position.y) ** 2 + (entry.z - camera.position.z) ** 2 : 0;
      }
      layer.active.sort((a, b) => b.distance - a.distance);
      layer.active.forEach((entry, index) => {
        const { item } = entry;
        layer.centers.setXYZ(index, entry.x, entry.y, entry.z);
        layer.sizes.setXY(index, item.width, item.height);
        layer.misc.setXYZW(index, item.seed, item.flat, entry.fade, item.rotation);
      });
      layer.geometry.instanceCount = layer.active.length;
      layer.centers.needsUpdate = true;
      layer.sizes.needsUpdate = true;
      layer.misc.needsUpdate = true;
    }
  }

  // --- Distant mini-islands -----------------------------------------------------------------------------------
  // One merged low-poly model (rock = upside-down cone, grass cap, two tiny trees) with a colour per vertex,
  // drawn 3 times by an InstancedMesh. Flat shading comes from the un-indexed geometry (one normal per face).
  function colored(geometry, hex, matrix) {
    const result = geometry.index ? geometry.toNonIndexed() : geometry;
    if (matrix) result.applyMatrix4(matrix);
    result.computeVertexNormals();
    result.deleteAttribute('uv');
    const color = new THREE.Color(hex);
    const colors = new Float32Array(result.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) { colors[i] = color.r; colors[i + 1] = color.g; colors[i + 2] = color.b; }
    result.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    return result;
  }
  const place = (x, y, z, scale = 1, rotX = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, 0, 0)), new THREE.Vector3(scale, scale, scale));
  const islandParts = [
    colored(new THREE.ConeGeometry(1, 1.7, 7, 1), 0x8d7b69, place(0, -0.85, 0, 1, Math.PI)),
    colored(new THREE.ConeGeometry(0.45, 0.9, 5, 1), 0x7a6a5b, place(0.5, -0.75, 0.3, 1, Math.PI)),
    colored(new THREE.CylinderGeometry(1.03, 0.97, 0.14, 7), 0x86c45e, place(0, 0.05, 0)),
    colored(new THREE.CylinderGeometry(0.035, 0.05, 0.36, 5), 0x8a5b3a, place(0.25, 0.3, -0.1)),
    colored(new THREE.IcosahedronGeometry(0.22, 0), 0x4fae52, place(0.25, 0.62, -0.1)),
    colored(new THREE.CylinderGeometry(0.028, 0.04, 0.26, 5), 0x8a5b3a, place(-0.4, 0.25, 0.3)),
    colored(new THREE.IcosahedronGeometry(0.16, 0), 0x4fae52, place(-0.4, 0.48, 0.3)),
  ];
  const islandGeometry = mergeGeometries(islandParts);
  islandParts.forEach((part) => part.dispose());
  // Positions (x, y, z), 74-81 m from the centre, behind the garden as seen from the start camera; scale =
  // island radius in metres; phase offsets the bob.
  const islandSpots = [
    { position: [-50, -2, -60], scale: 5, turn: 0.4 },
    { position: [-80, 2, -14], scale: 3.8, turn: 2.1 },
    { position: [-8, -5, -74], scale: 6, turn: 4.0 },
  ];
  islandGeometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(islandSpots.map((_, i) => i * 2.1)), 1));
  const islandMaterial = new THREE.ShaderMaterial({
    uniforms: { ...shared },
    // Vertex: instance transform, then a slow bob (1.1 m, about 28 s period). Fragment: simple diffuse light
    // from the sun, frozen = cool grey (same recipe as the garden), then a strong haze towards the sky colour
    // behind it (30 % + 0.3 % per metre, capped at 62 %) so the islands read as far away.
    vertexShader: `
      attribute vec3 aColor;
      attribute float aPhase;
      uniform float uTime;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        world.y += sin(uTime * 0.22 + aPhase) * 1.1;
        vNormal = normalize(mat3(instanceMatrix) * normal);
        vColor = aColor;
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      ${skyGLSL}
      uniform vec3 uSunDir;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vWorld;
      void main() {
        float light = 0.55 + 0.6 * max(dot(normalize(vNormal), uSunDir), 0.0);
        vec3 color = vColor * light;
        float lum = dot(color, vec3(0.2126, 0.7152, 0.0722));
        color = mix(mix(vec3(lum), lum * vec3(0.78, 0.84, 0.95), 0.6), color, uRestore);
        vec3 toPoint = vWorld - cameraPosition;
        float haze = clamp(0.3 + 0.003 * length(toPoint), 0.0, 0.62);
        gl_FragColor = vec4(mix(color, skyGradient(normalize(toPoint)), haze), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const islands = new THREE.InstancedMesh(islandGeometry, islandMaterial, islandSpots.length);
  islands.name = 'miniIslands';
  islands.frustumCulled = false;
  const dummy = new THREE.Object3D();
  islandSpots.forEach((spot, index) => {
    dummy.position.fromArray(spot.position);
    dummy.rotation.set(0, spot.turn, 0);
    dummy.scale.setScalar(spot.scale);
    dummy.updateMatrix();
    islands.setMatrixAt(index, dummy.matrix);
  });
  islands.instanceMatrix.needsUpdate = true;
  scene.add(islands);

  // --- Birds ------------------------------------------------------------------------------------------------
  // 12 birds in one InstancedMesh. Each bird is 7 triangles: two swept wings (an inner panel and an outer tip
  // each) and a body, forward = +Z, wingspan 1.8 units. aWing = 0 at the body, 0.47 at the wing joint and 1 at
  // the tip; the vertex shader lifts each vertex from aWing and a sine, so the wings flap in a V without any
  // per-frame CPU work. The CPU only places the 12 instances on the flight path.
  const BIRD_COUNT = 12;
  const birdGeometry = new THREE.BufferGeometry();
  const birdPositions = [], birdWing = [];
  for (const side of [1, -1]) {
    // Wing outline (x, z): root front/back, joint front/back, tip.
    const rootFront = [0, 0.11], rootBack = [0, -0.09], jointFront = [0.42 * side, 0.06], jointBack = [0.42 * side, -0.08], tip = [0.9 * side, -0.14];
    for (const [[x, z], wing] of [[rootFront, 0], [rootBack, 0], [jointBack, 0.47], [rootFront, 0], [jointBack, 0.47], [jointFront, 0.47], [jointFront, 0.47], [jointBack, 0.47], [tip, 1]]) {
      birdPositions.push(x, 0, z);
      birdWing.push(wing);
    }
  }
  birdPositions.push(0, 0, 0.3, -0.045, 0, -0.24, 0.045, 0, -0.24);
  birdWing.push(0, 0, 0);
  birdGeometry.setAttribute('position', new THREE.Float32BufferAttribute(birdPositions, 3));
  birdGeometry.setAttribute('aWing', new THREE.Float32BufferAttribute(birdWing, 1));
  const birdPhases = new Float32Array(BIRD_COUNT);
  for (let i = 0; i < BIRD_COUNT; i++) birdPhases[i] = random() * Math.PI * 2;
  birdGeometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(birdPhases, 1));
  const birdMaterial = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: { ...shared, uAlpha: { value: 0 }, uBirdColor: { value: new THREE.Color(0x2f3a46) } },
    // Flap: lift = 0.9 * (aWing * (0.10 + 0.42 * sin(t * 9 + phase)) + aWing^2 * 0.22 * sin(t * 9 + phase - 1)),
    // i.e. wings held in a shallow V and beating about 1.4 times a second (9 rad/s), the tips trailing the
    // inner wing by about a sixth of a beat; each bird has its own phase. Slight haze with distance.
    vertexShader: `
      attribute float aWing;
      attribute float aPhase;
      uniform float uTime;
      varying vec3 vWorld;
      void main() {
        vec3 p = position;
        float beat = uTime * 9.0 + aPhase;
        p.y += 0.9 * (aWing * (0.10 + 0.42 * sin(beat)) + aWing * aWing * 0.22 * sin(beat - 1.0));
        vec4 world = modelMatrix * instanceMatrix * vec4(p, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      ${skyGLSL}
      uniform vec3 uBirdColor;
      uniform float uAlpha;
      varying vec3 vWorld;
      void main() {
        vec3 toPoint = vWorld - cameraPosition;
        float haze = clamp(0.003 * length(toPoint), 0.0, 0.4);
        gl_FragColor = vec4(mix(uBirdColor, skyGradient(normalize(toPoint)), haze), uAlpha);
        #include <colorspace_fragment>
      }`,
  });
  const birds = new THREE.InstancedMesh(birdGeometry, birdMaterial, BIRD_COUNT);
  birds.name = 'birds';
  birds.frustumCulled = false;
  birds.visible = false;
  scene.add(birds);
  // Flight path: a closed Catmull-Rom loop round the island, 20-34 m out and 9.5-16 m up (above the windmill
  // sails and every tree). One point every 45 degrees: [radius, height].
  const loop = [[26, 11], [20, 9.5], [27, 12], [32, 15], [28, 13], [34, 16], [26, 12], [31, 14]];
  const flightCurve = new THREE.CatmullRomCurve3(loop.map(([radius, height], i) => {
    const angle = i / loop.length * Math.PI * 2;
    return new THREE.Vector3(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
  }), true, 'catmullrom', 0.5);
  const flightLength = flightCurve.getLength();
  // Bird speed along the loop, m/s (safe 3-10).
  const BIRD_SPEED = 6;
  // Per-bird offsets: a V formation behind the leader (1.6 m back and 1.3 m out per row) with small random
  // differences in height and size (wingspan about 1.0-1.4 m).
  const flock = Array.from({ length: BIRD_COUNT }, (_, i) => {
    const row = Math.ceil(i / 2);
    return { lag: row * 1.6 + random() * 0.5, side: (i % 2 ? 1 : -1) * row * 1.3, lift: (random() - 0.5) * 0.8, wobble: random() * 6.283, scale: 0.55 + random() * 0.25 };
  });
  const birdPoint = new THREE.Vector3(), birdTangent = new THREE.Vector3(), birdSide = new THREE.Vector3(), birdAhead = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  let birdAlpha = 0;
  function updateBirds(dt, time, finaleDone) {
    // Fade in over 4 s once the finale is done; fade out (and stop drawing) after a reset.
    birdAlpha = Math.min(1, Math.max(0, birdAlpha + (finaleDone ? dt : -dt) / 4));
    birdMaterial.uniforms.uAlpha.value = birdAlpha;
    birds.visible = birdAlpha > 0.001;
    if (!birds.visible) return;
    flock.forEach((bird, index) => {
      const u = ((((time * BIRD_SPEED - bird.lag) / flightLength) % 1) + 1) % 1;
      flightCurve.getPointAt(u, birdPoint);
      flightCurve.getTangentAt(u, birdTangent);
      birdSide.crossVectors(birdTangent, UP).normalize();
      dummy.position.copy(birdPoint).addScaledVector(birdSide, bird.side);
      dummy.position.y += bird.lift + Math.sin(time * 0.7 + bird.wobble) * 0.3;
      dummy.scale.setScalar(bird.scale);
      // Object3D.lookAt points local +Z (the bird's nose) at the target.
      dummy.lookAt(birdAhead.copy(dummy.position).add(birdTangent));
      dummy.updateMatrix();
      birds.setMatrixAt(index, dummy.matrix);
    });
    birds.instanceMatrix.needsUpdate = true;
  }

  const restore = { value: 0 };
  let preview = 0;
  let lowQuality = false;
  updateClouds(0, null);
  return {
    setRestore(value) { restore.value = value; shared.uRestore.value = value; },
    restoreValue() { return restore.value; },
    setPreview(value) { preview = value; }, // start-screen colour-wave backdrop only; never touches story state
    restoreTo(value, seconds) {
      return tween(restore, 'value', value, seconds, 'easeOutCubic').then(() => {
        shared.uRestore.value = restore.value;
      });
    },
    // Aligns the sun disc and the cloud lighting with the DirectionalLight (direction towards the sun).
    setSunDirection(direction) { shared.uSunDir.value.copy(direction).normalize(); },
    // Low-quality mode: every second cloud in each layer is dropped.
    setLowQuality(low) {
      lowQuality = low;
      for (const layer of layers) layer.active = low ? layer.items.filter((_, index) => index % 2 === 0) : [...layer.items];
    },
    // Per frame (scene clock): sky blend, cloud drift + depth sort, bird flight. camera is needed for the sort.
    update(dt, time, camera, finaleDone = false) {
      shared.uRestore.value = Math.max(restore.value, preview);
      shared.uTime.value = time;
      updateClouds(time, camera);
      updateBirds(dt, time, finaleDone);
    },
    // Test hooks.
    uniforms: shared,
    layers,
    islands,
    birds,
    get lowQuality() { return lowQuality; },
    get cloudCount() { return layers.reduce((sum, layer) => sum + layer.active.length, 0); },
    get birdAlpha() { return birdAlpha; },
  };
}
