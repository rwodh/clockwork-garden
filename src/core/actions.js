import { state } from './state.js';
import { cancelTweens } from './tween.js';

// These public actions are expanded in milestone m2 after its visual and actor systems are in place.
export async function repair(_id) { return false; }
export async function finale() { return false; }

export function resetWorld() {
  cancelTweens();
  state.repaired.fill(false);
  state.waveRadius.fill(0);
  state.waveGlow.fill(0);
  state.life.fill(0);
  state.busy = false;
  state.finaleDone = false;
  state.storyPlaying = false;
  state.chapter = 0;
}

export function setMode(mode) {
  if (['story', 'explore', 'interact'].includes(mode)) state.mode = mode;
}

export function applyInitialRepairs(bits) {
  for (let i = 0; i < 3; i++) {
    const restored = bits[i] === '1';
    state.repaired[i] = restored;
    state.life[i] = restored ? 1 : 0;
  }
}
