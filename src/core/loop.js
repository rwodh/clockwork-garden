export function startLoop(update, render) {
  let previous = performance.now();
  function frame(now) {
    const dt = Math.min((now - previous) / 1000, 0.05);
    previous = now;
    update(dt, now / 1000);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
