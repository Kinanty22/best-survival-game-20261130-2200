// Procedural WebAudio sounds for EMBERFALL — no audio files, no network.
// The AudioContext is created lazily on the first user gesture, so a silent
// page load never asks the browser for sound.

let ctx = null;

function ac() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    return null;
  }
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null) {
  const c = ac();
  if (!c) return;
  try {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + dur);
  } catch {
    // Sound is garnish: a failed beep never breaks the game.
  }
}

function noise(dur, gain = 0.15, lowpass = 1200) {
  const c = ac();
  if (!c) return;
  try {
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const g = c.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(c.destination);
    src.start();
  } catch {
    // See above.
  }
}

export const sounds = {
  chop() { noise(0.08, 0.2, 500); tone(140, 0.08, 'triangle', 0.12, 70); },
  pickup() { tone(660, 0.08, 'sine', 0.1, 990); },
  craft() { tone(523, 0.12, 'sine', 0.1); setTimeout(() => tone(784, 0.18, 'sine', 0.1), 90); },
  growl() { tone(70, 0.5, 'sawtooth', 0.14, 45); },
  hurt() { tone(220, 0.2, 'square', 0.1, 110); },
  bell() { tone(392, 0.4, 'sine', 0.12); setTimeout(() => tone(523, 0.5, 'sine', 0.1), 150); },
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.12), i * 140)); },
  build() { noise(0.15, 0.18, 900); tone(180, 0.15, 'triangle', 0.1, 120); },
};
