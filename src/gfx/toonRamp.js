import * as THREE from 'three';

// Toon ramp: a 4x1 greyscale texture used as MeshToonMaterial.gradientMap. Nearest filtering gives hard light
// bands (cel shading). 64, 116, 178, 255 = band brightness (0-255); raise the first for lighter shadows.
export function makeToonRamp() {
  const data = new Uint8Array([64, 116, 178, 255]);
  const texture = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}
