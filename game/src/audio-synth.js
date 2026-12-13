// WebAudio synth SFX + a slow lantern-hum pad. No audio files, no network.
let ctx = null, muted = false, padNodes = null;
export function ensureAudio() {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  return ctx;
}
export function toggleMute() { muted = !muted; return muted; }
function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!ensureAudio() || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), amp = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
function noiseBurst(dur, gain = 0.1, delay = 0) {
  if (!ensureAudio() || muted) return;
  const t0 = ctx.currentTime + delay;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 900;
  const amp = ctx.createGain(); amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
}
export const sfx = {
  select: () => tone(660, 0.08, 'triangle', 0.06),
  move: () => { tone(220, 0.12, 'sine', 0.05, 180); noiseBurst(0.1, 0.03); },
  strike: () => { noiseBurst(0.16, 0.14); tone(140, 0.18, 'square', 0.07, 70); },
  shoot: () => tone(900, 0.16, 'sawtooth', 0.05, 300),
  miss: () => tone(500, 0.2, 'sine', 0.06, 240),
  crit: () => { tone(1180, 0.22, 'triangle', 0.12); tone(1560, 0.3, 'triangle', 0.1, null, 0.07); },
  heal: () => { tone(523, 0.25, 'sine', 0.08); tone(784, 0.35, 'sine', 0.08, null, 0.1); },
  shield: () => tone(392, 0.3, 'triangle', 0.09, 523),
  bell: () => { tone(880, 0.9, 'sine', 0.1); tone(1318, 0.7, 'sine', 0.05, null, 0.02); },
  death: () => tone(330, 0.55, 'sawtooth', 0.07, 55),
  tide: () => noiseBurst(0.7, 0.06),
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, null, i * 0.14)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'sine', 0.09, null, i * 0.16)),
};
export function startLanternPad() {
  if (!ensureAudio() || padNodes) return;
  const amp = ctx.createGain(); amp.gain.value = muted ? 0 : 0.016;
  const oscA = ctx.createOscillator(), oscB = ctx.createOscillator();
  oscA.type = 'sine'; oscA.frequency.value = 110;
  oscB.type = 'sine'; oscB.frequency.value = 164.8;
  const lfo = ctx.createOscillator(), lfoAmp = ctx.createGain();
  lfo.frequency.value = 0.08; lfoAmp.gain.value = 0.007;
  lfo.connect(lfoAmp).connect(amp.gain);
  oscA.connect(amp); oscB.connect(amp); amp.connect(ctx.destination);
  oscA.start(); oscB.start(); lfo.start();
  padNodes = { amp };
}
