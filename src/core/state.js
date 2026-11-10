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
