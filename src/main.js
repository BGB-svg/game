import { createRenderer } from './gfx/renderer.js';
import { createGame } from './game/game.js';
import { createUI, inkArt, $, el } from './ui/ui.js';
import { settings, saveSettings, store, newProgress, isTouch } from './core/save.js';
import { initInput, initTouch, pollPad, endFrame, wasPressed, releaseAll } from './core/input.js';
import { initAudio, applyVolumes, sfx, music, speak, stopVoice, voFiles, ambience } from './core/audio.js';
import { LEVEL_TEXT, PROLOGUE, EPILOGUE, TIPS, CREDIT } from './data/story.js';

const canvas = $('#game');
let view, ui, game;
const screen = $('#screen'), panel = $('#panel'), art = $('#art');
let current = 'boot';

// ---------- সাধারণ পর্দা ----------
function show(name, { backdrop = null } = {}) {
  current = name; screen.hidden = false; screen.className = 'screen ' + name; panel.replaceChildren();
  art.hidden = !backdrop; if (backdrop) inkArt(art, backdrop);
}
const hide = () => { screen.hidden = true; current = 'play'; };
const button = (label, fn, cls = '') => { const b = el('button', cls, label); b.onclick = () => { initAudio(); sfx('coin'); fn(); }; return b; };
const h = (tag, text, cls) => el(tag, cls, text);

async function loadManifest() {
  // ঐচ্ছিক: নিজের ভয়েস ফাইল। ফাইল না থাকলে গেম থামে না, শুধু কনসোলে রিপোর্ট করে।
  try {
    const m = await (await fetch('assets/manifest.json')).json();
    const missing = [];
    await Promise.all(Object.entries(m.voice || {}).map(async ([id, url]) => {
      const ok = await fetch(url, { method: 'HEAD' }).then(r => r.ok).catch(() => false);
      ok ? (voFiles[id] = url) : missing.push(url);
    }));
    if (missing.length) console.warn('[Missing assets]', missing);
  } catch { console.info('[assets] manifest পাওয়া যায়নি, বিল্ট-ইন অডিও ব্যবহার হচ্ছে'); }
}

function loading(levelIndex, then) {
  const T = LEVEL_TEXT[levelIndex];
  show('loading', { backdrop: ['gate', 'shrine', 'rain', 'shrine', 'castle', 'rain', 'shrine', 'sunrise', 'castle', 'moon'][levelIndex] });
  const bar = h('div', '', 'bar'), fill = h('i'); bar.append(fill);
  panel.append(h('small', `লেভেল ${levelIndex + 1} / ১০`), h('h2', T.name), h('p', T.sub), h('p', TIPS[(Math.random() * TIPS.length) | 0], 'tip'), bar);
  const step = pct => new Promise(res => { fill.style.width = pct + '%'; setTimeout(res, 90); });
  (async () => {
    await step(20);
    game.load(levelIndex, { menu: true });
    await step(65);
    view.renderer.compile(view.scene, view.camera);
    await step(100);
    then();
  })();
}

function startLevel(i) {
  releaseAll();
  loading(i, () => {
    game.load(i); hide(); game.paused = false;
    if (!isTouch) ui.toast('স্ক্রিনে ক্লিক করলে মাউস লক হবে');
  });
}

function mainMenu() {
  game.paused = false; game.photo = false; stopVoice(); ui.hud(false);
  if (!game.menuMode) game.load(0, { menu: true });
  show('menu'); music('menu');
  const auto = store.auto();
  const list = h('nav');
  list.append(
    button(auto ? `চালিয়ে যাও (লেভেল ${auto.level + 1})` : 'খেলা শুরু করো', () => {
      game.progress = auto || newProgress();
      game.progress.seenPrologue ? startLevel(game.progress.level) : slides(PROLOGUE, 'P', () => { game.progress.seenPrologue = true; store.saveAuto(game.progress); startLevel(game.progress.level); });
    }, 'primary'),
    button('লেভেল', levels), button('সেভ', () => slots('save')), button('লোড', () => slots('load')),
    button('আপগ্রেড', () => shop(mainMenu)), button('সেটিংস', () => options(mainMenu)),
    button('বের হও', () => { show('title'); panel.append(h('h1', 'NIGHT FIGHTER'), h('p', 'ট্যাবটি এখন বন্ধ করতে পারো।'), button('ফিরে আসো', mainMenu)); music('none'); ambience(0, 0); })
  );
  panel.append(h('h1', 'NIGHT FIGHTER'), h('p', 'কাগেমোরির শেষ তলোয়ার', 'tag'), list, h('small', CREDIT, 'credit'));
}

function levels() {
  show('list'); const p = store.auto() || newProgress();
  const grid = h('div', '', 'grid');
  LEVEL_TEXT.forEach((t, i) => {
    const b = button('', () => { game.progress = p; p.level = i; startLevel(i); }, 'card');
    b.append(h('small', `${i + 1}`), h('strong', t.name), h('span', t.sub));
    b.disabled = i > p.unlocked; grid.append(b);
  });
  panel.append(h('h2', 'লেভেল'), grid, button('ফিরে যাও', mainMenu));
}

function slots(mode) {
  show('list'); const auto = store.auto();
  panel.append(h('h2', mode === 'save' ? 'সেভ করো' : 'লোড করো'));
  [1, 2, 3].forEach(i => {
    const s = store.slot(i);
    const b = button(`স্লট ${i}: ${s ? `লেভেল ${s.p.level + 1}, ${s.p.coins} মন, ${s.when}` : 'খালি'}`, () => {
      if (mode === 'save') { store.saveSlot(i, auto || newProgress()); slots(mode); }
      else { game.progress = s.p; store.saveAuto(s.p); mainMenu(); }
    });
    if (mode === 'load' && !s) b.disabled = true;
    panel.append(b);
  });
  panel.append(button('ফিরে যাও', mainMenu));
}

const UPGRADES = [
  ['blade', 'কাতানা ধার', 'ক্ষতি +২০%'], ['armor', 'বর্ম', 'জীবন +২৫, ক্ষতি −৮%'], ['stance', 'ভঙ্গি', 'দ্রুত কোপ, বড় প্যারি জানালা'],
  ['fire', 'আগুন', 'বেশি ক্ষতি, কম অপেক্ষা'], ['ice', 'বরফ', 'দীর্ঘ জমাট'], ['water', 'জল', 'বেশি ক্ষতি'], ['time', 'সময়', 'দীর্ঘ স্থিরতা'], ['scarf', 'স্কার্ফ রং', 'শুধু সাজ']
];
function shop(back) {
  show('list'); game.progress ||= store.auto() || newProgress();
  const p = game.progress;
  const grid = h('div', '', 'grid');
  UPGRADES.forEach(([k, name, desc]) => {
    const lv = p.up[k], cost = (lv + 1) * (k === 'scarf' ? 60 : 130);
    const b = button('', () => { p.coins -= cost; p.up[k]++; store.saveAuto(p); shop(back); }, 'card');
    b.append(h('strong', `${name} (${lv}/3)`), h('span', desc), h('small', lv >= 3 ? 'সর্বোচ্চ' : `${cost} মন`));
    b.disabled = lv >= 3 || p.coins < cost; grid.append(b);
  });
  panel.append(h('h2', `আপগ্রেড · ${p.coins} মন`), grid, h('p', 'বর্ম ও স্কার্ফ পরের লেভেল লোড থেকে পুরো কার্যকর হবে।'), button('ফিরে যাও', back));
}

function options(back) {
  show('list');
  const form = h('div', '', 'form');
  const row = (label, input) => { const l = h('label'); l.append(h('span', label), input); form.append(l); };
  const change = () => { saveSettings(); applyVolumes(); view.apply(); };
  const toggle = (label, key) => { const i = el('input'); i.type = 'checkbox'; i.checked = settings[key]; i.onchange = () => { settings[key] = i.checked; change(); }; row(label, i); };
  const range = (label, key, min, max) => { const i = el('input'); i.type = 'range'; i.min = min; i.max = max; i.step = 0.05; i.value = settings[key]; i.oninput = () => { settings[key] = +i.value; change(); }; row(label, i); };
  toggle('মিউজিক', 'musicOn'); range('মিউজিকের জোর', 'music', 0, 1); toggle('সাউন্ড ইফেক্ট', 'sfxOn'); range('ইফেক্টের জোর', 'sfx', 0, 1); toggle('ভয়েস', 'voOn'); range('ভয়েসের জোর', 'vo', 0, 1);
  const sel = el('select'); [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']].forEach(([v, t]) => { const o = el('option', '', t); o.value = v; sel.append(o); }); sel.value = settings.quality; sel.onchange = () => { settings.quality = sel.value; change(); }; row('গ্রাফিক্স (পরের লোডে পুরো প্রয়োগ)', sel);
  toggle('ছায়া', 'shadows'); range('ব্লুম', 'bloom', 0, 2); range('কালার গ্রেডিং', 'grade', 0, 1);
  range('থার্ড পার্সন সংবেদনশীলতা', 'sens', 0.3, 2.5); range('ফার্স্ট পার্সন সংবেদনশীলতা', 'fpSens', 0.3, 2.5); toggle('Y অক্ষ উল্টাও', 'invertY'); toggle('ভাইব্রেশন', 'rumble');
  const url = el('input'); url.type = 'url'; url.placeholder = 'ঐচ্ছিক'; url.value = settings.banterUrl; url.onchange = () => { settings.banterUrl = url.value.trim(); saveSettings(); }; row('AI ব্যান্টার প্রক্সি URL', url);
  const danger = button('নতুন গেম', () => {
    if (danger.dataset.sure) { store.saveAuto(newProgress()); game.progress = null; mainMenu(); }
    else { danger.dataset.sure = 1; danger.textContent = 'নিশ্চিত? অটো-সেভ মুছে যাবে, আবার চাপো'; }
  }, 'danger');
  panel.append(h('h2', 'সেটিংস'), form, ...(back === mainMenu ? [danger] : []), button('ফিরে যাও', back));
}

function pause() {
  if (current !== 'play' || !game.running) return;
  game.paused = true; document.exitPointerLock?.(); releaseAll();
  show('pause');
  panel.append(h('h2', 'বিরতি'),
    button('খেলায় ফেরো', resume, 'primary'),
    button('আপগ্রেড', () => shop(() => { game.paused = false; current = 'play'; pause(); })),
    button('ফটো মোড', photo),
    button('সেটিংস', () => options(() => { current = 'play'; pause(); })),
    button('চেকপয়েন্ট নয়, লেভেল আবার শুরু', () => startLevel(game.level)),
    button('মূল মেনু', () => { store.saveAuto(game.progress); game.unload(); mainMenu(); }));
}
function resume() { hide(); game.paused = false; releaseAll(); if (!isTouch) canvas.requestPointerLock?.()?.catch?.(() => {}); }

function photo() {
  hide(); current = 'photo'; game.paused = false; game.togglePhoto(true); ui.hud(false);
  const bar = $('#photobar'); bar.hidden = false; bar.replaceChildren(
    h('span', 'টেনে ঘোরাও · W/S দিয়ে জুম'),
    button('ছবি সেভ', () => { view.render(); canvas.toBlob(b => { const a = el('a'); a.href = URL.createObjectURL(b); a.download = `night-fighter-L${game.level + 1}.png`; a.click(); }); }),
    button('বন্ধ', () => { bar.hidden = true; game.togglePhoto(false); ui.hud(true); current = 'play'; pause(); }));
}

/** কালি-আঁকা বর্ণনা দৃশ্য (প্রোলগ, মিশন শেষে গল্প, এপিলগ) */
function slides(list, prefix, done) {
  let i = 0;
  music('menu');
  const next = () => {
    stopVoice();
    if (i >= list.length) return done();
    const s = list[i++];
    show('story', { backdrop: s.art });
    speak(`${prefix}${i}`, s.text, 'narrator');
    panel.append(h('p', s.text, 'narration'), button('চালিয়ে যাও', next, 'primary'), button('বাদ দাও', () => { stopVoice(); done(); }));
  };
  next();
}

function onComplete(level, stats, after) {
  const p = game.progress;
  p.unlocked = Math.max(p.unlocked, Math.min(9, level + 1)); p.level = Math.min(9, level + 1); if (level === 9) p.finished = true;
  store.saveAuto(p); ui.hud(false); game.unload();
  const summary = () => {
    show('story', { backdrop: level === 9 ? 'sunrise' : ['shrine', 'rain', 'castle', 'gate', 'moon'][level % 5] });
    speak(`after${level + 1}`, after, 'narrator');
    const min = Math.floor(stats.time / 60), sec = Math.floor(stats.time % 60);
    panel.append(h('h2', `${LEVEL_TEXT[level].name}: সম্পন্ন`), h('p', after, 'narration'),
      h('p', `পরাজিত ${stats.kills} · কয়েন +${stats.coins} · সময় ${min}:${String(sec).padStart(2, '0')} · পুনরুত্থান ${stats.revives}`),
      button('চালিয়ে যাও', () => { stopVoice(); level === 9 ? slides(EPILOGUE, 'E', mainMenu) : startLevel(level + 1); }, 'primary'),
      button('আপগ্রেড', () => shop(summary)));
    game.load(0, { menu: true });
  };
  summary();
}

// ---------- চালু ----------
function boot() {
  try { view = createRenderer(canvas); }
  catch (e) { show('title'); panel.append(h('h1', 'NIGHT FIGHTER'), h('p', 'এই ব্রাউজারে WebGL2 চালু নেই। Chrome, Edge বা Safari-এর নতুন সংস্করণে খুলুন।')); console.error(e); return; }
  ui = createUI(); game = createGame(view, ui); game.onComplete = onComplete;
  initInput(canvas, () => current === 'play' && !game.paused && !game.cutscene);
  initTouch($('#touch'));
  loadManifest();
  show('title');
  panel.append(h('h1', 'NIGHT FIGHTER'), h('p', CREDIT, 'tag'), button('শুরু করতে চাপো', () => { sfx('draw'); ambience(1, 0.4); loading(0, mainMenu); }, 'primary'), h('small', isTouch ? 'ফোন আড়াআড়ি (landscape) ধরো' : 'হেডফোন লাগালে ভালো লাগবে'));

  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && current === 'play' && !game.cutscene && game.running && !game.completed && !isTouch) pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  addEventListener('keydown', e => { if (e.code === 'Enter' && game.cutscene) game.endCutscene(); });

  let last = performance.now();
  view.renderer.setAnimationLoop(now => {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    pollPad(dt);
    if (wasPressed('pause')) { current === 'pause' ? resume() : pause(); }
    if (wasPressed('photo') && current === 'play') photo();
    game.update(dt);
    view.render();
    endFrame();
  });
  window.__nf = { game, view, startLevel: i => { game.progress ||= newProgress(); startLevel(i); }, state: () => current };
}
boot();
