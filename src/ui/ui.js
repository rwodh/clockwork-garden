import './ui.css';
import creditsText from '../../CREDITS.md?raw';
import { markdownToHtml } from './markdown.js';

// HTML/CSS overlay on top of the WebGL canvas: start screen, mode bar, story controls, chapter cards, hover label
// and credits panel. Plain DOM, no rendering.
export function createUI({ onMode, onBegin, onPause, onRestart, onReset, onChapter }) {
  const app = document.querySelector('#app');
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `<header class="brand">A small world<strong>The Clockwork Garden</strong></header>
    <div class="counter">GARDEN · <b id="count">0 / 3</b></div>
    <button class="reset" aria-label="Reset garden">Reset</button>
    <div class="hint" aria-live="polite">A quiet place waiting to wake.</div>
    <div class="chapter-card" aria-live="polite"><span></span></div>
    <nav class="storybar" aria-label="Story controls"><button data-story="toggle">Pause</button><button data-story="restart">Restart story</button><div class="chapter-dots" aria-label="Jump to chapter"><button data-chapter="0" aria-label="Frozen Garden"></button><button data-chapter="1" aria-label="Windmill"></button><button data-chapter="2" aria-label="Fountain"></button><button data-chapter="3" aria-label="Greenhouse"></button></div></nav>
    <nav class="modebar" aria-label="View mode"><button data-mode="story">Story</button><button data-mode="explore" class="active">Explore</button><button data-mode="interact">Interact</button></nav>
    <button class="credits-open">Credits</button>
    <div class="hover-label" aria-live="polite" hidden></div>
    <section class="credits-panel" aria-label="Credits" hidden><div class="credits-card"><button class="credits-close" aria-label="Close credits">×</button><div class="credits-body"></div></div></section>`;
  app.append(overlay);
  const loading = document.createElement('div');
  loading.className = 'loading';
  loading.innerHTML = '<div class="loading-card"><div class="loading-top"><p class="eyebrow">A wordless little story</p><h1>The Clockwork Garden</h1><p class="tagline">A small robot. A frozen world. Wake it up.</p></div><div class="loading-bottom"><p class="loading-status">Waking the garden…</p><div class="progress"><span></span></div><button disabled>Begin</button><p class="modes">Story · Explore · Interact</p></div></div>';
  app.append(loading);
  overlay.classList.add('before-start'); // HUD stays hidden behind the start screen
  const beginButton = loading.querySelector('button');
  const creditsPanel = overlay.querySelector('.credits-panel');
  // CREDITS.md stays the single source; rendered (escaped) to HTML for the panel.
  overlay.querySelector('.credits-body').innerHTML = markdownToHtml(creditsText);

  for (const button of overlay.querySelectorAll('[data-mode]')) button.addEventListener('click', () => onMode(button.dataset.mode));
  overlay.querySelector('[data-story="toggle"]').addEventListener('click', onPause);
  overlay.querySelector('[data-story="restart"]').addEventListener('click', onRestart);
  overlay.querySelectorAll('[data-chapter]').forEach((button) => button.addEventListener('click', () => onChapter(Number(button.dataset.chapter))));
  overlay.querySelector('.reset').addEventListener('click', onReset);
  const closeCredits = () => { creditsPanel.hidden = true; overlay.querySelector('.credits-open').focus(); };
  overlay.querySelector('.credits-open').addEventListener('click', () => { creditsPanel.hidden = false; overlay.querySelector('.credits-close').focus(); });
  overlay.querySelector('.credits-close').addEventListener('click', closeCredits);
  creditsPanel.addEventListener('click', (event) => { if (event.target === creditsPanel) closeCredits(); }); // click on the backdrop
  addEventListener('keydown', (event) => { if (event.key === 'Escape' && !creditsPanel.hidden) { event.preventDefault(); closeCredits(); } });
  beginButton.addEventListener('click', () => { loading.classList.add('hidden'); overlay.classList.remove('before-start'); onBegin(); });

  function setMode(mode) {
    overlay.querySelectorAll('[data-mode]').forEach((item) => item.classList.toggle('active', item.dataset.mode === mode));
    overlay.querySelector('.storybar').hidden = mode !== 'story';
    overlay.querySelector('.hint').hidden = mode === 'story'; // Story has its own chapter cards
  }

  function showChapter(title, index = -1) {
    const card = overlay.querySelector('.chapter-card');
    card.querySelector('span').textContent = title;
    card.classList.add('shown');
    overlay.querySelectorAll('[data-chapter]').forEach((button) => button.classList.toggle('active', Number(button.dataset.chapter) === index));
    clearTimeout(showChapter.timer);
    // 2800 ms = how long a chapter card stays on screen (safe 1500-5000).
    showChapter.timer = setTimeout(() => card.classList.remove('shown'), 2800);
  }

  return {
    setCount(count) { overlay.querySelector('#count').textContent = `${count} / 3`; },
    hide() { loading.classList.add('hidden'); overlay.classList.remove('before-start'); },
    isStartVisible() { return !loading.classList.contains('hidden'); },
    setMode,
    setVisible(visible) { overlay.hidden = !visible; },
    setLoadingProgress(ratio) {
      loading.querySelector('.progress span').style.width = `${Math.round(ratio * 100)}%`;
      if (ratio >= 1) { loading.querySelector('.loading-status').textContent = 'The garden is ready'; beginButton.disabled = false; }
    },
    showChapter,
    showClosing(title) { showChapter(title, -1); },
    showHint(mode, text) { overlay.querySelector('.hint').textContent = `${mode} · ${text}`; },
    setPaused(paused) { overlay.querySelector('[data-story="toggle"]').textContent = paused ? 'Resume' : 'Pause'; },
    setHover(label, event) {
      const node = overlay.querySelector('.hover-label');
      node.textContent = label ?? '';
      node.hidden = !label;
      if (label && event) { node.style.left = `${event.clientX}px`; node.style.top = `${event.clientY}px`; }
    },
  };
}
