// Audio engine: one AudioContext for the whole app, made on the first real user gesture (Begin, a click or a key),
// because browsers do not let a page start sound by itself (autoplay policy). Everything is synthesised.
//
//   music   ──► musicBus (0.12)   ┐
//   ambience ─► ambienceBus (0.5) ├─► master (= the AudioListener's gain) ─► compressor ─► speakers
//   effects ──► sfxBus (0.9)      ┘        positional sources: PannerNode ─► sfxBus
//   reverb (generated impulse) ─► master
//
// The engine reads the garden state every frame and turns changes into sound: a wave starting = chime, a new
// spark burst = punch clank, Tiko walking = footsteps, life[] = music layers, and so on. It never changes the
// state, the story timing or the visuals. Story pause ramps the master down and suspends the context; resume
// restores it. ?audio=0 disables everything (no context is ever created).
import * as THREE from 'three';
import { makeImpulse } from './dsp.js';
import { createMusic } from './music.js';
import { createAmbience } from './ambience.js';
import { createSfx } from './sfx.js';
import { windGust, windUniforms } from '../gfx/windField.js';
import { MACHINE_POSITIONS } from '../config.js';

// Bus levels. Music stays well below the effects (task: "peak level clearly below the effects").
const MASTER_LEVEL = 0.9;
// Measured in headless Chrome at the overview camera: music peak about 0.1, effects about 0.25 (more when near).
const BUS_LEVELS = { music: 0.12, ambience: 0.5, sfx: 0.9 };
// Tiko footstep spacing, metres of travel per step (safe 0.4-0.8).
const STEP_LENGTH = 0.55;

// waterfall (optional): { soundAnchor: Object3D, thaw: 0..1 } from world/waterfall.js, for its positional sound.
export function createAudio({ enabled, camera, state, machines, sparks, getTiko, wind, getSceneTime, waterfall = null }) {
  let ctx = null;
  let listener = null;
  let master = null;
  let buses = null;
  let analysers = null;
  let music = null;
  let ambience = null;
  let sfx = null;
  let muted = false;
  let pausedForStory = false;
  let suspendTimer = 0;
  let previous = null;
  let stepDistance = 0;
  const holds = { master: 0, music: 0, ambience: 0, sfx: 0 };
  const lastTikoPosition = new THREE.Vector3();
  const sample = { x: 0, z: 0, turbulence: 0, shelter: 0 };

  function build() {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    // three.js audio objects (AudioListener, PositionalAudio) share this context.
    THREE.AudioContext.setContext(ctx);
    listener = new THREE.AudioListener();
    camera.add(listener);
    master = listener.gain;
    master.gain.value = 0;
    // Gentle compressor as a safety limiter, then an analyser for levels().
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 10;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.25;
    master.disconnect();
    master.connect(compressor);
    const masterAnalyser = ctx.createAnalyser();
    masterAnalyser.fftSize = 1024;
    compressor.connect(masterAnalyser);
    masterAnalyser.connect(ctx.destination);
    buses = {};
    analysers = { master: masterAnalyser };
    for (const [name, level] of Object.entries(BUS_LEVELS)) {
      const bus = ctx.createGain();
      bus.gain.value = level;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      bus.connect(analyser);
      bus.connect(listener.getInput());
      buses[name] = bus;
      analysers[name] = analyser;
    }
    // Shared reverb: a ConvolverNode with an impulse response generated in code (no recorded room).
    const reverbIn = ctx.createGain();
    const reverb = ctx.createConvolver();
    reverb.buffer = makeImpulse(ctx);
    const reverbOut = ctx.createGain();
    reverbOut.gain.value = 0.35;
    reverbIn.connect(reverb).connect(reverbOut).connect(listener.getInput());
    music = createMusic(ctx, { output: buses.music, reverbSend: reverbIn });
    ambience = createAmbience(ctx, { output: buses.ambience, reverbSend: reverbIn });
    sfx = createSfx(ctx, { output: buses.sfx, reverbSend: reverbIn, listener, machines, camera, waterfall });
    previous = null;
    applyMaster(1.5);
  }

  // Master level: 0 when muted or paused, otherwise MASTER_LEVEL; fade time constant `fade` seconds.
  function applyMaster(fade = 0.08) {
    if (!ctx) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(muted || pausedForStory ? 0 : MASTER_LEVEL, ctx.currentTime, fade / 3);
  }

  // Called from user-gesture handlers. Creates the context only inside a real (trusted) gesture, so the browser
  // never logs an autoplay warning; a synthetic click (e.g. a test script) waits for the next real one.
  function unlock() {
    if (!enabled) return;
    if (ctx) { if (ctx.state === 'suspended' && !pausedForStory) ctx.resume().then(() => applyMaster()); return; }
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    build();
    ctx.resume();
  }

  function setMuted(value) {
    muted = Boolean(value);
    applyMaster();
    button?.setAttribute('aria-pressed', String(muted));
    if (button) button.textContent = muted ? 'Sound off' : 'Sound on';
  }

  // Mute toggle: a small button in the HUD and the M key. Remembered in a variable only (not stored).
  let button = null;
  if (enabled) {
    button = document.createElement('button');
    button.className = 'sound-toggle';
    button.setAttribute('aria-label', 'Toggle sound (M)');
    button.setAttribute('aria-pressed', 'false');
    button.textContent = 'Sound on';
    button.addEventListener('click', () => { unlock(); setMuted(!muted); });
    document.querySelector('.overlay')?.append(button);
    // Capture phase: runs before the page's own handlers, inside the gesture.
    addEventListener('pointerdown', unlock, true);
    // Hidden tab: no frames run, so the continuous sounds would hang on one level. Suspend until visible again.
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend();
      else if (!pausedForStory) ctx.resume().then(() => applyMaster());
    });
    addEventListener('keydown', (event) => {
      unlock();
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.key.toLowerCase() === 'm' && !event.ctrlKey && !event.metaKey && !event.altKey) setMuted(!muted);
    }, true);
  }

  // Story pause: fade out over ~0.1 s, then suspend the context (the audio clock stops, so scheduled music
  // waits too). Resume: restart the context and fade back in.
  function handlePause() {
    const paused = state.mode === 'story' && !state.storyPlaying;
    if (paused === pausedForStory) return;
    pausedForStory = paused;
    clearTimeout(suspendTimer);
    if (paused) {
      applyMaster(0.1);
      suspendTimer = setTimeout(() => { if (pausedForStory && ctx.state === 'running') ctx.suspend(); }, 300);
    } else {
      ctx.resume().then(() => applyMaster(0.3));
    }
  }

  // Snapshot of the state fields whose changes make sounds.
  function snapshot(tiko) {
    return {
      glow: [...state.waveGlow],
      life: [...state.life],
      anyRestored: state.repaired.some(Boolean) || state.finaleDone || state.waveRadius.some((value) => value > 0),
      finaleRadius: state.waveRadius[3],
      sparks: sparks.count(),
      walking: tiko?.currentAction() === 'Walking',
    };
  }

  function update(dt, sceneDt) {
    if (!ctx) return;
    handlePause();
    const tiko = getTiko();
    const current = snapshot(tiko);
    if (!previous || pausedForStory || ctx.state !== 'running') {
      previous = current;
      if (tiko) lastTikoPosition.copy(tiko.root.position);
      return;
    }
    const now = ctx.currentTime;
    // Edges: a wave started (glow jumps to 1), the finale started, the world was reset.
    const waveStarted = current.glow.map((value, index) => value - previous.glow[index] > 0.5);
    const finaleStarted = waveStarted[3] && !state.finaleDone;
    // Reset (or a chapter jump that removes the finale): the music returns to its frozen/waking state.
    const reset = (previous.anyRestored && !current.anyRestored) || (previous.finaleRadius > 0 && current.finaleRadius === 0);
    waveStarted.forEach((started, index) => { if (started) sfx.chime(now + 0.02, index === 3); });

    // Punch clank on every new spark burst (the sparks fire at the moment of each hit), at the nearest machine.
    if (current.sparks > previous.sparks && tiko) {
      const p = tiko.root.position;
      let nearest = 0;
      MACHINE_POSITIONS.forEach((m, index) => {
        if (Math.hypot(m[0] - p.x, m[2] - p.z) < Math.hypot(MACHINE_POSITIONS[nearest][0] - p.x, MACHINE_POSITIONS[nearest][2] - p.z)) nearest = index;
      });
      const m = MACHINE_POSITIONS[nearest];
      sfx.clank(now + 0.01, new THREE.Vector3(m[0], 1, m[2]));
    }

    // Footsteps: one per STEP_LENGTH metres travelled while the Walking clip plays (teleports are ignored).
    if (tiko) {
      const moved = tiko.root.position.distanceTo(lastTikoPosition);
      if (current.walking && moved < 0.5) {
        stepDistance += moved;
        if (stepDistance >= STEP_LENGTH) { stepDistance -= STEP_LENGTH; sfx.footstep(now + 0.01, tiko.root.position); }
      } else stepDistance = STEP_LENGTH * 0.6;
      lastTikoPosition.copy(tiko.root.position);
    }

    // Greenhouse door creak when its life starts to rise (door opens with life[2]); not on instant jumps.
    if (previous.life[2] < 0.02 && current.life[2] >= 0.02 && current.life[2] < 0.3) sfx.creak(now + 0.02);

    music.update(now, { life: current.life, finaleDone: state.finaleDone, finaleStarted, reset });
    // Wind: the same gust function the grass shader uses, at the listener's ground position, scene clock.
    const p = camera.position;
    wind.sample(p.x, p.z, sample);
    const warmth = Math.max(state.finaleDone ? 1 : 0, current.life.reduce((sum, value) => sum + value, 0) / 3);
    ambience.update(now, sceneDt, {
      gust: windGust(p.x, p.z, getSceneTime()),
      strength: windUniforms.uWindStrength.value,
      warmth,
      finaleDone: state.finaleDone,
    });
    sfx.update(now, sceneDt, {
      gearSpeed: machines.windmill.userData.gearSpeeds?.[0] ?? 0,
      water: Math.min(1, Math.max(state.fountain.spray, state.life[1])),
      waterfall: waterfall?.thaw ?? 0,
    });
    trackLevels();
    previous = current;
  }

  // Peak hold per bus since the last levels() call (sampled once per frame from the analysers).
  const buffer = new Float32Array(1024);
  function measure(analyser) {
    analyser.getFloatTimeDomainData(buffer);
    let peak = 0, sum = 0;
    for (const value of buffer) { const a = Math.abs(value); if (a > peak) peak = a; sum += value * value; }
    return { peak, rms: Math.sqrt(sum / buffer.length) };
  }
  function trackLevels() {
    for (const name of Object.keys(holds)) holds[name] = Math.max(holds[name], measure(analysers[name]).peak);
  }

  return {
    unlock,
    update,
    setMuted,
    // Test hooks (window.__cg.audio).
    hooks: {
      get state() { return enabled ? (ctx ? ctx.state : 'not-started') : 'disabled'; },
      get muted() { return muted; },
      get pausedForStory() { return pausedForStory; },
      setMuted,
      toggleMute: () => setMuted(!muted),
      // Current level (peak and RMS, linear 0..1) of each bus and the master, plus the peak held since the
      // previous call (the hold is reset by each call).
      levels() {
        if (!ctx) return null;
        const result = { now: {}, hold: { ...holds }, gains: { master: master.gain.value } };
        for (const name of Object.keys(holds)) { result.now[name] = measure(analysers[name]); holds[name] = 0; }
        for (const [name, bus] of Object.entries(buses)) result.gains[name] = bus.gain.value;
        return result;
      },
      get music() { return music && { mode: music.mode, notes: music.notes, swelling: music.swelling, swells: music.swells }; },
      get counts() { return sfx && { ...sfx.counts, chirps: ambience.chirps }; },
      get context() { return ctx; },
      get sources() { return sfx?.sources ?? null; },
    },
  };
}
