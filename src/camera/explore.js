import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function createExploreCamera(camera, renderer) {
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.5, 0);
  controls.enableDamping = true;
  controls.minDistance = 6;
  controls.maxDistance = 42;
  controls.maxPolarAngle = 1.45;
  controls.update();
  return {
    controls,
    update() {
      controls.update();
      const target = controls.target;
      const radius = Math.hypot(target.x, target.z);
      if (radius > 10) { target.x *= 10 / radius; target.z *= 10 / radius; }
      target.y = THREE.MathUtils.clamp(target.y, 0, 6);
    },
  };
}
