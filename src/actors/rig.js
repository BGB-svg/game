// প্রসিডিউরাল স্কিনড হিউম্যানয়েড: একটাই কঙ্কাল, মসৃণ লফটেড মেশ, জয়েন্টে ব্লেন্ড করা ওয়েট।
// assets/manifest.json-এ GLB দিলে সেটাই ব্যবহার হবে (main.js দেখুন)।
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surface } from '../gfx/textures.js';

const BONES = [
  ['hips', null, 0, 0.95, 0], ['spine', 'hips', 0, 1.1, 0], ['chest', 'spine', 0, 1.3, 0], ['neck', 'chest', 0, 1.5, 0],
  ['head', 'neck', 0, 1.57, 0], ['jaw', 'head', 0, 1.6, 0.02],
  ['armL', 'chest', 0.2, 1.43, 0], ['foreL', 'armL', 0.245, 1.15, 0], ['handL', 'foreL', 0.265, 0.89, 0],
  ['armR', 'chest', -0.2, 1.43, 0], ['foreR', 'armR', -0.245, 1.15, 0], ['handR', 'foreR', -0.265, 0.89, 0],
  ['legL', 'hips', 0.105, 0.92, 0], ['shinL', 'legL', 0.11, 0.51, 0], ['footL', 'shinL', 0.11, 0.09, 0],
  ['legR', 'hips', -0.105, 0.92, 0], ['shinR', 'legR', -0.11, 0.51, 0], ['footR', 'shinR', -0.11, 0.09, 0]
];
const IDX = Object.fromEntries(BONES.map((b, i) => [b[0], i]));

function skin(geo, fn) {
  const p = geo.attributes.position, si = [], sw = [];
  for (let i = 0; i < p.count; i++) {
    const w = fn(p.getY(i), p.getX(i), p.getZ(i));
    si.push(IDX[w[0]], IDX[w[2] || w[0]], 0, 0);
    const b = w[2] ? w[1] : 1; sw.push(b, 1 - b, 0, 0);
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return geo;
}
const rigid = name => () => [name];
// দুই হাড়ের মাঝে y ধরে মসৃণ ওয়েট
const blend = (top, bottom, y0, r = 0.07) => y => {
  const t = THREE.MathUtils.clamp((y - y0 + r) / (2 * r), 0, 1);
  return [top, t, bottom];
};

// rings: [y, rx, rz, cx, cz]
function loft(rings, seg = 14, cap = true) {
  const pos = [], uv = [], idx = [];
  rings.forEach(([y, rx, rz, cx = 0, cz = 0], j) => {
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2;
      pos.push(cx + Math.sin(a) * rx, y, cz + Math.cos(a) * rz); uv.push(i / seg * 2, j / 3);
    }
  });
  const n = seg + 1, down = rings[rings.length - 1][0] < rings[0][0];
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    if (down) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  if (cap) for (const [j, end] of [[0, false], [rings.length - 1, true]]) {
    const [y, , , cx = 0, cz = 0] = rings[j], c = pos.length / 3; pos.push(cx, y, cz); uv.push(0.5, 0.5);
    for (let i = 0; i < seg; i++) { const a = j * n + i; if (end !== down) idx.push(c, a, a + 1); else idx.push(c, a + 1, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
const ball = (x, y, z, rx, ry, rz, seg = 12) => new THREE.SphereGeometry(1, seg, Math.max(6, seg - 4)).scale(rx, ry, rz).translate(x, y, z);
function tube(a, b, r0, r1, seg = 6) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return g;
}
// বাঁকা বর্ম প্লেট (শরীর ঘিরে আংশিক বলয়)
function plate(y0, y1, r0, r1, a0, a1, sz = 0.75, cx = 0, cz = 0) {
  const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, 14, 1, true, a0, a1 - a0);
  g.scale(1, 1, sz); g.translate(cx, (y0 + y1) / 2, cz); return g;
}

function headGeo(female) {
  const g = new THREE.SphereGeometry(1, 36, 28), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let { x, y, z } = v;
    const jaw = y < -0.2 ? 1 - Math.min(1, (-y - 0.2)) * (female ? 0.45 : 0.3) : 1;
    x *= jaw; if (z > 0 && y < -0.55) z += 0.08;
    if (z > 0.5) { // চোখের গর্ত, গাল, ভ্রুর হাড়
      const eye = Math.exp(-(((Math.abs(x) - 0.36) ** 2) / 0.028 + ((y - 0.08) ** 2) / 0.012));
      const brow = Math.exp(-((y - 0.27) ** 2) / 0.008) * Math.max(0, 1 - Math.abs(x));
      const cheek = Math.exp(-(((Math.abs(x) - 0.55) ** 2) / 0.05 + ((y + 0.15) ** 2) / 0.05));
      z += -0.11 * eye + 0.05 * brow + 0.04 * cheek;
    }
    p.setXYZ(i, x * 0.098, y * 0.128 + 1.675, z * 0.108 + 0.01);
  }
  g.computeVertexNormals(); return g;
}

const matCache = new Map();
function mat(color, rough = 0.8, metal = 0, extra = {}) {
  const key = [color, rough, metal, JSON.stringify(extra)].join();
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }));
  return matCache.get(key);
}
const clothMat = color => {
  const k = 'cl' + color;
  if (!matCache.has(k)) {
    const m = surface('cloth', 3).clone(); m.map = null; m.color.set(color); m.roughness = 0.92; m.side = THREE.DoubleSide; matCache.set(k, m);
  }
  return matCache.get(k);
};

export function buildKatana(len = 0.82, glow = null) {
  const g = new THREE.Group();
  const shape = [], seg = 12;
  for (let i = 0; i <= seg; i++) { const t = i / seg; shape.push(new THREE.Vector2(0.11 + t * len, 0.022 * (t > 0.9 ? (1 - t) * 10 : 1) + t * t * 0.075)); }
  for (let i = seg; i >= 0; i--) { const t = i / seg; shape.push(new THREE.Vector2(0.11 + t * len, -0.018 + t * t * 0.075)); }
  const blade = new THREE.ExtrudeGeometry(new THREE.Shape(shape), { depth: 0.006, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.002, bevelSegments: 1 });
  blade.translate(0, 0, -0.003); blade.rotateY(-Math.PI / 2);
  const bm = new THREE.Mesh(blade, mat(0xdfe6ee, 0.16, 1, glow ? { emissive: glow, emissiveIntensity: 1.4 } : {}));
  bm.castShadow = true; g.add(bm);
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.012, 16).rotateX(Math.PI / 2).translate(0, 0, 0.1), mat(0x8a6a2a, 0.35, 0.9)));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.26, 10).rotateX(Math.PI / 2).translate(0, 0, -0.03), mat(0x14100e, 0.9)));
  for (let i = 0; i < 6; i++) g.add(new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.004, 4, 8).translate(0, 0, -0.13 + i * 0.038), mat(0x6e1c1c, 0.7)));
  g.userData.base = new THREE.Vector3(0, 0, 0.12); g.userData.tip = new THREE.Vector3(0, 0.07, 0.11 + len);
  return g;
}

function buildWeapon(type, s) {
  const g = new THREE.Group(), wood = mat(0x3b2516, 0.7), iron = mat(0x55585e, 0.4, 0.8);
  const add = (geo, m) => { const x = new THREE.Mesh(geo, m); x.castShadow = true; g.add(x); };
  const tip = (z, b = 0.12) => { g.userData.base = new THREE.Vector3(0, 0, b); g.userData.tip = new THREE.Vector3(0, 0, z); };
  if (type === 'katana') return buildKatana(0.82, s.glow);
  if (type === 'dagger') return buildKatana(0.4);
  if (type === 'greatsword') { const k = buildKatana(1.3, 0xff4400); k.scale.set(1.7, 1.7, 1); return k; }
  if (type === 'club') { add(new THREE.CylinderGeometry(0.11, 0.035, 1.2, 10).rotateX(Math.PI / 2).translate(0, 0, 0.45), wood); for (let i = 0; i < 18; i++) add(ball(Math.cos(i * 1.9) * 0.1, Math.sin(i * 1.9) * 0.1, 0.6 + (i % 6) * 0.075, 0.025, 0.025, 0.025, 6), iron); tip(1.05, 0.3); }
  if (type === 'spear') { add(tube([0, 0, -0.6], [0, 0, 1.35], 0.022, 0.022), wood); add(new THREE.ConeGeometry(0.045, 0.34, 8).rotateX(Math.PI / 2).translate(0, 0, 1.5), iron); tip(1.67, 0.6); }
  if (type === 'bow') { add(new THREE.TorusGeometry(0.6, 0.018, 6, 24, 2.2).rotateZ(-1.1).rotateY(Math.PI / 2).translate(0, 0, -0.55), wood); add(tube([0, -0.53, -0.28], [0, 0.53, -0.28], 0.003, 0.003, 3), mat(0xdddddd)); tip(0.1); }
  if (type === 'claws') { for (let i = -1; i <= 1; i++) add(tube([i * 0.03, -0.03, 0], [i * 0.045, -0.16, 0.1], 0.014, 0.001), mat(0xe8e0d0, 0.3)); tip(0.45, 0); }
  if (type === 'bell') { add(tube([0, 0, 0], [0, 0, 0.8], 0.018, 0.018), iron); const pts = [[0.03, 0.42], [0.2, 0.36], [0.23, 0.1], [0.27, -0.05], [0.33, -0.14]].map(a => new THREE.Vector2(...a)); add(new THREE.LatheGeometry(pts, 18).rotateX(-Math.PI / 2).translate(0, 0, 1.05), mat(0x8c6a2f, 0.35, 0.9, { side: THREE.DoubleSide })); tip(1.4, 0.4); }
  if (type === 'staff') { add(tube([0, 0, -0.8], [0, 0, 1.2], 0.028, 0.028, 10), mat(0x7a1a10, 0.4, 0.3)); for (const z of [-0.78, 1.18]) add(new THREE.CylinderGeometry(0.042, 0.042, 0.14, 10).rotateX(Math.PI / 2).translate(0, 0, z), mat(0xd9a52b, 0.3, 1)); tip(1.3, 0.2); }
  return g;
}

/**
 * s: {skin, cloth, pants, armor, accent, hair, height, bulk, female, hat, mask, horns, helmet, beast, monkey,
 *     eyes, weapon, scarf, pauldron, robe, glow}
 */
export function createCharacter(s) {
  s = { skin: 0xb98463, cloth: 0x1b1f2b, pants: 0x14161e, armor: 0x2a1416, accent: 0x8c6a2f, hair: 0x0b0908, eyes: 0x1c0f08, height: 1, bulk: 1, weapon: 'katana', ...s };
  const B = s.bulk, parts = new Map(), headParts = new Map();
  const add = (geo, material, weights, head = false) => {
    if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    const map = head ? headParts : parts;
    if (!map.has(material)) map.set(material, []);
    map.get(material).push(skin(geo, weights));
  };
  const skinM = mat(s.skin, 0.55, 0, { emissive: s.skin, emissiveIntensity: 0.04 });
  const cloth = clothMat(s.cloth), pants = clothMat(s.pants), armor = mat(s.armor, 0.28, 0.55, { side: THREE.DoubleSide }),
    trim = mat(s.accent, 0.35, 0.85), hair = mat(s.hair, 0.65, 0.1), leather = mat(0x17100c, 0.75);

  // ধড়
  add(loft([[0.9, 0.165 * B, 0.115 * B], [1.02, 0.15 * B, 0.105 * B], [1.12, 0.142 * B, 0.1 * B], [1.24, 0.165 * B, 0.115 * B], [1.36, 0.195 * B, 0.12 * B], [1.44, 0.2 * B, 0.1 * B], [1.5, 0.1, 0.075], [1.53, 0.055, 0.055]], 18), cloth,
    y => y > 1.3 ? ['chest'] : y > 1.1 ? blend('chest', 'spine', 1.2, 0.1)(y) : blend('spine', 'hips', 1.03, 0.07)(y));
  add(loft([[1.46, 0.052 * B, 0.052 * B], [1.6, 0.047, 0.05]], 10), skinM, blend('head', 'neck', 1.56, 0.04));

  for (const [side, L] of [[1, 'L'], [-1, 'R']]) {
    const x = v => v * side;
    // বাহু: কাঁধ থেকে কবজি পর্যন্ত একটানা
    add(loft([[1.47, 0.04, 0.04, x(0.17 * B)], [1.43, 0.072 * B, 0.07 * B, x(0.205 * B)], [1.3, 0.056 * B, 0.056 * B, x(0.228 * B)], [1.17, 0.052 * B, 0.052 * B, x(0.245 * B)]]), cloth, rigid('arm' + L));
    add(loft([[1.19, 0.05 * B, 0.05 * B, x(0.243 * B)], [1.08, 0.048 * B, 0.048 * B, x(0.25 * B)], [0.97, 0.034, 0.034, x(0.26 * B)], [0.89, 0.028, 0.022, x(0.265 * B)]]), skinM, y => blend('arm' + L, 'fore' + L, 1.15, 0.05)(y));
    add(plate(0.92, 1.1, 0.043, 0.06 * B, 0, Math.PI * 2, 1, x(0.254 * B)), armor, rigid('fore' + L)); // হাতের গার্ড
    add(plate(0.93, 0.945, 0.047, 0.047, 0, Math.PI * 2, 1, x(0.26 * B)), trim, rigid('fore' + L));
    // তালু ও পাঁচ আঙুল (মুঠো)
    const hx = x(0.265 * B);
    add(ball(hx, 0.85, 0, 0.022, 0.045, 0.036), skinM, rigid('hand' + L));
    for (let f = 0; f < 4; f++) {
      const z = 0.026 - f * 0.017;
      add(tube([hx, 0.818, z], [hx - side * 0.012, 0.785, z], 0.0095, 0.0085), skinM, rigid('hand' + L));
      add(tube([hx - side * 0.012, 0.787, z], [hx - side * 0.034, 0.8, z], 0.0085, 0.007), skinM, rigid('hand' + L));
    }
    add(tube([hx - side * 0.01, 0.872, 0.025], [hx - side * 0.036, 0.825, 0.045], 0.013, 0.009), skinM, rigid('hand' + L));
    if (s.pauldron !== false) for (let i = 0; i < 3; i++)
      add(plate(1.37 - i * 0.055, 1.445 - i * 0.055, 0.095 * B + i * 0.008, 0.075 * B + i * 0.008, side > 0 ? 0.1 : Math.PI + 0.1, side > 0 ? Math.PI - 0.1 : Math.PI * 2 - 0.1, 1, x(0.215 * B)), i === 2 ? trim : armor, rigid('arm' + L));
    // পা: হাকামা + শিন গার্ড + তাবি
    add(loft([[0.97, 0.085 * B, 0.095 * B, x(0.08)], [0.75, 0.1 * B, 0.11 * B, x(0.11)], [0.51, 0.082 * B, 0.09 * B, x(0.112)], [0.33, 0.09 * B, 0.1 * B, x(0.115)], [0.22, 0.062, 0.068, x(0.112)]]), pants,
      y => y > 0.6 ? blend('hips', 'leg' + L, 0.91, 0.06)(y) : blend('leg' + L, 'shin' + L, 0.51, 0.08)(y));
    add(loft([[0.33, 0.052, 0.055, x(0.11)], [0.12, 0.04, 0.043, x(0.11)], [0.06, 0.045, 0.05, x(0.11)]]), leather, rigid('shin' + L));
    add(plate(0.14, 0.44, 0.052, 0.072 * B, -1.2, 1.2, 1.3, x(0.111)), armor, rigid('shin' + L));
    add(loft([[0.09, 0.052, 0.085, x(0.11), 0.03], [0.04, 0.062, 0.12, x(0.11), 0.045], [0.0, 0.06, 0.125, x(0.11), 0.045]]), leather, rigid('foot' + L));
  }
  // বুকের বর্ম (দো), কোমরবন্ধ ও কুসাজুরি
  if (!s.robe) {
    for (let i = 0; i < 5; i++) add(plate(1.12 + i * 0.058, 1.172 + i * 0.058, (0.16 + i * 0.01) * B, (0.168 + i * 0.01) * B, 0, Math.PI * 2, 0.74), armor, blend('chest', 'spine', 1.22, 0.1));
    for (let i = 0; i < 4; i++) add(plate(1.168 + i * 0.058, 1.176 + i * 0.058, (0.174 + i * 0.01) * B, (0.175 + i * 0.01) * B, 0, Math.PI * 2, 0.74), trim, blend('chest', 'spine', 1.22, 0.1));
    for (let k = 0; k < 6; k++) for (let i = 0; i < 3; i++) {
      const a = k / 6 * Math.PI * 2 + 0.05;
      add(plate(0.9 - i * 0.085, 0.99 - i * 0.085, (0.195 + i * 0.022) * B, (0.175 + i * 0.022) * B, a, a + 0.9, 0.8), i === 2 ? trim : armor,
        (y, x) => y > 0.86 ? ['hips'] : ['hips', 0.55, x > 0 ? 'legL' : 'legR']);
    }
  } else {
    add(loft([[1.05, 0.165 * B, 0.12 * B], [0.7, 0.23 * B, 0.19 * B], [0.3, 0.29 * B, 0.24 * B]], 20, false), cloth, (y, x) => y > 0.85 ? ['hips'] : ['hips', 0.45, x > 0 ? 'legL' : 'legR']);
  }
  add(loft([[0.98, 0.165 * B, 0.122 * B], [1.06, 0.16 * B, 0.118 * B]], 18, false), clothMat(s.female ? 0x8a1f2d : 0x4a3a22), rigid('hips'));
  // কিমোনোর কলার
  add(tube([0.07, 1.5, 0.07], [-0.02, 1.28, 0.125 * B], 0.014, 0.014), trim, rigid('chest'));
  add(tube([-0.07, 1.5, 0.07], [0.02, 1.28, 0.125 * B], 0.014, 0.014), trim, rigid('chest'));

  // ---------- মাথা ----------
  const H = (geo, m, bone = 'head') => add(geo, m, rigid(bone), true);
  H(headGeo(s.female), skinM);
  if (!s.beast) {
    for (const e of [-1, 1]) {
      H(ball(e * 0.034, 1.686, 0.099, 0.0145, 0.0082, 0.009), mat(0xd8d2c8, 0.25));
      H(ball(e * 0.034, 1.686, 0.108, 0.0064, 0.0064, 0.003), mat(s.eyes, 0.1, 0, s.glow ? { emissive: s.glow, emissiveIntensity: 3 } : {}));
      H(tube([e * 0.015, 1.7, 0.116], [e * 0.056, 1.71, 0.102], 0.0042, 0.0025), hair);
      H(ball(e * 0.098, 1.67, 0, 0.012, 0.03, 0.019), skinM);
      H(tube([e * 0.014, 1.696, 0.107], [e * 0.053, 1.695, 0.1], 0.0026, 0.0026), skinM);
    }
    H(tube([0, 1.695, 0.105], [0, 1.65, 0.128], 0.0065, 0.0105), skinM);
    H(ball(0, 1.648, 0.119, 0.017, 0.011, 0.012), skinM);
    H(ball(0, 1.617, 0.109, 0.025, 0.0055, 0.008), mat(s.female ? 0x9c3b45 : 0x7a4238, 0.4));
    H(ball(0, 1.604, 0.105, 0.022, 0.0065, 0.009), mat(s.female ? 0x9c3b45 : 0x8a5044, 0.4), 'jaw');
  } else {
    H(loft([[1.6, 0.04, 0.05, 0, 0.11], [1.65, 0.045, 0.085, 0, 0.11], [1.69, 0.025, 0.04, 0, 0.09]]), mat(s.skin, 0.9));
    H(ball(0, 1.655, 0.19, 0.022, 0.018, 0.018), leather);
    for (const e of [-1, 1]) {
      H(ball(e * 0.038, 1.71, 0.095, 0.014, 0.01, 0.01), mat(0xffaa00, 0.3, 0, { emissive: 0xff6a00, emissiveIntensity: 3 }));
      H(new THREE.ConeGeometry(0.035, 0.11, 6).rotateZ(-e * 0.35).translate(e * 0.07, 1.81, 0), hair);
      H(new THREE.ConeGeometry(0.01, 0.07, 6).translate(e * 0.028, 1.6, 0.14), mat(0xeee6d0, 0.3));
    }
    for (let i = 0; i < 90; i++) { // লোম
      const a = i * 2.4, y = 1.35 + (i % 9) * 0.04, r = y > 1.5 ? 0.1 : 0.19 * B;
      add(new THREE.ConeGeometry(0.018, 0.11, 4).rotateX(-2.4).translate(Math.sin(a) * r, y, -Math.abs(Math.cos(a)) * r * 0.7), hair, rigid(y > 1.55 ? 'head' : 'chest'));
    }
  }
  // চুল
  if (!s.helmet && !s.mask && !s.bald) {
    H(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, 1.12).scale(0.107, 0.138, 0.12).rotateX(-0.36).translate(0, 1.677, 0), hair);
    H(new THREE.SphereGeometry(1, 20, 16, Math.PI - 0.25, Math.PI + 0.5, 0.2, 1.85).scale(0.105, 0.135, 0.117).translate(0, 1.677, 0.004), hair); // পাশ ও পেছনের চুল
    for (let i = 0; i < 46; i++) { // আলগা চুলের গোছা
      const a = Math.PI * (0.55 + (i / 45) * 0.9), sx = Math.sin(a) * 0.098, cz = Math.cos(a) * 0.105;
      const len = s.female ? 0.38 : s.messy ? 0.22 : 0.13;
      H(tube([sx, 1.73, cz], [sx * 1.15 + (i % 3 - 1) * 0.012, 1.73 - len, cz * 1.1 - 0.015], 0.012, 0.002, 4), hair);
    }
    H(ball(0, 1.81, -0.05, 0.04, 0.04, 0.04), hair);
    H(tube([0, 1.82, -0.06], [0.01, 1.62, -0.17], 0.033, 0.004, 8), hair);
    H(new THREE.TorusGeometry(0.028, 0.008, 6, 12).rotateX(1.2).translate(0, 1.805, -0.065), mat(0x8c1f1f, 0.6));
    for (const e of [-1, 1]) H(tube([e * 0.075, 1.76, 0.07], [e * 0.103, 1.62, 0.055], 0.011, 0.001, 4), hair);
  }
  if (s.scar) H(tube([0.075, 1.67, 0.083], [0.045, 1.625, 0.101], 0.0028, 0.0018), mat(0x7d3a34, 0.4));
  if (s.beard) for (let i = 0; i < 22; i++) { const a = -1.1 + i / 21 * 2.2; H(tube([Math.sin(a) * 0.065, 1.595, Math.cos(a) * 0.085], [Math.sin(a) * 0.045, 1.52, Math.cos(a) * 0.09], 0.01, 0.001, 4), mat(s.beard, 0.8)); }
  if (s.hat) H(new THREE.ConeGeometry(0.3, 0.14, 24, 1, true).translate(0, 1.82, 0), mat(0x8d744a, 0.95, 0, { side: THREE.DoubleSide }));
  if (s.mask) {
    H(new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, 1.3).scale(0.112, 0.142, 0.124).rotateX(-0.25).translate(0, 1.68, 0), cloth);
    H(plate(1.55, 1.662, 0.078, 0.108, -1.9, 1.9, 1.12, 0, 0.008), cloth);
  }
  if (s.helmet) {
    H(new THREE.SphereGeometry(0.125, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.72, 0), armor);
    for (let i = 0; i < 3; i++) H(plate(1.68 - i * 0.04, 1.72 - i * 0.04, 0.15 + i * 0.025, 0.125 + i * 0.025, 1.1, Math.PI * 2 - 1.1, 1), i === 2 ? trim : armor);
    H(new THREE.TorusGeometry(0.07, 0.01, 6, 20, Math.PI).rotateZ(Math.PI).translate(0, 1.86, 0.11), trim);
  }
  if (s.oni) { // ওনি মুখোশ
    H(plate(1.555, 1.665, 0.08, 0.112, -1.25, 1.25, 1.14, 0, 0.012), mat(0x8e0f0f, 0.3, 0.4, { side: THREE.DoubleSide }));
    for (const e of [-1, 1]) H(new THREE.ConeGeometry(0.009, 0.05, 6).rotateX(Math.PI).translate(e * 0.03, 1.6, 0.133), mat(0xf0e8d8, 0.3));
  }
  if (s.horns) for (const e of [-1, 1]) {
    H(tube([e * 0.07, 1.79, 0.04], [e * 0.17, 1.87, 0.06], 0.026, 0.017, 8), mat(0xd8c9a0, 0.4));
    H(tube([e * 0.17, 1.87, 0.06], [e * 0.19, 1.99, 0.09], 0.017, 0.001, 8), mat(0xd8c9a0, 0.4));
  }
  if (s.monkey) {
    H(new THREE.TorusGeometry(0.108, 0.012, 8, 28).rotateX(Math.PI / 2).translate(0, 1.745, 0), mat(0xe0a821, 0.25, 1));
    for (const e of [-1, 1]) H(ball(e * 0.115, 1.69, -0.005, 0.025, 0.04, 0.02), skinM);
    add(tube([0, 0.95, -0.12], [0, 0.6, -0.45], 0.035, 0.03), hair, rigid('hips'));
    add(tube([0, 0.6, -0.45], [0, 1.0, -0.65], 0.03, 0.012), hair, rigid('hips'));
  }
  if (s.beads) for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2; add(ball(Math.sin(a) * 0.15, 1.42 - Math.max(0, Math.cos(a)) * 0.14, Math.cos(a) * 0.14, 0.025, 0.025, 0.025, 8), mat(0x5a2d12, 0.4), rigid('chest')); }

  // হাড় তৈরি
  const bones = BONES.map(([name]) => { const b = new THREE.Bone(); b.name = name; return b; });
  BONES.forEach(([, parent, x, y, z], i) => {
    const bx = i >= 6 ? x * B : x;
    const p = parent ? BONES[IDX[parent]] : null;
    const px = p ? (IDX[parent] >= 6 ? p[2] * B : p[2]) : 0;
    bones[i].position.set(bx - px, y - (p ? p[3] : 0), z - (p ? p[4] : 0));
    if (parent) bones[IDX[parent]].add(bones[i]);
  });
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);
  body.add(bones[0]); body.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones), headMeshes = [];
  for (const [map, isHead] of [[parts, false], [headParts, true]]) for (const [material, geos] of map) {
    const merged = mergeGeometries(geos, false);
    const mesh = new THREE.SkinnedMesh(merged, material);
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    body.add(mesh); if (isHead) headMeshes.push(mesh);
  }
  const bone = Object.fromEntries(bones.map(b => [b.name, b]));
  let weapon = null;
  if (s.weapon && s.weapon !== 'none') {
    weapon = buildWeapon(s.weapon, s); weapon.position.set(0, -0.055, 0.015); bone.handR.add(weapon);
    if (s.weapon === 'claws') { const w2 = buildWeapon('claws', s); w2.position.set(0, -0.055, 0); bone.handL.add(w2); }
  }
  if (s.saya) { // কোমরে খাপ
    const saya = new THREE.Mesh(tube([0.17, 1.02, 0.1], [0.22, 0.78, -0.55], 0.024, 0.02, 8), mat(0x120809, 0.2, 0.4));
    saya.position.set(0, -0.95, 0); bone.hips.add(saya);
  }
  group.scale.setScalar(s.height);
  return { group, body, bone, weapon, headMeshes, spec: s };
}

export const PRESETS = {
  kaito: { cloth: 0x1c2233, pants: 0x171a24, armor: 0x3a1214, accent: 0xb08a3c, saya: true, weapon: 'katana' },
  renji: { cloth: 0x3d4a35, pants: 0x262b22, armor: 0x3a2d1c, scar: true, messy: true, weapon: 'dagger', pauldron: false, height: 0.98 },
  aya: { female: true, robe: true, cloth: 0xd9d2c4, pants: 0x8a1f2d, accent: 0xc99b3f, skin: 0xd8a888, weapon: 'none', pauldron: false, height: 0.94, bulk: 0.86 },
  keeper: { robe: true, cloth: 0x6b6256, hair: 0xbbbbbb, beard: 0xcccccc, weapon: 'staff', pauldron: false, height: 0.95 },
  villager: { robe: true, cloth: 0x5c4a39, weapon: 'none', pauldron: false, height: 0.93 },
  scout: { cloth: 0x3d4a35, weapon: 'none', pauldron: false, height: 0.95 },
  ronin: { cloth: 0x4a4238, pants: 0x2d2a26, armor: 0x2e2820, hat: true, messy: true, beard: 0x151210, pauldron: false, robe: true, weapon: 'katana' },
  shinobi: { cloth: 0x0c0e14, pants: 0x0a0c11, armor: 0x15181f, mask: true, pauldron: false, weapon: 'dagger', height: 0.96, bulk: 0.93 },
  heavy: { cloth: 0x2b1d18, armor: 0x26262b, accent: 0x6d5524, helmet: true, horns: true, beard: 0x100c0a, weapon: 'club', height: 1.18, bulk: 1.38 },
  spear: { cloth: 0x223044, armor: 0x1d2a3a, helmet: true, weapon: 'spear' },
  archer: { cloth: 0x2e3b2a, armor: 0x2a2318, hat: true, weapon: 'bow', pauldron: false },
  yokai: { skin: 0xa9bcb4, cloth: 0x1d2a2c, armor: 0x1a2223, hair: 0xdedede, messy: true, glow: 0x55ffd0, eyes: 0x55ffd0, weapon: 'katana' },
  beast: { beast: true, skin: 0x4a3b31, cloth: 0x2a201a, armor: 0x241a14, hair: 0x2b231e, weapon: 'claws', height: 1.06, bulk: 1.25, pauldron: false },
  // বস
  genzo: { cloth: 0x2a0b0b, armor: 0x6e0d0d, accent: 0xc9a043, helmet: true, horns: true, oni: true, weapon: 'greatsword', height: 1.42, bulk: 1.3 },
  fox: { female: true, robe: true, skin: 0xe6d3cc, cloth: 0xe8eef5, pants: 0x9fb8d8, hair: 0xf2f4f8, eyes: 0x66ccff, glow: 0x66ccff, accent: 0x8fb4e8, weapon: 'katana', height: 1.08, bulk: 0.9, pauldron: false },
  monk: { bald: true, robe: true, cloth: 0x4d3414, armor: 0x2f2f33, beads: true, beard: 0x2a2420, weapon: 'bell', height: 1.5, bulk: 1.45, pauldron: false },
  monkey: { skin: 0x8a6142, cloth: 0x8a5a12, pants: 0x5a1f12, armor: 0xa87418, hair: 0x4a2c14, messy: true, monkey: true, beard: 0x6a421e, weapon: 'staff', height: 1.2, bulk: 1.1 },
  kurayami: { skin: 0xc9b8b2, cloth: 0x0a0408, pants: 0x0a0408, armor: 0x17070c, accent: 0xa31226, hair: 0x050203, helmet: true, horns: true, glow: 0xff1533, eyes: 0xff1533, weapon: 'katana', height: 1.55, bulk: 1.2 }
};
