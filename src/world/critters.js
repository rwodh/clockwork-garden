// Small interactive extras for Interact mode: an instanced flower patch, a bird that flies a spline path, and a
// lantern with a point light. Clicking them triggers a reaction, not a repair.
import * as THREE from 'three';
import { makeGardenMaterial } from '../gfx/gardenMaterial.js';

function makeMesh(geometry, material, parent, position) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Builds the flower patch, bird perch and lantern; returns update() and react(id).
export function createCritters(scene, flowerBurst) {
  // Soft wind sway shared by stems, petals and centres (same wind sample and height curve, so heads stay on
  // their stems): fixed at the ground, about 6 cm at 0.7 m.
  const flowerWind = { y0: 0, height: 0.7 };
  const flowerMat = makeGardenMaterial(0xd98f9b, { bloom: true, wind: flowerWind });
  const centerMat = makeGardenMaterial(0xe5bf65, { bloom: true, wind: flowerWind });
  const stemMat = makeGardenMaterial(0x62a76a, { wind: flowerWind });
  const flowerPatch = new THREE.Group();
  flowerPatch.name = 'Flower Patch';
  flowerPatch.position.set(-3.8, 0, 3.8);
  const stemGeometry = new THREE.CylinderGeometry(0.035, 0.055, 0.5, 5);
  // Instancing: 9 stems, 45 petals and 9 centres in 3 draw calls.
  const stems = new THREE.InstancedMesh(stemGeometry, stemMat, 9);
  const petalGeometry = new THREE.SphereGeometry(0.12, 6, 5);
  const petals = new THREE.InstancedMesh(petalGeometry, flowerMat, 45);
  const centers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 7, 5), centerMat, 9);
  const dummy = new THREE.Object3D();
  let stemIndex = 0;
  let petalIndex = 0;
  let flowerIndex = 0;
  // 3x3 grid of flowers, 0.42 m apart, 5 petals each.
  for (let row = 0; row < 3; row++) for (let column = 0; column < 3; column++) {
    const x = (column - 1) * 0.42;
    const z = (row - 1) * 0.42;
    const height = 0.5 + ((row + column) % 2) * 0.13;
    dummy.position.set(x, height / 2, z); dummy.scale.set(1, height / 0.5, 1); dummy.updateMatrix(); stems.setMatrixAt(stemIndex++, dummy.matrix);
    dummy.position.set(x, height + 0.08, z); dummy.scale.setScalar(1); dummy.updateMatrix(); centers.setMatrixAt(flowerIndex++, dummy.matrix);
    for (let p = 0; p < 5; p++) {
      const angle = p / 5 * Math.PI * 2;
      dummy.position.set(x + Math.cos(angle) * 0.16, height + 0.08, z + Math.sin(angle) * 0.16);
      dummy.scale.set(1, 0.72, 1); dummy.rotation.set(0, angle, 0); dummy.updateMatrix(); petals.setMatrixAt(petalIndex++, dummy.matrix);
    }
  }
  stems.instanceMatrix.needsUpdate = true;
  petals.instanceMatrix.needsUpdate = true;
  centers.instanceMatrix.needsUpdate = true;
  flowerPatch.add(stems, petals, centers);
  scene.add(flowerPatch);

  const perch = new THREE.Group();
  perch.name = 'Bird Perch';
  perch.position.set(9.1, 0, 5.2);
  makeMesh(new THREE.CylinderGeometry(0.06, 0.09, 1.7, 6), makeGardenMaterial(0x9a7651), perch, [0, 0.85, 0]);
  makeMesh(new THREE.CylinderGeometry(0.035, 0.04, 0.9, 6), makeGardenMaterial(0x9a7651), perch, [0, 1.6, 0]);
  const bird = new THREE.Group();
  bird.position.set(0, 1.75, 0);
  perch.add(bird);
  makeMesh(new THREE.SphereGeometry(0.22, 9, 6), makeGardenMaterial(0x77aab0), bird, [0, 0, 0]);
  makeMesh(new THREE.SphereGeometry(0.14, 8, 6), makeGardenMaterial(0xa8c4bd), bird, [0.03, 0.16, 0.16]);
  const beak = makeMesh(new THREE.ConeGeometry(0.07, 0.2, 5), makeGardenMaterial(0xd69c62), bird, [0.03, 0.15, 0.32]);
  beak.rotation.x = Math.PI / 2;
  const wings = [-1, 1].map((side) => {
    const wing = makeMesh(new THREE.SphereGeometry(0.12, 7, 5), makeGardenMaterial(0x5b8e9b), bird, [side * 0.16, 0.04, -0.04]);
    wing.scale.set(1.4, 0.48, 0.8);
    return wing;
  });
  const perchPoint = bird.position.clone();
  // Bird flight path: closed loop through 6 points (Catmull-Rom, tension 0.35); offsets in metres.
  const flightCurve = new THREE.CatmullRomCurve3([
    perchPoint.clone(), perchPoint.clone().add(new THREE.Vector3(1.8, 2.0, 1.4)),
    perchPoint.clone().add(new THREE.Vector3(0.6, 3.2, 3.2)), perchPoint.clone().add(new THREE.Vector3(-2.2, 2.0, 1.6)),
    perchPoint.clone().add(new THREE.Vector3(-1.5, 0.8, -0.7)), perchPoint.clone(),
  ], false, 'catmullrom', 0.35);

  const lantern = new THREE.Group();
  lantern.name = 'Lantern';
  lantern.position.set(-7.8, 0, 5.2);
  makeMesh(new THREE.CylinderGeometry(0.045, 0.08, 1.8, 7), makeGardenMaterial(0x66554c), lantern, [0, 0.9, 0]);
  makeMesh(new THREE.BoxGeometry(0.5, 0.11, 0.11), makeGardenMaterial(0x66554c), lantern, [0, 1.72, 0]);
  const bulb = makeMesh(new THREE.SphereGeometry(0.18, 9, 6), new THREE.MeshBasicMaterial({ color: 0xffcf78 }), lantern, [0, 1.5, 0]);
  // Lantern light: warm, off at start, range 5 m; intensity 2.8 when switched on.
  const light = new THREE.PointLight(0xffbb65, 0, 5);
  light.position.set(0, 1.5, 0);
  lantern.add(light);
  scene.add(perch, lantern);

  let bounce = 0;
  let birdTime = -1;
  let lanternOn = false;
  function react(id) {
    if (id === 'flower-patch') { bounce = Math.PI; flowerBurst?.(); }
    if (id === 'bird') { birdTime = 0; bird.visible = true; }
    if (id === 'lantern') { lanternOn = !lanternOn; light.intensity = lanternOn ? 2.8 : 0; bulb.material.color.set(lanternOn ? 0xffe29a : 0xffcf78); }
  }

  function update(dt, time, life) {
    // Flower bounce: 7 = decay speed, 0.28 = squash amount.
    bounce = Math.max(0, bounce - dt * 7);
    flowerPatch.scale.y = 1 + Math.sin(bounce) * (bounce > 0 ? 0.28 : 0);
    const restored = Math.max(...life);
    flowerPatch.userData.bloom = restored;
    if (birdTime >= 0) {
      birdTime += dt;
      // 6 s = bird flight duration (safe 3-10).
      const p = Math.min(1, birdTime / 6);
      bird.position.copy(flightCurve.getPoint(p));
      bird.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), flightCurve.getTangent(p).normalize());
      // Wing flap: 22 rad/s, 0.55 rad amplitude.
      const flap = Math.sin(time * 22) * 0.55;
      wings[0].rotation.z = flap; wings[1].rotation.z = -flap;
      if (p >= 1) { birdTime = -1; bird.position.copy(perchPoint); bird.quaternion.identity(); }
    }
  }

  const interactables = [
    { id: 'flower-patch', root: flowerPatch, label: 'Flower Patch', type: 'reaction' },
    { id: 'bird', root: perch, label: 'Resting Bird', type: 'reaction' },
    { id: 'lantern', root: lantern, label: 'Garden Lantern', type: 'reaction' },
  ];
  return { interactables, react, update, flowerPatch, perch, bird, lantern, flowerBloom: Boolean(flowerMat.defines?.GARDEN_BLOOM), get lanternOn() { return lanternOn; }, get birdFlying() { return birdTime >= 0; } };
}
