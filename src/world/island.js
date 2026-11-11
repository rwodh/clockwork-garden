// Island: flat disc top, cone underside, three spline-tube paths, a shader pond and an instanced rock ring.
import * as THREE from 'three';
import { COLORS, ISLAND_RADIUS, STREAM_WIDTH } from '../config.js';
import { makeGardenMaterial } from '../gfx/gardenMaterial.js';
import { makeWaterMaterial } from '../gfx/water.js';
import { distanceToStream } from './streamPath.js';

export function createIsland(scene) {
  // 96 segments for a smooth rim (safe 48-128).
  const top = new THREE.Mesh(new THREE.CircleGeometry(ISLAND_RADIUS, 96), makeGardenMaterial(COLORS.frozen));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0;
  top.receiveShadow = true;
  scene.add(top);

  // Underside cone: radius 0.82 * island radius, depth 8 m.
  const underside = new THREE.Mesh(new THREE.ConeGeometry(ISLAND_RADIUS * 0.82, 8, 32, 4), makeGardenMaterial(COLORS.stone));
  underside.position.y = -4.1;
  underside.rotation.y = Math.PI / 8;
  underside.castShadow = true;
  underside.receiveShadow = true;
  scene.add(underside);

  const pathMat = makeGardenMaterial(COLORS.path);
  // Path centrelines to each machine; TubeGeometry sweeps a 0.32 m radius tube along a Catmull-Rom curve.
  const routes = [
    [[0, 0.025, 1], [-2.8, 0.025, -0.1], [-5.6, 0.025, -1.6], [-7.5, 0.025, -3]],
    [[0, 0.025, 1], [2.2, 0.025, -0.8], [4.6, 0.025, -2.9], [6.5, 0.025, -4]],
    [[0, 0.025, 1], [0.2, 0.025, 3], [0.5, 0.025, 5], [0.5, 0.025, 7.5]],
  ];
  for (const route of routes) {
    const curve = new THREE.CatmullRomCurve3(route.map((p) => new THREE.Vector3(...p)));
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.32, 8, false), pathMat);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // Pond: radius 2.4 m, centred at (3.5, 3).
  const pond = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), makeWaterMaterial());
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(3.5, 0.035, 3);
  scene.add(pond);

  const rockMat = makeGardenMaterial(0x9a9186);
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  // 34 rocks around the rim in one draw call (InstancedMesh).
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 34);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 34; i++) {
    const angle = i / 34 * Math.PI * 2;
    const radius = ISLAND_RADIUS * (0.91 + 0.04 * Math.sin(i * 7.2));
    const size = 0.35 + (i % 3) * 0.12;
    dummy.position.set(Math.cos(angle) * radius, -0.1, Math.sin(angle) * radius);
    dummy.rotation.set(i * 0.33, i * 0.7, i * 0.2);
    dummy.scale.set(size * 1.3, size, size);
    // A rim rock on the stream channel would dam the waterfall: hide it (scale 0); the stream has its own bank rocks.
    if (distanceToStream(dummy.position.x, dummy.position.z) < STREAM_WIDTH / 2 + 0.5) dummy.scale.setScalar(0);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.castShadow = true;
  scene.add(rocks);
  return { top, pond };
}
