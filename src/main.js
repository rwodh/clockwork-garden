import * as THREE from 'three';
import { state } from './core/state.js';
import { startLoop } from './core/loop.js';
import { updateTweens } from './core/tween.js';
import { configureActions, repair, finale, resetWorld, setMode, applyInitialRepairs, getActionStats } from './core/actions.js';
import { createIsland } from './world/island.js';
import { createVegetation } from './world/vegetation.js';
import { createMachines } from './world/machines.js';
import { createCritters } from './world/critters.js';
import { createWaterfall } from './world/waterfall.js';
import { createTiko } from './actors/tiko.js';
import { createExploreCamera } from './camera/explore.js';
import { createDirector } from './camera/director.js';
import { createPicking } from './interact/picking.js';
import { createStory } from './story/script.js';
import { createUI } from './ui/ui.js';
import { installDebug } from './ui/debug.js';
import { createSky } from './gfx/sky.js';
import { updateGardenUniforms, gardenUniforms } from './gfx/gardenMaterial.js';
import { createRepairSparks, createFountainSpray, createPetalBurst } from './gfx/particles.js';
import { COLORS, MACHINE_POSITIONS, WORK_SPOTS } from './config.js';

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

scene.add(new THREE.HemisphereLight(0xeaf3ff, 0x6f7a62, 1.35));
const sun = new THREE.DirectionalLight(0xfff0d2, 2.5);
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
const vegetation = createVegetation(scene);
const machines = createMachines(scene);
const waterfall = createWaterfall(scene);
const sparks = createRepairSparks(scene, WORK_SPOTS);
const fountainSpray = createFountainSpray(machines.fountain);
const petals = createPetalBurst(scene);
const flowerPetals = createPetalBurst(scene, [-3.8, 0.8, 3.8]);
const critters = createCritters(scene, flowerPetals.burst);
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
  onChapter: (index) => story.jumpTo(index),
  onReset: () => { story.stop(); resetWorld(); switchMode('explore'); },
});
story = createStory({ state, actions, director, getTiko: () => tiko, ui, sky });
const renderStats = { fps: 0 };
const qualityState = { low: false, averageFrameTime: 0, slowSeconds: 0, windowSeconds: 0, windowFrames: 0, windowTotal: 0 };
function monitorQuality(frameTime) {
  qualityState.windowSeconds += frameTime;
  qualityState.windowTotal += frameTime;
  qualityState.windowFrames++;
  if (qualityState.windowSeconds >= 1) {
    qualityState.averageFrameTime = qualityState.windowTotal / qualityState.windowFrames;
    qualityState.slowSeconds = qualityState.averageFrameTime > 0.024 ? qualityState.slowSeconds + qualityState.windowSeconds : 0;
    qualityState.windowSeconds = 0;
    qualityState.windowFrames = 0;
    qualityState.windowTotal = 0;
    if (qualityState.slowSeconds >= 3 && !qualityState.low) {
      qualityState.low = true;
      renderer.setPixelRatio(1);
      renderer.setSize(innerWidth, innerHeight);
      vegetation.setGrassCount(2500);
    }
  }
}
installDebug(state, actions, renderer, camera, renderStats);
window.__cg.machines = machines;
window.__cg.controls = explore.controls;
window.__cg.effects = { sparks };
window.__cg.effects.petals = petals;
window.__cg.effects.flowerPetals = flowerPetals;
window.__cg.effects.fountainSpray = fountainSpray;
window.__cg.sky = sky;
window.__cg.story = story;
window.__cg.critters = critters;
window.__cg.waterfall = waterfall;
window.__cg.vegetation = vegetation;
window.__cg.quality = qualityState;
// Fountain sequence: phase ('frozen' | 'spray' | 'fill' | 'complete' | 'done'), level 0..1, history of phases.
Object.defineProperty(window.__cg, 'fountain', { get: () => state.fountain, enumerable: true });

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
  petals,
  onMode: (mode) => { explore.controls.enabled = mode !== 'story'; },
});
const interactables = [...machines.roots.map((root, id) => ({ id, root, label: ['Windmill', 'Fountain', 'Greenhouse'][id] })), ...critters.interactables];
const picking = createPicking(camera, renderer.domElement, interactables, {
  getMode: () => state.mode,
  getBusy: () => state.busy,
  onHover: (label, root, event) => ui.setHover(label, event),
  onRepair: (id) => { repair(id).catch((error) => window.__cg.errors.push(String(error))); },
  onReact: (id) => critters.react(id),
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
  configureActions({ tiko: loaded, workSpots: WORK_SPOTS, machinePositions: MACHINE_POSITIONS, sky, spark: sparks.burst, clearSparks: sparks.clear, petals, onMode: (mode) => { explore.controls.enabled = mode !== 'story'; } });
  if (params.get('mode') === 'story' && !autoStoryStarted) { autoStoryStarted = true; story.start(); }
}).catch((error) => window.__cg.errors.push(String(error)));

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(qualityState.low ? 1 : Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
if (params.get('autostart') === '1') ui.hide();
// Start-screen backdrop: the garden slowly orbits while a colour wave loops (freeze -> restore -> freeze).
// Drives shader uniforms only; game state is untouched, and it re-freezes when Begin is pressed.
const PREVIEW_RADIUS = 17;
const preview = { radius: 0, glow: 0 };
function updateStartPreview(dt, time) {
  const active = ui.isStartVisible();
  explore.controls.autoRotate = active;
  explore.controls.autoRotateSpeed = 0.9;
  if (active) {
    const t = time % 16;
    const ease = (k) => 1 - (1 - k) ** 3;
    if (t < 1.5) { preview.radius = 0; preview.glow = 0; }
    else if (t < 8) { const k = (t - 1.5) / 6.5; preview.radius = PREVIEW_RADIUS * ease(k); preview.glow = 1 - k * 0.7; }
    else if (t < 11.5) { preview.radius = PREVIEW_RADIUS; preview.glow = 0; }
    else if (t < 15) { preview.radius = PREVIEW_RADIUS * (1 - ease((t - 11.5) / 3.5)); preview.glow = 0; }
    else { preview.radius = 0; preview.glow = 0; }
  } else if (preview.radius > 0) {
    preview.radius = Math.max(0, preview.radius - dt * 30);
    preview.glow = 0;
  }
  sky.setPreview(preview.radius / PREVIEW_RADIUS);
  if (preview.radius > 0) {
    gardenUniforms.uWaveRadius.value[3] = Math.max(state.waveRadius[3], preview.radius);
    gardenUniforms.uWaveGlow.value[3] = Math.max(state.waveGlow[3], preview.glow);
  }
}
let fpsFrames = 0;
let fpsStarted = 0;
let firstFrameRendered = false;
let sceneTime = 0;
startLoop((dt, time, frameTime) => {
  monitorQuality(frameTime);
  // Story pause freezes the scene clock: repair tweens (incl. the fountain phases), Tiko and the spray.
  const sceneDt = state.mode === 'story' && !state.storyPlaying ? 0 : dt;
  sceneTime += sceneDt;
  updateTweens(sceneDt);
  story.update(dt);
  tiko?.update(sceneDt);
  machines.update(dt, time, state.life, state.fountain);
  fountainSpray.setLife(state.fountain.spray);
  fountainSpray.update(sceneTime);
  sparks.update(time);
  petals.update(time);
  flowerPetals.update(time);
  critters.update(dt, time, state.life);
  sky.update(dt, time);
  waterfall.update(time, state.life, state.finaleDone);
  director.update(dt, state.storyPlaying);
  if (state.mode !== 'story') explore.update();
  updateGardenUniforms(time, state);
  updateStartPreview(dt, time);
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
