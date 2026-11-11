// Small Web Audio building blocks shared by the music, ambience and effects. Every sound in the garden is made
// from these: oscillators, noise buffers generated in code, filters and gain envelopes. There are no audio files.

// MIDI note number -> frequency (A4 = 69 = 440 Hz, 12 equal steps per octave).
export const midiToHz = (midi) => 440 * 2 ** ((midi - 69) / 12);
export const random = (min, max) => min + Math.random() * (max - min);
export const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Envelope floor: exponential ramps cannot reach 0, so they end here (-80 dB) and the node is then stopped.
const FLOOR = 0.0001;

// Noise loop, seconds long. pink = -3 dB per octave (Paul Kellet's filter), which sounds like air rather than
// hiss. The last `fade` samples are cross-faded into the start, so the loop has no click.
export function makeNoiseBuffer(ctx, seconds = 2, pink = false) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const fade = Math.floor(ctx.sampleRate * 0.05);
  const raw = new Float32Array(length + fade);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < raw.length; i++) {
    const white = Math.random() * 2 - 1;
    if (!pink) { raw[i] = white * 0.5; continue; }
    b0 = 0.99886 * b0 + white * 0.0555179; b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852; b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522; b5 = -0.7616 * b5 - white * 0.016898;
    raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  data.set(raw.subarray(0, length));
  for (let i = 0; i < fade; i++) { const k = i / fade; data[i] = raw[i] * k + raw[length + i] * (1 - k); }
  return buffer;
}

// Reverb impulse response, generated: stereo noise that decays as (1 - t)^decay over `seconds`, slightly
// darkened by a running average. Convolving with it gives a soft room/hall tail without any recorded file.
export function makeImpulse(ctx, seconds = 2.6, decay = 3.2) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      smooth = smooth * 0.55 + (Math.random() * 2 - 1) * 0.45;
      data[i] = smooth * (1 - i / length) ** decay;
    }
  }
  return buffer;
}

// One oscillator with a pluck envelope: linear attack to `peak`, then an exponential decay to silence.
// The oscillator stops itself and its nodes are disconnected when it ends, so nothing piles up.
export function tone(ctx, dest, t, { freq, type = 'sine', peak = 0.2, attack = 0.004, decay = 1, detune = 0 }) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  osc.detune.value = detune;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(Math.max(peak, FLOOR * 2), t + attack);
  gain.gain.exponentialRampToValueAtTime(FLOOR, t + attack + decay);
  osc.connect(gain).connect(dest);
  osc.start(t);
  osc.stop(t + attack + decay + 0.05);
  osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  return osc;
}

// A short burst of noise through one filter, with the same pluck envelope. Starts at a random point in the buffer
// so repeated bursts are not identical.
export function noiseBurst(ctx, buffer, dest, t, { peak = 0.3, attack = 0.002, decay = 0.08, type = 'bandpass', freq = 1000, q = 1 }) {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(Math.max(peak, FLOOR * 2), t + attack);
  gain.gain.exponentialRampToValueAtTime(FLOOR, t + attack + decay);
  source.connect(filter).connect(gain).connect(dest);
  source.start(t, Math.random() * Math.max(0, buffer.duration - 0.5));
  source.stop(t + attack + decay + 0.05);
  source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
  return source;
}

// Inverse distance law, the same one the PannerNode uses for 'inverse':
// gain = ref / (ref + rolloff * (max(d, ref) - ref)). Used for the few sounds that are not PositionalAudio.
export function distanceGain(distance, ref = 4, rolloff = 1.5) {
  return ref / (ref + rolloff * (Math.max(distance, ref) - ref));
}

// Smooth parameter change (first-order lag, time constant tc seconds). Avoids zipper noise and clicks.
export function glide(param, value, now, tc = 0.15) {
  param.setTargetAtTime(value, now, tc);
}
