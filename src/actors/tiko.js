import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TIKO_HEIGHT, START } from '../config.js';
import { makeGardenMaterial } from '../gfx/gardenMaterial.js';

export async function createTiko(scene) {
  const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/RobotExpressive.glb`);
  const root = gltf.scene;
  const box = new THREE.Box3().setFromObject(root);
  const height = box.max.y - box.min.y;
  root.scale.setScalar(TIKO_HEIGHT / height);
  const scaled = new THREE.Box3().setFromObject(root);
  root.position.y -= scaled.min.y;
  root.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true; object.receiveShadow = true;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const converted = materials.map((material) => makeGardenMaterial(material.color ?? 0xffffff, { exempt: true }));
    object.material = Array.isArray(object.material) ? converted : converted[0];
  });
  root.position.set(...START);
  root.userData.modelHeight = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()).y;
  scene.add(root);
  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map(gltf.animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
  const play = (name) => {
    for (const action of actions.values()) action.fadeOut(0.25);
    const action = actions.get(name);
    if (action) { action.reset().fadeIn(0.25).play(); }
  };
  play('Idle');
  return { root, mixer, actions, play, update: (dt) => mixer.update(dt) };
}
