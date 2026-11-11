// Installs the window.__cg test hooks: state, actions, camera, error log and render info (draw calls, triangles, fps).
export function installDebug(state, actions, renderer, camera, renderStats) {
  const errors = [];
  window.addEventListener('error', (event) => errors.push(`${event.message} at ${event.filename}:${event.lineno}:${event.colno}`));
  window.addEventListener('unhandledrejection', (event) => errors.push(String(event.reason)));
  window.__cg = {
    ready: false,
    errors,
    state,
    actions,
    camera,
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, fps: Math.round(renderStats.fps), pixelRatio: renderer.getPixelRatio() }),
    jump: () => Promise.reject(new Error('Story chapters are not implemented in milestone m1.')),
  };
}
