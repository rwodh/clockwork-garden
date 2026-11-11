// Heart tree at the path crossroads: one procedural, realistic-looking tree.
// Trunk/limbs/twigs = seeded recursive branching, each branch a CatmullRomCurve3 swept as a tapered tube and merged
// into one mesh. Leaves = one InstancedMesh of alpha-tested quads with a canvas leaf-cluster texture, normals bent
// outward from the crown centre so the crown shades as a single volume. Both materials get the garden frozen->colour
// shader (injectGardenShader), so the tree is grey until the restoration wave reaches it.
// Wind: bark and leaves share one GLSL function, heartTreeSway(point), so leaves ride on their branches; each leaf
// adds its own flutter. The same vertex code runs in the shadow pass (customDepthMaterial), so the shadow sways too.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { injectGardenShader, makeGardenDepthMaterial } from '../gfx/gardenMaterial.js';
import { HEART_TREE_POSITION } from '../config.js';

// Tree base position (x, y, z), from config.js (the wind field uses it too).
const TREE_POS = HEART_TREE_POSITION;
// Crown centre in tree-local space; leaf normals point away from it.
const CROWN_CENTRE = new THREE.Vector3(0, 4.0, 0);
// Crown ellipsoid radii (x/z, y): leaves outside it are rejected. Crown spans about y 2.5-5.6.
const CROWN_RADIUS = 2.55;
const CROWN_HALF_HEIGHT = 1.6;
const LEAF_COUNT = 1300;
const LEAF_SIZE = 0.5;
// Sun direction (towards the sun), same as the light in main.js: position (-9, 19, 11).
const SUN_DIR = new THREE.Vector3(-9, 19, 11).normalize();

// Tree height used by the trunk-bend curve ((y - base) / H)^2: the crown top, metres.
const TREE_HEIGHT = 5.6;
const glsl = (n) => n.toFixed(3);

// GLSL added after the garden declarations (needs GARDEN_WIND_CUSTOM for the wind helpers).
// heartTreeSway(p): offset in metres for a point p of the tree (p relative to the tree base). It is zero at
// y = 0 and uses ONE wind sample for the whole tree (1.5 m up-wind of the trunk), so bark and leaves agree.
//   Trunk bend:  dir * 0.04 * (y / H)^2 * gust           -> about 4 cm at the top at wind speed 1.
//   Branch sway: grows with distance from the trunk axis and with height above 2.5 m (zero below 1.8 m);
//                three sines with a phase that varies across the crown, plus a faster jitter from turbulence
//                -> about 12 cm at the crown edge at wind speed 1.
const heartTreePars = `
const vec2 HEART_TREE_BASE = vec2(${glsl(TREE_POS[0])}, ${glsl(TREE_POS[2])});
vec3 heartTreeSway(vec3 p) {
  WindSample wind = sampleWind(HEART_TREE_BASE - WIND_DIR * 1.5);
  float gust = windGust(HEART_TREE_BASE, uTime);
  vec2 side = vec2(-wind.dir.y, wind.dir.x);
  float y = max(p.y, 0.0);
  float trunk = y / ${glsl(TREE_HEIGHT)};
  vec2 xz = wind.dir * (0.04 * trunk * trunk * gust * (0.7 + 0.3 * sin(uTime * 0.9)));
  float radial = clamp(length(p.xz) / ${glsl(CROWN_RADIUS)}, 0.0, 1.0);
  float above = clamp((y - 2.5) / 3.0, 0.0, 1.0);
  float branch = smoothstep(1.8, 3.0, y) * clamp(0.75 * radial + 0.45 * above, 0.0, 1.0);
  float phase = dot(p, vec3(0.5, 0.35, 0.6));
  float a = sin(uTime * 1.6 + phase);
  float b = sin(uTime * 1.25 + phase * 1.3 + 1.7);
  float c = sin(uTime * 1.9 + phase * 0.7 + 0.6);
  float jitter = wind.turbulence * sin(uTime * 4.3 + phase * 2.1);
  xz += (wind.dir * (0.45 * gust + 0.4 * a * (0.6 + 0.4 * gust) + 0.15 * jitter) + side * (0.45 * b)) * (0.105 * branch);
  return vec3(xz.x, 0.3 * c * 0.105 * branch, xz.y) * wind.speed * gardenMaskAt(HEART_TREE_BASE);
}
`;
// Vertex code added after the garden vertex code.
// Bark: every vertex is moved by heartTreeSway(its own position).
// Leaves: the whole card is moved by heartTreeSway(instance origin), so it follows the branch under it. Before
// that the card is turned a little about its own x and y axes (flutter); the flutter angle and frequency rise
// with the wind speed and turbulence sampled at the leaf itself.
const heartTreeMain = `
    #ifdef HEART_TREE_LEAF
    {
      vec3 leafOrigin = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      vec2 leafXZ = leafOrigin.xz + HEART_TREE_BASE;
      WindSample leafWind = sampleWind(leafXZ);
      float leafGust = windGust(leafXZ, uTime);
      float leafSeed = fract(sin(dot(leafOrigin, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      float flutterRate = 2.5 + 3.5 * leafWind.speed + 5.0 * leafWind.turbulence;
      float flutter = (leafWind.speed * (0.06 + 0.15 * leafGust) + 0.22 * leafWind.turbulence * clamp(uWindStrength, 0.0, 1.0)) * gardenMaskAt(HEART_TREE_BASE);
      float angleX = flutter * sin(uTime * flutterRate + leafSeed * 6.2832);
      float angleY = flutter * 0.7 * sin(uTime * flutterRate * 1.31 + leafSeed * 17.0);
      transformed.yz = vec2(cos(angleX) * transformed.y - sin(angleX) * transformed.z, sin(angleX) * transformed.y + cos(angleX) * transformed.z);
      transformed.xz = vec2(cos(angleY) * transformed.x + sin(angleY) * transformed.z, -sin(angleY) * transformed.x + cos(angleY) * transformed.z);
      transformed += gardenToLocal(heartTreeSway(leafOrigin));
    }
    #else
      transformed += heartTreeSway(position);
    #endif
`;
const heartTreeWind = { vertexPars: heartTreePars, vertexMain: heartTreeMain };

function seeded(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

// Sweeps a circle along the curve; radius tapers r0 -> r1 (with optional base flare). Indexed BufferGeometry.
function taperedTube(curve, segments, radial, r0, r1, flare = 0) {
  const frames = curve.computeFrenetFrames(segments, false);
  const length = curve.getLength();
  const vRepeat = Math.max(1, Math.round((2 * Math.PI * r0) / 0.6));
  const positions = [], normals = [], uvs = [], indices = [];
  const point = new THREE.Vector3(), normal = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, point);
    let radius = r0 + (r1 - r0) * Math.pow(t, 0.8);
    if (flare) radius *= 1 + flare * Math.pow(Math.max(0, 1 - t / 0.14), 2);
    const N = frames.normals[i], B = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const angle = (j / radial) * Math.PI * 2;
      const sin = Math.sin(angle), cos = -Math.cos(angle);
      normal.set(cos * N.x + sin * B.x, cos * N.y + sin * B.y, cos * N.z + sin * B.z).normalize();
      positions.push(point.x + radius * normal.x, point.y + radius * normal.y, point.z + radius * normal.z);
      normals.push(normal.x, normal.y, normal.z);
      // u runs along the branch (metres), v around it: bark furrows are drawn along canvas x.
      uvs.push(t * length, (j / radial) * vRepeat);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + radial + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

// Bark: tileable canvas with dark furrows running along the branch (canvas x = branch length).
function makeBarkTexture(random) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  // Integer frequencies keep the pattern tileable in both directions.
  const waves = Array.from({ length: 6 }, (_, k) => ({
    fy: [5, 9, 13, 17, 23, 31][k], amp: [1, 0.7, 0.55, 0.4, 0.3, 0.2][k], phase: random() * 6.283,
    fx: 1 + Math.floor(random() * 3), warp: 0.4 + random() * 0.8, warpPhase: random() * 6.283,
  }));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let f = 0;
      for (const w of waves) {
        f += w.amp * Math.sin((2 * Math.PI * w.fy * y) / size + w.phase + w.warp * Math.sin((2 * Math.PI * w.fx * x) / size + w.warpPhase));
      }
      f /= 3.15;
      const furrow = Math.min(1, Math.max(0, (f + 0.05) / 0.45)); // 0 = deep furrow, 1 = ridge
      const grain = (random() - 0.5) * 18;
      const shade = 0.58 + 0.5 * furrow; // base 0x6b5a4a at ridges, furrows ~45% darker
      const i = (y * size + x) * 4;
      image.data[i] = Math.max(0, Math.min(255, 107 * shade + grain));
      image.data[i + 1] = Math.max(0, Math.min(255, 90 * shade + grain));
      image.data[i + 2] = Math.max(0, Math.min(255, 74 * shade + grain));
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Leaf cluster: 14 small rounded oval leaves (about half the old size) in two rings with small gaps between them,
// on a transparent background, so a card reads as fine foliage. Drawn light; the instance colour tints it.
function makeLeafTexture(random) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  // [leaf count, ring radius (px)]: outer ring of 9 and inner ring of 5 (14 leaves); leaves stay inside the 256 px card.
  const rings = [[9, 78], [5, 38]];
  for (const [count, ring] of rings) {
    const offset = random() * Math.PI * 2;
    for (let k = 0; k < count; k++) {
      const angle = offset + (k / count) * Math.PI * 2 + (random() - 0.5) * 0.35;
      const dist = ring + (random() - 0.5) * 10;
      const rx = 13 + random() * 4; // half width
      const ry = 19 + random() * 4; // half length
      ctx.save();
      ctx.translate(128 + Math.cos(angle) * dist, 128 + Math.sin(angle) * dist);
      ctx.rotate(angle + Math.PI / 2 + (random() - 0.5) * 0.5);
      const light = 215 + Math.floor(random() * 40);
      const gradient = ctx.createLinearGradient(0, -ry, 0, ry);
      gradient.addColorStop(0, `rgb(${light},${light},${light - 15})`);
      gradient.addColorStop(1, `rgb(${light - 45},${light - 40},${light - 60})`);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      // Egg shape: broad round body, blunt tip.
      ctx.moveTo(0, -ry);
      ctx.bezierCurveTo(rx * 1.25, -ry * 0.95, rx * 1.2, ry * 0.55, 0, ry);
      ctx.bezierCurveTo(-rx * 1.2, ry * 0.55, -rx * 1.25, -ry * 0.95, 0, -ry);
      ctx.fill();
      ctx.strokeStyle = 'rgba(80,95,55,0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, -ry * 0.8); ctx.lineTo(0, ry * 1.1); ctx.stroke();
      ctx.restore();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Soft dark ground circle under the crown (fake ambient occlusion).
function makeShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(0,0,0,1)');
  gradient.addColorStop(0.55, 'rgba(0,0,0,0.6)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export function createHeartTree(scene) {
  const random = seeded(1337);
  const jitter = (amount) => (random() * 2 - 1) * amount;
  const group = new THREE.Group();
  group.name = 'heartTree';
  group.position.fromArray(TREE_POS);

  const UP = new THREE.Vector3(0, 1, 0);
  // Curved branch: 4 control points along dir, with sideways wobble and an upward bend toward the tip.
  function branchCurve(start, dir, length, wobble, bendUp) {
    const points = [start.clone()];
    for (let k = 1; k <= 3; k++) {
      const f = k / 3;
      points.push(start.clone()
        .addScaledVector(dir, length * f)
        .add(new THREE.Vector3(jitter(wobble), jitter(wobble) * 0.5, jitter(wobble)).multiplyScalar(length))
        .addScaledVector(UP, bendUp * length * f * f));
    }
    return new THREE.CatmullRomCurve3(points);
  }

  const geometries = [];
  const leafAnchors = []; // { curve, from } leaves cluster on the curve from t=from to 1
  // Level 0: trunk, 3.4 m, radius 0.3 -> 0.12, base flare.
  const trunkR0 = 0.3, trunkR1 = 0.12;
  const trunk = branchCurve(new THREE.Vector3(0, -0.05, 0), new THREE.Vector3(0.05, 1, 0.03).normalize(), 3.4, 0.03, 0);
  geometries.push(taperedTube(trunk, 24, 12, trunkR0, trunkR1, 0.75));

  // Level 1: 6 limbs (the last is the leader continuing up from the trunk top).
  const limbCount = 6;
  const golden = 2.39996;
  const azimuth0 = random() * Math.PI * 2;
  for (let i = 0; i < limbCount; i++) {
    const leader = i === limbCount - 1;
    const t = leader ? 0.98 : 0.6 + (0.34 * i) / (limbCount - 2) + jitter(0.02);
    const start = trunk.getPointAt(Math.min(t, 1));
    const parentR = trunkR0 + (trunkR1 - trunkR0) * Math.pow(t, 0.8);
    const az = azimuth0 + i * golden + jitter(0.25);
    const el = leader ? 1.35 : THREE.MathUtils.degToRad(28 + (i / (limbCount - 2)) * 26 + jitter(5));
    const dir = new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).normalize();
    const length = leader ? 1.5 : 2.35 - (i / (limbCount - 2)) * 0.6 + jitter(0.15);
    const limb = branchCurve(start, dir, length, 0.08, leader ? 0 : 0.18);
    const limbR0 = parentR * 0.72, limbR1 = 0.03;
    geometries.push(taperedTube(limb, 14, 8, limbR0, limbR1));
    leafAnchors.push({ curve: limb, from: 0.75 });

    // Level 2: 3-4 twigs per limb.
    const twigCount = 3 + (random() < 0.5 ? 1 : 0);
    for (let k = 0; k < twigCount; k++) {
      const tt = 0.4 + (0.5 * (k + random() * 0.6)) / twigCount;
      const twigStart = limb.getPointAt(tt);
      const tangent = limb.getTangentAt(tt);
      const side = new THREE.Vector3().crossVectors(tangent, UP);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      side.normalize().applyAxisAngle(tangent, random() * Math.PI * 2);
      const twigDir = tangent.clone().multiplyScalar(0.8).addScaledVector(side, 0.9).addScaledVector(UP, 0.35).normalize();
      const twigLength = 0.7 + random() * 0.4;
      const twig = branchCurve(twigStart, twigDir, twigLength, 0.1, 0.1);
      const twigR0 = Math.max(0.018, (limbR0 + (limbR1 - limbR0) * tt) * 0.6);
      geometries.push(taperedTube(twig, 6, 5, twigR0, 0.008));
      leafAnchors.push({ curve: twig, from: 0.35 });
    }
  }

  // Bark material + merged branch mesh.
  const barkTexture = makeBarkTexture(random);
  barkTexture.repeat.set(1.2, 1);
  const barkMaterial = new THREE.MeshStandardMaterial({ map: barkTexture, roughness: 0.9, metalness: 0,
    // Slight self-light (ambient lift) so the shaded trunk stays grey-brown, not near-black.
    emissive: 0x6b5a4a, emissiveMap: barkTexture, emissiveIntensity: 0.75 });
  barkMaterial.defines.GARDEN_WIND_CUSTOM = 1;
  barkMaterial.onBeforeCompile = (shader) => injectGardenShader(shader, heartTreeWind);
  barkMaterial.customProgramCacheKey = () => 'heartTree:bark';
  const wood = new THREE.Mesh(mergeGeometries(geometries), barkMaterial);
  // Shadow pass: depth material with the same sway, so the trunk and limb shadows move with the wood.
  wood.customDepthMaterial = makeGardenDepthMaterial({}, { ...heartTreeWind, defines: { GARDEN_WIND_CUSTOM: 1 }, key: 'heartTree:bark' });
  wood.castShadow = true;
  wood.receiveShadow = true;
  geometries.forEach((g) => g.dispose());
  group.add(wood);

  // Leaves: alpha-tested quads, per-instance colour, normals bent away from the crown centre in the vertex shader.
  const leafMaterial = new THREE.MeshStandardMaterial({
    map: makeLeafTexture(random), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75, metalness: 0,
  });
  leafMaterial.defines.GARDEN_WIND_CUSTOM = 1;
  leafMaterial.defines.HEART_TREE_LEAF = 1;
  leafMaterial.onBeforeCompile = (shader) => {
    injectGardenShader(shader, heartTreeWind);
    const c = CROWN_CENTRE;
    shader.uniforms.uLeafSunDir = { value: SUN_DIR };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
      varying vec3 vCrownDir;`)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
    #ifdef USE_INSTANCING
      vec3 leafCentre = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      vec3 crownDir = normalize(leafCentre + position * 0.6 - vec3(${c.x.toFixed(3)}, ${c.y.toFixed(3)}, ${c.z.toFixed(3)}));
      vCrownDir = crownDir; // the group is only translated, so object-space == world-space direction
      transformedNormal = normalize(mix(transformedNormal, normalMatrix * crownDir, 0.85));
    #else
      vCrownDir = vec3(0.0, 1.0, 0.0);
    #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
      uniform vec3 uLeafSunDir;
      varying vec3 vCrownDir;`)
      // DoubleSide flips the normal on back faces; undo it so both sides use the crown normal.
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
    #ifdef DOUBLE_SIDED
      normal *= faceDirection;
    #endif`)
      // Crown gradient + fake translucency, applied to the lit colour before the garden frozen mix.
      .replace('#include <opaque_fragment>', `
      {
        // Sunward / upper crown clearly lighter than the underside.
        float sunSide = dot(normalize(vCrownDir), uLeafSunDir);
        float topT = clamp((vGardenWorldPos.y - 2.4) / 3.2, 0.0, 1.0);
        float grad = clamp(0.5 + 0.5 * sunSide, 0.0, 1.0) * 0.6 + topT * 0.4;
        outgoingLight *= mix(0.6, 1.45, grad);
        // Translucency: sun behind the leaf (camera looks toward the sun through it) -> warm sun-tinted glow.
        vec3 toCam = normalize(cameraPosition - vGardenWorldPos);
        float behind = pow(max(dot(-toCam, uLeafSunDir), 0.0), 2.5);
        outgoingLight += diffuseColor.rgb * vec3(1.0, 0.92, 0.45) * behind * 0.55 * (0.4 + 0.6 * topT);
      }
      #include <opaque_fragment>`);
  };
  leafMaterial.customProgramCacheKey = () => 'heartTree:leaf';

  const leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(LEAF_SIZE, LEAF_SIZE), leafMaterial, LEAF_COUNT);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const offset = new THREE.Vector3();
  let placed = 0;
  for (let attempt = 0; placed < LEAF_COUNT && attempt < LEAF_COUNT * 20; attempt++) {
    const anchor = leafAnchors[Math.floor(random() * leafAnchors.length)];
    const t = anchor.from + (1 - anchor.from) * Math.sqrt(random());
    anchor.curve.getPointAt(t, dummy.position);
    // Random point in a 0.55 m sphere around the anchor.
    do { offset.set(jitter(1), jitter(1), jitter(1)); } while (offset.lengthSq() > 1);
    dummy.position.addScaledVector(offset, 0.55);
    const dx = dummy.position.x - CROWN_CENTRE.x, dy = dummy.position.y - CROWN_CENTRE.y, dz = dummy.position.z - CROWN_CENTRE.z;
    if ((dx * dx + dz * dz) / (CROWN_RADIUS * CROWN_RADIUS) + (dy * dy) / (CROWN_HALF_HEIGHT * CROWN_HALF_HEIGHT) > 1) continue;
    dummy.rotation.set(random() * Math.PI * 2, random() * Math.PI * 2, random() * Math.PI * 2);
    const scale = 0.8 + random() * 0.45;
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    leaves.setMatrixAt(placed, dummy.matrix);
    // Greens with a few olive; inner/lower leaves slightly darker.
    const depth = Math.min(1, Math.hypot(dx / CROWN_RADIUS, dy / CROWN_HALF_HEIGHT, dz / CROWN_RADIUS));
    // Mix: 85% mid/dark greens, 10% light green, 5% olive (no yellow-green).
    const roll = random();
    const olive = roll < 0.05;
    const light = !olive && roll < 0.15;
    const hue = olive ? 0.15 + random() * 0.03 : 0.26 + random() * 0.08;
    const sat = olive ? 0.45 + random() * 0.15 : 0.5 + random() * 0.3;
    const lightness = (olive ? 0.34 : light ? 0.5 : 0.24 + random() * 0.14) * (0.85 + 0.25 * depth);
    leaves.setColorAt(placed, color.setHSL(hue, sat, lightness));
    placed++;
  }
  leaves.count = placed;
  leaves.instanceMatrix.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  leaves.castShadow = true;
  leaves.receiveShadow = true;
  // Shadow pass for the leaves: same sway and flutter, and the leaf texture + alphaTest are kept so the shadow
  // has leaf-shaped holes (alpha-tested shadow depth). three.js also copies map/alphaTest/side onto it each frame.
  const leafDepth = makeGardenDepthMaterial({}, { ...heartTreeWind, defines: { GARDEN_WIND_CUSTOM: 1, HEART_TREE_LEAF: 1 }, key: 'heartTree:leaf' });
  leafDepth.map = leafMaterial.map;
  leafDepth.alphaTest = leafMaterial.alphaTest;
  leafDepth.side = THREE.DoubleSide;
  leaves.customDepthMaterial = leafDepth;
  group.add(leaves);

  // Ground shade under the crown.
  const shade = new THREE.Mesh(
    new THREE.PlaneGeometry(CROWN_RADIUS * 2.6, CROWN_RADIUS * 2.6),
    new THREE.MeshBasicMaterial({ map: makeShadowTexture(), transparent: true, opacity: 0.35, depthWrite: false }),
  );
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = 0.02;
  shade.renderOrder = 1;
  group.add(shade);

  scene.add(group);
  return { group, wood, leaves, shade, leafCount: placed };
}
