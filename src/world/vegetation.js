// Grass and trees with GPU instancing: 5000 grass blades in one draw call (InstancedMesh) bent by the wind field
// in the vertex shader, and the trees as two instanced meshes (fixed trunks, gently swaying crowns).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLORS, ISLAND_RADIUS, STREAM_WIDTH } from '../config.js';
import { makeGardenMaterial, makeGardenDepthMaterial } from '../gfx/gardenMaterial.js';
import { distanceToStream } from './streamPath.js';

// Deterministic random (LCG) so the layout is the same on every load.
function seeded(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

export function createVegetation(scene) {
  // Seed 42: change it for a different grass layout.
  const random = seeded(42);
  // Blade: 3-sided cone, radius 0.09, height 0.5 m, pivot moved to its base.
  const bladeGeo = new THREE.ConeGeometry(0.09, 0.5, 3, 2);
  bladeGeo.translate(0, 0.25, 0);
  // 5000 = grass instances (safe 1000-12000; more costs fps on integrated GPUs). Change the loop limit and
  // setGrassCount() cap below to match.
  const grass = new THREE.InstancedMesh(bladeGeo, makeGardenMaterial(COLORS.grass, { sway: true }), 5000);
  grass.receiveShadow = true;
  grass.castShadow = false;
  const dummy = new THREE.Object3D();
  let placed = 0;
  // Scatter blades in a 12.5 m square, keep them inside radius 12.7, skip the pond and machine footprints.
  while (placed < 5000) {
    const x = (random() * 2 - 1) * 12.5;
    const z = (random() * 2 - 1) * 12.5;
    const r = Math.hypot(x, z);
    if (r > 12.7 || (x > 2.5 && x < 6.2 && z > 0.4 && z < 5.7)) continue;
    // Heart tree trunk at (0, -0.6): keep 0.9 m clear.
    if (Math.hypot(x, z + 0.6) < 0.9) continue;
    // Stream channel to the waterfall: water half-width + 0.4 m of bank stays clear (1.05 m for a 1.3 m stream).
    if (distanceToStream(x, z) < STREAM_WIDTH / 2 + 0.4) continue;
    if (Math.hypot(x, z - 1) < 1.1 || Math.hypot(x + 7.5, z + 3) < 2 || Math.hypot(x - 6.5, z + 4) < 2 || Math.hypot(x - 0.5, z - 7.5) < 3) continue;
    dummy.position.set(x, 0, z);
    dummy.rotation.y = random() * Math.PI;
    // Blade scale 0.5-1.65.
    const scale = 0.5 + random() * 1.15;
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    grass.setMatrixAt(placed++, dummy.matrix);
  }
  scene.add(grass);

  const trunkMat = makeGardenMaterial(COLORS.trunk);
  // Crown sway: nothing moves below y 1.3 m (trunk top), full sway (about 6 cm) at y 3.9 m (crown top).
  const crownWind = { y0: 1.3, height: 2.6 };
  const leafMat = makeGardenMaterial(COLORS.leaf, { wind: crownWind });
  // Tree positions (x, z); a tree is kept only if it fits inside the island.
  const trees = [
    [-10.5, -7.3], [-11, 3.9], [-5, 9.8], [7.9, 8], [10.3, 1.3], [2.7, -10.7],
    [-1.8, -10.5], [10.4, -6.8],
  ];
  const treePositions = trees.filter(([x, z]) => Math.hypot(x, z) <= ISLAND_RADIUS - 1.5);
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.38, 2.4, 7), trunkMat, treePositions.length);
  const crowns = [];
  // Tree crown: 3 merged icosahedron blobs.
  for (let i = 0; i < 3; i++) {
    const geometry = new THREE.IcosahedronGeometry(1.05 - i * 0.14, 1);
    const position = new THREE.Vector3((i - 1) * 0.58, 2.25 + i * 0.5, (i % 2) * 0.25);
    const scale = new THREE.Vector3(1, 0.9, 0.88);
    geometry.applyMatrix4(new THREE.Matrix4().compose(position, new THREE.Quaternion(), scale));
    crowns.push(geometry);
  }
  const crown = new THREE.InstancedMesh(mergeGeometries(crowns), leafMat, treePositions.length);
  const treeMatrix = new THREE.Object3D();
  treePositions.forEach(([x, z], index) => {
    treeMatrix.position.set(x, 1.2, z); treeMatrix.updateMatrix(); trunk.setMatrixAt(index, treeMatrix.matrix);
    treeMatrix.position.set(x, 0, z); crown.setMatrixAt(index, treeMatrix.matrix);
  });
  trunk.castShadow = true; trunk.receiveShadow = true; trunk.instanceMatrix.needsUpdate = true;
  crown.castShadow = true; crown.receiveShadow = true; crown.instanceMatrix.needsUpdate = true;
  // Same vertex code in the shadow pass, so the crown's shadow sways with it.
  crown.customDepthMaterial = makeGardenDepthMaterial({ wind: crownWind });
  scene.add(trunk, crown);
  return {
    grass,
    crown,
    // Runtime grass count (used by the adaptive quality fallback in main.js).
    setGrassCount(count) { grass.count = Math.max(1, Math.min(5000, count)); grass.instanceMatrix.needsUpdate = true; },
  };
}
