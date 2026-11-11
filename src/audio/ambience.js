// Ambience: the wind and, after the finale, birds.
// Wind = looping pink noise through two filters. Its volume and filter cutoff follow the same gust value that
// bends the grass (windGust() from gfx/windField.js, sampled at the listener on the scene clock), so a gust you
// see crossing the meadow is also heard. Frozen garden: a thin, cold band-pass whistle. Restored: a fuller,
// darker low-pass rush. Birds: short FM chirps (a sine whose pitch sweeps up while a second sine wobbles it).
import { makeNoiseBuffer, random, pick } from './dsp.js';

export function createAmbience(ctx, { output, reverbSend }) {
  const noise = makeNoiseBuffer(ctx, 4, true);
  const loop = (offset) => {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.start(ctx.currentTime, offset);
    return source;
  };
  // Cold layer: narrow band-pass (Q 3) in the 1.3-2.3 kHz region = thin whistle.
  const cold = ctx.createBiquadFilter();
  cold.type = 'bandpass';
  cold.Q.value = 3;
  cold.frequency.value = 1500;
  const coldGain = ctx.createGain();
  coldGain.gain.value = 0;
  loop(0).connect(cold).connect(coldGain).connect(output);
  // Warm layer: low-pass 300-1400 Hz = full, soft rush.
  const warm = ctx.createBiquadFilter();
  warm.type = 'lowpass';
  warm.Q.value = 0.7;
  warm.frequency.value = 500;
  const warmGain = ctx.createGain();
  warmGain.gain.value = 0;
  loop(1.7).connect(warm).connect(warmGain).connect(output);

  const birdBus = ctx.createGain();
  birdBus.gain.value = 1;
  birdBus.connect(output);
  const birdSend = ctx.createGain();
  birdSend.gain.value = 0.3;
  birdBus.connect(birdSend).connect(reverbSend);

  // One chirp: sine carrier sweeping f0 -> f1 (exponential), frequency-modulated by a 30-90 Hz sine (depth
  // 150-450 Hz), 50-130 ms long, panned somewhere in the stereo field.
  function chirp(t) {
    const length = random(0.05, 0.13);
    const f0 = random(2300, 3400);
    const carrier = ctx.createOscillator();
    carrier.frequency.setValueAtTime(f0, t);
    carrier.frequency.exponentialRampToValueAtTime(f0 * random(1.15, 1.6), t + length);
    const modulator = ctx.createOscillator();
    modulator.frequency.value = random(30, 90);
    const depth = ctx.createGain();
    depth.gain.value = random(150, 450);
    modulator.connect(depth).connect(carrier.frequency);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(random(0.05, 0.09), t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    const pan = ctx.createStereoPanner();
    pan.pan.value = random(-0.7, 0.7);
    carrier.connect(gain).connect(pan).connect(birdBus);
    for (const osc of [carrier, modulator]) { osc.start(t); osc.stop(t + length + 0.05); }
    carrier.onended = () => { for (const node of [carrier, modulator, depth, gain, pan]) node.disconnect(); };
  }

  let birdTimer = random(2, 5);
  let chirps = 0;
  return {
    // gust 0.35..1 (same as the grass), strength = uWindStrength, warmth 0 frozen .. 1 restored, dt = scene time.
    update(now, dt, { gust, strength, warmth, finaleDone }) {
      const g = Math.min(1, Math.max(0, (gust - 0.35) / 0.65));
      const level = (0.3 + 0.7 * g) * Math.min(2, strength);
      // Frozen: only the thin whistle, quieter. Restored: mostly the warm rush, a trace of whistle in gusts.
      coldGain.gain.setTargetAtTime(level * (0.22 * (1 - warmth) + 0.04 * warmth), now, 0.3);
      cold.frequency.setTargetAtTime(1300 + 1000 * g, now, 0.3);
      warmGain.gain.setTargetAtTime(level * 0.55 * warmth, now, 0.3);
      warm.frequency.setTargetAtTime(300 + 1100 * g, now, 0.3);
      // Birds only after the finale: a burst of 2-5 chirps every 5-14 s (scene time), never constant.
      if (!finaleDone) { birdTimer = random(2, 5); return; }
      birdTimer -= dt;
      if (birdTimer > 0) return;
      birdTimer = random(5, 14);
      let t = now + 0.05;
      const count = pick([2, 3, 3, 4, 5]);
      for (let i = 0; i < count; i++) { chirp(t); chirps++; t += random(0.1, 0.28); }
    },
    get chirps() { return chirps; },
  };
}
