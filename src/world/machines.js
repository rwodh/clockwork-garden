import * as THREE from 'three';
import { MACHINE_POSITIONS } from '../config.js';
import { makeGardenMaterial } from '../gfx/gardenMaterial.js';

const mat = (color) => makeGardenMaterial(color);
function mesh(geometry, material, parent, position = [0, 0, 0]) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(...position); object.castShadow = true; object.receiveShadow = true;
  parent.add(object); return object;
}

export function createMachines(scene) {
  const roots = [];
  const gray = 0x788286;
  const metal = 0x59666b;
  const wood = 0x777c79;

  const windmill = new THREE.Group(); windmill.position.set(...MACHINE_POSITIONS[0]); scene.add(windmill); roots.push(windmill);
  mesh(new THREE.CylinderGeometry(0.72, 1.15, 6, 8), mat(gray), windmill, [0, 3, 0]);
  mesh(new THREE.ConeGeometry(1.25, 1.6, 8), mat(metal), windmill, [0, 6.8, 0]);
  const hub = new THREE.Group(); hub.position.set(0, 5.3, 0.82); windmill.add(hub);
  mesh(new THREE.SphereGeometry(0.36, 12, 8), mat(metal), hub);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = i * Math.PI / 2;
    hub.add(arm);
    mesh(new THREE.BoxGeometry(0.22, 3.4, 0.24), mat(wood), arm, [0, 1.9, 0]);
  }
  for (let i = 0; i < 3; i++) {
    const teeth = [12, 24, 8][i];
    const radius = [0.28, 0.54, 0.18][i];
    const centers = [-0.82, 0, 0.72];
    const gear = new THREE.Group(); gear.position.set(centers[i], 0.8, 1.12); windmill.add(gear);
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
    mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false, curveSegments: 1 }), mat(0x6b7478), gear);
  }
  windmill.userData.hub = hub;

  const fountain = new THREE.Group(); fountain.position.set(...MACHINE_POSITIONS[1]); scene.add(fountain); roots.push(fountain);
  const profile = [new THREE.Vector2(0, 0.1), new THREE.Vector2(1.15, 0.1), new THREE.Vector2(1.7, 0.55), new THREE.Vector2(1.8, 0.72), new THREE.Vector2(1.5, 0.72), new THREE.Vector2(1.15, 0.42), new THREE.Vector2(0, 0.42)];
  mesh(new THREE.LatheGeometry(profile, 32), mat(gray), fountain);
  mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.06, 32), mat(0x9aa4a5), fountain, [0, 0.52, 0]);

  const greenhouse = new THREE.Group(); greenhouse.position.set(...MACHINE_POSITIONS[2]); scene.add(greenhouse); roots.push(greenhouse);
  const frame = mat(0x727c7b);
  const glass = new THREE.MeshBasicMaterial({ color: 0x9ca9a9, transparent: true, opacity: 0.42, side: THREE.DoubleSide });
  for (const x of [-2.4, 2.4]) for (const z of [-1.7, 1.7]) mesh(new THREE.BoxGeometry(0.14, 2.8, 0.14), frame, greenhouse, [x, 1.4, z]);
  for (const z of [-1.7, 1.7]) mesh(new THREE.BoxGeometry(4.9, 0.14, 0.14), frame, greenhouse, [0, 2.8, z]);
  for (const x of [-2.4, 2.4]) mesh(new THREE.BoxGeometry(0.14, 0.14, 3.4), frame, greenhouse, [x, 2.8, 0]);
  mesh(new THREE.BoxGeometry(4.6, 2.45, 0.03), glass, greenhouse, [0, 1.45, -1.68]);
  mesh(new THREE.BoxGeometry(0.03, 2.45, 3.2), glass, greenhouse, [-2.38, 1.45, 0]);
  mesh(new THREE.BoxGeometry(0.03, 2.45, 3.2), glass, greenhouse, [2.38, 1.45, 0]);
  const roof = mesh(new THREE.BoxGeometry(5, 0.13, 3.7), frame, greenhouse, [0, 3.35, 0]); roof.rotation.z = 0.1;
}
