// Single shared game state. Arrays are indexed by machine (0 windmill, 1 fountain, 2 greenhouse; 3 = finale wave).
export const state = {
  mode: 'explore',
  repaired: [false, false, false],
  busy: false,
  finaleDone: false,
  waveRadius: [0, 0, 0, 0],
  waveGlow: [0, 0, 0, 0],
  life: [0, 0, 0],
  storyPlaying: false,
  chapter: 0,
  // Fountain repair sequence: phase frozen -> spray -> fill -> complete -> done.
  // level 0..1 = water surface height, spray 0..1 = emitter strength, ring/glow drive the water shader.
  fountain: { phase: 'frozen', level: 0, spray: 0, ring: 0, glow: 0, history: [] },
};

const listeners = new Map();

export function on(event, listener) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(listener);
  return () => listeners.get(event)?.delete(listener);
}

export function emit(event, payload) {
  for (const listener of listeners.get(event) ?? []) listener(payload);
}
