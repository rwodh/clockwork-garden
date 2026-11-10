import './ui.css';

export function createUI(onMode, onBegin) {
  const app = document.querySelector('#app');
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `<div class="brand">A small world<strong>The Clockwork Garden</strong></div>
    <div class="counter">GARDEN · <b id="count">0 / 3</b></div>
    <div class="hint">A quiet place waiting to wake.</div>
    <nav class="modebar" aria-label="View mode"><button data-mode="story">Story</button><button data-mode="explore" class="active">Explore</button><button data-mode="interact">Interact</button></nav>`;
  app.append(overlay);
  for (const button of overlay.querySelectorAll('[data-mode]')) button.addEventListener('click', () => {
    onMode(button.dataset.mode);
    setMode(button.dataset.mode);
  });
  const loading = document.createElement('div');
  loading.className = 'loading';
  loading.innerHTML = '<div class="loading-card"><h1>The Clockwork Garden</h1><p>A little world, waiting</p><button>Begin</button></div>';
  app.append(loading);
  loading.querySelector('button').addEventListener('click', () => { loading.classList.add('hidden'); onBegin(); });
  function setMode(mode) {
    overlay.querySelectorAll('[data-mode]').forEach((item) => item.classList.toggle('active', item.dataset.mode === mode));
  }
  return {
    setCount(count) { overlay.querySelector('#count').textContent = `${count} / 3`; },
    hide() { loading.classList.add('hidden'); },
    setMode,
    setVisible(visible) { overlay.hidden = !visible; },
  };
}
