// All sound is synthesized with WebAudio oscillators — no audio files, works offline.
// A soft pentatonic pluck for cards, a thud for the clash, a little arpeggio for the win.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, { type = 'sine', dur = 0.16, gain = 0.12, delay = 0, slide = 0 } = {}) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export const sfx = {
  pick()   { tone(660, { type: 'triangle', dur: 0.08, gain: 0.06 }); },
  play(step = 0) { tone(PENTA[Math.min(step, PENTA.length - 1)], { type: 'triangle', dur: 0.22, gain: 0.13 }); tone(196, { dur: 0.12, gain: 0.05 }); },
  spell()  { tone(880, { type: 'sine', dur: 0.3, gain: 0.1, slide: 660 }); tone(1318, { dur: 0.24, gain: 0.06, delay: 0.07 }); },
  kindle() { [659.25, 783.99, 1046.5].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.2, gain: 0.1, delay: i * 0.07 })); },
  hit()    { tone(140, { type: 'square', dur: 0.14, gain: 0.07, slide: -70 }); tone(90, { dur: 0.2, gain: 0.12, slide: -40 }); },
  face()   { tone(220, { type: 'sawtooth', dur: 0.22, gain: 0.06, slide: -120 }); tone(110, { dur: 0.3, gain: 0.13, slide: -50 }); },
  die()    { tone(392, { type: 'triangle', dur: 0.35, gain: 0.09, slide: -260 }); },
  heal()   { tone(587.33, { dur: 0.25, gain: 0.08 }); tone(880, { dur: 0.3, gain: 0.08, delay: 0.1 }); },
  draw()   { tone(740, { type: 'triangle', dur: 0.09, gain: 0.05, slide: 180 }); },
  turn()   { tone(440, { type: 'triangle', dur: 0.14, gain: 0.07 }); tone(587.33, { type: 'triangle', dur: 0.18, gain: 0.07, delay: 0.09 }); },
  win()    { [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.42, gain: 0.13, delay: i * 0.13 })); },
  lose()   { [392, 329.63, 261.63, 196].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.45, gain: 0.11, delay: i * 0.16 })); },
};
