// Tiko: loads the rigged RobotExpressive GLB and drives it with skeletal animation (AnimationMixer clips with
// crossfades) and morph targets (facial expressions). Also walks him around the island.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MACHINE_POSITIONS, START, TIKO_HEIGHT } from '../config.js';
import { makeGardenMaterial } from '../gfx/gardenMaterial.js';

// Repair walk speed, m/s (safe 1.2-3.5). Above ~1.4 the feet visibly slide.
const WALK_SPEED = 2.2;
// Story chapter I walk speed, matched to the Walking clip so the feet do not slide (safe 1.0-1.4).
export const WALKING_CLIP_SPEED = 1.2;
// Default crossfade time between animation clips, seconds (safe 0.1-0.6).
const crossfade = 0.3;

// Loads the model, scales it to TIKO_HEIGHT, swaps in the toon garden material and starts Idle.
export async function createTiko(scene, onProgress = () => {}) {
  const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/RobotExpressive.glb`, (event) => {
    if (event.lengthComputable) onProgress(event.loaded / event.total);
  });
  onProgress(1);
  const root = gltf.scene;
  // Bounding box -> uniform scale so the model is exactly TIKO_HEIGHT tall, feet on y = 0.
  const box = new THREE.Box3().setFromObject(root);
  const height = box.max.y - box.min.y;
  root.scale.setScalar(TIKO_HEIGHT / height);
  const scaled = new THREE.Box3().setFromObject(root);
  root.position.y -= scaled.min.y;
  const morphMeshes = [];
  root.traverse((object) => {
    if (!object.isMesh) return;
    if (object.morphTargetDictionary && object.morphTargetInfluences) morphMeshes.push(object);
    object.castShadow = true;
    object.receiveShadow = true;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const converted = materials.map((material) => makeGardenMaterial(material.color ?? 0xffffff, { exempt: true }));
    object.material = Array.isArray(object.material) ? converted : converted[0];
  });
  root.position.set(...START);
  root.userData.modelHeight = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()).y;
  scene.add(root);

  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map(gltf.animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
  const playCounts = {};
  const pendingOneShots = new Set();
  // Starting face: 'Sad' morph target at weight 0.7 (0..1).
  let expressionTargets = { Sad: 0.7 };
  let surprisedTimer = 0;
  let movingTo = null;
  let walkResolve = null;
  let faceTarget = null;
  let faceResolve = null;
  let faceRate = 8;
  let walkSpeed = WALK_SPEED;
  let currentAction = null;

  // Set the target facial expression (morph target name, weight 0..1).
  function expression(name = 'Neutral', weight = 1) {
    expressionTargets = name === 'Neutral' ? {} : { [name]: weight };
    // 1.15 s = how long the surprised face holds.
    if (name === 'Surprised') surprisedTimer = 1.15;
  }

  // Morph target weights ease toward their targets each frame.
  function updateExpression(dt) {
    if (surprisedTimer > 0) {
      surprisedTimer -= dt;
      if (surprisedTimer <= 0) expression('Neutral');
    }
    // 7 = expression blend speed per second (safe 3-15).
    const blend = Math.min(1, dt * 7);
    for (const mesh of morphMeshes) {
      for (const [name, index] of Object.entries(mesh.morphTargetDictionary)) {
        const target = expressionTargets[name] ?? 0;
        mesh.morphTargetInfluences[index] = THREE.MathUtils.lerp(mesh.morphTargetInfluences[index], target, blend);
      }
    }
  }

  function morphValue(name) {
    const values = morphMeshes.flatMap((mesh) => Object.entries(mesh.morphTargetDictionary)
      .filter(([targetName]) => targetName === name)
      .map(([, index]) => mesh.morphTargetInfluences[index]));
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  }

  // Switch animation clip with a crossfade (skeletal animation blending).
  function setAction(name, { once = false, timeScale = 1, fade = crossfade } = {}) {
    const action = actions.get(name);
    if (!action) return null;
    playCounts[name] = (playCounts[name] ?? 0) + 1;
    for (const other of actions.values()) if (other !== action) other.fadeOut(fade);
    action.reset();
    action.enabled = true;
    action.setEffectiveTimeScale(timeScale);
    action.setEffectiveWeight(1);
    action.clampWhenFinished = once;
    action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    action.fadeIn(fade).play();
    currentAction = name;
    return action;
  }

  function play(name) {
    setAction(name);
  }

  // Play a one-shot clip and hold its last frame (e.g. the 0.42 s Sitting clip, which loops as a
  // repeated sit-down if played with play()). No return to Idle.
  function pose(name, options = {}) {
    setAction(name, { once: true, ...options });
  }

  function playOnce(name, options = {}) {
    const action = setAction(name, { once: true, ...options });
    if (!action) return Promise.resolve(false);
    return new Promise((resolve) => {
      const onFinished = (event) => {
        if (event.action !== action) return;
        mixer.removeEventListener('finished', onFinished);
        pendingOneShots.delete(cancel);
        play('Idle');
        resolve(true);
      };
      const cancel = () => {
        mixer.removeEventListener('finished', onFinished);
        pendingOneShots.delete(cancel);
        resolve(false);
      };
      pendingOneShots.add(cancel);
      mixer.addEventListener('finished', onFinished);
    });
  }

  // Quaternion that turns Tiko's forward (+z) toward a point on the ground plane.
  function targetRotation(point) {
    const direction = new THREE.Vector3(point.x - root.position.x, 0, point.z - root.position.z);
    if (direction.lengthSq() < 1e-6) return null;
    direction.normalize();
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);
  }

  // rate: slerp speed (1/s). The repair default 8 turns in ~0.4 s; Story chapter I uses a slower turn.
  function face(point, rate = 8) {
    faceRate = rate;
    faceTarget = targetRotation(new THREE.Vector3(...point));
    if (!faceTarget) return Promise.resolve();
    return new Promise((resolve) => { faceResolve = resolve; });
  }

  // Distance from a point to a line segment in xz, used for route planning.
  function distanceToSegment(point, start, end) {
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const lengthSq = dx * dx + dz * dz;
    const t = lengthSq ? THREE.MathUtils.clamp(((point.x - start.x) * dx + (point.z - start.z) * dz) / lengthSq, 0, 1) : 0;
    return Math.hypot(point.x - (start.x + t * dx), point.z - (start.z + t * dz));
  }

  // speed (m/s) defaults to WALK_SPEED (repair walks, unchanged). WALKING_CLIP_SPEED matches the
  // Walking clip's stance-foot speed (measured 1.08-1.35 m/s at TIKO_HEIGHT), so the feet do not slide.
  function walkTo(point, { speed = WALK_SPEED } = {}) {
    walkSpeed = speed;
    const destination = new THREE.Vector3(...point);
    if (walkResolve) walkResolve(false);
    const start = root.position.clone();
    // Route planning: if the straight line passes within 2.5 m of another machine, go via the start spot.
    const crossesAnotherMachine = MACHINE_POSITIONS.some((machine) => {
      const candidate = new THREE.Vector3(...machine);
      return candidate.distanceTo(destination) > 3 && distanceToSegment(candidate, start, destination) < 2.5;
    });
    const route = crossesAnotherMachine ? [new THREE.Vector3(...START), destination] : [destination];
    movingTo = route.shift();
    const rest = route;
    play('Walking');
    return new Promise((resolve) => { walkResolve = (completed) => { walkResolve = null; resolve(completed); }; walkTo.rest = rest; });
  }

  // Cancel all moves and clips; back to the start spot, sad face, Idle.
  function reset() {
    for (const cancel of [...pendingOneShots]) cancel();
    if (walkResolve) walkResolve(false);
    if (faceResolve) { faceResolve(); faceResolve = null; }
    movingTo = null;
    walkTo.rest = [];
    mixer.stopAllAction();
    root.position.set(...START);
    root.quaternion.identity();
    expression('Sad', 0.7);
    play('Idle');
  }

  function setPaused(paused) { mixer.timeScale = paused ? 0 : 1; }

  // Per frame: move toward the target, slerp the heading, advance the animation mixer and the face.
  function update(dt) {
    if (movingTo) {
      const delta = new THREE.Vector3(movingTo.x - root.position.x, 0, movingTo.z - root.position.z);
      const distance = delta.length();
      if (distance <= walkSpeed * dt + 0.025) {
        root.position.x = movingTo.x;
        root.position.z = movingTo.z;
        movingTo = walkTo.rest?.shift() ?? null;
        if (!movingTo) {
          walkResolve?.(true);
          play('Idle');
        }
      } else {
        delta.normalize();
        const heading = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), delta);
        // 8 = turn speed while walking (safe 4-15).
        root.quaternion.slerp(heading, Math.min(1, dt * 8));
        root.position.addScaledVector(delta, walkSpeed * dt);
      }
    }
    if (faceTarget) {
      root.quaternion.slerp(faceTarget, Math.min(1, dt * faceRate));
      if (root.quaternion.angleTo(faceTarget) < 0.02) {
        root.quaternion.copy(faceTarget);
        faceTarget = null;
        faceResolve?.();
        faceResolve = null;
      }
    }
    mixer.update(dt);
    updateExpression(dt);
  }

  play('Idle');
  expression('Sad', 0.7);
  return { root, mixer, actions, playCounts, currentAction: () => currentAction, play, pose, playOnce, walkTo, face, reset, setPaused, expression, surprise: () => expression('Surprised', 1), morphValue, update, morphMeshes };
}
