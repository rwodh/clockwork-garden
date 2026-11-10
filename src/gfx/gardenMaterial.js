import * as THREE from 'three';
import { makeToonRamp } from './toonRamp.js';

const ramp = makeToonRamp();
export function makeGardenMaterial(color, { exempt = false } = {}) {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: ramp,
    userData: { gardenExempt: exempt },
  });
}
