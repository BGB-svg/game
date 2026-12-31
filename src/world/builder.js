// লেভেল ডেটা থেকে পুরো ম্যাপ বানায়: হাঁটার পথ, উচ্চতা, সাজসজ্জা, আলো, আবহাওয়া।
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surface, softDot, rnd, reseed } from '../gfx/textures.js';
import { q } from '../gfx/renderer.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3();

// ---------- হাঁটার জায়গা ----------
export function makeNav(def) {
  const nodes = def.nodes.map(([x, z, r, y]) => ({ x, z, r, y }));
  const edges = def.edges.map(([a, b, w]) => {
    const A = nodes[a], B = nodes[b], dx = B.x - A.x, dz = B.z - A.z, len = Math.hypot(dx, dz);
    return { a, b, w, A, B, dx, dz, len, locked: false };
  });
  const along = (e, x, z) => THREE.MathUtils.clamp(((x - e.A.x) * e.dx + (z - e.A.z) * e.dz) / (e.len * e.len), 0, 1);
  const edgeY = (e, t) => {
    const s = (e.A.r * 0.9) / e.len, f = 1 - (e.B.r * 0.9) / e.len;
    return THREE.MathUtils.lerp(e.A.y, e.B.y, THREE.MathUtils.clamp((t - s) / Math.max(0.05, f - s), 0, 1));
  };
  function height(x, z) {
    for (const n of nodes) if (Math.hypot(x - n.x, z - n.z) <= n.r) return n.y;
    let best = 1e9, y = 0;
    for (const e of edges) { const t = along(e, x, z), d = Math.hypot(x - e.A.x - e.dx * t, z - e.A.z - e.dz * t) - e.w; if (d < best) { best = d; y = edgeY(e, t); } }
    return y;
  }
  /** pos কে হাঁটার এলাকার ভেতরে রাখে */
  function clamp(pos, pad = 0.35) {
    let best = null, bd = 1e9;
    const consider = (cx, cz, r) => {
      const dx = pos.x - cx, dz = pos.z - cz, d = Math.hypot(dx, dz), out = d - (r - pad);
      if (out < bd) { bd = out; best = [cx, cz, dx / (d || 1), dz / (d || 1), r - pad]; }
    };
    for (const n of nodes) consider(n.x, n.z, n.r);
    for (const e of edges) if (!e.locked) { const t = along(e, pos.x, pos.z); consider(e.A.x + e.dx * t, e.A.z + e.dz * t, e.w); }
    if (bd > 0) { pos.x = best[0] + best[2] * best[4]; pos.z = best[1] + best[3] * best[4]; }
  }
  /** বাইরের বিন্দু থেকে পথের দূরত্ব (সাজসজ্জা বসাতে) */
  function clearance(x, z) {
    let d = 1e9;
    for (const n of nodes) d = Math.min(d, Math.hypot(x - n.x, z - n.z) - n.r);
    for (const e of edges) { const t = along(e, x, z); d = Math.min(d, Math.hypot(x - e.A.x - e.dx * t, z - e.A.z - e.dz * t) - e.w); }
    return d;
  }
  return { nodes, edges, height, clamp, clearance, edgeY };
}

// ---------- ছোট সহায়ক ----------
const at = (g, x, y, z, ry = 0) => g.rotateY(ry).translate(x, y, z);
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (r0, r1, h, s = 8, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r0, r1, h, s).translate(x, y, z);
const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
const glowMat = color => new THREE.MeshBasicMaterial({ color, fog: true });

/** উপাদান অনুযায়ী জিওমেট্রি জমিয়ে একবারে মার্জ (কম ড্র-কল) */
function Batch(parent) {
  const map = new Map();
  return {
    add(mat, geo) { if (geo.index) geo = geo.toNonIndexed(); if (!map.has(mat)) map.set(mat, []); map.get(mat).push(geo); },
    flush(shadow = true) {
      for (const [mat, list] of map) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); }
      map.clear();
    }
  };
}

function instanced(group, geo, mat, items, shadow = false) {
  const m = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => {
    E.set(it.rx || 0, it.ry || 0, it.rz || 0); Q.setFromEuler(E);
    M.compose(V(it.x, it.y, it.z), Q, S.set(it.s || 1, it.sy || it.s || 1, it.s || 1)); m.setMatrixAt(i, M);
    if (it.c) m.setColorAt(i, it.c);
  });
  m.castShadow = shadow; group.add(m); return m;
}

function scatter(nav, bounds, count, minD, maxD, fn) {
  const out = [];
  for (let i = 0, tries = 0; i < count && tries < count * 12; tries++) {
    const x = bounds.x0 + rnd() * (bounds.x1 - bounds.x0), z = bounds.z0 + rnd() * (bounds.z1 - bounds.z0);
    const d = nav.clearance(x, z);
    if (d < minD || d > maxD) continue;
    out.push(fn(x, z, d)); i++;
  }
  return out;
}

/** পথের দুই পাশে নির্দিষ্ট দূরত্বে */
function roadside(nav, step, offset, fn) {
  let k = 0;
  for (const e of nav.edges) {
    const nx = -e.dz / e.len, nz = e.dx / e.len, ang = Math.atan2(e.dx, e.dz);
    for (let d = e.A.r * 0.9; d < e.len - e.B.r * 0.8; d += step) for (const side of [-1, 1]) {
      const t = d / e.len, x = e.A.x + e.dx * t + nx * side * (e.w + offset), z = e.A.z + e.dz * t + nz * side * (e.w + offset);
      if (nav.clearance(x, z) > offset * 0.7) fn(x, nav.edgeY(e, t), z, ang, side, k++);
    }
  }
}

// ---------- স্থাপনা ----------
function house(b, mats, x, y, z, ry, w, d, h, burning) {
  const put = (m, g) => b.add(m, at(g, x, y, z, ry));
  put(mats.stone, box(w + 0.5, 0.4, d + 0.5, 0, 0.2, 0));
  put(mats.wood, box(w, h, d, 0, 0.4 + h / 2, 0));
  for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) put(mats.beam, box(0.25, h + 0.1, 0.25, i * w / 2, 0.4 + h / 2, j * d / 2));
  put(mats.beam, box(w + 0.15, 0.2, d + 0.15, 0, 0.4 + h, 0));
  for (let px = -w / 2 + 1; px < w / 2 - 0.8; px += 1.5) put(rnd() < 0.7 ? mats.shoji : mats.dark, box(1.1, 1.8, 0.08, px + 0.2, 1.4, d / 2 + 0.03));
  put(mats.beam, box(w + 1.2, 0.18, 1.3, 0, 0.45, d / 2 + 0.6));
  // ঢালু টালির ছাদ
  const rh = 1.5, hw = w / 2 + 0.9, hd = d / 2 + 1.1, len = Math.hypot(hd, rh), a = Math.atan2(rh, hd);
  for (const side of [-1, 1]) put(mats.roof, new THREE.BoxGeometry(hw * 2, 0.16, len).rotateX(side * a).translate(0, 0.45 + h + rh / 2, side * hd / 2));
  put(mats.beam, box(hw * 2 + 0.3, 0.25, 0.35, 0, 0.55 + h + rh, 0));
  for (const e of [-1, 1]) { const tri = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rh * 0.85)]); put(mats.wood, new THREE.ShapeGeometry(tri).rotateY(e * Math.PI / 2).translate(e * w / 2, 0.45 + h, 0)); }
  if (burning) for (let i = 0; i < 3; i++) burning.push(V((rnd() - 0.5) * w, h + 0.6 + rnd(), (rnd() - 0.5) * d).applyAxisAngle(V(0, 1, 0), ry).add(V(x, y, z)));
}
function torii(b, mats, x, y, z, ry, w = 5, h = 4.6) {
  const put = (m, g) => b.add(m, at(g, x, y, z, ry));
  for (const s of [-1, 1]) { put(mats.red, cyl(0.2, 0.26, h, 10, s * w / 2, h / 2, 0)); put(mats.dark, cyl(0.32, 0.32, 0.4, 10, s * w / 2, 0.2, 0)); }
  put(mats.red, box(w + 1, 0.3, 0.3, 0, h - 0.9, 0));
  put(mats.red, box(w + 1.8, 0.35, 0.45, 0, h, 0));
  put(mats.dark, box(w + 2.2, 0.2, 0.55, 0, h + 0.28, 0));
}
function stoneLantern(b, mats, x, y, z) {
  b.add(mats.stone, cyl(0.28, 0.36, 0.2, 8, x, y + 0.1, z)); b.add(mats.stone, cyl(0.11, 0.14, 0.9, 8, x, y + 0.65, z));
  b.add(mats.stone, box(0.5, 0.1, 0.5, x, y + 1.15, z)); b.add(mats.lamp, box(0.3, 0.3, 0.3, x, y + 1.35, z));
  b.add(mats.stone, new THREE.ConeGeometry(0.45, 0.3, 4).rotateY(Math.PI / 4).translate(x, y + 1.66, z));
}
function pagoda(b, mats, x, y, z, tiers, size) {
  let h = 0;
  for (let i = 0; i < tiers; i++) {
    const s = size * (1 - i * 0.14);
    b.add(mats.wood, box(s, 2.8, s, x, y + h + 1.4, z));
    for (let k = 0; k < 4; k++) b.add(mats.shoji, at(box(s * 0.45, 1.4, 0.08, 0, 0, s / 2 + 0.02), x, y + h + 1.2, z, k * Math.PI / 2));
    b.add(mats.roof, new THREE.CylinderGeometry(s * 0.35, s * 1.05, 1.3, 4).rotateY(Math.PI / 4).translate(x, y + h + 3.4, z));
    h += 3.6;
  }
  b.add(mats.gold, cyl(0.02, 0.18, 2.5, 6, x, y + h + 1.4, z));
}
function wallRun(b, mats, x0, z0, x1, z1, y, h) {
  const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  b.add(mats.stone, at(box(1.6, h * 0.55, len), cx, y + h * 0.275, cz, ry));
  b.add(mats.plaster, at(box(0.9, h * 0.45, len), cx, y + h * 0.77, cz, ry));
  b.add(mats.roof, at(box(1.7, 0.3, len + 0.2), cx, y + h + 0.1, cz, ry));
}
const banner = (b, mats, x, y, z, ry, m) => {
  b.add(mats.beam, cyl(0.05, 0.05, 3.6, 5, x, y + 1.8, z));
  b.add(m, at(new THREE.PlaneGeometry(0.8, 2, 2, 6), x, y + 2.4, z, ry));
};

// ---------- আবহাওয়া ----------
function weatherSystem(group, kind) {
  const spec = {
    rain: { n: 1, size: 0, color: 0xaac4ff, fall: -22, drift: 2 }, storm: { n: 1.4, size: 0, color: 0xbcd0ff, fall: -28, drift: 9 },
    snow: { n: 0.8, size: 0.09, color: 0xffffff, fall: -1.6, drift: 1.6 }, leaves: { n: 0.2, size: 0.16, color: 0xd8401c, fall: -1.1, drift: 1.8 },
    ash: { n: 0.3, size: 0.07, color: 0x9a948a, fall: -0.5, drift: 1 }, embers: { n: 0.3, size: 0.09, color: 0xff6a22, fall: 1.2, drift: 1 },
    mist: { n: 0.12, size: 0.07, color: 0xd8ff8a, fall: 0.1, drift: 0.4 }, spray: { n: 0.5, size: 0.08, color: 0xdcecff, fall: -0.7, drift: 2.5 }
  }[kind];
  const count = Math.floor(q().rain * spec.n), streak = !spec.size;
  const data = Array.from({ length: count }, () => ({ x: (rnd() - 0.5) * 36, y: rnd() * 16, z: (rnd() - 0.5) * 36, p: rnd() * 7 }));
  const pos = new Float32Array(count * (streak ? 6 : 3));
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mesh = streak
    ? new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: spec.color, transparent: true, opacity: 0.32 }))
    : new THREE.Points(geo, new THREE.PointsMaterial({ color: spec.color, size: spec.size, map: softDot(), transparent: true, depthWrite: false, blending: kind === 'embers' || kind === 'mist' ? THREE.AdditiveBlending : THREE.NormalBlending }));
  mesh.frustumCulled = false; group.add(mesh);
  let t = 0;
  return (dt, center) => {
    t += dt;
    for (let i = 0; i < count; i++) {
      const d = data[i], sway = Math.sin(t * 1.3 + d.p) * spec.drift;
      d.y += spec.fall * dt; d.x += (streak ? spec.drift : sway) * dt;
      if (d.y < 0) d.y += 16; if (d.y > 16) d.y -= 16;
      if (d.x > 18) d.x -= 36; if (d.x < -18) d.x += 36;
      const x = center.x + d.x, y = center.y - 2 + d.y, z = center.z + d.z;
      if (streak) pos.set([x, y, z, x - spec.drift * 0.025, y - spec.fall * 0.025, z], i * 6); else pos.set([x, y, z], i * 3);
    }
    geo.attributes.position.needsUpdate = true;
  };
}

// ---------- মূল নির্মাতা ----------
export function buildLevel(def, index, renderer) {
  reseed(1000 + index * 77);
  const group = new THREE.Group(), nav = makeNav(def), theme = def.theme, dens = q().density;
  const xs = nav.nodes.map(n => n.x), zs = nav.nodes.map(n => n.z), ys = nav.nodes.map(n => n.y);
  const bounds = { x0: Math.min(...xs) - 45, x1: Math.max(...xs) + 45, z0: Math.min(...zs) - 40, z1: Math.max(...zs) + 45 };
  const cx = (bounds.x0 + bounds.x1) / 2, cz = (bounds.z0 + bounds.z1) / 2, top = Math.max(...ys);
  const animated = [], fires = [], lamps = [];
  const wet = ['rain', 'storm', 'spray'].includes(def.weather);

  const mats = {
    ground: surface(def.ground, 1, { rough: wet ? 0.34 : def.ground === 'snow' ? 0.7 : 0.9, metal: wet ? 0.12 : 0.02, bump: 3 }),
    rock: surface('stone', 2, { color: theme === 'snow' ? 0xaab4c0 : theme === 'throne' ? 0x3a2a30 : 0x7a7670 }),
    stone: surface('stone', 1), wood: surface('wood', 1, { rough: wet ? 0.5 : 0.85 }), beam: flat(0x1d120b, { roughness: 0.6 }),
    roof: surface('roof', 2, { rough: wet ? 0.3 : 0.7, metal: 0.2 }), dark: flat(0x07060a), plaster: flat(0xb9b3a6),
    shoji: surface('shoji', 1).clone(), red: flat(0x9b1b12, { roughness: 0.5 }), gold: flat(0xc99a35, { metalness: 0.9, roughness: 0.35 }),
    lamp: glowMat(0xffb35a), banner: flat(0x6e0f12, { side: THREE.DoubleSide }), banner2: flat(0x2b2f3a, { side: THREE.DoubleSide })
  };
  mats.shoji.emissive = new THREE.Color(0xffa347); mats.shoji.emissiveMap = mats.shoji.map; mats.shoji.emissiveIntensity = ['village', 'castle'].includes(theme) ? 0.9 : 0.4;
  const b = Batch(group);

  // পথের মেঝে ও ধার (পাহাড়ি লেভেলে নিচ পর্যন্ত দেয়াল)
  const base = def.floor === 'abyss' ? -45 : def.floor === 'water' ? -4 : Math.min(...ys) - 0.6;
  const uvWorld = g => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 3.4, p.getZ(i) / 3.4); return g; };
  nav.nodes.forEach((n, i) => {
    b.add(mats.ground, uvWorld(new THREE.CircleGeometry(n.r, 48).rotateX(-Math.PI / 2).translate(n.x, n.y + 0.004 + i * 0.0006, n.z)));
    const h = n.y - base;
    if (h > 0.05) b.add(mats.rock, new THREE.CylinderGeometry(n.r, n.r * 1.04, h, 40, 1, true).translate(n.x, n.y - h / 2, n.z));
  });
  for (const e of nav.edges) {
    const steps = Math.ceil(e.len / 1.2), nx = -e.dz / e.len, nz = e.dx / e.len;
    const top3 = [], side = [], uvT = [], uvS = [];
    let prev;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, x = e.A.x + e.dx * t, z = e.A.z + e.dz * t, y = nav.edgeY(e, t);
      const cur = [[x + nx * e.w, y, z + nz * e.w], [x - nx * e.w, y, z - nz * e.w]];
      if (prev) {
        const quad = (arr, uv, a, b2, c, d, u) => { for (const p of [a, b2, c, b2, d, c]) { arr.push(...p); uv.push(u === 'top' ? p[0] / 3.4 : (p[0] + p[2]) / 4, u === 'top' ? p[2] / 3.4 : p[1] / 4); } };
        quad(top3, uvT, prev[0], prev[1], cur[0], cur[1], 'top');
        for (const k of [0, 1]) {
          const a = prev[k], c = cur[k], a2 = [a[0], base, a[2]], c2 = [c[0], base, c[2]];
          if (k === 0) quad(side, uvS, a2, a, c2, c); else quad(side, uvS, a, a2, c, c2);
        }
      }
      prev = cur;
    }
    for (const [arr, uv, mat] of [[top3, uvT, mats.ground], [side, uvS, mats.rock]]) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals(); b.add(mat, g);
    }
  }
  b.flush(false);
  mats.rock.side = mats.ground.side = THREE.DoubleSide;

  // বাইরের ভূমি / পানি / খাদ
  if (def.floor === 'water') {
    const wm = surface('snow', 40, { bump: 6 }).clone(); wm.map = null; wm.color.set(theme === 'falls' ? 0x1d4a58 : 0x0e2230); wm.roughness = 0.08; wm.metalness = 0.7;
    const w = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), wm); w.position.set(cx, -1.3, cz); group.add(w);
    animated.push(dt => { wm.normalMap.offset.x += dt * 0.012; wm.normalMap.offset.y += dt * 0.02; });
  } else if (def.floor !== 'abyss') {
    const g = new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2);
    const gm = surface(def.floor, 120, { rough: wet ? 0.45 : 0.95, color: def.floor === 'dirt' ? (theme === 'bamboo' ? 0x6a7a4a : theme === 'maple' ? 0x8a5a45 : 0x77706a) : 0xffffff });
    const m = new THREE.Mesh(g, gm); m.position.set(cx, base + 0.55, cz); m.receiveShadow = true; group.add(m);
    if (top - base > 2) m.position.y = base;
  }
  // দূরের পর্বত
  const peaks = [];
  for (let i = 0; i < 46; i++) {
    const a = i / 46 * Math.PI * 2, r = 190 + rnd() * 90;
    peaks.push({ x: cx + Math.sin(a) * r, y: (theme === 'cliff' || theme === 'throne' ? -35 : -3), z: cz + Math.cos(a) * r, s: 30 + rnd() * 35, sy: 35 + rnd() * (theme === 'cliff' ? 110 : 55), ry: rnd() * 6 });
  }
  instanced(group, new THREE.ConeGeometry(1, 1, 7, 3).translate(0, 0.5, 0), flat(theme === 'snow' ? 0xaebdd0 : theme === 'throne' ? 0x16040a : 0x1c2430, { flatShading: true }), peaks);

  // ---------- থিম অনুযায়ী সাজ ----------
  const posts = (step, off) => roadside(nav, step, off, (x, y, z, _a, _s, k) => { if (k % 3 === 0) { stoneLantern(b, mats, x, y, z); lamps.push(V(x, y + 1.4, z)); } });
  const grass = (color, count, minD = 0.2) => {
    const blade = mergeGeometries([0, 1, 2, 3, 4].map(i => new THREE.ConeGeometry(0.02, 0.5, 3).translate(0, 0.25, 0).rotateZ((i - 2) * 0.28).rotateY(i * 1.3)));
    instanced(group, blade, flat(color), scatter(nav, bounds, count * dens, minD, 9, (x, z) => ({ x, y: def.floor === 'abyss' ? nav.height(x, z) : base + 0.5, z, s: 0.6 + rnd(), ry: rnd() * 6 })));
  };
  const rocks = (count, minD, maxD, size, color) => instanced(group, new THREE.IcosahedronGeometry(1, 1), flat(color, { flatShading: true }),
    scatter(nav, bounds, count * dens, minD, maxD, (x, z, d) => { const s = 0.3 + rnd() * size; return { x, y: nav.height(x, z) - 0.2 - (def.floor === 'abyss' ? d * 0.8 + 1 : 0), z, s: Math.min(s, d * 0.8), sy: s * (0.5 + rnd()), ry: rnd() * 6, rx: rnd() }; }), true);
  const tree = (leafColor, count, minD, maxD, pine) => {
    const items = scatter(nav, bounds, count * dens, minD, maxD, (x, z) => ({ x, y: nav.height(x, z) - 0.6, z, s: 0.8 + rnd() * 0.7, ry: rnd() * 6 }));
    instanced(group, cyl(0.12, 0.28, 3.6, 7, 0, 1.8, 0), flat(0x2a1a10), items, true);
    const crown = pine
      ? mergeGeometries([0, 1, 2, 3].map(i => new THREE.ConeGeometry(1.7 - i * 0.35, 1.5, 9).translate(0, 2.4 + i * 0.95, 0)))
      : mergeGeometries(Array.from({ length: 150 }, () => { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 2.2; return new THREE.CircleGeometry(0.22, 5).rotateX(rnd() * 3).rotateY(rnd() * 3).translate(Math.cos(a) * r, 3.9 + (rnd() - 0.5) * 1.8 * (1 - r / 3), Math.sin(a) * r); }));
    instanced(group, crown, flat(leafColor, { side: THREE.DoubleSide, flatShading: pine }), items, true);
  };
  const houses = (count, burnChance) => {
    const placed = [];
    roadside(nav, 9, 5.2, (x, y, z, ang, side) => {
      if (placed.length >= count || placed.some(p => Math.hypot(p.x - x, p.z - z) < 8.5) || nav.clearance(x, z) < 3.6) return;
      placed.push({ x, z });
      house(b, mats, x, y - 0.05, z, ang - side * Math.PI / 2, 5 + rnd() * 2, 4, 2.6 + rnd() * 0.8, rnd() < burnChance ? fires : null);
    });
    scatter(nav, bounds, 200, 8, 26, (x, z) => { if (placed.length < count * 2.2 && !placed.some(p => Math.hypot(p.x - x, p.z - z) < 10)) { placed.push({ x, z }); house(b, mats, x, nav.height(x, z) - 0.3, z, Math.floor(rnd() * 4) * Math.PI / 2, 5 + rnd() * 3, 4.5, 2.8 + rnd() * 2, rnd() < burnChance * 0.6 ? fires : null); } return 0; });
  };
  const last = nav.nodes[def.exit], first = nav.nodes[0];

  if (theme === 'village') {
    houses(18, 0.45); posts(5, 0.6); grass(0x2a3320, 700);
    torii(b, mats, last.x, last.y, last.z + last.r - 1, 0, 8, 6);
    pagoda(b, mats, 8, 0, 205, 5, 16); for (let i = 0; i < 16; i++) fires.push(V(8 + (rnd() - 0.5) * 22, 3 + rnd() * 16, 196 + rnd() * 8));
    scatter(nav, bounds, 40, 0.3, 2, (x, z) => { b.add(mats.wood, at(box(0.8, 0.8, 0.8), x, 0.4, z, rnd() * 3)); b.add(mats.wood, cyl(0.35, 0.35, 0.9, 10, x + 0.8, 0.45, z + 0.3)); return 0; });
    // জ্বলন্ত সেতু (শুরুর কাছে)
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { b.add(mats.red, box(0.18, 1.1, 0.18, s * 4.6 + 2, 0.55, 8 + i * 2)); if (i % 2 === 0) fires.push(V(s * 4.6 + 2, 1.2, 8 + i * 2)); }
  } else if (theme === 'bamboo') {
    const stalk = mergeGeometries([cyl(0.07, 0.09, 9, 7, 0, 4.5, 0), ...[1, 2, 3, 4, 5, 6, 7].map(i => new THREE.TorusGeometry(0.085, 0.012, 4, 8).rotateX(Math.PI / 2).translate(0, i * 1.2, 0))]);
    const items = scatter(nav, bounds, 2600 * dens, 0.7, 16, (x, z) => ({ x, y: base + 0.3, z, s: 0.7 + rnd() * 0.7, sy: 0.7 + rnd() * 0.8, rz: (rnd() - 0.5) * 0.12, rx: (rnd() - 0.5) * 0.12 }));
    instanced(group, stalk, flat(0x5f7d38, { roughness: 0.55 }), items);
    const leaf = mergeGeometries(Array.from({ length: 16 }, (_, i) => new THREE.ConeGeometry(0.06, 0.8, 3).scale(1, 1, 0.2).rotateZ(1.5 + rnd()).rotateY(i).translate(Math.cos(i) * 0.4, 6 + rnd() * 2.5, Math.sin(i) * 0.4)));
    instanced(group, leaf, flat(0x6d9140, { side: THREE.DoubleSide }), items.filter((_, i) => i % 2 === 0));
    grass(0x4a6a2a, 1600); posts(7, 0.3); rocks(50, 0.5, 6, 1.2, 0x55604a);
    torii(b, mats, nav.nodes[1].x, 0, nav.nodes[1].z - 9, -0.6);
    for (let i = 0; i < 8; i++) banner(b, mats, last.x + Math.sin(i * 0.8) * (last.r - 0.5), last.y, last.z + Math.cos(i * 0.8) * (last.r - 0.5), i * 0.8, mats.banner);
  } else if (theme === 'river') {
    for (const e of nav.edges) { // সেতুর রেলিং ও খুঁটি
      const nx = -e.dz / e.len, nz = e.dx / e.len, ry = Math.atan2(e.dx, e.dz);
      for (let d = 0; d < e.len; d += 2) {
        const t = d / e.len, y = nav.edgeY(e, t);
        for (const s of [-1, 1]) {
          const x = e.A.x + e.dx * t + nx * s * (e.w + 0.1), z = e.A.z + e.dz * t + nz * s * (e.w + 0.1);
          if (nav.clearance(x, z) < -0.2) continue;
          b.add(mats.red, box(0.16, 1.1, 0.16, x, y + 0.55, z)); b.add(mats.red, at(box(0.1, 0.1, 2.05), x, y + 1.05, z, ry)); b.add(mats.beam, cyl(0.2, 0.2, y + 3, 7, x, (y - 3) / 2, z));
          if (Math.floor(d / 2) % 5 === 0) { b.add(mats.lamp, cyl(0.16, 0.16, 0.4, 8, x, y + 1.4, z)); lamps.push(V(x, y + 1.4, z)); }
        }
      }
    }
    for (let i = 0; i < 9; i++) { // নৌকা
      const x = cx + (i % 2 ? 1 : -1) * (24 + rnd() * 24), z = 10 + i * 18;
      const hull = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1.4, 1.1, 4.5);
      b.add(mats.wood, at(hull, x, -0.7, z, rnd() * 2)); b.add(mats.beam, cyl(0.1, 0.1, 6, 6, x, 2, z)); b.add(mats.banner2, box(2.6, 2.4, 0.04, x, 3.4, z));
    }
    for (const i of [0, 6]) for (const s of [-1, 1]) house(b, mats, nav.nodes[i].x + s * (nav.nodes[i].r + 5), 0, nav.nodes[i].z, -s * Math.PI / 2, 7, 5, 3, null);
    scatter(nav, bounds, 25, 0.2, 1, () => 0);
    torii(b, mats, 2, 0, 174, 0, 7, 5.5);
  } else if (theme === 'maple') {
    tree(0xc2331a, 170, 2.2, 18); tree(0xe06a1c, 90, 3, 22); grass(0x6a3a1c, 900); posts(4, 0.5); rocks(60, 1, 10, 1.4, 0x5a4a44);
    for (const e of [nav.edges[0], nav.edges[4]]) for (let d = e.A.r; d < e.len - e.B.r; d += 3) torii(b, mats, e.A.x + e.dx * d / e.len, nav.edgeY(e, d / e.len), e.A.z + e.dz * d / e.len, Math.atan2(e.dx, e.dz), e.w * 2 + 0.3, 3.8);
    pagoda(b, mats, last.x, last.y, last.z + last.r + 7, 3, 9);
  } else if (theme === 'battle') {
    const items = scatter(nav, bounds, 500 * dens, -28, 20, (x, z, d) => ({ x, y: 0, z, s: d < 0 ? 0.55 : 1, rx: (rnd() - 0.5) * 1.3, rz: (rnd() - 0.5) * 1.3 }));
    instanced(group, mergeGeometries([cyl(0.025, 0.025, 2, 5, 0, 0.7, 0), new THREE.ConeGeometry(0.06, 0.3, 5).translate(0, 1.8, 0)]), flat(0x3a3128), items.filter((_, i) => i % 6 !== 0));
    items.filter((_, i) => i % 9 === 0).forEach(p => banner(b, mats, p.x, 0, p.z, rnd() * 6, rnd() < 0.5 ? mats.banner : mats.banner2));
    scatter(nav, bounds, 90, 1, 16, (x, z) => { const h = 0.6 + rnd() * 0.7; b.add(mats.stone, at(box(0.5, h, 0.18), x, h / 2, z, rnd() * 3)); return 0; });
    rocks(110, 0.5, 30, 1.8, 0x5d5a52); tree(0x2e2a24, 30, 8, 30, false); grass(0x7a6e48, 2200, -30);
    torii(b, mats, 0, 0, 106, 0, 9, 7);
  } else if (theme === 'cliff') {
    rocks(520, 0.6, 16, 3.5, 0x2e3240); tree(0x1c3426, 80, 2, 12, true); posts(5, 0.25);
    pagoda(b, mats, last.x, last.y, last.z + last.r + 6, 4, 10);
    const bell = new THREE.LatheGeometry([[0.1, 4.4], [1.6, 4], [1.9, 1.4], [2.3, 0.6], [2.6, 0.2]].map(p => new THREE.Vector2(...p)), 28);
    const bm = mats.gold.clone(); bm.side = THREE.DoubleSide; b.add(bm, bell.translate(last.x, last.y + 2, last.z + last.r - 3));
    torii(b, mats, last.x, last.y, last.z + last.r - 3, 0, 8, 7.4);
  } else if (theme === 'snow') {
    tree(0x4a6a68, 320, 1.5, 24, true); rocks(220, 0.6, 14, 3, 0x8a96a8); grass(0xb8b090, 500); posts(8, 0.4);
    for (const i of [1, 3, 5]) for (let k = 0; k < 3; k++) { const n = nav.nodes[i], a = k * 2.1 + 0.6, x = n.x + Math.sin(a) * (n.r - 1.4), z = n.z + Math.cos(a) * (n.r - 1.4); b.add(mats.banner2, new THREE.ConeGeometry(1.3, 1.6, 4).rotateY(a).translate(x, n.y + 0.8, z)); }
    const fire = nav.nodes[3]; fires.push(V(fire.x, fire.y + 0.3, fire.z));
  } else if (theme === 'falls') {
    const water = surface('wood', 1).clone(); water.map = water.map.clone(); water.map.repeat.set(3, 2);
    const wm = new THREE.MeshBasicMaterial({ color: 0xcfe8ff, map: water.map, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    for (const [x, z, w, h, ry] of [[-52, 60, 18, 60, 1.6], [78, 30, 14, 50, -1.4], [30, 120, 26, 70, 3.14], [-44, 0, 10, 40, 1.2]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wm); m.position.set(x, h / 2 - 3, z); m.rotation.y = ry; group.add(m);
      b.add(mats.rock, at(new THREE.BoxGeometry(w * 1.7, h + 3, 8, 4, 4, 1), x - Math.sin(ry) * 4.4, h / 2 - 4, z - Math.cos(ry) * 4.4, ry));
      for (let i = 0; i < 20; i++) b.add(mats.lamp, box(0, 0, 0, x, -2, z));
    }
    animated.push(dt => { water.map.offset.y += dt * 0.9; });
    rocks(300, 0.8, 14, 3, 0x3c3a44); tree(0x2e4a30, 70, 2, 12, true); posts(6, 0.3);
    for (const i of [2, 3, 4, 5]) { const n = nav.nodes[i]; for (let k = -6; k <= 6; k++) { const a = k * 0.09 + i * 1.6; b.add(mats.beam, cyl(0.07, 0.07, 3, 6, n.x + Math.sin(a) * (n.r - 0.15), n.y + 1.5, n.z + Math.cos(a) * (n.r - 0.15))); } }
    torii(b, mats, last.x, last.y, last.z - last.r + 2, 0, 6, 5);
  } else if (theme === 'castle') {
    houses(20, 0.3); posts(5, 0.5);
    for (const [x0, z0, x1, z1] of [[-64, -16, -64, 188], [64, -16, 64, 188], [-64, 188, 64, 188], [-64, 66, -18, 66], [18, 66, 64, 66], [-64, 150, -16, 150], [16, 150, 64, 150]]) wallRun(b, mats, x0, z0, x1, z1, 0, 7);
    for (const [x, z] of [[-64, 66], [64, 66], [-16, 150], [16, 150], [-64, 188], [64, 188]]) pagoda(b, mats, x, 0, z, 2, 6);
    pagoda(b, mats, 0, 0, 216, 6, 22);
    for (let i = 0; i < 22; i++) fires.push(V((rnd() - 0.5) * 120, 1 + rnd() * 5, 10 + rnd() * 170));
    for (let i = 0; i < 24; i++) banner(b, mats, (i % 2 ? 1 : -1) * 6, nav.height(0, 52 + i * 5), 52 + i * 5, 0, mats.banner);
  } else if (theme === 'throne') {
    for (const e of nav.edges.slice(0, 4)) for (let d = e.A.r; d < e.len - e.B.r; d += 4) for (const s of [-1, 1]) {
      const t = d / e.len, x = e.A.x + e.dx * t + s * (e.w + 0.5), y = nav.edgeY(e, t), z = e.A.z + e.dz * t;
      b.add(mats.stone, cyl(0.25, 0.3, 4, 8, x, y + 2, z)); fires.push(V(x, y + 4.3, z));
    }
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; if (Math.abs(a - Math.PI) < 0.5) continue; b.add(mats.stone, cyl(0.7, 0.9, 11, 8, last.x + Math.sin(a) * (last.r + 1), last.y + 3, last.z + Math.cos(a) * (last.r + 1))); }
    const tz = last.z + last.r - 4;
    for (let i = 0; i < 4; i++) b.add(mats.stone, box(12 - i * 1.6, 0.4, 7 - i, last.x, last.y + 0.2 + i * 0.4, tz + i * 0.5));
    b.add(mats.red, box(2.4, 0.4, 1.8, last.x, last.y + 2.2, tz + 2)); b.add(mats.gold, box(3, 4.5, 0.4, last.x, last.y + 4, tz + 3));
    torii(b, mats, last.x, last.y, tz + 6, 0, 12, 11);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(34, 40, 24), new THREE.MeshBasicMaterial({ color: 0xd8182c, fog: false })); moon.position.set(0, 75, 420); group.add(moon);
    const shards = scatter(nav, bounds, 90, 6, 40, (x, z) => ({ x, y: rnd() * 24 - 8, z, s: 0.5 + rnd() * 2.5, rx: rnd() * 6, ry: rnd() * 6 }));
    instanced(group, new THREE.OctahedronGeometry(1), flat(0x1a0a10, { flatShading: true, roughness: 0.3, metalness: 0.5 }), shards);
  }
  b.flush(true);

  // ---------- আলো ----------
  const [sunColor, sunI, sx, sy, sz] = def.sun;
  const hemi = new THREE.HemisphereLight(def.hemi[0], def.hemi[1], def.hemi[2]); group.add(hemi);
  const sun = new THREE.DirectionalLight(sunColor, sunI);
  sun.castShadow = q().shadow > 0;
  if (sun.castShadow) {
    sun.shadow.mapSize.set(q().shadow, q().shadow);
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 160 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  }
  const sunOffset = V(sx, sy, sz);
  group.add(sun, sun.target);
  // অল্প কয়েকটা পয়েন্ট লাইট, খেলোয়াড়ের কাছের বাতিতে সরে যায়
  const sources = [...lamps.map(p => ({ p, c: 0xffa04a, i: 7 })), ...fires.map(p => ({ p, c: 0xff5a1a, i: 15 }))];
  const pool = Array.from({ length: q().shadow ? 7 : 3 }, () => { const l = new THREE.PointLight(0xffa04a, 0, 18, 1.8); group.add(l); return l; });
  if (fires.length) {
    const per = 22, pts = new Float32Array(fires.length * per * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const fm = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xff6a18, size: 0.75, map: softDot(), transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    fm.frustumCulled = false; group.add(fm); let ft = 0;
    animated.push(dt => {
      ft += dt;
      fires.forEach((f, i) => { for (let k = 0; k < per; k++) { const u = (ft * (0.6 + (k % 5) * 0.08) + k / per + i * 0.13) % 1; pts.set([f.x + Math.sin(k * 7 + ft * 3) * 0.45 * (1 - u), f.y + u * 1.7, f.z + Math.cos(k * 11 + ft * 2) * 0.45 * (1 - u)], (i * per + k) * 3); } });
      geo.attributes.position.needsUpdate = true;
    });
  }

  // আকাশ (গ্রেডিয়েন্ট গম্বুজ) + প্রতিফলনের জন্য এনভায়রনমেন্ট ম্যাপ
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(def.sky[0]) }, low: { value: new THREE.Color(def.sky[1]) }, flash: { value: 0 }, sunDir: { value: sunOffset.clone().normalize() }, sunCol: { value: new THREE.Color(sunColor) } },
    vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 top,low,sunDir,sunCol;uniform float flash;varying vec3 vP;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){vec3 d=normalize(vP);vec3 c=mix(low,top,smoothstep(-.02,.5,d.y));
      vec2 p=d.xz/(d.y+.25)*2.2;float cl=n(p)*.6+n(p*2.7)*.3+n(p*6.)*.1;c=mix(c,c*.55+low*.2,smoothstep(.45,.8,cl));
      float s=max(dot(d,sunDir),0.);c+=sunCol*(smoothstep(.9994,.9997,s)*.9+pow(s,60.)*.18);
      gl_FragColor=vec4(c+flash*vec3(.6,.7,1.),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
  }));
  sky.position.set(cx, 0, cz); group.add(sky);
  const envScene = new THREE.Scene(); const sky2 = sky.clone(); sky2.position.set(0, 0, 0); envScene.add(sky2);
  const lampBall = new THREE.Mesh(new THREE.SphereGeometry(20, 8, 8), glowMat(0xffa050)); lampBall.position.set(150, 40, 100); envScene.add(lampBall);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(envScene, 0.04, 0.1, 1000).texture; pm.dispose();

  const weather = weatherSystem(group, def.weather);
  let flash = 0, nextBolt = 4 + rnd() * 8, lampT = 0;

  function update(dt, center, onThunder, frozen) {
    if (!frozen) {
      weather(dt, center); animated.forEach(f => f(dt));
      if (def.lightning && (nextBolt -= dt) < 0) { flash = 1; nextBolt = 6 + Math.random() * 12; setTimeout(onThunder, 400); }
      flash = Math.max(0, flash - dt * 3.5);
    }
    const fl = flash * (Math.sin(flash * 30) > 0 ? 1 : 0.3);
    sky.material.uniforms.flash.value = fl * 0.6; hemi.intensity = def.hemi[2] + fl * 2.5;
    sun.position.copy(center).add(sunOffset); sun.target.position.copy(center);
    if ((lampT -= dt) < 0) {
      lampT = 0.3;
      const near = sources.slice().sort((a, b2) => a.p.distanceToSquared(center) - b2.p.distanceToSquared(center));
      pool.forEach((l, i) => { const s = near[i]; if (!s) return (l.userData.base = 0); l.position.copy(s.p).y += 0.2; l.color.set(s.c); l.userData.base = s.i; });
    }
    pool.forEach((l, i) => { l.intensity = (l.userData.base || 0) * (frozen ? 1 : 0.88 + Math.sin(performance.now() * 0.011 + i * 3) * 0.12); });
  }
  function dispose() { group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); env.dispose(); }
  return { group, nav, update, dispose, env, fog: new THREE.FogExp2(def.fog[0], def.fog[1]), fires };
}
