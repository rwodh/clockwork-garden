import { state } from './state.js';
import { cancelTweens, tween } from './tween.js';

const machineWaveRadius = 9.5;
let runtime = {};
let actionGeneration = 0;
const stats = { repairs: [0, 0, 0], finaleStarts: 0 };

export function getActionStats() {
  return { repairs: [...stats.repairs], finaleStarts: stats.finaleStarts };
}

export function configureActions(context) {
  runtime = context;
}

function isCurrent(generation) {
  return generation === actionGeneration;
}

export async function repair(id) {
  if (!Number.isInteger(id) || id < 0 || id > 2 || state.repaired[id] || state.busy) return false;
  stats.repairs[id]++;
  const generation = actionGeneration;
  state.busy = true;
  try {
    if (!await runtime.tiko.walkTo(runtime.workSpots[id]) || !isCurrent(generation)) return false;
    await runtime.tiko.face(runtime.machinePositions[id]);
    if (!isCurrent(generation)) return false;
    for (let hit = 0; hit < 2; hit++) {
      await runtime.tiko.playOnce('Punch');
      if (!isCurrent(generation)) return false;
      runtime.spark?.(id);
      // Fountain SPRAY: the first hit starts the jet; it builds while Tiko lands the second.
      if (id === 1 && hit === 0) {
        setFountainPhase('spray');
        tween(state.fountain, 'spray', 1, 0.9, 'easeOutCubic');
      }
    }
    if (id === 1 && !await fountainFillAndOverflow(generation)) return false;
    state.repaired[id] = true;
    state.waveGlow[id] = 1;
    runtime.tiko.surprise?.();
    await Promise.all([
      tween(state.waveRadius, id, machineWaveRadius, 3.5, 'easeOutCubic'),
      tween(state.waveGlow, id, 0, 3.5, 'linear'),
      tween(state.life, id, 1, 2.5, 'easeOutCubic'),
    ]);
    if (!isCurrent(generation)) return false;
    if (id === 1) setFountainPhase('done');
    await runtime.tiko.playOnce('ThumbsUp');
    if (!isCurrent(generation)) return false;
    state.busy = false;
    if (state.repaired.every(Boolean) && !state.finaleDone) await finale();
    return true;
  } catch (error) {
    if (isCurrent(generation)) state.busy = false;
    throw error;
  } finally {
    if (isCurrent(generation) && state.busy) state.busy = false;
  }
}

function setFountainPhase(phase) {
  state.fountain.phase = phase;
  state.fountain.history.push(phase);
}

function setFountain(restored) {
  const fountain = state.fountain;
  fountain.phase = restored ? 'done' : 'frozen';
  fountain.level = restored ? 1 : 0;
  fountain.spray = restored ? 1 : 0;
  fountain.ring = 0;
  fountain.glow = 0;
  fountain.history.length = 0;
}

// Fountain FILL then COMPLETE. All timing is tweens, i.e. the scene clock (paused with Story, cancelled by Reset).
// FILL: the water surface rises from the basin floor to just under the rim (eased).
// COMPLETE: an overflow ring runs from the centre to the rim with a brief glow (water shader uniforms);
// the shared restoration wave starts once the ring is part-way out, so the beat only grows by ~1.5 s.
async function fountainFillAndOverflow(generation) {
  const fountain = state.fountain;
  setFountainPhase('fill');
  if (!await tween(fountain, 'level', 1, 1.1, 'easeInOutCubic') || !isCurrent(generation)) return false;
  setFountainPhase('complete');
  tween(fountain, 'glow', 1, 0.15, 'easeOutCubic').then((ok) => ok && tween(fountain, 'glow', 0, 1.1, 'linear'));
  if (!await tween(fountain, 'ring', 0.45, 0.4, 'linear') || !isCurrent(generation)) return false;
  tween(fountain, 'ring', 1, 0.5, 'linear');
  return true;
}

export async function finale() {
  if (state.finaleDone || state.busy) return false;
  stats.finaleStarts++;
  const generation = actionGeneration;
  state.busy = true;
  state.waveGlow[3] = 1;
  runtime.petals?.burst();
  runtime.tiko.play('Dance');
  try {
    await Promise.all([
      tween(state.waveRadius, 3, 40, 5, 'easeOutCubic'),
      tween(state.waveGlow, 3, 0, 5, 'linear'),
      runtime.sky?.restoreTo(1, 5) ?? Promise.resolve(),
    ]);
    if (!isCurrent(generation)) return false;
    state.finaleDone = true;
    state.busy = false;
    runtime.tiko.expression?.('Neutral');
    return true;
  } catch (error) {
    if (isCurrent(generation)) state.busy = false;
    throw error;
  }
}

export function resetWorld() {
  actionGeneration++;
  cancelTweens();
  state.repaired.fill(false);
  state.waveRadius.fill(0);
  state.waveGlow.fill(0);
  state.life.fill(0);
  state.busy = false;
  state.finaleDone = false;
  state.storyPlaying = false;
  state.chapter = 0;
  setFountain(false);
  runtime.tiko?.reset();
  runtime.sky?.setRestore(0);
  runtime.clearSparks?.();
  runtime.petals?.clear();
  stats.repairs.fill(0);
  stats.finaleStarts = 0;
}

export function setMode(mode) {
  if (['story', 'explore', 'interact'].includes(mode)) state.mode = mode;
  runtime.onMode?.(state.mode);
}

export function applyInitialRepairs(bits) {
  for (let i = 0; i < 3; i++) {
    const restored = bits[i] === '1';
    state.repaired[i] = restored;
    state.life[i] = restored ? 1 : 0;
    state.waveRadius[i] = restored ? machineWaveRadius : 0;
    state.waveGlow[i] = 0;
  }
  setFountain(state.repaired[1]); // finished state, no animation
  if (state.repaired.every(Boolean)) {
    state.finaleDone = true;
    state.waveRadius[3] = 40;
  }
}
