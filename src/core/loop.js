// Render loop on requestAnimationFrame. dt is clamped to 0.05 s so a tab switch does not cause a jump.
export function startLoop(update, render) {
  let previous = performance.now();
  function frame(now) {
    const frameTime = (now - previous) / 1000;
    const dt = Math.min(frameTime, 0.05);
    previous = now;
    update(dt, now / 1000, frameTime);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
