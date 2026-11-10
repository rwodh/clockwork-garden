import * as THREE from 'three';
import { state } from './core/state.js';
import { startLoop } from './core/loop.js';
import { updateTweens } from './core/tween.js';
import { configureActions, repair, finale, resetWorld, setMode, applyInitialRepairs, getActionStats } from './core/actions.js';
import { createIsland } from './world/island.js';
import { createVegetation } from './world/vegetation.js';
import { createMachines } from './world/machines.js';
import { createTiko } from './actors/tiko.js';
import { createExploreCamera } from './camera/explore.js';
import { createDirector } from './camera/director.js';
import { createPicking } from './interact/picking.js';
import { createStory } from './story/script.js';
import { createUI } from './ui/ui.js';
import { installDebug } from './ui/debug.js';
import { createSky } from './gfx/sky.js';
import { updateGardenUniforms } from './gfx/gardenMaterial.js';
import { COLORS, MACHINE_POSITIONS, WORK_SPOTS } from './config.js';

function createSparks(scene) {
  const count = 18;
  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const angle = i / count * Math.PI * 2;
    velocities[i * 3] = Math.cos(angle) * (1.2 + i % 3 * 0.24);
    velocities[i * 3 + 1] = 0.7 + (i % 5) * 0.32;
    velocities[i * 3 + 2] = Math.sin(angle) * (1.2 + i % 4 * 0.2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xffd36f, size: 0.16, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
  points.visible = false;
  scene.add(points);
  let age = 1;
  let origin = new THREE.Vector3();
  let burstCount = 0;
  return {
    burst(id) { burstCount++; origin = new THREE.Vector3(...WORK_SPOTS[id]); origin.y += 0.85; age = 0; points.visible = true; },
    clear() { age = 1; points.visible = false; },
    count() { return burstCount; },
    update(dt) {
      if (age >= 0.72) { points.visible = false; return; }
      age += dt;
      for (let i = 0; i < count; i++) {
        positions[i * 3] = origin.x + velocities[i * 3] * age;
        positions[i * 3 + 1] = origin.y + velocities[i * 3 + 1] * age - 2.4 * age * age;
        positions[i * 3 + 2] = origin.z + velocities[i * 3 + 2] * age;
      }
      geometry.attributes.position.needsUpdate = true;
      points.material.opacity = Math.max(0, 1 - age / 0.72);
    },
  };
}

const params = new URLSearchParams(location.search);
const scene = new THREE.Scene();
scene.background = new THREE.Color(COLORS.sky);
const sky = createSky(scene);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 500);
camera.position.set(21, 17, 24);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
document.querySelector('#app').prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xdce5e5, 0x5c5c59, 2.1));
const sun = new THREE.DirectionalLight(0xffefcf, 3.1);
sun.position.set(-9, 19, 11);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -18;
sun.shadow.camera.right = 18;
sun.shadow.camera.top = 18;
sun.shadow.camera.bottom = -18;
sun.shadow.bias = -0.00012;
sun.shadow.normalBias = 0.025;
scene.add(sun, sun.target);
createIsland(scene);
createVegetation(scene);
const machines = createMachines(scene);
const sparks = createSparks(scene);
const explore = createExploreCamera(camera, renderer);
let tiko = null;
const director = createDirector(camera, () => tiko);
let story;
const actions = {
  repair,
  finale,
  resetWorld,
  setMode(mode) {
    if (state.mode === 'story' && mode !== 'story') {
      explore.controls.target.copy(director.target);
      explore.controls.enabled = true;
      explore.controls.update();
    }
    setMode(mode);
    ui.setMode(mode);
  },
  stats: getActionStats,
};
const ui = createUI({
  onMode: (mode) => switchMode(mode),
  onBegin: () => {},
  onPause: () => state.storyPlaying ? story.pause() : story.resume(),
  onRestart: () => story.start(),
  onReset: () => { story.stop(); resetWorld(); switchMode('explore'); },
});
story = createStory({ state, actions, director, getTiko: () => tiko, ui });
const renderStats = { fps: 0 };
installDebug(state, actions, renderer, camera, renderStats);
window.__cg.machines = machines;
window.__cg.controls = explore.controls;
window.__cg.effects = { sparks };
window.__cg.sky = sky;
window.__cg.story = story;

function switchMode(mode) {
  if (mode === 'story') { story.start(); return; }
  story.stop();
  actions.setMode(mode);
  ui.setMode(mode);
  ui.showHint(mode === 'interact' ? 'Interact' : 'Explore', mode === 'interact' ? 'Choose a machine to help the garden.' : 'Take a moment to look around the garden.');
}

configureActions({
  workSpots: WORK_SPOTS,
  machinePositions: MACHINE_POSITIONS,
  sky,
  spark: sparks.burst,
  clearSparks: sparks.clear,
  onMode: (mode) => { explore.controls.enabled = mode !== 'story'; },
});
const interactables = machines.roots.map((root, id) => ({ id, root, label: ['Windmill', 'Fountain', 'Greenhouse'][id] }));
const picking = createPicking(camera, renderer.domElement, interactables, {
  getMode: () => state.mode,
  getBusy: () => state.busy,
  onHover: (label, root, event) => ui.setHover(label, event),
  onRepair: (id) => { repair(id).catch((error) => window.__cg.errors.push(String(error))); },
});
window.__cg.picking = picking;
const repaired = (params.get('repaired') ?? '').padEnd(3, '0');
applyInitialRepairs(repaired);
if (state.finaleDone) sky.setRestore(1);
if (params.get('mode') && ['story', 'explore', 'interact'].includes(params.get('mode')) && params.get('mode') !== 'story') actions.setMode(params.get('mode'));
ui.setMode(state.mode);
ui.showHint(state.mode === 'interact' ? 'Interact' : 'Explore', state.mode === 'interact' ? 'Choose a machine to help the garden.' : 'Take a moment to look around the garden.');
if (params.get('ui') === '0') ui.setVisible(false);
if (params.get('cam')) {
  const position = params.get('cam').split(',').map(Number);
  if (position.length === 3 && position.every(Number.isFinite)) camera.position.fromArray(position);
}

const tikoPromise = createTiko(scene, (progress) => ui.setLoadingProgress(progress));
let autoStoryStarted = false;
tikoPromise.then((loaded) => {
  tiko = loaded;
  window.__cg.tiko = loaded;
  configureActions({ tiko: loaded, workSpots: WORK_SPOTS, machinePositions: MACHINE_POSITIONS, sky, spark: sparks.burst, clearSparks: sparks.clear, onMode: (mode) => { explore.controls.enabled = mode !== 'story'; } });
  if (params.get('mode') === 'story' && !autoStoryStarted) { autoStoryStarted = true; story.start(); }
}).catch((error) => window.__cg.errors.push(String(error)));

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
if (params.get('autostart') === '1') ui.hide();
let fpsFrames = 0;
let fpsStarted = 0;
let firstFrameRendered = false;
startLoop((dt, time) => {
  updateTweens(dt);
  story.update(dt);
  tiko?.update(state.mode === 'story' && !state.storyPlaying ? 0 : dt);
  machines.update(dt, time, state.life);
  sparks.update(dt);
  sky.update(dt, time);
  director.update(dt, state.storyPlaying);
  if (state.mode !== 'story') explore.update();
  updateGardenUniforms(time, state);
  ui.setCount(state.repaired.filter(Boolean).length);
  if (fpsStarted === 0) fpsStarted = time;
  fpsFrames++;
  if (time - fpsStarted >= 1) {
    renderStats.fps = fpsFrames / (time - fpsStarted);
    fpsFrames = 0;
    fpsStarted = time;
  }
}, () => {
  renderer.render(scene, camera);
  if (!firstFrameRendered) {
    firstFrameRendered = true;
    tikoPromise.then(() => { window.__cg.ready = true; });
  }
});

addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  if (event.code === 'Space') { event.preventDefault(); if (state.mode === 'story') state.storyPlaying ? story.pause() : story.resume(); else story.start(); }
  else if (event.key === '1') switchMode('story');
  else if (event.key === '2') switchMode('explore');
  else if (event.key === '3') switchMode('interact');
  else if (event.key.toLowerCase() === 'r') { story.stop(); resetWorld(); switchMode('explore'); }
});
