// সব শব্দ WebAudio দিয়ে তৈরি: কোনো বাইরের ফাইল লাগে না।
// নিজের রেকর্ড করা ভয়েস দিতে assets/audio/vo/ ফোল্ডার আর assets/manifest.json দেখুন।
import { settings } from './save.js';

let ctx, master, musicBus, sfxBus, noiseBuf, rainGain, windGain, dist;
let mode = 'none', step = 0, nextT = 0, timer = null, frozen = false;
export const voFiles = {};

export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
  master = ctx.createGain(); master.connect(comp);
  musicBus = ctx.createGain(); musicBus.connect(master);
  sfxBus = ctx.createGain(); sfxBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  dist = ctx.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 9); }
  dist.curve = curve;
  const cab = ctx.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = 2600;
  const g = ctx.createGain(); g.gain.value = 0.11; dist.connect(cab).connect(g).connect(musicBus);
  rainGain = loopNoise('highpass', 1800, 0);
  windGain = loopNoise('bandpass', 420, 0);
  applyVolumes();
  timer = setInterval(schedule, 40);
}
export function applyVolumes() {
  if (!ctx) return;
  musicBus.gain.value = settings.musicOn ? settings.music : 0;
  sfxBus.gain.value = settings.sfxOn ? settings.sfx : 0;
}
function loopNoise(type, freq, vol) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = vol; s.connect(f).connect(g).connect(sfxBus); s.start();
  return g;
}
export function ambience(rain, wind) {
  if (!ctx) return;
  rainGain.gain.setTargetAtTime(rain * 0.16, ctx.currentTime, 0.5);
  windGain.gain.setTargetAtTime(wind * 0.2, ctx.currentTime, 0.5);
}

function tone(freq, t, dur, { type = 'sine', vol = 0.2, to = null, bus = sfxBus, attack = 0.005 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
function noise(t, dur, { type = 'bandpass', freq = 1000, to = null, q = 1, vol = 0.3, bus = sfxBus } = {}) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(bus); s.start(t, Math.random()); s.stop(t + dur);
}

export function sfx(name) {
  if (!ctx || !settings.sfxOn) return;
  const t = ctx.currentTime;
  const S = {
    swing: () => noise(t, 0.18, { freq: 700, to: 3200, q: 2, vol: 0.35 }),
    heavy: () => noise(t, 0.3, { freq: 300, to: 1800, q: 2, vol: 0.5 }),
    clash: () => { [2100, 3170, 4420].forEach(f => tone(f, t, 0.35, { type: 'triangle', vol: 0.09 })); noise(t, 0.08, { type: 'highpass', freq: 3000, vol: 0.4 }); },
    parry: () => { [1800, 2700, 3600, 5400].forEach(f => tone(f, t, 0.8, { vol: 0.09 })); },
    hit: () => { noise(t, 0.12, { type: 'lowpass', freq: 900, vol: 0.6 }); tone(120, t, 0.15, { to: 50, vol: 0.4 }); },
    step: () => noise(t, 0.07, { type: 'lowpass', freq: 500, vol: 0.12 }),
    draw: () => { noise(t, 0.7, { type: 'highpass', freq: 2000, to: 7000, vol: 0.2 }); tone(3200, t + 0.45, 1.2, { vol: 0.08 }); },
    coin: () => { tone(1320, t, 0.12, { vol: 0.12 }); tone(1980, t + 0.07, 0.2, { vol: 0.12 }); },
    fire: () => { noise(t, 1.2, { type: 'lowpass', freq: 1600, to: 200, vol: 0.7 }); tone(90, t, 0.8, { type: 'sawtooth', to: 40, vol: 0.2 }); },
    ice: () => { for (let i = 0; i < 9; i++) tone(1800 + Math.random() * 3000, t + i * 0.04, 0.3, { type: 'triangle', vol: 0.07 }); },
    water: () => noise(t, 1.3, { freq: 250, to: 1400, q: 0.7, vol: 0.8 }),
    time: () => { tone(880, t, 1.4, { to: 55, vol: 0.25 }); tone(886, t, 1.4, { to: 57, vol: 0.25 }); },
    resume: () => { tone(60, t, 0.7, { to: 300, vol: 0.4 }); noise(t + 0.3, 0.5, { type: 'lowpass', freq: 800, vol: 0.5 }); },
    thunder: () => { noise(t, 2.8, { type: 'lowpass', freq: 380, to: 60, vol: 1 }); noise(t, 0.25, { type: 'highpass', freq: 1500, vol: 0.3 }); },
    bell: () => [110, 221, 277, 353, 540].forEach((f, i) => tone(f, t, 3.5 - i * 0.4, { vol: 0.18 })),
    roar: () => { tone(110, t, 1, { type: 'sawtooth', to: 45, vol: 0.3 }); noise(t, 1, { freq: 250, q: 3, vol: 0.5 }); },
    gold: () => [392, 494, 587, 784].forEach((f, i) => tone(f, t + i * 0.09, 1.4, { vol: 0.13 })),
    arrow: () => noise(t, 0.2, { freq: 2500, to: 900, q: 4, vol: 0.25 }),
    break: () => { noise(t, 0.5, { type: 'lowpass', freq: 2500, to: 150, vol: 0.8 }); tone(70, t, 0.4, { to: 35, vol: 0.5 }); }
  };
  S[name]?.();
}

// ---------- মূল জাপানি মেটাল সাউন্ডট্র্যাক (প্রসিডিউরাল) ----------
const E = 82.41, semi = n => E * Math.pow(2, n / 12);
const SCALE = [0, 1, 5, 7, 8, 12, 13, 17]; // ইন স্কেল
const MODES = {
  menu: { bpm: 76, riff: null, drums: 'taiko', lead: 0.55 },
  explore: { bpm: 92, riff: [0, , , , , , 1, , 0, , , , 5, , , ,], drums: 'taiko', lead: 0.3 },
  combat: { bpm: 140, riff: [0, 0, 12, 0, 0, 1, 0, 0, 0, 0, 12, 0, 5, , 1, ,], drums: 'metal', lead: 0.2 },
  boss: { bpm: 158, riff: [0, 0, 0, 1, 0, 0, 5, 0, 0, 0, 0, 8, 0, 7, 1, 1], drums: 'double', lead: 0.45 },
  victory: { bpm: 84, riff: [0, , , , 7, , , , 8, , , , 12, , , ,], drums: 'taiko', lead: 0.8 }
};
let intensity = 0;
export function music(m, hot = 0) { intensity = hot; if (m !== mode) { mode = m; step = 0; } }
export function setFrozen(f) { frozen = f; if (ctx) musicBus.gain.setTargetAtTime(f ? 0 : (settings.musicOn ? settings.music : 0), ctx.currentTime, 0.08); }

function guitar(n, t, dur) {
  [n, n + 7, n + 12].forEach((s, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth';
    o.frequency.value = semi(s) * (1 + i * 0.002);
    g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(dist); o.start(t); o.stop(t + dur);
  });
  tone(semi(n) / 2, t, dur, { type: 'triangle', vol: 0.25, bus: musicBus });
}
const kick = t => tone(130, t, 0.14, { to: 40, vol: 0.55, bus: musicBus });
const snare = t => { noise(t, 0.14, { freq: 1900, q: 0.8, vol: 0.35, bus: musicBus }); tone(190, t, 0.1, { vol: 0.2, bus: musicBus }); };
const taiko = (t, v = 0.55) => { tone(95, t, 0.6, { to: 48, vol: v, bus: musicBus }); noise(t, 0.08, { type: 'lowpass', freq: 600, vol: v * 0.6, bus: musicBus }); };
const shamisen = (n, t) => { tone(semi(n) * 2, t, 0.28, { type: 'sawtooth', vol: 0.07, bus: musicBus }); tone(semi(n) * 4, t, 0.1, { type: 'square', vol: 0.03, bus: musicBus }); };
const flute = (n, t, d) => { tone(semi(n) * 4, t, d, { vol: 0.09, to: semi(n) * 4.04, attack: 0.15, bus: musicBus }); noise(t, d * 0.7, { freq: semi(n) * 8, q: 9, vol: 0.05, bus: musicBus }); };

function schedule() {
  if (!ctx || mode === 'none' || !settings.musicOn || frozen) { if (ctx) nextT = ctx.currentTime + 0.1; return; }
  const M = MODES[mode];
  const s16 = 60 / (M.bpm * (1 + intensity * 0.08)) / 4;
  while (nextT < ctx.currentTime + 0.15) {
    const i = step % 16, bar = Math.floor(step / 16) % 4, t = Math.max(nextT, ctx.currentTime);
    const n = M.riff?.[i];
    if (n !== undefined) guitar(n + (bar === 3 ? 1 : 0), t, M.bpm > 120 ? s16 * 0.9 : s16 * 5);
    if (M.drums === 'taiko') { if (i === 0) taiko(t); if (i === 10 && bar % 2) taiko(t, 0.3); }
    else {
      if (M.drums === 'double' ? i % 2 === 0 || intensity > 0.6 : [0, 3, 8, 10].includes(i)) kick(t);
      if (i === 4 || i === 12) snare(t);
      if (i % 2 === 0) noise(t, 0.04, { type: 'highpass', freq: 7000, vol: 0.09, bus: musicBus });
      if (i === 0 && bar === 0) taiko(t, 0.7);
    }
    if (i % (M.bpm > 120 ? 2 : 4) === 0 && Math.random() < M.lead) shamisen(SCALE[(Math.random() * SCALE.length) | 0], t);
    if (i === 0 && bar % 2 === 0) flute(SCALE[(Math.random() * 6) | 0], t, s16 * 14);
    nextT = t + s16; step++;
  }
}

// ---------- ভয়েস ----------
let speaking = 0;
export const isSpeaking = () => performance.now() < speaking;
export function speak(id, text, who) {
  const dur = Math.max(2.2, text.length * 0.075);
  speaking = performance.now() + dur * 1000;
  if (!settings.voOn) return dur;
  if (voFiles[id]) { const a = new Audio(voFiles[id]); a.volume = settings.vo; a.play().catch(() => {}); stopVoice.cur = a; return dur; }
  // ফাইল না থাকলে ব্রাউজারের বাংলা TTS (থাকলে)। নাহলে শুধু সাবটাইটেল।
  const syn = window.speechSynthesis;
  const v = syn?.getVoices().find(x => x.lang.toLowerCase().startsWith('bn'));
  if (v) {
    const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.volume = settings.vo;
    u.pitch = who === 'aya' || who === 'fox' ? 1.35 : ['boss', 'genzo', 'kurayami', 'monk'].includes(who) ? 0.55 : 0.9;
    syn.cancel(); syn.speak(u);
  }
  return dur;
}
export function stopVoice() { speaking = 0; window.speechSynthesis?.cancel(); stopVoice.cur?.pause(); }
