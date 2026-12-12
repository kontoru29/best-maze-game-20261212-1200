// Synthesised sound only. No audio files, nothing fetched, ever.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (ctx) return ctx;
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

export function unlockAudio() {
  const ac = ensure();
  if (ac && ac.state === "suspended") ac.resume();
}

function tone(freq, seconds, type, gain, slideTo) {
  if (muted) return;
  const ac = ensure();
  // Before the first gesture the context sits suspended and its clock is
  // frozen. Scheduling then would stack every staged step into one blast
  // the moment sound unlocks, so stay silent until it truly runs.
  if (!ac || ac.state !== "running") return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const now = ac.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(amp).connect(ac.destination);
  osc.start(now);
  osc.stop(now + seconds + 0.02);
}

export const sfx = {
  step() { tone(180 + Math.random() * 40, 0.05, "triangle", 0.015); },
  bump() { tone(90, 0.09, "sine", 0.05, 60); },
  shard() { tone(880, 0.18, "sine", 0.06); setTimeout(() => tone(1318, 0.24, "sine", 0.05), 70); },
  key() { tone(660, 0.12, "square", 0.025); setTimeout(() => tone(990, 0.16, "square", 0.02), 80); },
  gate() { tone(140, 0.4, "sawtooth", 0.03, 70); },
  chalk() { tone(1200, 0.06, "triangle", 0.03, 700); },
  flare() { tone(420, 0.5, "sine", 0.06, 1180); },
  thorn() { tone(300, 0.16, "sawtooth", 0.05, 140); },
  sentry() { tone(520, 0.35, "sawtooth", 0.05, 180); },
  locked() { tone(220, 0.14, "square", 0.03); setTimeout(() => tone(196, 0.18, "square", 0.03), 110); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.4, "sine", 0.06), i * 130)); },
};
