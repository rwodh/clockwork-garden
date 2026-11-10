import { applyInitialRepairs } from '../core/actions.js';

export const CHAPTERS = [
  { title: 'I · The Frozen Garden', duration: 22 },
  { title: 'II · The Windmill', duration: 26 },
  { title: 'III · The Fountain', duration: 26 },
  { title: 'IV · The Greenhouse', duration: 36 },
];

export function createStory({ state, actions, director, getTiko, ui, sky }) {
  let runToken = 0;
  let waiting = null;
  let elapsed = 0;

  function wait(seconds, token) {
    return new Promise((resolve) => { waiting = { remaining: seconds, resolve, token }; });
  }

  async function chapter(index, token) {
    if (token !== runToken) return false;
    state.chapter = index + 1;
    ui.showChapter(CHAPTERS[index].title, index);
    return true;
  }

  async function run(token, startAt) {
    const tiko = getTiko();
    if (!tiko) return;
    if (startAt <= 0) {
      await chapter(0, token);
      tiko.play('Sitting');
      await director.playShot({ dur: 8, pos: [[20, 16, 22], [15, 13, 17], [8, 10, 14], [-1, 10, 17]], look: [0, 1.5, 0], fov: [42, 42], ease: 'easeInOutCubic', blend: 0 });
      if (token !== runToken) return;
      await director.playShot({ dur: 5, pos: [[-1, 10, 17], [0, 6, 11], [1, 4.5, 8]], look: 'tiko', fov: [42, 39], ease: 'easeInOutCubic' });
      await tiko.playOnce('Standing');
      await tiko.playOnce('No');
      await wait(1, token);
      await tiko.walkTo([-2, 0, -0.4]);
    }

    if (token !== runToken) return;
    if (startAt <= 1) {
      await chapter(1, token);
      await director.playShot({ dur: 3, pos: [[-2, 4.5, 8], [-5.5, 4, 1], [-7, 4, -0.2]], look: 'tiko', fov: [39, 42] });
      const gearShot = director.playShot({ dur: 3.5, pos: [[-5.2, 2.4, 1.5], [-6.1, 2.1, 0.5], [-6.5, 2.2, 0.2]], look: [-7.5, 4.5, -2.2], fov: [42, 32], ease: 'easeInOutCubic' });
      await actions.repair(0);
      await gearShot;
      if (token !== runToken) return;
      await director.playShot({ dur: 6, pos: [[-8, 8, 4], [-12, 12, 1], [-14, 13, -2]], look: [-2, 1, -1], fov: [32, 42], ease: 'easeInOutCubic' });
    }

    if (token !== runToken) return;
    if (startAt <= 2) {
      await chapter(2, token);
      await director.playShot({ dur: 3, pos: [[-14, 13, -2], [0, 5, -8], [5, 3.5, -7]], look: [6.5, 0.7, -4], fov: [42, 38] });
      const waterShot = director.playShot({ dur: 4, pos: [[6, 4, -7], [7.5, 5, -5], [9, 7, -3]], look: [4, 0.4, -2], fov: [38, 42], ease: 'easeInOutCubic' });
      await actions.repair(1);
      await waterShot;
      if (token !== runToken) return;
      await tiko.playOnce('Jump');
      await director.playShot({ dur: 6, pos: [[10, 11, -1], [9, 13, 2], [6, 14, 5]], look: [3.5, 0.5, 2.5], fov: [42, 45], ease: 'easeInOutCubic' });
    }

    if (token !== runToken) return;
    if (startAt <= 3) {
      await chapter(3, token);
      // Greenhouse footprint is x -2..3, z 5.65..9.35, walls 2.8 high. Inside it the camera stays below
      // y 2.6 (in through the door, out through the open front) and only climbs once clear of the roof.
      await director.playShot({ dur: 3, pos: [[6, 14, 5], [3, 6.5, 12.6], [-0.6, 2.6, 11]], look: [0.5, 1.6, 7.5], fov: [45, 38] });
      await director.playShot({ dur: 3, pos: [[-0.6, 2.6, 11], [0.4, 2.3, 8.9], [1.7, 2.3, 7]], look: [0.5, 1.4, 7.5], fov: [38, 34], blend: 0.4 });
      const greenhouseShot = director.playShot({ dur: 4, pos: [[1.7, 2.3, 7], [2.3, 2.35, 8.7], [2.9, 3.2, 10.6], [3, 6, 12]], look: [0.5, 1.5, 7.5], fov: [34, 42] });
      await actions.repair(2);
      await greenhouseShot;
      if (token !== runToken) return;
      const finaleShot = director.playShot({ dur: 10, pos: [[3, 6, 12], [10, 11, 14], [17, 18, 20], [21, 20, 24]], look: [0, 1, 0], fov: [42, 46], ease: 'easeInOutCubic' });
      tiko.play('Dance');
      await finaleShot;
      await tiko.playOnce('Wave');
      ui.showClosing('The garden remembers.');
      await wait(3, token);
      if (token === runToken) {
        state.storyPlaying = false;
        actions.setMode('explore');
        ui.showHint('Explore', 'Take a moment to look around the garden.');
      }
    }
  }

  function start(startAt = 0) {
    stop();
    actions.resetWorld();
    if (startAt > 0) {
      const bits = [0, 1, 2].map((id) => id < startAt - 1 ? '1' : '0').join('');
      applyInitialRepairs(bits);
      sky?.setRestore(state.life.reduce((sum, value) => sum + value, 0) / 3);
    }
    actions.setMode('story');
    state.storyPlaying = true;
    elapsed = 0;
    const token = ++runToken;
    getTiko()?.setPaused(false);
    ui.setMode('story');
    run(token, startAt).catch((error) => { window.__cg?.errors.push(String(error)); state.storyPlaying = false; });
  }

  function pause() {
    if (state.mode !== 'story' || !state.storyPlaying) return;
    state.storyPlaying = false;
    getTiko()?.setPaused(true);
    ui.setPaused(true);
  }

  function resume() {
    if (state.mode !== 'story' || state.storyPlaying) return;
    state.storyPlaying = true;
    getTiko()?.setPaused(false);
    ui.setPaused(false);
  }

  function stop() {
    runToken++;
    if (waiting) { waiting.resolve(false); waiting = null; }
    director.cancel();
    state.storyPlaying = false;
    getTiko()?.setPaused(false);
  }

  function update(dt) {
    if (state.storyPlaying) elapsed += dt;
    if (state.storyPlaying && waiting) {
      waiting.remaining -= dt;
      if (waiting.remaining <= 0) { waiting.resolve(true); waiting = null; }
    }
  }

  return { start, jumpTo: (index) => start(Math.max(0, Math.min(3, index))), stop, pause, resume, update, chapters: CHAPTERS, get elapsed() { return elapsed; } };
}
