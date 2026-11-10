import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tween } from '../core/tween.js';

export function createSky(scene) {
  const geometry = new THREE.SphereGeometry(180, 32, 20);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopFrozen: { value: new THREE.Color(0xa9bac0) },
      uBottomFrozen: { value: new THREE.Color(0xd1c9b8) },
      uTopWarm: { value: new THREE.Color(0x2f86d6) },
      uBottomWarm: { value: new THREE.Color(0xffd9a8) },
      uRestore: { value: 0 },
    },
    vertexShader: `varying vec3 vDirection; void main(){ vDirection=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uTopFrozen; uniform vec3 uBottomFrozen; uniform vec3 uTopWarm; uniform vec3 uBottomWarm; uniform float uRestore; varying vec3 vDirection; void main(){
 float h=smoothstep(-0.30,0.38,vDirection.y); vec3 cold=mix(uBottomFrozen,uTopFrozen,h); vec3 warm=mix(uBottomWarm,uTopWarm,h); gl_FragColor=vec4(mix(cold,warm,uRestore),1.0);
#include <colorspace_fragment>
}`,
  });
  const dome = new THREE.Mesh(geometry, material);
  dome.frustumCulled = false;
  scene.add(dome);

  const cloudMaterial = new THREE.MeshToonMaterial({ color: 0xf3f1ea, transparent: true, opacity: 0.9, depthWrite: false });
  const puffGeometry = [];
  for (let j = 0; j < 4; j++) {
    const geometry = new THREE.IcosahedronGeometry(1, 1);
    const position = new THREE.Vector3((j - 1.5) * 0.9, Math.sin(j * 2) * 0.16, Math.cos(j * 3) * 0.2);
    const scale = new THREE.Vector3(1.15, 0.45 + (j % 2) * 0.16, 0.66);
    geometry.applyMatrix4(new THREE.Matrix4().compose(position, new THREE.Quaternion(), scale));
    puffGeometry.push(geometry);
  }
  const cloudGeometry = mergeGeometries(puffGeometry);
  const clouds = new THREE.InstancedMesh(cloudGeometry, cloudMaterial, 12);
  clouds.frustumCulled = false;
  const cloudItems = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 12; i++) {
    const angle = i / 12 * Math.PI * 2;
    const radius = 23 + (i % 3) * 3;
    cloudItems.push({ angle, radius, height: -3 + (i % 4) * 0.55, speed: 0.002 + (i % 4) * 0.0003 });
    dummy.position.set(Math.cos(angle) * radius, -3 + (i % 4) * 0.55, Math.sin(angle) * radius);
    dummy.rotation.y = -angle; dummy.updateMatrix(); clouds.setMatrixAt(i, dummy.matrix);
  }
  clouds.instanceMatrix.needsUpdate = true;
  scene.add(clouds);
  const restore = { value: 0 };
  let preview = 0;
  return {
    setRestore(value) { restore.value = value; material.uniforms.uRestore.value = value; },
    restoreValue() { return restore.value; },
    setPreview(value) { preview = value; }, // start-screen colour-wave backdrop only; never touches story state
    restoreTo(value, seconds) {
      return tween(restore, 'value', value, seconds, 'easeOutCubic').then(() => {
        material.uniforms.uRestore.value = restore.value;
      });
    },
    update(_dt, time) {
    material.uniforms.uRestore.value = Math.max(restore.value, preview);
    cloudItems.forEach((item, index) => {
      const a = item.angle + time * item.speed;
      dummy.position.set(Math.cos(a) * item.radius, item.height, Math.sin(a) * item.radius);
      dummy.rotation.y = -a; dummy.updateMatrix(); clouds.setMatrixAt(index, dummy.matrix);
    });
    clouds.instanceMatrix.needsUpdate = true;
    },
  };
}
