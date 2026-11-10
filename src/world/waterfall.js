import * as THREE from 'three';

export function createWaterfall(scene) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uRestore: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uRestore;
      varying vec2 vUv;
      void main(){
        vec2 uv=vec2(vUv.x,fract(vUv.y+uTime*0.42));
        float bands=0.5+0.5*sin(uv.y*34.0+sin(uv.x*18.0)*2.2);
        float stream=smoothstep(0.3,0.95,bands);
        float edge=smoothstep(0.0,0.12,vUv.x)*(1.0-smoothstep(0.88,1.0,vUv.x));
        vec3 ice=vec3(0.62,0.70,0.73);
        vec3 water=vec3(0.20,0.63,0.73);
        vec3 color=mix(ice,water,uRestore)+stream*mix(vec3(0.05),vec3(0.23,0.35,0.34),uRestore);
        gl_FragColor=vec4(color,edge*(0.48+stream*0.36));
      }
    `,
  });
  const waterfall = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 5.3, 1, 1), material);
  waterfall.position.set(3.2, -1.9, 13.25);
  waterfall.frustumCulled = false;
  scene.add(waterfall);
  return {
    mesh: waterfall,
    material,
    update(time, life, finaleDone) {
      material.uniforms.uTime.value = time;
      material.uniforms.uRestore.value = finaleDone ? 1 : life.reduce((sum, value) => sum + value, 0) / 3;
    },
  };
}
