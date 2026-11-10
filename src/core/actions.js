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
    }
    state.repaired[id] = true;
    state.waveGlow[id] = 1;
    runtime.tiko.surprise?.();
    await Promise.all([
      tween(state.waveRadius, id, machineWaveRadius, 3.5, 'easeOutCubic'),
      tween(state.waveGlow, id, 0, 3.5, 'linear'),
      tween(state.life, id, 1, 2.5, 'easeOutCubic'),
    ]);
    if (!isCurrent(generation)) return false;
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
  if (state.repaired.every(Boolean)) {
    state.finaleDone = true;
    state.waveRadius[3] = 40;
  }
}
