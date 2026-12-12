// Tiny synthesized sound: no audio files, everything is oscillators.
// The context is created on the first user gesture, as browsers require.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  step() { tone(140 + Math.random() * 40, 0.05, 'triangle', 0.012); },
  gem() { tone(880, 0.12, 'sine', 0.06); tone(1318, 0.18, 'sine', 0.05, null, 0.06); },
  key() { tone(523, 0.14, 'triangle', 0.07); tone(784, 0.2, 'triangle', 0.07, null, 0.1); },
  sigil() { [392, 587, 880].forEach((f, i) => tone(f, 0.24, 'sine', 0.06, null, i * 0.09)); },
  door() { tone(180, 0.35, 'sawtooth', 0.035, 90); tone(660, 0.16, 'triangle', 0.05, null, 0.22); },
  hurt() { tone(220, 0.22, 'square', 0.05, 110); },
  pulse() { tone(320, 0.3, 'sine', 0.09, 980); },
  stun() { tone(740, 0.16, 'triangle', 0.06, 370); },
  bossHit() { tone(160, 0.3, 'sawtooth', 0.08, 70); tone(1046, 0.2, 'sine', 0.05, null, 0.08); },
  locked() { tone(196, 0.14, 'square', 0.04); tone(185, 0.18, 'square', 0.04, null, 0.13); },
  clear() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.07, null, i * 0.12)); },
  over() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.07, null, i * 0.16)); },
  tick() { tone(1180, 0.05, 'sine', 0.035); },
  click() { tone(660, 0.06, 'triangle', 0.04); },
};
