// All sound is made here with Web Audio: no files.
let ac, out, wind, muted = false, noiseBuf;
export function wake() {
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ac = new A(); out = ac.createGain(); out.gain.value = muted ? 0 : globalThis.CONFIG.volume.value; out.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Night wind and a low, uneasy drone
    const n = ac.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 320; f.Q.value = 0.7;
    wind = ac.createGain(); wind.gain.value = 0.05; n.connect(f).connect(wind).connect(out); n.start();
    const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.09; lg.gain.value = 160; lfo.connect(lg).connect(f.frequency); lfo.start();
    for (const hz of [55, 55.4, 82.6]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = hz; g.gain.value = 0.035; o.connect(g).connect(out); o.start(); }
  }
  if (ac.state === 'suspended') ac.resume();
}
export function mute(on) { muted = on; if (out) out.gain.value = on ? 0 : globalThis.CONFIG.volume.value; }
function tone(from, to, len, type = 'sine', vol = 0.2, delay = 0) {
  if (!ac || muted || !(vol > 0.002)) return; // too far away to hear
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
}
function hiss(freq, len, vol = 0.2, type = 'bandpass', delay = 0) {
  if (!ac || muted || !(vol > 0.002)) return; // too far away to hear
  const t = ac.currentTime + delay, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  n.buffer = noiseBuf; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  n.connect(f).connect(g).connect(out); n.start(t, Math.random() * 0.5); n.stop(t + len);
}
// The duel's own music, made as it plays: 1 her first form, 2 her second, 3 while she is on her knees, 0 silence
let song = 0, beatAt = 0, beatN = 0, clock = 0;
const BASS = [36.7, 36.7, 43.65, 36.7, 29.14, 29.14, 34.65, 27.5], CHOIR = [[146.8, 174.6, 220], [146.8, 174.6, 233.1], [116.5, 146.8, 174.6], [110, 138.6, 164.8]];
export function music(n) {
  song = n; if (!n) { clearInterval(clock); clock = 0; return; } if (clock) return;
  beatN = 0; beatAt = ac ? ac.currentTime + 0.1 : 0;
  clock = setInterval(() => {
    if (!ac || ac.state !== 'running' || !song) return; if (beatAt < ac.currentTime - 0.5) beatAt = ac.currentTime + 0.05; // the page was asleep
    while (beatAt < ac.currentTime + 0.25) { bar(beatN++, Math.max(0, beatAt - ac.currentTime)); beatAt += 60 / (song === 2 ? 152 : 132) / 4; }
  }, 90);
}
function bar(n, d) { // one sixteenth
  const s = n % 16, b = Math.floor(n / 16), hard = song === 2, drum = (v) => { tone(96, 38, 0.24, 'sine', 0.36 * v, d); hiss(210, 0.1, 0.17 * v, 'lowpass', d); };
  if (song === 3) { if (s % 8 === 0) drum(1); if (s % 8 === 2) drum(0.6); if (s === 0) for (const f of [220, 233.1]) tone(f, f * 1.06, 1.9, 'sawtooth', 0.02, d); return; }
  if ([0, 6, 10].includes(s) || (hard && [3, 8, 14].includes(s))) drum(s === 0 ? 1.1 : 0.8); if (s === 12 || (hard && s === 4)) hiss(1700, 0.16, 0.14, 'bandpass', d);
  if (hard ? s % 2 === 0 : s % 4 !== 3 && s % 2 === 0) { const f = BASS[(b % 4) * 2 + (s >= 8 ? 1 : 0)] * (s % 8 === 6 ? 2.12 : 2); tone(f, f * 0.98, 0.15, 'sawtooth', 0.07, d); tone(f * 2, f * 1.98, 0.1, 'square', 0.018, d); }
  if (s === 0) for (const f of CHOIR[b % 4]) { tone(f, f * 1.004, 1.75, 'triangle', 0.05, d); tone(f * 2.01, f * 2, 1.6, 'sine', hard ? 0.035 : 0.02, d); }
  if (hard && [0, 3, 6, 10, 13].includes(s)) { const f = CHOIR[b % 4][s % 3] * 4; tone(f, f * 0.985, 0.14, 'sawtooth', 0.02, d); }
}
export const play = {
  perfect: () => { tone(1250, 2500, 0.16, 'sine', 0.12); tone(1870, 3700, 0.3, 'triangle', 0.07, 0.05); }, crit: (v) => { tone(170, 38, 0.4, 'sine', 0.5 * v); hiss(2600, 0.16, 0.3 * v, 'highpass'); },
  raise: (v) => { tone(70, 210, 0.7, 'sawtooth', 0.11 * v); hiss(900, 0.6, 0.18 * v); }, glint: (v) => { tone(2400, 2900, 0.22, 'triangle', 0.13 * v); tone(3600, 3500, 0.18, 'sine', 0.07 * v); },
  reap: (v) => { hiss(480, 0.34, 0.6 * v); hiss(2300, 0.2, 0.3 * v, 'bandpass', 0.03); tone(260, 50, 0.35, 'sawtooth', 0.13 * v); }, kneel: () => { tone(120, 30, 1.2, 'sine', 0.5); [440, 415, 330].forEach((f, i) => tone(f, f * 0.6, 1.5, 'sawtooth', 0.05, i * 0.1)); hiss(300, 0.9, 0.4, 'lowpass'); },
  bolt: (v) => tone(880, 330, 0.18, 'triangle', 0.13 * v), arrow: (v) => { hiss(2600, 0.1, 0.16 * v); tone(300, 180, 0.07, 'triangle', 0.1 * v); },
  pierce: (v) => { tone(1300, 260, 0.35, 'sawtooth', 0.09 * v); hiss(3000, 0.25, 0.16 * v); }, swing: (v) => hiss(900, 0.14, 0.24 * v),
  gore: (v) => { hiss(520, 0.11, 0.34 * v, 'lowpass'); hiss(1500, 0.07, 0.12 * v, 'bandpass', 0.03); tone(150, 60, 0.09, 'sine', 0.13 * v); }, roll: (v) => { hiss(700, 0.26, 0.26 * v); hiss(320, 0.16, 0.24 * v, 'lowpass', 0.16); },
  hit: (v) => { tone(190, 70, 0.1, 'square', 0.07 * v); hiss(500, 0.07, 0.18 * v, 'lowpass'); }, die: (v) => { tone(150, 45, 0.4, 'sawtooth', 0.08 * v); hiss(400, 0.25, 0.15 * v, 'lowpass'); },
  blast: (v) => { tone(130, 32, 0.7, 'sine', 0.45 * v); hiss(700, 0.6, 0.35 * v, 'lowpass'); }, spin: (v) => { hiss(700, 0.45, 0.35 * v); tone(220, 90, 0.4, 'triangle', 0.15 * v); },
  shield: (v) => { tone(260, 520, 0.35, 'triangle', 0.2 * v); tone(390, 780, 0.35, 'sine', 0.12 * v); }, block: (v) => tone(900, 600, 0.12, 'square', 0.08 * v),
  hurt: () => { tone(240, 90, 0.2, 'square', 0.13); hiss(300, 0.14, 0.3, 'lowpass'); }, down: (v) => { tone(330, 70, 0.9, 'sawtooth', 0.12 * v); },
  good: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.5, 'triangle', 0.13, i * 0.09)), pick: () => { tone(500, 900, 0.18, 'sine', 0.16); }, empty: () => tone(400, 300, 0.35, 'sine', 0.13),
  dark: () => { tone(220, 40, 1.4, 'sawtooth', 0.14); hiss(200, 1.2, 0.3, 'lowpass'); }, ritual: () => { tone(60, 220, 2.2, 'sawtooth', 0.13); tone(63, 233, 2.2, 'square', 0.06); },
  turned: () => { [110, 116.5, 164].forEach((f) => tone(f, f * 0.5, 3.4, 'sawtooth', 0.08)); [0, 0.9, 1.8].forEach((d) => { tone(62, 38, 0.22, 'sine', 0.55, d); tone(58, 36, 0.22, 'sine', 0.45, d + 0.26); }); },
  charge: (v, len) => { tone(180, 720, len + 0.05, 'sine', 0.12 * v); hiss(1400, len, 0.07 * v); },
  heal: (v) => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f * 1.01, 0.9, 'sine', 0.13 * v, i * 0.07)); hiss(4000, 0.9, 0.05 * v); },
  dash: (v) => { hiss(1800, 0.3, 0.32 * v); tone(700, 140, 0.24, 'triangle', 0.14 * v); hiss(3800, 0.14, 0.25 * v, 'bandpass', 0.28); },
  toss: (v) => { hiss(620, 0.4, 0.4 * v); tone(210, 95, 0.3, 'sawtooth', 0.12 * v); },
  crash: (v, ice) => { tone(110, 30, 0.6, 'sine', 0.5 * v); hiss(380, 0.45, 0.4 * v, 'lowpass'); if (ice) for (let i = 0; i < 5; i++) { const f = 1900 + ((i * 733) % 1500); tone(f, f * 0.8, 0.22, 'triangle', 0.06 * v, 0.02 + i * 0.045); } },
  whisper: () => { for (let i = 0; i < 7; i++) hiss(1500 + ((i * 617) % 1700), 0.5, 0.16, 'bandpass', i * 0.42); tone(41, 39, 4, 'triangle', 0.3); tone(98, 92, 4, 'sawtooth', 0.04); },
  soar: (v) => { hiss(500, 0.55, 0.4 * v); hiss(1500, 0.4, 0.16 * v, 'bandpass', 0.08); tone(120, 330, 0.5, 'sawtooth', 0.06 * v); }, rend: (v) => { for (let i = 0; i < 3; i++) hiss(1500 + i * 900, 0.13, 0.24 * v, 'bandpass', i * 0.022); tone(420, 120, 0.16, 'sawtooth', 0.07 * v); },
  scream: (v) => { for (const [f, g] of [[620, 0.09], [655, 0.08], [930, 0.05], [1240, 0.03]]) { tone(f * 0.6, f * 1.5, 0.28, 'sawtooth', g * v); tone(f * 1.5, f * 0.75, 1.0, 'sawtooth', g * v, 0.28); } hiss(2100, 1.2, 0.26 * v); tone(90, 34, 1.1, 'sine', 0.4 * v); },
  snare: (v) => { tone(520, 90, 0.5, 'sawtooth', 0.12 * v); hiss(700, 0.5, 0.3 * v); }, blink: (v) => { hiss(1300, 0.35, 0.35 * v); tone(300, 60, 0.35, 'sawtooth', 0.12 * v); },
  gate: () => { [262, 392, 523, 784].forEach((f, i) => { tone(f, f, 1.6, 'triangle', 0.13, i * 0.12); tone(f * 1.005, f, 1.6, 'sine', 0.1, i * 0.12); }); hiss(2600, 1.4, 0.12); }, beat: (v) => { tone(74, 34, 0.2, 'sine', 0.55 * v); tone(66, 32, 0.18, 'sine', 0.38 * v, 0.17); }, strike: (v) => { hiss(2400, 0.12, 0.5 * v, 'highpass'); hiss(260, 1.5, 0.55 * v, 'lowpass', 0.03); tone(90, 28, 0.8, 'sine', 0.4 * v); }, seal: () => { tone(160, 38, 1, 'sawtooth', 0.16); [311, 330].forEach((f) => tone(f, f * 0.5, 0.9, 'square', 0.04)); }, chase: () => [0, 0.5, 1, 1.5, 2, 2.5].forEach((d) => { tone(78, 36, 0.24, 'sine', 0.5, d); tone(70, 34, 0.2, 'sine', 0.35, d + 0.2); }),
  curse: (v, len) => { [0, 0.12, 0.24].forEach((d, i) => tone(140 + i * 34, 520 + i * 90, len, 'sawtooth', 0.045 * v, d)); tone(70, 52, len, 'triangle', 0.2 * v); hiss(900, len, 0.08 * v); },
  pull: (v, len) => { tone(46, 118, len, 'sawtooth', 0.16 * v); tone(49, 124, len, 'square', 0.06 * v); hiss(420, len, 0.3 * v); }, stomp: (v) => { tone(70, 34, 0.3, 'sine', 0.4 * v); hiss(180, 0.2, 0.25 * v, 'lowpass'); }, heave: (v) => { tone(80, 150, 0.7, 'sawtooth', 0.11 * v); hiss(260, 0.7, 0.18 * v, 'lowpass'); },
  quake: (v) => { tone(95, 26, 0.9, 'sine', 0.6 * v); hiss(420, 0.7, 0.5 * v, 'lowpass'); hiss(3200, 0.4, 0.16 * v, 'highpass', 0.05); },
  roar: (v) => { [62, 66, 93].forEach((f) => { tone(f, f * 1.7, 0.5, 'sawtooth', 0.14 * v); tone(f * 1.7, f * 0.6, 1.3, 'sawtooth', 0.15 * v, 0.5); }); hiss(480, 1.7, 0.36 * v, 'lowpass'); },
  thump: () => { tone(88, 36, 0.32, 'sine', 0.45); hiss(320, 0.2, 0.3, 'lowpass'); }, kick: () => { tone(170, 40, 0.4, 'square', 0.22); tone(80, 30, 0.6, 'sine', 0.55); hiss(900, 0.2, 0.45); },
  cheer: (n) => [0, 4, 7].forEach((s, i) => { const f = 392 * 2 ** ((s + n * 2) / 12); tone(f, f, 0.6, 'triangle', 0.1, i * 0.05); }),
  rally: () => { // drums, then four rising chords
    [0, 0.5, 0.75, 1.0, 1.5, 1.75].forEach((d) => { tone(85, 38, 0.28, 'sine', 0.42, d); hiss(240, 0.12, 0.2, 'lowpass', d); });
    [[2, [147, 220, 294]], [3.2, [175, 262, 349]], [4.4, [196, 294, 392, 494]]].forEach(([d, c]) => { c.forEach((f) => { tone(f, f, 1.35, 'sawtooth', 0.045, d); tone(f * 1.004, f * 1.004, 1.35, 'triangle', 0.1, d); }); tone(70, 34, 0.5, 'sine', 0.5, d); });
    [139, 165, 208].forEach((f) => tone(f, f * 0.98, 2.4, 'sawtooth', 0.05, 5.6)); tone(52, 48, 2.4, 'triangle', 0.2, 5.6);
  },
  dread: () => { [55, 58.3, 82.4].forEach((f) => tone(f, f * 1.5, 2.9, 'sawtooth', 0.08)); hiss(300, 2.8, 0.14, 'lowpass'); },
  laugh: () => { for (let i = 0; i < 9; i++) { const f = 300 - i * 13 + (i % 2) * 26, d = i * 0.16 + (i > 4 ? 0.12 : 0); tone(f, f * 0.72, 0.13, 'sawtooth', 0.085, d); tone(f * 2.02, f * 1.4, 0.11, 'square', 0.022, d); } },
  witch: () => { tone(130, 28, 1.6, 'sine', 0.6); hiss(600, 1.4, 0.5, 'lowpass'); [98, 103.8, 147].forEach((f) => tone(f, f * 0.5, 3.6, 'sawtooth', 0.09, 0.1)); play.laugh(); for (let i = 0; i < 11; i++) { const f = 640 - i * 24; tone(f, f * 0.7, 0.12, 'sawtooth', 0.075, 1.2 + i * 0.13); } },
  thunder: () => { hiss(2400, 0.14, 0.45, 'highpass'); hiss(210, 1.9, 0.6, 'lowpass', 0.07); tone(58, 24, 1.5, 'sine', 0.4, 0.05); },
  bell: () => [0, 1.1, 2.2].forEach((d) => { tone(392, 388, 1.8, 'sine', 0.2, d); tone(983, 975, 1.1, 'sine', 0.07, d); }), click: () => tone(700, 500, 0.05, 'triangle', 0.1), count: (n) => { if (n) { tone(n < 4 ? 523 : 392, n < 4 ? 520 : 390, 0.22, 'triangle', 0.22); tone(98, 60, 0.18, 'sine', 0.3); } else { for (const f of [523, 659, 784, 1046]) tone(f, f, 0.7, 'triangle', 0.11); tone(110, 40, 0.6, 'sine', 0.4); hiss(900, 0.5, 0.2, 'lowpass'); } },
  win: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, f, 1.1, 'triangle', 0.14, i * 0.14)), lose: () => [330, 311, 262, 196].forEach((f, i) => tone(f, f * 0.97, 1.1, 'sawtooth', 0.07, i * 0.28)),
};
