import * as THREE from 'three';
import { state } from './core/state.js';
import { startLoop } from './core/loop.js';
import { repair, finale, resetWorld, setMode, applyInitialRepairs } from './core/actions.js';
import { createIsland } from './world/island.js';
import { createVegetation } from './world/vegetation.js';
import { createMachines } from './world/machines.js';
import { createTiko } from './actors/tiko.js';
import { createExploreCamera } from './camera/explore.js';
import { createUI } from './ui/ui.js';
import { installDebug } from './ui/debug.js';
import { createSky } from './gfx/sky.js';
import { COLORS } from './config.js';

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
sun.position.set(-9, 19, 11); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -18; sun.shadow.camera.right = 18; sun.shadow.camera.top = 18; sun.shadow.camera.bottom = -18;
sun.shadow.bias = -0.00012; sun.shadow.normalBias = 0.025;
scene.add(sun, sun.target);
createIsland(scene);
createVegetation(scene);
createMachines(scene);
const explore = createExploreCamera(camera, renderer);
let ui;
const actions = {
  repair, finale, resetWorld,
  setMode(mode) { setMode(mode); ui?.setMode(mode); },
};
ui = createUI((mode) => actions.setMode(mode), () => {});
const renderStats = { fps: 0 };
installDebug(state, actions, renderer, camera, renderStats);

const repaired = (params.get('repaired') ?? '').padEnd(3, '0');
applyInitialRepairs(repaired);
if (params.get('mode') && ['story', 'explore', 'interact'].includes(params.get('mode'))) actions.setMode(params.get('mode'));
ui.setMode(state.mode);
if (params.get('ui') === '0') ui.setVisible(false);
if (params.get('cam')) {
  const position = params.get('cam').split(',').map(Number);
  if (position.length === 3 && position.every(Number.isFinite)) camera.position.fromArray(position);
}

const tikoPromise = createTiko(scene);
let tiko = null;
tikoPromise.then((loaded) => { tiko = loaded; window.__cg.tiko = loaded; });
let firstFrameRendered = false;
function resize() {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
if (params.get('autostart') === '1') ui.hide();
let fpsFrames = 0;
let fpsStarted = 0;
startLoop((dt, time) => {
  explore.update();
  sky.update(dt, time);
  tiko?.update(dt);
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
