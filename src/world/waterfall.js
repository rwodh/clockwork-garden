import * as THREE from 'three';

// Procedural radial-gradient texture for the mist puffs (no image asset).
function makeMistTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,0.85)');
  gradient.addColorStop(0.5, 'rgba(255,255,255,0.28)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Waterfall: one plane with a procedural fragment shader (value-noise streaks scrolled down = flow), foam at the
// crest and the splash, plus 4 billboard mist sprites. Frozen ice until the garden is restored.
export function createWaterfall(scene) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uFlow: { value: 0 }, uRestore: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    // Fragment: two noise octaves (14x and 40x across) scroll with uFlow; deep/light/foam colours are RGB 0..1.
    fragmentShader: `
      uniform float uTime;
      uniform float uFlow;
      uniform float uRestore;
      varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p){
        vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main(){
        float y = vUv.y;
        // long vertical streaks falling with gravity; two octaves, the fine one faster
        float s1 = vnoise(vec2(vUv.x * 14.0, y * 2.2 + uFlow));
        float s2 = vnoise(vec2(vUv.x * 40.0 + 3.7, y * 6.0 + uFlow * 1.7));
        float streak = s1 * 0.6 + s2 * 0.4;
        float sides = smoothstep(0.0, 0.10, vUv.x) * (1.0 - smoothstep(0.90, 1.0, vUv.x));
        float crest = smoothstep(0.90, 1.0, y);
        float splash = (1.0 - smoothstep(0.0, 0.16, y)) * (0.55 + 0.45 * vnoise(vec2(vUv.x * 20.0 + uTime * 2.5, uTime * 3.0)));
        vec3 deep = vec3(0.03, 0.26, 0.46);
        vec3 light = vec3(0.30, 0.72, 0.92);
        vec3 foam = vec3(0.95, 1.0, 1.0);
        vec3 water = mix(deep, light, smoothstep(0.25, 0.85, streak));
        water = mix(water, foam, smoothstep(0.78, 0.95, streak) * 0.7);
        water = mix(water, foam, max(crest, splash));
        vec3 ice = mix(vec3(0.50, 0.56, 0.58), vec3(0.78, 0.83, 0.85), streak);
        vec3 color = mix(ice, water, uRestore);
        float alpha = sides * mix(0.78, 0.62 + 0.3 * streak, uRestore);
        alpha = max(alpha, sides * max(crest, splash) * 0.95 * uRestore);
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
  // Fall height in metres (safe 3-8).
  const HEIGHT = 5.6;
  // Hangs just outside the island rim (radius 14) at azimuth theta, facing outward.
  // Placement angle around the island (radians) and distance from the centre.
  const theta = 0.232;
  const rim = 14.06;
  // Width 4.2 m (safe 2-6).
  const waterfall = new THREE.Mesh(new THREE.PlaneGeometry(4.2, HEIGHT, 1, 1), material);
  waterfall.position.set(Math.sin(theta) * rim, -HEIGHT / 2 + 0.05, Math.cos(theta) * rim);
  waterfall.rotation.y = theta;
  waterfall.frustumCulled = false;
  waterfall.name = 'Waterfall';
  scene.add(waterfall);

  const mistTexture = makeMistTexture();
  const mist = [];
  for (let i = 0; i < 4; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTexture, transparent: true, depthWrite: false, opacity: 0 }));
    sprite.userData.phase = i / 4;
    sprite.userData.dx = (i - 1.5) * 0.9;
    scene.add(sprite);
    mist.push(sprite);
  }
  const base = new THREE.Vector3(waterfall.position.x, -HEIGHT + 0.2, waterfall.position.z);
  let lastTime = 0;
  let flow = 0;
  return {
    mesh: waterfall,
    material,
    update(time, life, finaleDone) {
      const dt = Math.max(0, Math.min(0.1, time - lastTime));
      lastTime = time;
      const restore = finaleDone ? 1 : life.reduce((sum, value) => sum + value, 0) / 3;
      // 1.15 = flow speed (safe 0.5-3).
      flow += dt * 1.15 * restore; // still ice until restored, then water accelerates
      material.uniforms.uTime.value = time;
      material.uniforms.uFlow.value = flow;
      material.uniforms.uRestore.value = restore;
      for (const sprite of mist) {
        // Mist: 0.22 = rise cycles per second, scale 1.5-3.7, peak opacity 0.42.
        const t = (time * 0.22 + sprite.userData.phase) % 1;
        sprite.position.set(
          base.x + Math.cos(theta) * sprite.userData.dx + Math.sin(theta) * (0.4 + t * 0.9),
          base.y + t * 1.8,
          base.z - Math.sin(theta) * sprite.userData.dx + Math.cos(theta) * (0.4 + t * 0.9),
        );
        sprite.scale.setScalar(1.5 + t * 2.2);
        sprite.material.opacity = Math.sin(t * Math.PI) * 0.42 * restore;
      }
    },
  };
}
