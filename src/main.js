// Entry point: builds the scene graph, lights, camera and renderer, wires the three modes (Story, Explore,
// Interact) to the shared repair(id) action, and runs the per-frame update -> render loop.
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
import { createHeartTree } from './world/heartTree.js';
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
import { createWindField } from './gfx/windField.js';
import { createPollen } from './gfx/pollen.js';
import { createAudio } from './audio/engine.js';
import { COLORS, MACHINE_POSITIONS, WORK_SPOTS } from './config.js';

// URL debug params (?mode, ?repaired, ?ui, ?cam, ?autostart, ?tree, ?wind, ?quality, ?audio) are read from here.
const params = new URLSearchParams(location.search);
const scene = new THREE.Scene();
// Fallback clear colour behind the sky dome (hex RGB).
scene.background = new THREE.Color(COLORS.sky);
// Gradient sky dome with the sun, fbm cloud layers, distant mini-islands and birds (see gfx/sky.js).
const sky = createSky(scene);
// Perspective projection: FOV 42 deg (safe 30-60; smaller = more zoomed in), near 0.1 m, far 500 m.
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 500);
// Start camera position (x, y, z) in metres. Keep its distance from the centre about 20-40 so the whole island fits.
camera.position.set(21, 17, 24);
// WebGL renderer with MSAA antialiasing.
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
// Pixel ratio capped at 1.5 for laptop GPUs (safe 1-2; higher = sharper but slower).
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
// Shadow mapping: the sun renders a depth map each frame; PCF filtering softens the shadow edges.
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// No tone mapping: toon colours are shown exactly as authored.
renderer.toneMapping = THREE.NoToneMapping;
document.querySelector('#app').prepend(renderer.domElement);

// Lighting. Hemisphere light: sky colour from above, ground bounce from below. Intensity 1.35 (safe 0.8-2).
scene.add(new THREE.HemisphereLight(0xeaf3ff, 0x6f7a62, 1.35));
// Directional sun: warm white, intensity 2.5 (safe 1.5-3.5). The only shadow-casting light.
const sun = new THREE.DirectionalLight(0xfff0d2, 2.5);
// Sun direction comes from this position (x, y, z); larger y = sun higher = shorter shadows.
sun.position.set(-9, 19, 11);
sun.castShadow = true;
// Shadow map resolution 2048 (1024 = softer and faster, 4096 = sharper and slower).
sun.shadow.mapSize.set(2048, 2048);
// Orthographic shadow camera box, +-18 m around the island (radius 14). Smaller = sharper but may clip shadows.
sun.shadow.camera.left = -18;
sun.shadow.camera.right = 18;
sun.shadow.camera.top = 18;
sun.shadow.camera.bottom = -18;
// Shadow bias fights shadow acne (striping). Change only in tiny steps.
sun.shadow.bias = -0.00012;
sun.shadow.normalBias = 0.025;
scene.add(sun, sun.target);
// The sun disc in the sky shader and the cloud lighting use the same direction as this light.
sky.setSunDirection(sun.position.clone().sub(sun.target.position));
// Wind field (see gfx/windField.js): computed once, sampled by vegetation shaders and the pollen.
// ?tree=0 also removes the Heart Tree from the field; ?wind=1 shows the debug arrows.
const wind = createWindField({ heartTree: params.get('tree') !== '0' });
if (params.get('wind') === '1') wind.showDebug(scene, gardenUniforms.uTime);
// Build the world: each create* call adds meshes to the scene graph.
createIsland(scene);
const vegetation = createVegetation(scene);
// Procedural heart tree at the crossroads (see world/heartTree.js); ?tree=0 skips it.
const heartTree = params.get('tree') === '0' ? null : createHeartTree(scene);
const machines = createMachines(scene);
// Stream, arcing fall, spray/mist/rainbow (see world/waterfall.js); uses the sky's sun direction and the wind field.
const waterfall = createWaterfall(scene, { sunDir: sky.uniforms.uSunDir, wind });
// GPU particle systems: repair sparks, fountain jet, petal bursts (see gfx/particles.js).
const sparks = createRepairSparks(scene, WORK_SPOTS);
const fountainSpray = createFountainSpray(machines.fountain);
const petals = createPetalBurst(scene);
// Second petal emitter at the flower patch, origin (x, y, z).
const flowerPetals = createPetalBurst(scene, [-3.8, 0.8, 3.8]);
const critters = createCritters(scene, flowerPetals.burst);
// Pollen drifting through the wind field (CPU advection, see gfx/pollen.js).
const pollen = createPollen(scene, wind);
// Bounded OrbitControls for Explore and Interact (see camera/explore.js).
const explore = createExploreCamera(camera, renderer);
let tiko = null;
// Camera director: scripted spline shots for Story mode (see camera/director.js).
const director = createDirector(camera, () => tiko);
let story;
// Action table shared by Story and the UI. repair(id) is the one repair routine for every mode.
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
// HTML overlay: start screen, mode bar, story bar, chapter cards, credits.
const ui = createUI({
  onMode: (mode) => switchMode(mode),
  // Begin is the user gesture that starts the AudioContext (browser autoplay policy).
  onBegin: () => audio.unlock(),
  onPause: () => state.storyPlaying ? story.pause() : story.resume(),
  onRestart: () => story.start(),
  onChapter: (index) => story.jumpTo(index),
  onReset: () => { story.stop(); resetWorld(); switchMode('explore'); },
});
// Story timeline (chapters I-IV), built on the director and repair(id).
story = createStory({ state, actions, director, getTiko: () => tiko, ui, sky });
const renderStats = { fps: 0 };
// Adaptive quality: if frames average over 24 ms (~42 fps) for 3 s, drop the pixel ratio and the grass count,
// and halve the pollen and the clouds. ?quality=high never drops; ?quality=low starts in low quality.
const qualityState = { low: false, locked: ['high', 'low'].includes(params.get('quality')), averageFrameTime: 0, slowSeconds: 0, windowSeconds: 0, windowFrames: 0, windowTotal: 0 };
function applyLowQuality() {
  qualityState.low = true;
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight);
  // Grass instances in low quality: 2500 (safe 1000-5000).
  vegetation.setGrassCount(2500);
  // Half the pollen.
  pollen.setLowQuality(true);
  // Half the clouds.
  sky.setLowQuality(true);
  // Half the waterfall spray and mist.
  waterfall.setLowQuality(true);
}
if (params.get('quality') === 'low') applyLowQuality();
function monitorQuality(frameTime) {
  qualityState.windowSeconds += frameTime;
  qualityState.windowTotal += frameTime;
  qualityState.windowFrames++;
  if (qualityState.windowSeconds >= 1) {
    qualityState.averageFrameTime = qualityState.windowTotal / qualityState.windowFrames;
    // 0.024 s = slow-frame threshold (safe 0.020-0.033).
    qualityState.slowSeconds = qualityState.averageFrameTime > 0.024 ? qualityState.slowSeconds + qualityState.windowSeconds : 0;
    qualityState.windowSeconds = 0;
    qualityState.windowFrames = 0;
    qualityState.windowTotal = 0;
    // 3 = seconds of slow frames before downgrading (safe 2-10).
    if (qualityState.slowSeconds >= 3 && !qualityState.low && !qualityState.locked) applyLowQuality();
  }
}
// Test hooks on window.__cg (used by scripts/smoke.mjs and the browser console).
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
window.__cg.heartTree = heartTree;
window.__cg.quality = qualityState;
// Wind: __cg.wind.sample(x, z), .gust(x, z, t), .uniforms.uWindStrength.value, .showDebug(__cg.scene) / .hideDebug().
window.__cg.wind = wind;
window.__cg.pollen = pollen;
// Procedural sound and music (src/audio/). ?audio=0 disables it; nothing is created before a user gesture.
const audio = createAudio({
  enabled: params.get('audio') !== '0',
  camera,
  state,
  machines,
  sparks,
  getTiko: () => tiko,
  wind,
  getSceneTime: () => sceneTime,
  waterfall,
});
window.__cg.audio = audio.hooks;
window.__cg.scene = scene;
window.__cg.uniforms = gardenUniforms;
// Fountain sequence: phase ('frozen' | 'spray' | 'fill' | 'complete' | 'done'), level 0..1, history of phases.
Object.defineProperty(window.__cg, 'fountain', { get: () => state.fountain, enumerable: true });

// Switch mode from UI buttons or keys; choosing Story restarts the timeline.
function switchMode(mode) {
  if (mode === 'story') { story.start(); return; }
  story.stop();
  actions.setMode(mode);
  ui.setMode(mode);
  ui.showHint(mode === 'interact' ? 'Interact' : 'Explore', mode === 'interact' ? 'Choose a machine to help the garden.' : 'Take a moment to look around the garden.');
}

// Give the shared repair(id) action its dependencies (work spots, sky, effects).
configureActions({
  workSpots: WORK_SPOTS,
  machinePositions: MACHINE_POSITIONS,
  sky,
  spark: sparks.burst,
  clearSparks: sparks.clear,
  petals,
  onMode: (mode) => { explore.controls.enabled = mode !== 'story'; },
});
// Clickable objects for raycast picking: 3 machines (repair) + 3 critters (small reactions).
const interactables = [...machines.roots.map((root, id) => ({ id, root, label: ['Windmill', 'Fountain', 'Greenhouse'][id] })), ...critters.interactables];
const picking = createPicking(camera, renderer.domElement, interactables, {
  getMode: () => state.mode,
  getBusy: () => state.busy,
  onHover: (label, root, event) => ui.setHover(label, event),
  onRepair: (id) => { repair(id).catch((error) => window.__cg.errors.push(String(error))); },
  onReact: (id) => critters.react(id),
});
window.__cg.picking = picking;
// ?repaired=101 style param: start with the chosen machines already restored.
const repaired = (params.get('repaired') ?? '').padEnd(3, '0');
applyInitialRepairs(repaired);
if (state.finaleDone) sky.setRestore(1);
if (params.get('mode') && ['story', 'explore', 'interact'].includes(params.get('mode')) && params.get('mode') !== 'story') actions.setMode(params.get('mode'));
ui.setMode(state.mode);
ui.showHint(state.mode === 'interact' ? 'Interact' : 'Explore', state.mode === 'interact' ? 'Choose a machine to help the garden.' : 'Take a moment to look around the garden.');
if (params.get('ui') === '0') ui.setVisible(false);
// ?cam=x,y,z overrides the start camera position.
if (params.get('cam')) {
  const position = params.get('cam').split(',').map(Number);
  if (position.length === 3 && position.every(Number.isFinite)) camera.position.fromArray(position);
}

// Load Tiko asynchronously (GLB); the start-screen progress bar follows the download.
const tikoPromise = createTiko(scene, (progress) => ui.setLoadingProgress(progress));
let autoStoryStarted = false;
tikoPromise.then((loaded) => {
  tiko = loaded;
  window.__cg.tiko = loaded;
  // Re-configure the actions now that Tiko exists.
  configureActions({ tiko: loaded, workSpots: WORK_SPOTS, machinePositions: MACHINE_POSITIONS, sky, spark: sparks.burst, clearSparks: sparks.clear, petals, onMode: (mode) => { explore.controls.enabled = mode !== 'story'; } });
  if (params.get('mode') === 'story' && !autoStoryStarted) { autoStoryStarted = true; story.start(); }
}).catch((error) => window.__cg.errors.push(String(error)));

// Keep the projection aspect ratio and canvas size in sync with the window.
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
// Final radius of the start-screen preview wave, metres (safe 10-25).
const PREVIEW_RADIUS = 17;
const preview = { radius: 0, glow: 0 };
function updateStartPreview(dt, time) {
  const active = ui.isStartVisible();
  explore.controls.autoRotate = active;
  // Start-screen orbit speed (OrbitControls units; safe 0.3-2, 0 = no spin).
  explore.controls.autoRotateSpeed = 0.9;
  if (active) {
    // 16 s loop: 1.5 s frozen, 6.5 s wave grows, 3.5 s hold, 3.5 s shrink. Change 16 together with the step times.
    const t = time % 16;
    const ease = (k) => 1 - (1 - k) ** 3;
    if (t < 1.5) { preview.radius = 0; preview.glow = 0; }
    else if (t < 8) { const k = (t - 1.5) / 6.5; preview.radius = PREVIEW_RADIUS * ease(k); preview.glow = 1 - k * 0.7; }
    else if (t < 11.5) { preview.radius = PREVIEW_RADIUS; preview.glow = 0; }
    else if (t < 15) { preview.radius = PREVIEW_RADIUS * (1 - ease((t - 11.5) / 3.5)); preview.glow = 0; }
    else { preview.radius = 0; preview.glow = 0; }
  } else if (preview.radius > 0) {
    // 30 = how fast the preview wave collapses after Begin, metres per second.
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
// Main loop: update everything with dt (seconds), then render. Animation is time-based, not frame-based.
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
  pollen.update(sceneDt, sceneTime, renderer.domElement.height);
  // Clouds, mini-islands and birds run on the scene clock; the camera is needed to depth-sort the clouds.
  sky.update(sceneDt, sceneTime, camera, state.finaleDone);
  // Sound follows the state (read only); it suspends itself while Story is paused.
  audio.update(dt, sceneDt);
  // Scene clock: the fall, spray and mist stop while Story is paused (was wall-clock time before).
  waterfall.update(sceneDt, sceneTime, renderer.domElement.height);
  director.update(dt, state.storyPlaying);
  if (state.mode !== 'story') explore.update();
  // Push the restoration-wave state into the shared shader uniforms. uTime is the scene clock, so wind, water
  // ripples and everything else that reads it stand still while Story is paused.
  updateGardenUniforms(sceneTime, state);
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

// Keyboard: Space play/pause, 1/2/3 switch mode, R reset.
addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  if (event.code === 'Space') { event.preventDefault(); if (state.mode === 'story') state.storyPlaying ? story.pause() : story.resume(); else story.start(); }
  else if (event.key === '1') switchMode('story');
  else if (event.key === '2') switchMode('explore');
  else if (event.key === '3') switchMode('interact');
  else if (event.key.toLowerCase() === 'r') { story.stop(); resetWorld(); switchMode('explore'); }
});
