// কোড দিয়ে বানানো PBR টেক্সচার (ভেজা পাথর, কাঠ, ছাদ, কাদা, বরফ...)
import * as THREE from 'three';

const cache = {};
let seed = 7;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const reseed = s => { seed = s; };

function canvas(n, draw) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  draw(c.getContext('2d'), n); return c;
}
function speckle(g, n, amt, count) {
  for (let i = 0; i < count; i++) {
    const k = rnd() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${k},${k},${k},${rnd() * amt * 0.7})`;
    g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 3, 1 + rnd() * 3);
  }
}
const tex = (c, color) => {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace; return t;
};
function normalFrom(c, strength) {
  const n = c.width, src = c.getContext('2d').getImageData(0, 0, n, n).data;
  return canvas(n, g => {
    const out = g.createImageData(n, n), h = (x, y) => src[(((y + n) % n) * n + ((x + n) % n)) * 4] / 255;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = (h(x - 1, y) - h(x + 1, y)) * strength, dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
      out.data[i] = (dx / l * 0.5 + 0.5) * 255; out.data[i + 1] = (dy / l * 0.5 + 0.5) * 255;
      out.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
    }
    g.putImageData(out, 0, 0);
  });
}

const painters = {
  cobble(g, n) {
    g.fillStyle = '#1b1c1e'; g.fillRect(0, 0, n, n);
    // অসমান পাথর: ঝাঁকানো গ্রিডের ভোরোনয় সেল
    const N = 6, s = n / N, seeds = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) seeds.push([(x + 0.15 + rnd() * 0.7) * s, (y + 0.15 + rnd() * 0.7) * s, 62 + rnd() * 50]);
    const img = g.getImageData(0, 0, n, n);
    for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {
      let d1 = 1e9, d2 = 1e9, v = 0;
      for (const [sx, sy, sv] of seeds) {
        let dx = Math.abs(px - sx), dy = Math.abs(py - sy); dx = Math.min(dx, n - dx); dy = Math.min(dy, n - dy);
        const d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; v = sv; } else if (d < d2) d2 = d;
      }
      const edge = Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) / 9), c = 22 + (v - 22) * Math.sqrt(edge), i = (py * n + px) * 4;
      img.data[i] = c; img.data[i + 1] = c + 2; img.data[i + 2] = c + 5;
    }
    g.putImageData(img, 0, 0); speckle(g, n, 0.25, 3500);
  },
  dirt(g, n) {
    g.fillStyle = '#6b5a47'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 500; i++) { const v = 50 + rnd() * 70; g.fillStyle = `rgba(${v + 20},${v + 5},${v - 15},0.35)`; g.beginPath(); g.ellipse(rnd() * n, rnd() * n, 3 + rnd() * 18, 2 + rnd() * 10, rnd() * 6, 0, 7); g.fill(); }
    speckle(g, n, 0.3, 4000);
  },
  wood(g, n) {
    for (let x = 0; x < n; x += n / 6) {
      const v = 55 + rnd() * 35; g.fillStyle = `rgb(${v + 25},${v},${v - 22})`; g.fillRect(x, 0, n / 6, n);
      g.strokeStyle = 'rgba(0,0,0,.3)';
      for (let i = 0; i < 14; i++) { g.beginPath(); const px = x + rnd() * n / 6; g.moveTo(px, 0); g.bezierCurveTo(px + 6, n * 0.3, px - 6, n * 0.6, px, n); g.stroke(); }
      g.fillStyle = '#100b07'; g.fillRect(x, 0, 3, n);
    }
  },
  stone(g, n) {
    g.fillStyle = '#6d6e70'; g.fillRect(0, 0, n, n); speckle(g, n, 0.35, 6000);
    g.strokeStyle = 'rgba(15,15,18,.7)'; g.lineWidth = 3;
    for (let y = 0; y < 5; y++) { const h = n / 5; g.beginPath(); g.moveTo(0, y * h); g.lineTo(n, y * h); g.stroke(); for (let x = (y % 2) * 40; x < n; x += 90) { g.beginPath(); g.moveTo(x, y * h); g.lineTo(x + rnd() * 8, y * h + h); g.stroke(); } }
  },
  snow(g, n) {
    g.fillStyle = '#d9e2ea'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${150 + rnd() * 100},${170 + rnd() * 85},255,0.18)`; g.beginPath(); g.ellipse(rnd() * n, rnd() * n, 4 + rnd() * 24, 3 + rnd() * 12, rnd() * 6, 0, 7); g.fill(); }
  },
  roof(g, n) {
    g.fillStyle = '#20242a'; g.fillRect(0, 0, n, n);
    for (let x = 0; x < n; x += 32) { const gr = g.createLinearGradient(x, 0, x + 32, 0); gr.addColorStop(0, '#15181d'); gr.addColorStop(0.5, '#4a515c'); gr.addColorStop(1, '#15181d'); g.fillStyle = gr; g.fillRect(x, 0, 30, n); for (let y = 0; y < n; y += 42) { g.fillStyle = '#0c0e11'; g.fillRect(x, y, 30, 4); } }
  },
  shoji(g, n) {
    g.fillStyle = '#e8c58c'; g.fillRect(0, 0, n, n); speckle(g, n, 0.1, 1500);
    g.fillStyle = '#2a1a10';
    for (let i = 0; i <= 4; i++) g.fillRect(i * (n - 6) / 4, 0, 6, n);
    for (let i = 0; i <= 6; i++) g.fillRect(0, i * (n - 4) / 6, n, 4);
  },
  cloth(g, n) {
    g.fillStyle = '#808080'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < n; i += 3) { g.fillStyle = `rgba(0,0,0,${0.08 + rnd() * 0.1})`; g.fillRect(i, 0, 1, n); g.fillRect(0, i, n, 1); }
  }
};

export function surface(name, repeat = 1, opts = {}) {
  const key = name + repeat + JSON.stringify(opts);
  if (cache[key]) return cache[key];
  const base = cache['c' + name] ||= canvas(256, painters[name]);
  const map = tex(base, true), normalMap = tex(cache['n' + name] ||= normalFrom(base, opts.bump ?? 3), false);
  map.repeat.set(repeat, repeat); normalMap.repeat.set(repeat, repeat);
  return cache[key] = new THREE.MeshStandardMaterial({ map, normalMap, roughness: opts.rough ?? 0.85, metalness: opts.metal ?? 0.02, color: opts.color ?? 0xffffff });
}

// নরম গোল কণা (আগুন, কুয়াশা, স্ফুলিঙ্গ)
export const softDot = (() => { let t; return () => t ||= tex(canvas(64, g => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }), true); })();
