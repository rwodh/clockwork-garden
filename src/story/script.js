import { applyInitialRepairs } from '../core/actions.js';
import { WORK_SPOTS } from '../config.js';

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

  // Wide tracking shot while Tiko walks to a machine's work spot: about 7.6 m from him, 4.2 m up,
  // FOV 46, aimed a little ahead of him so the path and the machine stay in frame. Ends on arrival.
  function follow(id) {
    return { dur: 12, min: 0.3, follow: { toward: WORK_SPOTS[id], back: 6.2, side: 1.4, height: 4.2, ahead: 2.6 }, fov: [0, 46], until: () => getTiko()?.currentAction() !== 'Walking' };
  }

  // Runs repair(id) (the same action Interact uses) while a chain of camera shots plays alongside it.
  // The chain is not awaited, so chapter timing is still set by repair(id) alone, exactly as before.
  // Once repair resolves the chain stops; the next awaited shot takes over with a blend.
  async function repairBeat(id, token, shots) {
    let alive = true;
    const repairing = actions.repair(id);
    (async () => {
      for (const spec of shots) {
        if (!alive || token !== runToken) return;
        await director.playShot(spec);
      }
    })();
    const ok = await repairing;
    alive = false;
    return ok;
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
      // Low behind Tiko, looking past him up at the dead sails.
      await director.playShot({ dur: 3, pos: [[1, 4.5, 8], [3.2, 3, 4.2], [3.3, 2.1, 2.4]], look: [-6.5, 1.5, -2.4], fov: [39, 44], ease: 'easeInOutCubic' });
      await repairBeat(0, token, [
        follow(0),
        // Brief push-in on the gear train while Tiko punches (SPEC: FOV 42 -> 32 feel, kept wider at 44 -> 34).
        { dur: 2.4, pos: [[-4.9, 2.1, 1.9], [-6.1, 1.7, 1.0]], look: [-7.3, 1.0, -1.9], fov: [44, 34], ease: 'easeInOutCubic', blend: 0.8 },
        // Pull back while the wave spreads, Tiko and the turning sails in frame.
        { dur: 4, pos: [[-6.1, 1.7, 1.0], [-4.6, 4.2, 4.6], [-5.2, 6.5, 7]], look: [-6.2, 2.2, -2.2], fov: [34, 42], ease: 'easeInOutCubic' },
      ]);
      if (token !== runToken) return;
      await director.playShot({ dur: 6, pos: [[-8, 8, 4], [-12, 12, 1], [-14, 13, -2]], look: [-2, 1, -1], fov: [42, 42], ease: 'easeInOutCubic', blend: 1.2 });
    }

    if (token !== runToken) return;
    if (startAt <= 2) {
      await chapter(2, token);
      // Down behind Tiko at the windmill, the route and the fountain ahead of him.
      await director.playShot({ dur: 3, pos: [[-14, 13, -2], [-13, 7.5, 1.6], [-11.6, 4.6, 0.6]], look: [-3, 1, -0.8], fov: [42, 46], ease: 'easeInOutCubic' });
      await repairBeat(1, token, [
        follow(1),
        // Close shot across the dry basin while Tiko works and the water rises.
        { dur: 3.6, pos: [[9.2, 2.1, -6.1], [8.7, 1.8, -5.6]], look: [5.4, 0.7, -3.3], fov: [44, 38], ease: 'easeInOutCubic', blend: 0.8 },
        // Rise as the overflow ring crosses the surface and the wave leaves the basin.
        { dur: 4.5, pos: [[8.7, 1.8, -5.6], [9.6, 4.6, -4.2], [10, 8, -1.6]], look: [5.4, 0.5, -2.6], fov: [38, 44], ease: 'easeInOutCubic' },
      ]);
      if (token !== runToken) return;
      await tiko.playOnce('Jump');
      // 4.5 s (was 6): repair(1) is 1.5 s longer with the fill/overflow phases, so chapter IV still starts on time.
      await director.playShot({ dur: 4.5, pos: [[10, 11, -1], [9, 13, 2], [6, 14, 5]], look: [3.5, 0.5, 2.5], fov: [44, 45], ease: 'easeInOutCubic', blend: 1 });
    }

    if (token !== runToken) return;
    if (startAt <= 3) {
      await chapter(3, token);
      // Greenhouse footprint is x -2..3, z 5.65..9.35, walls 2.8 high: no shot in this chapter passes over it
      // below the finale height (see the chapter 4 camera check in scripts/smoke.mjs).
      // Down behind Tiko at the fountain, the path to the greenhouse ahead.
      await director.playShot({ dur: 3, pos: [[6, 14, 5], [10, 9, -3], [8, 4.8, -8.6]], look: [3.4, 1, -0.4], fov: [45, 44], ease: 'easeInOutCubic' });
      await director.playShot({ dur: 3, pos: [[8, 4.8, -8.6], [7.3, 4.3, -7.8]], look: [2.6, 1.1, 1.6], fov: [44, 42], ease: 'easeInOutCubic' });
      await repairBeat(2, token, [
        follow(2),
        // Over Tiko's shoulder through the back glass at the dark interior as the lamp warms.
        { dur: 3, pos: [[3.6, 3.0, 0.2], [3.0, 2.6, 1.1]], look: [0.5, 1.2, 6.8], fov: [44, 40], ease: 'easeInOutCubic', blend: 0.8 },
        // Round the east side (never over the roof) to the finale start.
        { dur: 4, pos: [[3.0, 2.6, 1.1], [4.6, 3.2, 5.0], [4.8, 4.6, 9.4], [3, 6, 12]], look: [0.5, 1.5, 7.5], fov: [40, 42], ease: 'easeInOutCubic' },
      ]);
      if (token !== runToken) return;
      const finaleShot = director.playShot({ dur: 10, pos: [[3, 6, 12], [10, 11, 14], [17, 18, 20], [21, 20, 24]], look: [0, 1, 0], fov: [42, 46], ease: 'easeInOutCubic', blend: 1 });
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
