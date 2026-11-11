// Generative "clockwork music box". There is no fixed track: a scheduler looks 0.25 s ahead on the audio clock
// and decides, step by step, which notes to play from the garden state.
//   frozen   : sparse pentatonic notes, quiet, slightly out of tune, an A minor / E minor loop, many silent bars
//   machines : each restored machine adds a layer: windmill = bass, fountain = second voice, greenhouse = soft pad
//   finale   : a 5 s swell on a dominant chord (G7) that resolves into C major, then a calm full loop
// Timbre: a music-box tine is a few sine partials with a fast pluck envelope; higher partials die away faster.
import { midiToHz, random, pick, tone } from './dsp.js';

// 74 bpm (safe 60-90). One step = one eighth note; one bar = 8 steps = 3.24 s.
const BPM = 74;
export const STEP = 60 / BPM / 2;
const BAR = STEP * 8;
const LOOKAHEAD = 0.25;

// Chords: bass note, pad notes, and the pitch classes (0 = C) that count as chord tones for the melody.
const CHORDS = {
  Am: { bass: 45, pad: [57, 60, 64], pcs: [9, 0, 4] },
  Em: { bass: 40, pad: [55, 59, 64], pcs: [4, 7] },
  F: { bass: 41, pad: [57, 60, 65], pcs: [9, 0] },
  C: { bass: 48, pad: [55, 60, 64], pcs: [0, 4, 7] },
  G: { bass: 43, pad: [55, 59, 62], pcs: [7, 2] },
};
// Chord loops, one chord per bar. Frozen leans minor; once machines wake it moves through vi-IV-I-V;
// after the finale it starts on the tonic: I-vi-IV-V.
const PROGRESSIONS = {
  frozen: ['Am', 'Am', 'Em', 'Em'],
  waking: ['Am', 'F', 'C', 'G'],
  finale: ['C', 'Am', 'F', 'G'],
};
// Melody pitches: C major / A minor pentatonic (C D E G A), C5 to A6. A pentatonic scale has no semitone
// steps, so any two notes sound consonant together, which is why a random walk on it stays musical.
const MELODY = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93];

// Music-box tine: [frequency ratio, relative amplitude, decay seconds]. The 4.17 ratio is inharmonic, like the
// second bending mode of a real steel tine, and gives the "ting".
const TINE = [[1, 1, 1.9], [2, 0.3, 0.8], [4.17, 0.12, 0.22]];

export function createMusic(ctx, { output, reverbSend }) {
  // Voices -> input -> dry to output, plus a dotted-eighth feedback delay and a reverb send.
  const input = ctx.createGain();
  input.connect(output);
  const delay = ctx.createDelay(2);
  delay.delayTime.value = STEP * 3;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.28;
  const delayTone = ctx.createBiquadFilter();
  delayTone.type = 'lowpass';
  delayTone.frequency.value = 2200;
  const delayWet = ctx.createGain();
  delayWet.gain.value = 0.22;
  input.connect(delay);
  delay.connect(delayTone);
  delayTone.connect(feedback);
  feedback.connect(delay);
  delayTone.connect(delayWet);
  delayWet.connect(output);
  const send = ctx.createGain();
  send.gain.value = 0.5;
  input.connect(send);
  send.connect(reverbSend);

  // One gain per layer; they follow life[] smoothly, so a layer fades in with its machine's restoration.
  const layer = (value = 0) => { const gain = ctx.createGain(); gain.gain.value = value; gain.connect(input); return gain; };
  const melodyGain = layer(1);
  const bassGain = layer();
  const voiceGain = layer();
  const padGain = layer();

  function musicBox(t, midi, velocity, detune, dest = melodyGain) {
    const freq = midiToHz(midi);
    for (const [ratio, amplitude, decay] of TINE) {
      tone(ctx, dest, t, { freq: freq * ratio, peak: velocity * amplitude, attack: 0.003, decay, detune });
    }
  }
  // Bass: a triangle wave (odd harmonics, soft) through a low-pass filter.
  function bass(t, midi, velocity, length, dest = bassGain) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 480;
    filter.connect(dest);
    const osc = tone(ctx, filter, t, { freq: midiToHz(midi), type: 'triangle', peak: velocity, attack: 0.03, decay: length });
    const cleanup = osc.onended;
    osc.onended = () => { cleanup(); filter.disconnect(); };
  }
  // Pad: each note is two triangle waves detuned by +-6 cents (slow beating = warmth), slow attack and release.
  function pad(t, midis, velocity, length, dest = padGain, attack = 1.2) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(velocity, t + attack);
    gain.gain.setValueAtTime(velocity, t + Math.max(attack, length - 0.4));
    gain.gain.setTargetAtTime(0, t + Math.max(attack, length - 0.4), 0.5);
    filter.connect(gain).connect(dest);
    const end = t + length + 2.5;
    let running = midis.length * 2;
    for (const midi of midis) for (const cents of [-6, 6]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = midiToHz(midi);
      osc.detune.value = cents;
      osc.connect(filter);
      osc.start(t);
      osc.stop(end);
      // Disconnect on the audio clock (onended), not a wall-clock timer, so a Story pause cannot cut a pad short.
      osc.onended = () => { osc.disconnect(); if (--running === 0) { filter.disconnect(); gain.disconnect(); } };
    }
  }

  let nextStepTime = 0;
  let step = 0;
  let melodyIndex = 3;
  let silentBar = false;
  let quietUntil = 0;
  let swell = null;
  let mode = 'frozen';
  let notes = 0;
  let swells = 0;

  // Melody: a random walk on the pentatonic list; strong beats snap to the nearest chord tone.
  function nextMelodyNote(chord, strong, top) {
    melodyIndex = Math.max(0, Math.min(top, melodyIndex + pick([-2, -1, -1, 1, 1, 2])));
    if (strong) {
      for (let d = 0; d <= 2; d++) {
        for (const index of [melodyIndex - d, melodyIndex + d]) {
          if (index >= 0 && index <= top && chord.pcs.includes(MELODY[index] % 12)) { melodyIndex = index; return MELODY[index]; }
        }
      }
    }
    return MELODY[melodyIndex];
  }

  function scheduleStep(t, world) {
    if (t < quietUntil) return;
    const progression = PROGRESSIONS[mode];
    const bar = Math.floor(step / 8);
    const s = step % 8;
    const chord = CHORDS[progression[bar % progression.length]];
    const strong = s === 0 || s === 4;
    const human = random(0, 0.012);
    const [l0, l1, l2] = world.life;
    const restored = world.finaleDone ? 3 : l0 + l1 + l2;
    if (s === 0) silentBar = mode === 'frozen' && Math.random() < 0.35;

    if (mode === 'frozen') {
      // Lonely bell: occasionally a low A or E on the bar line.
      if (s === 0 && !silentBar && Math.random() < 0.3) { musicBox(t, pick([57, 64]), random(0.12, 0.18), random(-14, 14)); notes++; }
      const chance = silentBar ? 0 : s === 0 ? 0.3 : s === 4 ? 0.2 : 0.05;
      if (Math.random() < chance) { musicBox(t + human, nextMelodyNote(chord, strong, 6), random(0.14, 0.24), random(-12, 12)); notes++; }
      return;
    }
    const finale = mode === 'finale';
    // Bass (windmill layer): the chord root on the bar line; after the finale also a soft fifth beat.
    if ((l0 > 0.02 || finale) && s === 0) { bass(t, chord.bass, 0.4, BAR * 0.9); notes++; }
    if (finale && s === 4) { bass(t, chord.bass + 7, 0.25, BAR * 0.45); notes++; }
    // Second voice (fountain layer): chord tones an octave up, on the off-beats.
    const voiceSteps = finale ? [1, 3, 5, 7] : [2, 6];
    if ((l1 > 0.02 || finale) && voiceSteps.includes(s)) { musicBox(t + human, chord.pad[(s >> 1) % 3] + 12, 0.17, random(-3, 3), voiceGain); notes++; }
    // Pad (greenhouse layer): the chord held for the whole bar.
    if ((l2 > 0.02 || finale) && s === 0) { pad(t, chord.pad, 0.085, BAR); notes++; }
    // Melody: busier with every restored machine, calm but full after the finale.
    const chance = finale ? (s % 2 === 0 ? 0.5 : 0.18) : (s % 2 === 0 ? 0.25 + 0.06 * restored : 0.08 + 0.03 * restored);
    if (Math.random() < chance) { musicBox(t + human, nextMelodyNote(chord, strong, 9), finale ? random(0.26, 0.36) : random(0.22, 0.32), random(-3, 3)); notes++; }
  }

  // Finale: G7 pad and bass swell up over the 5 s wave, then a C major chord (bass, pad and a rolled music-box
  // arpeggio). The loop restarts one bar later in the 'finale' progression. Everything goes through one gain
  // node, so a Reset can fade the whole swell out.
  function startSwell(now) {
    const t = now + 0.05;
    const resolve = t + 5;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(1, t + 4.6);
    gain.connect(input);
    pad(t, [55, 59, 62, 65], 0.14, 5, gain, 3.5);
    bass(t + 2.4, 43, 0.32, 2.6, gain);
    bass(resolve, 36, 0.55, BAR * 1.5, gain);
    pad(resolve, [48, 52, 55, 60, 64], 0.13, BAR * 1.4, gain, 0.6);
    [72, 76, 79, 84, 88, 91].forEach((midi, index) => musicBox(resolve + index * 0.09, midi, 0.36 - index * 0.025, 0, gain));
    swell = { gain, until: resolve + BAR };
    swells++;
    quietUntil = resolve + BAR - 0.01;
    nextStepTime = resolve + BAR;
    step = 8; // the loop continues on Am (bar 2 of I-vi-IV-V); the swell itself was the C bar
    notes += 10;
  }

  function cancelSwell(now) {
    if (!swell) return;
    swell.gain.gain.cancelScheduledValues(now);
    swell.gain.gain.setTargetAtTime(0, now, 0.15);
    const old = swell.gain;
    setTimeout(() => old.disconnect(), 2000);
    swell = null;
  }

  return {
    // world = { life: [3], finaleDone, finaleStarted (edge), reset (edge) }
    update(now, world) {
      if (world.reset) {
        cancelSwell(now);
        quietUntil = 0;
        step = 0;
        nextStepTime = now + 0.1;
        melodyIndex = 3;
      }
      if (world.finaleStarted) startSwell(now);
      if (swell && now > swell.until) swell = null;
      mode = world.finaleDone || swell ? 'finale' : world.life.some((value) => value > 0.02) ? 'waking' : 'frozen';
      // Layer levels follow restoration (0.6 s lag); after the finale every layer is fully in.
      const full = world.finaleDone ? 1 : 0;
      bassGain.gain.setTargetAtTime(Math.max(full, world.life[0]), now, 0.6);
      voiceGain.gain.setTargetAtTime(Math.max(full, world.life[1]), now, 0.6);
      padGain.gain.setTargetAtTime(Math.max(full, world.life[2]), now, 0.6);
      // Scheduler. If the page was hidden (no frames) the clock ran on: skip ahead instead of catching up.
      if (nextStepTime < now - 0.5) nextStepTime = now + 0.05;
      while (nextStepTime < now + LOOKAHEAD) {
        scheduleStep(nextStepTime, world);
        nextStepTime += STEP;
        step++;
      }
    },
    get mode() { return mode; },
    get notes() { return notes; },
    get swelling() { return Boolean(swell); },
    get swells() { return swells; },
  };
}
