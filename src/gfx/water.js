// Water shader for the pond and the fountain: a ShaderMaterial with a vertex-shader ripple, procedural highlights,
// a Fresnel edge and the same restoration-wave mask, so the water thaws from ice when the wave arrives.
import * as THREE from 'three';
import { gardenUniforms } from './gardenMaterial.js';

export function makeWaterMaterial(initialLife = 0) {
  // uRing (0..1): radius of the fountain's overflow ring as a fraction of the disc; uGlow: brief bright pulse.
  // Both stay 0 for the pond.
  const uniforms = { ...gardenUniforms, uLife: { value: initialLife }, uRing: { value: 0 }, uGlow: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    // Vertex: ripple offset sin(x*5 + t*2) * 0.025 (amplitude safe 0-0.06; t*2 = ripple speed), only when alive.
    vertexShader: `
      uniform float uTime;
      uniform float uLife;
      varying vec2 vUv;
      varying vec3 vWorldPosition;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(position.x * 5.0 + uTime * 2.0) * 0.025 * uLife;
        vec4 world = modelMatrix * vec4(p, 1.0);
        vWorldPosition = world.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    // Fragment: ice -> water colour by restoration, moving sine highlights (18 = stripe count, ^12 = sharpness),
    // Fresnel tint, wave rim, fountain overflow ring and glow. Alpha 0.76 (ice) to 0.9 (water).
    fragmentShader: `
      uniform float uTime;
      uniform float uLife;
      uniform vec3 uWaveCenter[4];
      uniform float uWaveRadius[4];
      uniform float uWaveGlow[4];
      uniform vec3 uRimColor;
      uniform float uRing;
      uniform float uGlow;
      varying vec2 vUv;
      varying vec3 vWorldPosition;
      varying vec3 vWorldNormal;
      void main() {
        float discR = length(vUv - 0.5) * 2.0; // 0 at the centre, 1 at the edge of the disc
        float ringFront = uRing * (1.0 - uRing) * 4.0 * (1.0 - smoothstep(0.0, 0.1, abs(discR - uRing)));
        float restored = 0.0;
        float rim = 0.0;
        for (int i = 0; i < 4; i++) {
          float d = distance(vWorldPosition.xz, uWaveCenter[i].xz);
          restored = max(restored, 1.0 - smoothstep(uWaveRadius[i] - 1.5, uWaveRadius[i], d));
          rim = max(rim, uWaveGlow[i] * (1.0 - smoothstep(0.0, 0.55, abs(d - uWaveRadius[i]))));
        }
        float aliveAmt = max(restored, uLife);
        float ripple = sin(vWorldPosition.x * 2.8 + uTime * 1.3) * cos(vWorldPosition.z * 3.1 - uTime * 1.1);
        float highlight = pow(max(0.0, sin((vUv.x + vUv.y) * 18.0 + ripple * 2.0 + uTime * 1.6)), 12.0) * aliveAmt;
        float fresnel = 1.0 - abs(dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPosition)));
        vec3 ice = vec3(0.61, 0.68, 0.70) + ripple * 0.012;
        vec3 water = vec3(0.19, 0.48, 0.58) + ripple * 0.055;
        vec3 color = mix(ice, water, aliveAmt) + highlight * vec3(0.42, 0.7, 0.74) + fresnel * aliveAmt * vec3(0.08, 0.16, 0.18) + uRimColor * rim
          + vec3(0.8, 0.95, 1.0) * ringFront * 0.85 + uRimColor * uGlow * (0.6 - 0.3 * discR);
        gl_FragColor = vec4(color, mix(0.76, 0.9, aliveAmt));
        #include <colorspace_fragment>
      }
    `,
  });
  return material;
}
