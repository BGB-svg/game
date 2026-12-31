const KEY = 'nightfighter.';
const read = (k, d) => { try { const v = localStorage.getItem(KEY + k); return v ? JSON.parse(v) : d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch { return false; } };

export const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

const defaults = {
  music: 0.55, sfx: 0.8, vo: 1, musicOn: true, sfxOn: true, voOn: true,
  quality: isTouch ? 'low' : 'high', sens: 1, fpSens: 1, invertY: false,
  bloom: 1, shadows: true, grade: 1, rumble: true, banterUrl: ''
};
export const settings = Object.assign({}, defaults, read('settings', {}));
export const saveSettings = () => write('settings', settings);

export const newProgress = () => ({
  level: 0, unlocked: 0, coins: 0, scrolls: [], seenPrologue: false, finished: false,
  up: { blade: 0, armor: 0, scarf: 0, stance: 0, fire: 0, ice: 0, water: 0, time: 0 }
});
const fix = p => p && Object.assign(newProgress(), p, { up: Object.assign(newProgress().up, p.up) });

export const store = {
  auto: () => fix(read('auto', null)),
  saveAuto: p => write('auto', p),
  slot: i => { const s = read('slot' + i, null); return s && { ...s, p: fix(s.p) }; },
  saveSlot: (i, p) => write('slot' + i, { p, when: new Date().toLocaleString('bn-BD') })
};
