import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function createSky(scene) {
  const geometry = new THREE.SphereGeometry(180, 32, 20);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTop: { value: new THREE.Color(0xa9bac0) }, uBottom: { value: new THREE.Color(0xd1c9b8) } },
    vertexShader: `varying vec3 vDirection; void main(){ vDirection=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uTop; uniform vec3 uBottom; varying vec3 vDirection; void main(){ float h=smoothstep(-0.42,0.68,vDirection.y); gl_FragColor=vec4(mix(uBottom,uTop,h),1.0); }`,
  });
  const dome = new THREE.Mesh(geometry, material);
  dome.frustumCulled = false;
  scene.add(dome);

  const cloudMaterial = new THREE.MeshToonMaterial({ color: 0xc8cfca, transparent: true, opacity: 0.76, depthWrite: false });
  const cloudGeometry = new THREE.IcosahedronGeometry(1, 1);
  const clouds = [];
  for (let i = 0; i < 12; i++) {
    const cloud = new THREE.Group();
    const lumps = 3 + i % 3;
    const puffGeometry = [];
    for (let j = 0; j < lumps; j++) {
      const geometry = cloudGeometry.clone();
      const position = new THREE.Vector3((j - (lumps - 1) / 2) * 0.9, Math.sin(j * 2) * 0.16, Math.cos(j * 3) * 0.2);
      const scale = new THREE.Vector3(1.15, 0.45 + (j % 2) * 0.16, 0.66);
      geometry.applyMatrix4(new THREE.Matrix4().compose(position, new THREE.Quaternion(), scale));
      puffGeometry.push(geometry);
    }
    cloud.add(new THREE.Mesh(mergeGeometries(puffGeometry), cloudMaterial));
    const angle = i / 12 * Math.PI * 2;
    const radius = 23 + (i % 3) * 3;
    cloud.position.set(Math.cos(angle) * radius, -3 + (i % 4) * 0.55, Math.sin(angle) * radius);
    cloud.rotation.y = -angle;
    scene.add(cloud);
    clouds.push({ cloud, angle, radius, speed: 0.002 + (i % 4) * 0.0003 });
  }
  return { update(_dt, time) {
    for (const item of clouds) {
      const a = item.angle + time * item.speed;
      item.cloud.position.x = Math.cos(a) * item.radius;
      item.cloud.position.z = Math.sin(a) * item.radius;
    }
  } };
}
