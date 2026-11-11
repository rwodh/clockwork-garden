// Builds the three machines from primitive geometry. Each is a THREE.Group: a hierarchical transform, so moving
// parts (sails, gears, door, vent) rotate in their parent's local space.
import * as THREE from 'three';
import { MACHINE_POSITIONS } from '../config.js';
import { makeGardenMaterial } from '../gfx/gardenMaterial.js';
import { makeWaterMaterial } from '../gfx/water.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Every machine part uses the shared toon 'garden' material (grey until its restoration wave passes).
const mat = (color, options) => makeGardenMaterial(color, options);
// Helper: make a mesh, place it in its parent's space and enable shadows.
function mesh(geometry, material, parent, position = [0, 0, 0]) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(...position);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

// Procedural gear: a 2D tooth profile in polar coordinates, extruded into 3D (ExtrudeGeometry).
function gearShape(radius, teeth) {
  const shape = new THREE.Shape();
  const step = Math.PI * 2 / teeth;
  for (let tooth = 0; tooth < teeth; tooth++) {
    const points = [
      // Tooth profile: root at 0.82 * radius, tip at radius. The step fractions set the tooth width.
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
  // depth = gear thickness 0.14 m (safe 0.05-0.3).
  return new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false, curveSegments: 1 });
}

// Draw-call optimisation: bakes every non-moving mesh into one geometry per material, so the windmill and
// greenhouse cost a few draw calls instead of dozens. Moving parts stay separate.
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

// Creates the windmill, fountain and greenhouse; returns them plus update(), which animates them each frame.
export function createMachines(scene) {
  const roots = [];
  const gray = 0xeadfc6; // plaster walls / fountain base
  const metal = 0xc1523f; // windmill roof
  const wood = 0xb8825a; // sails

  // WINDMILL: tower, roof, a hub that spins the 4 sails, and a 3-gear train on the front.
  const windmill = new THREE.Group();
  windmill.name = 'Windmill';
  windmill.position.set(...MACHINE_POSITIONS[0]);
  scene.add(windmill);
  roots.push(windmill);
  // Tower: CylinderGeometry(top radius 0.72, bottom radius 1.15, height 6, 8 sides).
  mesh(new THREE.CylinderGeometry(0.72, 1.15, 6, 8), mat(gray), windmill, [0, 3, 0]);
  // Roof cone: radius 1.25, height 1.6, at y 6.8.
  mesh(new THREE.ConeGeometry(1.25, 1.6, 8), mat(metal), windmill, [0, 6.8, 0]);
  const hub = new THREE.Group();
  // Sail hub position on the tower (local x, y, z); the sails spin about its z axis.
  hub.position.set(0, 5.3, 0.82);
  windmill.add(hub);
  mesh(new THREE.SphereGeometry(0.36, 12, 8), mat(0x5d6b76), hub);
  // 4 sails, each its own Group rotated 90 deg, all children of the hub (hierarchy).
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = i * Math.PI / 2;
    hub.add(arm);
    // Sail blade: width 0.22, length 3.4, depth 0.24 (length safe 2.5-4).
    mesh(new THREE.BoxGeometry(0.22, 3.4, 0.24), mat(wood), arm, [0, 1.9, 0]);
  }
  // Gear train: x positions, radii and tooth counts. Radii stay proportional to tooth counts so the gears mesh.
  const gearCenters = [-0.82, 0, 0.72];
  const gearRadii = [0.28, 0.54, 0.18];
  const gearTeeth = [12, 24, 8];
  const gears = gearCenters.map((x, i) => {
    const gear = new THREE.Group();
    gear.position.set(x, 0.8, 1.12);
    // Starting angles so the teeth interlock.
    gear.rotation.z = [0, Math.PI / 24, Math.PI / 8][i];
    windmill.add(gear);
    // Gear colour (brass).
    mesh(gearShape(gearRadii[i], gearTeeth[i]), mat(0xd9a441), gear);
    return gear;
  });
  windmill.userData.hub = hub;
  windmill.userData.gears = gears;
  windmill.userData.gearSpeeds = [0, 0, 0];

  // FOUNTAIN: a lathed basin (a 2D profile revolved around y) plus a shader water disc.
  const fountain = new THREE.Group();
  fountain.name = 'Fountain';
  fountain.position.set(...MACHINE_POSITIONS[1]);
  scene.add(fountain);
  roots.push(fountain);
  // Basin profile points (radius, height). They reshape the bowl; keep the water maths in update() in sync.
  const profile = [new THREE.Vector2(0, 0.1), new THREE.Vector2(1.15, 0.1), new THREE.Vector2(1.7, 0.55), new THREE.Vector2(1.8, 0.72), new THREE.Vector2(1.5, 0.72), new THREE.Vector2(1.15, 0.42), new THREE.Vector2(0, 0.42)];
  // 32 = radial segments (safe 16-64).
  mesh(new THREE.LatheGeometry(profile, 32), mat(0xd8cdb8), fountain);
  const fountainWater = mesh(new THREE.CircleGeometry(1.15, 48), makeWaterMaterial(), fountain, [0, 0.52, 0]);
  fountainWater.rotation.x = -Math.PI / 2;
  fountain.userData.water = fountainWater;

  // GREENHOUSE: frame posts and beams, transparent glass panes, a swinging door, a roof vent, flowers and a lamp.
  const greenhouse = new THREE.Group();
  greenhouse.name = 'Greenhouse';
  greenhouse.position.set(...MACHINE_POSITIONS[2]);
  scene.add(greenhouse);
  roots.push(greenhouse);
  // Frame colour (green).
  const frame = mat(0x3f8a73);
  // Glass: unlit transparent material, opacity 0.36 (safe 0.2-0.6).
  const glass = new THREE.MeshBasicMaterial({ color: 0xa9d6d0, transparent: true, opacity: 0.36, side: THREE.DoubleSide });
  for (const x of [-2.4, 2.4]) for (const z of [-1.7, 1.7]) mesh(new THREE.BoxGeometry(0.14, 2.8, 0.14), frame, greenhouse, [x, 1.4, z]);
  for (const z of [-1.7, 1.7]) mesh(new THREE.BoxGeometry(4.9, 0.14, 0.14), frame, greenhouse, [0, 2.8, z]);
  for (const x of [-2.4, 2.4]) mesh(new THREE.BoxGeometry(0.14, 0.14, 3.4), frame, greenhouse, [x, 2.8, 0]);
  mesh(new THREE.BoxGeometry(4.6, 2.45, 0.03), glass, greenhouse, [0, 1.45, -1.68]);
  mesh(new THREE.BoxGeometry(0.03, 2.45, 3.2), glass, greenhouse, [-2.38, 1.45, 0]);
  mesh(new THREE.BoxGeometry(0.03, 2.45, 3.2), glass, greenhouse, [2.38, 1.45, 0]);
  const roof = mesh(new THREE.BoxGeometry(5, 0.13, 3.7), frame, greenhouse, [0, 3.35, 0]);
  // Roof tilt in radians.
  roof.rotation.z = 0.1;
  // Door: the Group origin sits on the hinge, so rotation.y swings it open (pivot by hierarchy).
  const door = new THREE.Group();
  door.position.set(-0.48, 0, 1.74);
  greenhouse.add(door);
  mesh(new THREE.BoxGeometry(0.9, 2.35, 0.07), frame, door, [0.45, 1.2, 0]);
  mesh(new THREE.BoxGeometry(0.76, 2.15, 0.025), glass, door, [0.45, 1.2, 0.05]);
  // Roof vent, hinged at one edge and opened by rotation.x.
  const vent = new THREE.Group();
  vent.position.set(-1.7, 3.4, 0);
  greenhouse.add(vent);
  const ventPanel = mesh(new THREE.BoxGeometry(2.2, 0.08, 3.4), frame, vent, [1.1, 0, 0]);
  ventPanel.castShadow = false;
  const planters = [];
  // Two planters with 3 flowers each; the flowers grow (scale) as the greenhouse restores.
  for (const x of [-1.35, 1.25]) {
    mesh(new THREE.BoxGeometry(1.45, 0.35, 0.78), mat(0x9b6b46), greenhouse, [x, 0.4, 0.25]);
    for (let i = 0; i < 3; i++) {
      const flower = new THREE.Group();
      flower.position.set(x + (i - 1) * 0.36, 0.58, 0.25 + (i % 2) * 0.14);
      greenhouse.add(flower);
      mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.32, 5), mat(0x4f9a3c), flower, [0, 0.16, 0]);
      // Flower head colours: pink, yellow, purple. bloom: true = hidden until the wave reaches them.
      mesh(new THREE.SphereGeometry(0.16, 8, 6), mat([0xe8708f, 0xf5b942, 0xa97be0][i], { bloom: true }), flower, [0, 0.37, 0]);
      planters.push(flower);
    }
  }
  // Grow lamp: warm point light, intensity starts at 0, range 5 m.
  const lamp = new THREE.PointLight(0xffc77d, 0, 5);
  lamp.position.set(0, 2.25, 0);
  greenhouse.add(lamp);
  greenhouse.userData.door = door;
  greenhouse.userData.vent = vent;
  greenhouse.userData.lamp = lamp;
  greenhouse.userData.flowers = planters;

  // Per-frame animation, driven by life[] (0 = frozen, 1 = restored) and the fountain state.
  function update(dt, time, life, fountain) {
    // Sail and first-gear speed: 2.2 rad/s when restored (safe 0.5-5).
    const omegaA = life[0] * 2.2;
    // Gear ratio: speed scales by the tooth-count ratio and the sign flips, so meshing gears counter-rotate correctly.
    const omegaB = -omegaA * 12 / 24;
    const omegaC = -omegaB * 24 / 8;
    const speeds = [omegaA, omegaB, omegaC];
    windmill.userData.gearSpeeds = speeds;
    hub.rotation.z += omegaA * dt;
    for (let i = 0; i < gears.length; i++) gears[i].rotation.z += speeds[i] * dt;

    // Water surface from the basin floor (y 0.42) to just under the rim (y 0.72). The basin's inner wall
    // runs from radius 1.15 at y 0.42 to 1.5 at y 0.72, so the disc radius follows the wall, 4 cm inside it.
    // Frozen/empty: the small ice puddle (radius 0.25) on the floor.
    const level = fountain.level;
    const waterY = 0.43 + 0.25 * level;
    const wallRadius = 1.15 + (waterY - 0.42) / 0.3 * 0.35;
    const spread = THREE.MathUtils.smoothstep(level, 0, 0.2);
    fountainWater.position.y = waterY;
    fountainWater.scale.setScalar((0.25 + (wallRadius - 0.04 - 0.25) * spread) / 1.15);
    const waterUniforms = fountainWater.material.uniforms;
    waterUniforms.uLife.value = Math.max(life[1], Math.min(1, level * 6)); // liquid as soon as it flows
    waterUniforms.uRing.value = fountain.ring;
    waterUniforms.uGlow.value = fountain.glow;

    // Greenhouse opening at full life: door 0.95 rad, vent 0.42 rad, lamp intensity 2.4 (lamp safe 1-5).
    door.rotation.y = -0.95 * life[2];
    vent.rotation.x = -0.42 * life[2];
    lamp.intensity = 2.4 * life[2];
    // Flowers grow from 30 % to 100 % size.
    for (let i = 0; i < planters.length; i++) planters[i].scale.setScalar(0.3 + 0.7 * life[2]);
  }

  // Bake static parts once the hierarchy is built (moving parts stay separate).
  mergeStaticMeshes(windmill, [hub, ...gears]);
  mergeStaticMeshes(greenhouse, [door, vent, ...planters]);

  return { roots, windmill, fountain, greenhouse, update };
}
