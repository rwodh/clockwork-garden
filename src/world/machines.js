import * as THREE from 'three';
import { MACHINE_POSITIONS } from '../config.js';
import { makeGardenMaterial } from '../gfx/gardenMaterial.js';
import { makeWaterMaterial } from '../gfx/water.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const mat = (color, options) => makeGardenMaterial(color, options);
function mesh(geometry, material, parent, position = [0, 0, 0]) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(...position);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function gearShape(radius, teeth) {
  const shape = new THREE.Shape();
  const step = Math.PI * 2 / teeth;
  for (let tooth = 0; tooth < teeth; tooth++) {
    const points = [
      [radius * 0.82, tooth * step], [radius * 0.82, (tooth + 0.16) * step],
      [radius, (tooth + 0.25) * step], [radius, (tooth + 0.75) * step],
      [radius * 0.82, (tooth + 0.84) * step], [radius * 0.82, (tooth + 1) * step],
    ];
    for (let p = 0; p < points.length; p++) {
      const [r, a] = points[p];
      if (tooth === 0 && p === 0) shape.moveTo(r * Math.cos(a), r * Math.sin(a));
      else shape.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
  }
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false, curveSegments: 1 });
}

function mergeStaticMeshes(root, movingParts = []) {
  root.updateMatrixWorld(true);
  const inverseRoot = root.matrixWorld.clone().invert();
  const batches = new Map();
  const moving = new Set(movingParts);
  function collect(parent, blocked = false) {
    for (const child of [...parent.children]) {
      const isMoving = blocked || moving.has(child);
      if (isMoving) continue;
      if (child.isMesh && !child.isInstancedMesh && !Array.isArray(child.material)) {
        const geometry = child.geometry.clone();
        geometry.applyMatrix4(inverseRoot.clone().multiply(child.matrixWorld));
        const key = child.material.uuid;
        if (!batches.has(key)) batches.set(key, { material: child.material, geometries: [] });
        batches.get(key).geometries.push(geometry);
        child.parent.remove(child);
      } else collect(child, isMoving);
    }
  }
  collect(root);
  for (const { material, geometries } of batches.values()) {
    const geometry = mergeGeometries(geometries, false);
    for (const source of geometries) source.dispose();
    const combined = new THREE.Mesh(geometry, material);
    combined.castShadow = true;
    combined.receiveShadow = true;
    combined.name = `${root.name}-merged-static`;
    root.add(combined);
  }
}

export function createMachines(scene) {
  const roots = [];
  const gray = 0x788286;
  const metal = 0x59666b;
  const wood = 0x777c79;

  const windmill = new THREE.Group();
  windmill.name = 'Windmill';
  windmill.position.set(...MACHINE_POSITIONS[0]);
  scene.add(windmill);
  roots.push(windmill);
  mesh(new THREE.CylinderGeometry(0.72, 1.15, 6, 8), mat(gray), windmill, [0, 3, 0]);
  mesh(new THREE.ConeGeometry(1.25, 1.6, 8), mat(metal), windmill, [0, 6.8, 0]);
  const hub = new THREE.Group();
  hub.position.set(0, 5.3, 0.82);
  windmill.add(hub);
  mesh(new THREE.SphereGeometry(0.36, 12, 8), mat(metal), hub);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = i * Math.PI / 2;
    hub.add(arm);
    mesh(new THREE.BoxGeometry(0.22, 3.4, 0.24), mat(wood), arm, [0, 1.9, 0]);
  }
  const gearCenters = [-0.82, 0, 0.72];
  const gearRadii = [0.28, 0.54, 0.18];
  const gearTeeth = [12, 24, 8];
  const gears = gearCenters.map((x, i) => {
    const gear = new THREE.Group();
    gear.position.set(x, 0.8, 1.12);
    gear.rotation.z = [0, Math.PI / 24, Math.PI / 8][i];
    windmill.add(gear);
    mesh(gearShape(gearRadii[i], gearTeeth[i]), mat(0x6b7478), gear);
    return gear;
  });
  windmill.userData.hub = hub;
  windmill.userData.gears = gears;
  windmill.userData.gearSpeeds = [0, 0, 0];

  const fountain = new THREE.Group();
  fountain.name = 'Fountain';
  fountain.position.set(...MACHINE_POSITIONS[1]);
  scene.add(fountain);
  roots.push(fountain);
  const profile = [new THREE.Vector2(0, 0.1), new THREE.Vector2(1.15, 0.1), new THREE.Vector2(1.7, 0.55), new THREE.Vector2(1.8, 0.72), new THREE.Vector2(1.5, 0.72), new THREE.Vector2(1.15, 0.42), new THREE.Vector2(0, 0.42)];
  mesh(new THREE.LatheGeometry(profile, 32), mat(gray), fountain);
  const fountainWater = mesh(new THREE.CircleGeometry(1.15, 48), makeWaterMaterial(), fountain, [0, 0.52, 0]);
  fountainWater.rotation.x = -Math.PI / 2;
  fountain.userData.water = fountainWater;
  const sprayCount = 24;
  const sprayPositions = new Float32Array(sprayCount * 3);
  const spraySeeds = Array.from({ length: sprayCount }, (_, i) => (i * 0.61803398875) % 1);
  const sprayGeometry = new THREE.BufferGeometry();
  sprayGeometry.setAttribute('position', new THREE.BufferAttribute(sprayPositions, 3));
  const spray = new THREE.Points(sprayGeometry, new THREE.PointsMaterial({ color: 0xb8e4e2, size: 0.12, transparent: true, opacity: 0.82, depthWrite: false }));
  spray.frustumCulled = false;
  spray.visible = false;
  fountain.add(spray);

  const greenhouse = new THREE.Group();
  greenhouse.name = 'Greenhouse';
  greenhouse.position.set(...MACHINE_POSITIONS[2]);
  scene.add(greenhouse);
  roots.push(greenhouse);
  const frame = mat(0x727c7b);
  const glass = new THREE.MeshBasicMaterial({ color: 0x9ca9a9, transparent: true, opacity: 0.42, side: THREE.DoubleSide });
  for (const x of [-2.4, 2.4]) for (const z of [-1.7, 1.7]) mesh(new THREE.BoxGeometry(0.14, 2.8, 0.14), frame, greenhouse, [x, 1.4, z]);
  for (const z of [-1.7, 1.7]) mesh(new THREE.BoxGeometry(4.9, 0.14, 0.14), frame, greenhouse, [0, 2.8, z]);
  for (const x of [-2.4, 2.4]) mesh(new THREE.BoxGeometry(0.14, 0.14, 3.4), frame, greenhouse, [x, 2.8, 0]);
  mesh(new THREE.BoxGeometry(4.6, 2.45, 0.03), glass, greenhouse, [0, 1.45, -1.68]);
  mesh(new THREE.BoxGeometry(0.03, 2.45, 3.2), glass, greenhouse, [-2.38, 1.45, 0]);
  mesh(new THREE.BoxGeometry(0.03, 2.45, 3.2), glass, greenhouse, [2.38, 1.45, 0]);
  const roof = mesh(new THREE.BoxGeometry(5, 0.13, 3.7), frame, greenhouse, [0, 3.35, 0]);
  roof.rotation.z = 0.1;
  const door = new THREE.Group();
  door.position.set(-0.48, 0, 1.74);
  greenhouse.add(door);
  mesh(new THREE.BoxGeometry(0.9, 2.35, 0.07), frame, door, [0.45, 1.2, 0]);
  mesh(new THREE.BoxGeometry(0.76, 2.15, 0.025), glass, door, [0.45, 1.2, 0.05]);
  const vent = new THREE.Group();
  vent.position.set(-1.7, 3.4, 0);
  greenhouse.add(vent);
  const ventPanel = mesh(new THREE.BoxGeometry(2.2, 0.08, 3.4), frame, vent, [1.1, 0, 0]);
  ventPanel.castShadow = false;
  const planters = [];
  for (const x of [-1.35, 1.25]) {
    mesh(new THREE.BoxGeometry(1.45, 0.35, 0.78), mat(0x777e7b), greenhouse, [x, 0.4, 0.25]);
    for (let i = 0; i < 3; i++) {
      const flower = new THREE.Group();
      flower.position.set(x + (i - 1) * 0.36, 0.58, 0.25 + (i % 2) * 0.14);
      greenhouse.add(flower);
      mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.32, 5), mat(0x758177), flower, [0, 0.16, 0]);
      mesh(new THREE.SphereGeometry(0.16, 8, 6), mat([0xc29a9b, 0xd6b270, 0xa0b49a][i], { bloom: true }), flower, [0, 0.37, 0]);
      planters.push(flower);
    }
  }
  const lamp = new THREE.PointLight(0xffc77d, 0, 5);
  lamp.position.set(0, 2.25, 0);
  greenhouse.add(lamp);
  greenhouse.userData.door = door;
  greenhouse.userData.vent = vent;
  greenhouse.userData.lamp = lamp;
  greenhouse.userData.flowers = planters;

  function update(dt, time, life) {
    const omegaA = life[0] * 2.2;
    const omegaB = -omegaA * 12 / 24;
    const omegaC = -omegaB * 24 / 8;
    const speeds = [omegaA, omegaB, omegaC];
    windmill.userData.gearSpeeds = speeds;
    hub.rotation.z += omegaA * dt;
    for (let i = 0; i < gears.length; i++) gears[i].rotation.z += speeds[i] * dt;

    fountainWater.material.uniforms.uLife.value = life[1];
    const rise = 0.5 * life[1];
    fountainWater.position.y = 0.52 + rise;
    fountainWater.scale.setScalar(0.22 + 0.78 * life[1]);

    door.rotation.y = -0.95 * life[2];
    vent.rotation.x = -0.42 * life[2];
    lamp.intensity = 2.4 * life[2];
    for (let i = 0; i < planters.length; i++) planters[i].scale.setScalar(0.3 + 0.7 * life[2]);
    spray.visible = life[1] > 0.05;
    for (let i = 0; i < sprayCount; i++) {
      const seed = spraySeeds[i];
      const phase = (time * 0.72 + seed) % 1;
      const angle = seed * Math.PI * 2;
      sprayPositions[i * 3] = Math.cos(angle) * (0.05 + phase * 0.22);
      sprayPositions[i * 3 + 1] = 0.55 + phase * 1.5 * life[1];
      sprayPositions[i * 3 + 2] = Math.sin(angle) * (0.05 + phase * 0.22);
    }
    sprayGeometry.attributes.position.needsUpdate = true;
  }

  mergeStaticMeshes(windmill, [hub, ...gears]);
  mergeStaticMeshes(greenhouse, [door, vent, ...planters]);

  return { roots, windmill, fountain, greenhouse, update };
}
