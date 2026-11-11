// Explore camera: OrbitControls with damping and limits, plus a target clamp so you cannot fly off the island.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function createExploreCamera(camera, renderer) {
  const controls = new OrbitControls(camera, renderer.domElement);
  // Orbit target (look-at point).
  controls.target.set(0, 1.5, 0);
  controls.enableDamping = true;
  // Zoom limits: 6 to 42 m (safe min 3-10, max 30-60).
  controls.minDistance = 6;
  controls.maxDistance = 42;
  // 1.45 rad = lowest view angle, just above the horizon. Keep it under 1.57 so you cannot look from below.
  controls.maxPolarAngle = 1.45;
  controls.update();
  return {
    controls,
    update() {
      controls.update();
      const target = controls.target;
      const radius = Math.hypot(target.x, target.z);
      // Keep the target within 10 m of the centre and 0-6 m high.
      if (radius > 10) { target.x *= 10 / radius; target.z *= 10 / radius; }
      target.y = THREE.MathUtils.clamp(target.y, 0, 6);
    },
  };
}
