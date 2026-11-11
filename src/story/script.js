// Story mode: a scripted, promise-based timeline of 4 chapters. Each step awaits a camera shot (spline path,
// look-at target, FOV) or a Tiko action. Repairs call the same repair(id) as Interact mode.
import { applyInitialRepairs } from '../core/actions.js';
import { WORK_SPOTS } from '../config.js';
import { WALKING_CLIP_SPEED } from '../actors/tiko.js';

// Chapter I: where Tiko walks after he stands up (x, y, z).
const CH1_WALK_TO = [-2, 0, -0.4];

// Chapter titles and nominal lengths in seconds (for the UI; real timing comes from the awaits in run()).
export const CHAPTERS = [
  { title: 'I · The Frozen Garden', duration: 22 },
  { title: 'II · The Windmill', duration: 26 },
  { title: 'III · The Fountain', duration: 26 },
  { title: 'IV · The Greenhouse', duration: 36 },
];

// Builds the timeline. runToken cancels a running timeline: every await checks it, so Restart or a chapter jump
// stops the old run cleanly.
export function createStory({ state, actions, director, getTiko, ui, sky }) {
  let runToken = 0;
  let waiting = null;
  let elapsed = 0;

  // Pausable wait that runs on the story clock.
  function wait(seconds, token) {
    return new Promise((resolve) => { waiting = { remaining: seconds, resolve, token }; });
  }

  // Wide tracking shot while Tiko walks to a machine's work spot: about 7.6 m from him, 4.2 m up,
  // FOV 46, aimed a little ahead of him so the path and the machine stay in frame. Ends on arrival.
  function follow(toward) {
    // back/side/height/ahead in metres, fov 46 (safe 38-55), dur 12 = maximum seconds.
    return { dur: 12, min: 0.3, follow: { toward, back: 6.2, side: 1.4, height: 4.2, ahead: 2.6 }, fov: [0, 46], until: () => getTiko()?.currentAction() !== 'Walking' };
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

  // Shot fields: dur = seconds (bigger = slower camera), pos = spline points (x, y, z), look = target point,
  // fov = [from, to] degrees (safe 30-60), ease = curve name, blend = seconds to blend from the previous shot.
  async function run(token, startAt) {
    const tiko = getTiko();
    if (!tiko) return;
    if (startAt <= 0) {
      await chapter(0, token);
      // Sitting is a 0.42 s sit-down clip: hold its last frame instead of looping it.
      tiko.pose('Sitting');
      // Chapter I opening: dur 7.5 s (safe 5-12; bigger = slower orbit).
      // Wide arc: 60 degrees of a 24 m circle, evenly spaced points and a sine ease (no speed spike).
      await director.playShot({ dur: 7.5, pos: [[-4.17, 14, 23.64], [2.09, 13.3, 23.91], [8.21, 12.6, 22.55], [13.77, 11.8, 19.66], [18.39, 11, 15.43]], look: [0, 1.2, 0.5], fov: [42, 42], ease: 'easeInOutSine', blend: 0 });
      if (token !== runToken) return;
      // dur 5 s (safe 3-8).
      // Crane down to a medium shot (7.8 m): Tiko full body, the windmill straight behind him.
      await director.playShot({ dur: 5, pos: [[18.39, 11, 15.43], [12, 6.5, 10], [6.6, 3, 4.6]], look: [-1.2, 2.2, 0.2], fov: [42, 42], ease: 'easeInOutCubic', blend: 1 });
      if (token !== runToken) return;
      // Slow drift while he stands, looks around and turns (not awaited; the follow shot takes over).
      director.playShot({ dur: 4.5, pos: [[6.6, 3, 4.6], [5.9, 2.8, 4.4]], look: [-1.2, 2.2, 0.2], fov: [42, 42], ease: 'easeInOutSine' });
      await tiko.playOnce('Standing', { timeScale: 0.5, fade: 0.2 }); // 0.42 s clip played over 0.84 s
      if (token !== runToken) return;
      await tiko.playOnce('No');
      if (token !== runToken) return;
      await tiko.face(CH1_WALK_TO, 3.5); // ~1.3 s turn toward the windmill before stepping off
      if (token !== runToken) return;
      const walkShot = director.playShot(follow(CH1_WALK_TO));
      await tiko.walkTo(CH1_WALK_TO, { speed: WALKING_CLIP_SPEED });
      await walkShot;
    }

    if (token !== runToken) return;
    if (startAt <= 1) {
      await chapter(1, token);
      // Low behind Tiko, looking past him up at the dead sails.
      // Starts where the chapter I follow shot ends and blends in (no cut on the chapter change or a chapter-dot jump).
      await director.playShot({ dur: 3, pos: [[3.7, 4.1, 2.6], [3.6, 3, 2.8], [3.3, 2.1, 2.4]], look: [-6.5, 1.5, -2.4], fov: [44, 44], ease: 'easeInOutCubic', blend: 1 });
      await repairBeat(0, token, [
        follow(WORK_SPOTS[0]),
        // Brief push-in on the gear train while Tiko punches (SPEC: FOV 42 -> 32 feel, kept wider at 44 -> 34).
        { dur: 2.4, pos: [[-4.9, 2.1, 1.9], [-6.1, 1.7, 1.0]], look: [-7.3, 1.0, -1.9], fov: [44, 34], ease: 'easeInOutCubic', blend: 0.8 },
        // Pull back while the wave spreads, Tiko and the turning sails in frame.
        { dur: 4, pos: [[-6.1, 1.7, 1.0], [-4.6, 4.2, 4.6], [-5.2, 6.5, 7]], look: [-6.2, 2.2, -2.2], fov: [34, 42], ease: 'easeInOutCubic' },
      ]);
      if (token !== runToken) return;
      // Chapter II end: rising pull-back over the windmill, 6 s.
      await director.playShot({ dur: 6, pos: [[-8, 8, 4], [-12, 12, 1], [-14, 13, -2]], look: [-2, 1, -1], fov: [42, 42], ease: 'easeInOutCubic', blend: 1.2 });
    }

    if (token !== runToken) return;
    if (startAt <= 2) {
      await chapter(2, token);
      // Down behind Tiko at the windmill, the route and the fountain ahead of him.
      await director.playShot({ dur: 3, pos: [[-14, 13, -2], [-13, 7.5, 1.6], [-11.6, 4.6, 0.6]], look: [-3, 1, -0.8], fov: [42, 46], ease: 'easeInOutCubic' });
      await repairBeat(1, token, [
        follow(WORK_SPOTS[1]),
        // Close shot across the dry basin while Tiko works and the water rises.
        { dur: 3.6, pos: [[9.2, 2.1, -6.1], [8.7, 1.8, -5.6]], look: [5.4, 0.7, -3.3], fov: [44, 38], ease: 'easeInOutCubic', blend: 0.8 },
        // Rise as the overflow ring crosses the surface and the wave leaves the basin.
        { dur: 4.5, pos: [[8.7, 1.8, -5.6], [9.6, 4.6, -4.2], [10, 8, -1.6]], look: [5.4, 0.5, -2.6], fov: [38, 44], ease: 'easeInOutCubic' },
      ]);
      if (token !== runToken) return;
      // Celebration clip after the fountain.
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
        follow(WORK_SPOTS[2]),
        // Over Tiko's shoulder through the back glass at the dark interior as the lamp warms.
        { dur: 3, pos: [[3.6, 3.0, 0.2], [3.0, 2.6, 1.1]], look: [0.5, 1.2, 6.8], fov: [44, 40], ease: 'easeInOutCubic', blend: 0.8 },
        // Round the east side (never over the roof) to the finale start.
        { dur: 4, pos: [[3.0, 2.6, 1.1], [4.6, 3.2, 5.0], [4.8, 4.6, 9.4], [3, 6, 12]], look: [0.5, 1.5, 7.5], fov: [40, 42], ease: 'easeInOutCubic' },
      ]);
      if (token !== runToken) return;
      // Finale: crane up and out over 10 s, FOV 42 -> 46, while Tiko dances.
      const finaleShot = director.playShot({ dur: 10, pos: [[3, 6, 12], [10, 11, 14], [17, 18, 20], [21, 20, 24]], look: [0, 1, 0], fov: [42, 46], ease: 'easeInOutCubic', blend: 1 });
      tiko.play('Dance');
      await finaleShot;
      await tiko.playOnce('Wave');
      // Closing title text.
      ui.showClosing('The garden remembers.');
      // 3 s hold on the closing card before switching to Explore.
      await wait(3, token);
      if (token === runToken) {
        state.storyPlaying = false;
        actions.setMode('explore');
        ui.showHint('Explore', 'Take a moment to look around the garden.');
      }
    }
  }

  // Start (or jump to) a chapter: reset the world, pre-restore earlier machines, run the timeline from there.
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

  // Pause freezes the scene clock (see main.js) and the animation mixer.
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

  // Stop: invalidate the current run and cancel any camera shot.
  function stop() {
    runToken++;
    if (waiting) { waiting.resolve(false); waiting = null; }
    director.cancel();
    state.storyPlaying = false;
    getTiko()?.setPaused(false);
  }

  // Advance the story clock and any pending wait().
  function update(dt) {
    if (state.storyPlaying) elapsed += dt;
    if (state.storyPlaying && waiting) {
      waiting.remaining -= dt;
      if (waiting.remaining <= 0) { waiting.resolve(true); waiting = null; }
    }
  }

  return { start, jumpTo: (index) => start(Math.max(0, Math.min(3, index))), stop, pause, resume, update, chapters: CHAPTERS, get elapsed() { return elapsed; } };
}
