// Minimal tween system: animates one numeric property over time with an easing curve and returns a promise.
// It runs on the scene clock, so Story pause freezes it and Reset cancels it.
const activeTweens = new Set();
export const easing = {
  linear: (t) => t,
  easeOutCubic: (t) => 1 - (1 - t) ** 3,
  easeInOutCubic: (t) => t < 0.5 ? 4 * t ** 3 : 1 - ((-2 * t + 2) ** 3) / 2,
  easeOutBack: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
};

export function tween(target, key, to, seconds, ease = 'linear') {
  const from = target[key];
  let elapsed = 0;
  let resolve;
  const done = new Promise((r) => { resolve = r; });
  const item = { update(dt) {
    elapsed += dt;
    const t = Math.min(1, elapsed / Math.max(seconds, 0.001));
    target[key] = from + (to - from) * (easing[ease] ?? easing.linear)(t);
    if (t === 1) { activeTweens.delete(item); resolve(true); }
  }, cancel() { activeTweens.delete(item); resolve(false); } };
  activeTweens.add(item);
  return done;
}

export function updateTweens(dt) { for (const item of [...activeTweens]) item.update(dt); }
export function cancelTweens() { for (const item of [...activeTweens]) item.cancel(); }
