// Synthesised effects. Positional (THREE.PositionalAudio on the machine, fed by procedural nodes through
// setNodeSource): windmill gear ticks, fountain water and droplets, greenhouse door creak. A PannerNode applies
// distance attenuation (inverse law, refDistance 4, rolloff 1.5) and HRTF panning from the camera's listener.
// Also positional: the waterfall (rumble + hiss), anchored on the fall, silent while frozen.
// Not positional (but panned and attenuated by distance in code): Tiko's footsteps and the punch clank.
// The restoration chime is a global cue, not attenuated.
import * as THREE from 'three';
import { makeNoiseBuffer, noiseBurst, tone, random, distanceGain, midiToHz } from './dsp.js';

// Distance model for the positional sources (task: refDistance about 4, rolloff about 1.5).
const REF_DISTANCE = 4;
const ROLLOFF = 1.5;

export function createSfx(ctx, { output, reverbSend, listener, machines, camera, waterfall = null }) {
  const noise = makeNoiseBuffer(ctx, 2, false);
  const chimeSend = ctx.createGain();
  chimeSend.gain.value = 0.6;
  chimeSend.connect(reverbSend);

  // A PositionalAudio child of a machine group at a local offset, playing a GainNode we feed with synthesis.
  function positional(root, offset, ref = REF_DISTANCE, rolloff = ROLLOFF) {
    const audio = new THREE.PositionalAudio(listener);
    audio.name = 'sound';
    audio.position.fromArray(offset);
    audio.setRefDistance(ref);
    audio.setRolloffFactor(rolloff);
    audio.setDistanceModel('inverse');
    // Route through the effects bus instead of straight into the listener, so the effects volume applies.
    audio.gain.disconnect();
    audio.gain.connect(output);
    const input = ctx.createGain();
    audio.setNodeSource(input);
    root.add(audio);
    return { audio, input };
  }
  // Windmill: at the gear train on the tower front. Fountain: above the basin. Greenhouse: at the door hinge.
  const windmill = positional(machines.windmill, [0, 0.8, 1.12]);
  const fountain = positional(machines.fountain, [0, 0.7, 0]);
  const greenhouse = positional(machines.greenhouse, [-0.48, 1.2, 1.74]);

  // Fountain water: looping noise through a wide band-pass, level follows the fountain's life and spray.
  const water = ctx.createBufferSource();
  water.buffer = noise;
  water.loop = true;
  const waterFilter = ctx.createBiquadFilter();
  waterFilter.type = 'bandpass';
  waterFilter.frequency.value = 1400;
  waterFilter.Q.value = 0.7;
  const waterGain = ctx.createGain();
  waterGain.gain.value = 0;
  water.connect(waterFilter).connect(waterGain).connect(fountain.input);
  water.start();

  // Waterfall: a low rumble (pink noise, low-pass 180 Hz) and a hiss (white noise, 2-7 kHz band), on the fall.
  // A bigger source than a machine, so it carries further: refDistance 6, rolloff 1.2. Level = thaw at the lip.
  let fallGain = null;
  let falls = null;
  if (waterfall) {
    falls = positional(waterfall.soundAnchor, [0, 0, 0], 6, 1.2);
    fallGain = ctx.createGain();
    fallGain.gain.value = 0;
    fallGain.connect(falls.input);
    const pink = makeNoiseBuffer(ctx, 3, true);
    const layer = (buffer, offset, type, freq, q, level) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = level;
      source.connect(filter).connect(gain).connect(fallGain);
      source.start(ctx.currentTime, offset);
      return filter;
    };
    layer(pink, 0.4, 'lowpass', 180, 0.7, 1.4);
    layer(noise, 0.9, 'bandpass', 4000, 0.45, 0.35);
  }

  const counts = { footsteps: 0, clanks: 0, chimes: 0, droplets: 0, ticks: 0, creaks: 0 };
  const listenerPosition = new THREE.Vector3();
  const right = new THREE.Vector3();
  const toSound = new THREE.Vector3();

  // Gain and stereo pan for a non-positional sound at a world point (same inverse law, pan from the camera's
  // right vector).
  function placed(point, ref = REF_DISTANCE, rolloff = ROLLOFF) {
    camera.getWorldPosition(listenerPosition);
    toSound.copy(point).sub(listenerPosition);
    const distance = toSound.length();
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.9, Math.min(0.9, toSound.dot(right) / Math.max(distance, 0.001)));
    pan.connect(output);
    setTimeout(() => pan.disconnect(), 3000);
    return { gain: distanceGain(distance, ref, rolloff), node: pan };
  }

  // Footstep: a low-passed noise tick and a 70-110 Hz thump, both under 0.1 s. Soft.
  function footstep(t, point) {
    const { gain, node } = placed(point);
    noiseBurst(ctx, noise, node, t, { peak: 0.3 * gain, decay: 0.06, type: 'lowpass', freq: random(450, 750), q: 0.8 });
    tone(ctx, node, t, { freq: random(70, 110), peak: 0.22 * gain, attack: 0.004, decay: 0.07 });
    counts.footsteps++;
  }
  // Punch clank: a noise burst through a resonant band-pass (the hit) plus four inharmonic sine partials (the ring
  // of a metal plate), each decaying at its own rate. Attenuated more gently (ref 8, rolloff 1) so a click in
  // Interact is still heard from the overview camera.
  function clank(t, point) {
    const { gain, node } = placed(point, 8, 1);
    noiseBurst(ctx, noise, node, t, { peak: 0.75 * gain, decay: 0.06, type: 'bandpass', freq: random(2100, 2700), q: 6 });
    const base = random(0.97, 1.03);
    [[520, 0.22, 0.55], [1340, 0.16, 0.38], [2210, 0.1, 0.26], [3170, 0.07, 0.16]].forEach(([freq, peak, decay]) => {
      tone(ctx, node, t, { freq: freq * base, peak: peak * gain, attack: 0.002, decay });
    });
    counts.clanks++;
  }
  // Sparkle chime: a quick rising pentatonic arpeggio of bell tones (partials 1 and 2.76), with reverb.
  function chime(t, finale) {
    const notes = finale ? [72, 76, 79, 84, 88, 91, 96] : [84, 88, 91, 96, 100];
    notes.forEach((midi, index) => {
      const at = t + index * (finale ? 0.11 : 0.07);
      for (const [ratio, peak, decay] of [[1, 0.12, 1.4], [2.76, 0.04, 0.5]]) {
        for (const dest of [output, chimeSend]) tone(ctx, dest, at, { freq: midiToHz(midi) * ratio, peak, decay });
      }
    });
    counts.chimes++;
  }
  // Droplet: a sine whose pitch rises quickly (a bubble's resonance rises as it closes), 40-70 ms.
  function droplet(t, amount) {
    const osc = ctx.createOscillator();
    const f = random(650, 1300);
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(f * random(1.6, 2.2), t + 0.035);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.16 * amount, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + random(0.04, 0.07));
    osc.connect(gain).connect(fountain.input);
    osc.start(t);
    osc.stop(t + 0.1);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    counts.droplets++;
  }
  // Gear tick: a high-passed noise click plus a short sine, alternating pitch (tick, tock).
  function tick(t, tock) {
    noiseBurst(ctx, noise, windmill.input, t, { peak: 0.22, decay: 0.012, type: 'highpass', freq: 2500, q: 0.7 });
    tone(ctx, windmill.input, t, { freq: tock ? 2300 : 2900, peak: 0.1, attack: 0.001, decay: 0.025 });
    counts.ticks++;
  }
  // Door creak: a sawtooth whose pitch wanders (random walk, 95-190 Hz) through two resonant band-passes, with
  // a stick-slip flutter (a 18-40 Hz square wave modulating the level). About 2.4 s, while the door opens.
  function creak(t) {
    const length = 2.4;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const curve = new Float32Array(32);
    let f = random(120, 150);
    for (let i = 0; i < curve.length; i++) { f = Math.max(95, Math.min(190, f + random(-14, 14))); curve[i] = f; }
    osc.frequency.setValueCurveAtTime(curve, t, length);
    const body = ctx.createBiquadFilter();
    body.type = 'bandpass';
    body.frequency.value = 900;
    body.Q.value = 5;
    const edge = ctx.createBiquadFilter();
    edge.type = 'bandpass';
    edge.frequency.value = 2400;
    edge.Q.value = 4;
    const flutter = ctx.createGain();
    flutter.gain.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    const lfoCurve = new Float32Array(16);
    for (let i = 0; i < lfoCurve.length; i++) lfoCurve[i] = random(18, 40);
    lfo.frequency.setValueCurveAtTime(lfoCurve, t, length);
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.45;
    lfo.connect(lfoDepth).connect(flutter.gain);
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, t);
    envelope.gain.linearRampToValueAtTime(0.32, t + 0.15);
    envelope.gain.setValueAtTime(0.32, t + length - 0.5);
    envelope.gain.linearRampToValueAtTime(0, t + length);
    osc.connect(body).connect(flutter);
    osc.connect(edge).connect(flutter);
    flutter.connect(envelope).connect(greenhouse.input);
    for (const node of [osc, lfo]) { node.start(t); node.stop(t + length + 0.05); }
    osc.onended = () => { for (const node of [osc, lfo, lfoDepth, body, edge, flutter, envelope]) node.disconnect(); };
    counts.creaks++;
  }

  let tickPhase = 0;
  let tickCount = 0;
  let dropletTimer = 0;
  return {
    footstep,
    clank,
    chime,
    creak,
    // Continuous sounds. gearSpeed = sail/first-gear speed (rad/s); water = 0..1.
    update(now, dt, { gearSpeed, water: amount, waterfall: thaw = 0 }) {
      if (fallGain) fallGain.gain.setTargetAtTime(0.5 * thaw, now, 0.5);
      // One tick per tooth of the 12-tooth input gear: rate = |omega| * 12 / (2 pi), about 4.2 per second at full speed.
      tickPhase += Math.abs(gearSpeed) * 12 / (Math.PI * 2) * dt;
      if (tickPhase > 4) tickPhase = 0; // after a long frame, do not fire a burst of ticks
      while (tickPhase >= 1) { tickPhase -= 1; tick(now + 0.03 + random(0, 0.006), (tickCount++) % 2 === 1); }
      waterGain.gain.setTargetAtTime(0.42 * amount, now, 0.4);
      waterFilter.frequency.setTargetAtTime(900 + 900 * amount, now, 0.4);
      // Droplets at up to about 7 per second, random spacing.
      if (amount > 0.02) {
        dropletTimer -= dt;
        if (dropletTimer <= 0) { droplet(now + 0.02, amount); dropletTimer = random(0.04, 0.28) / amount; }
      }
    },
    counts,
    sources: { windmill: windmill.audio, fountain: fountain.audio, greenhouse: greenhouse.audio, ...(falls ? { waterfall: falls.audio } : {}) },
  };
}
