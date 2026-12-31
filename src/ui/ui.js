// মেনু, HUD, সাবটাইটেল, মিনিম্যাপ ও কালি-আঁকা দৃশ্য
import { COOLDOWN } from '../game/game.js';
import { isTouch } from '../core/save.js';

export const $ = s => document.querySelector(s);
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const POWERS = [['fire', '1', 'আগুন'], ['ice', '2', 'বরফ'], ['water', '3', 'জল'], ['time', '4', 'সময়']];
const GUIDE = [['L-Click', 'কোপ'], ['R-Click', 'ভারী'], ['Space', 'ডজ'], ['L', 'ব্লক'], ['Q', 'লক'], ['V', 'ক্যামেরা'], ['E', 'কাজ'], ['C', 'লুকানো'], ['Esc', 'মেনু']];

export function createUI() {
  const root = $('#hud'), mapC = $('#minimap'), mg = mapC.getContext('2d');
  let toastT, titleT, promptText = '';
  const powers = $('#powers');
  POWERS.forEach(([k, key, label]) => {
    const d = el('div', 'power ' + k); d.append(el('kbd', '', key), el('span', '', label), el('em'));
    powers.append(d);
  });
  GUIDE.forEach(([k, label]) => { const d = el('div'); d.append(el('kbd', '', k), el('span', '', label)); $('#guide').append(d); });

  let bossName = null;
  return {
    hud(on) { root.hidden = !on; $('#touch').hidden = !(on && isTouch); $('#guide').hidden = isTouch; },
    objective(t) { $('#objective').textContent = t; },
    title(a, b, c) {
      const t = $('#title'); t.replaceChildren(el('small', '', a), el('h2', '', b), el('small', '', c));
      t.classList.add('show'); clearTimeout(titleT); titleT = setTimeout(() => t.classList.remove('show'), 4200);
    },
    toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200); },
    prompt(t) { if (t === promptText) return; promptText = t; $('#prompt').textContent = t || ''; },
    boss(name, ratio = 1, phase = 1) {
      const b = $('#boss'); b.hidden = !name; if (!name) { bossName = null; return; }
      bossName = name; b.querySelector('strong').textContent = `${name}${phase > 1 ? ' · পর্যায় ' + phase : ''}`;
      b.querySelector('i').style.width = Math.max(0, ratio) * 100 + '%';
    },
    letterbox(on, skip) {
      document.body.classList.toggle('cine', on); const b = $('#skip'); b.hidden = !on; if (on) b.onclick = skip;
    },
    subtitle(who, text) {
      const s = $('#subtitle'); s.hidden = !text; if (text) s.replaceChildren(el('b', '', who + ': '), document.createTextNode(text));
    },
    scroll(text) { const s = $('#scroll'); s.querySelector('p').textContent = text; s.hidden = false; setTimeout(() => (s.hidden = true), 5500); },
    frame({ player: p, progress, lock, map, enemies, props, zones, camYaw }) {
      $('#hp i').style.width = (p.hp / p.maxHp) * 100 + '%';
      $('#st i').style.width = Math.max(0, p.stamina) + '%';
      $('#coins').textContent = `${progress.coins} মন`;
      POWERS.forEach(([k], i) => {
        const d = powers.children[i], cd = p.cds[k];
        d.classList.toggle('cool', cd > 0); d.lastChild.textContent = cd > 0 ? Math.ceil(cd) : '';
        d.style.setProperty('--cd', (cd / COOLDOWN[k]) * 100 + '%');
      });
      const r = $('#reticle'); r.hidden = !lock || lock.z > 1;
      if (lock) { r.style.left = (lock.x * 0.5 + 0.5) * 100 + '%'; r.style.top = (-lock.y * 0.5 + 0.5) * 100 + '%'; }
      // মিনিম্যাপ (ক্যামেরার দিক উপরে)
      const W = mapC.width, sc = 2.2;
      mg.clearRect(0, 0, W, W); mg.save(); mg.translate(W / 2, W / 2); mg.rotate(camYaw + Math.PI);
      const X = x => (x - p.pos.x) * sc, Z = z => (z - p.pos.z) * sc;
      mg.fillStyle = mg.strokeStyle = 'rgba(214,203,178,.34)'; mg.lineCap = 'round';
      for (const e of map.edges) { mg.lineWidth = e.w * 2 * sc; mg.strokeStyle = e.locked ? 'rgba(190,50,40,.5)' : 'rgba(214,203,178,.34)'; mg.beginPath(); mg.moveTo(X(e.A.x), Z(e.A.z)); mg.lineTo(X(e.B.x), Z(e.B.z)); mg.stroke(); }
      for (const n of map.nodes) { mg.beginPath(); mg.arc(X(n.x), Z(n.z), n.r * sc, 0, 7); mg.fill(); }
      const dot = (x, z, c, s = 3) => { mg.fillStyle = c; mg.beginPath(); mg.arc(X(x), Z(z), s, 0, 7); mg.fill(); };
      zones.forEach(z => { if (z.state !== 'done') { mg.strokeStyle = '#e8b04a'; mg.lineWidth = 2; mg.beginPath(); mg.arc(X(z.node.x), Z(z.node.z), z.boss ? 9 : 5, 0, 7); mg.stroke(); } });
      props.forEach(o => { if (!o.done && ['rescue', 'lantern', 'gate', 'scroll'].includes(o.kind)) dot(o.pos.x, o.pos.z, { rescue: '#62ffa8', lantern: '#8fd8ff', gate: '#c98a4a', scroll: '#fff0b0' }[o.kind], 4); });
      enemies.forEach(e => { if (e.hp > 0) dot(e.pos.x, e.pos.z, '#ff4a3d', e.boss ? 6 : 3); });
      mg.restore(); mg.fillStyle = '#fff'; mg.beginPath(); mg.moveTo(W / 2, W / 2 - 7); mg.lineTo(W / 2 + 5, W / 2 + 5); mg.lineTo(W / 2 - 5, W / 2 + 5); mg.fill();
    }
  };
}

/** সুমি-এ (কালি) ধাঁচের ব্যাকগ্রাউন্ড আঁকা */
export function inkArt(canvas, kind) {
  const W = (canvas.width = 1280), H = (canvas.height = 720), g = canvas.getContext('2d');
  let s = kind.length * 7919 + kind.charCodeAt(0);
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const skies = { castle: ['#2a1210', '#b4552a'], rain: ['#0d1420', '#4a5a72'], gate: ['#1a0c10', '#7a2a22'], shrine: ['#1c2420', '#b9a57c'], moon: ['#12020a', '#5a0a16'], sunrise: ['#3a2a52', '#ffb46a'] };
  const [a, b] = skies[kind] || skies.rain;
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  if (kind === 'moon' || kind === 'sunrise') { g.fillStyle = kind === 'moon' ? '#d8202e' : '#ffe2a8'; g.shadowColor = g.fillStyle; g.shadowBlur = 90; g.beginPath(); g.arc(W * 0.68, H * (kind === 'moon' ? 0.3 : 0.6), 120, 0, 7); g.fill(); g.shadowBlur = 0; }
  for (let layer = 0; layer < 3; layer++) { // পাহাড়
    g.fillStyle = `rgba(8,6,10,${0.25 + layer * 0.25})`; g.beginPath(); g.moveTo(0, H);
    let y = H * (0.48 + layer * 0.13);
    for (let x = 0; x <= W; x += 40) { y += (r() - 0.5) * 48; y = Math.max(H * 0.3, Math.min(H * 0.92, y)); g.lineTo(x, y); }
    g.lineTo(W, H); g.fill();
  }
  g.fillStyle = '#07050a';
  const roof = (x, y, w) => { g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w * 0.55, y - 8, x - w * 0.45, y - w * 0.32); g.lineTo(x + w * 0.45, y - w * 0.32); g.quadraticCurveTo(x + w * 0.55, y - 8, x + w, y); g.fill(); };
  if (kind === 'castle' || kind === 'moon') for (let i = 0; i < 4; i++) { const w = 190 - i * 34, y = H * 0.82 - i * 92; g.fillRect(W * 0.38 - w * 0.55, y, w * 1.1, 90); roof(W * 0.38, y + 6, w); }
  if (kind === 'gate' || kind === 'shrine') { const x = W * 0.5, y = H * 0.9; g.fillStyle = kind === 'shrine' ? '#5a120c' : '#0a0508'; g.fillRect(x - 190, y - 330, 30, 340); g.fillRect(x + 160, y - 330, 30, 340); g.fillRect(x - 250, y - 345, 500, 28); g.fillRect(x - 215, y - 280, 430, 20); }
  // যোদ্ধার ছায়ামূর্তি
  const x = W * (kind === 'rain' ? 0.5 : 0.74), y = H * 0.93;
  g.fillStyle = '#050307'; g.beginPath(); g.moveTo(x - 55, y); g.lineTo(x - 26, y - 110); g.lineTo(x - 40, y - 165); g.lineTo(x - 10, y - 185); g.lineTo(x + 24, y - 182); g.lineTo(x + 42, y - 150); g.lineTo(x + 26, y - 110); g.lineTo(x + 58, y); g.fill();
  g.beginPath(); g.arc(x + 4, y - 208, 22, 0, 7); g.fill();
  g.strokeStyle = '#a3141c'; g.lineWidth = 14; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y - 182); g.bezierCurveTo(x - 60, y - 190, x - 90, y - 140, x - 165, y - 165); g.stroke();
  g.strokeStyle = '#d8dde4'; g.lineWidth = 4; g.beginPath(); g.moveTo(x + 36, y - 130); g.quadraticCurveTo(x + 110, y - 100, x + 170, y - 45); g.stroke();
  for (let i = 0; i < (kind === 'rain' || kind === 'gate' ? 600 : 90); i++) {
    const px = r() * W, py = r() * H;
    if (kind === 'rain' || kind === 'gate') { g.strokeStyle = 'rgba(200,215,255,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px, py); g.lineTo(px - 6, py + 26); g.stroke(); }
    else { g.fillStyle = kind === 'castle' ? 'rgba(255,150,50,.7)' : 'rgba(255,190,200,.55)'; g.beginPath(); g.ellipse(px, py, 3 + r() * 3, 2, r() * 6, 0, 7); g.fill(); }
  }
}
