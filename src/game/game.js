// গেমের মূল যুক্তি: খেলোয়াড়, শত্রু, বস, শক্তি, ক্যামেরা, মিশন, কাটসিন।
import * as THREE from 'three';
import { createCharacter, PRESETS } from '../actors/rig.js';
import { animate } from '../actors/anim.js';
import { LEVELS } from '../world/levels.js';
import { buildLevel } from '../world/builder.js';
import { LEVEL_TEXT, SCROLLS, SPEAKERS } from '../data/story.js';
import { createVFX } from '../gfx/vfx.js';
import { softDot } from '../gfx/textures.js';
import { sfx, music, ambience, speak, stopVoice, isSpeaking, setFrozen } from '../core/audio.js';
import * as input from '../core/input.js';
import { settings } from '../core/save.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const angleTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const flatDist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

const TYPES = {
  R: { preset: 'ronin', name: 'রোনিন', hp: 60, speed: 3.2, dmg: 11, reach: 2.1, attacks: ['light1', 'light2', 'light3'], coins: 6 },
  S: { preset: 'shinobi', name: 'শিনোবি', hp: 45, speed: 5, dmg: 10, reach: 1.7, attacks: ['light1', 'thrust'], coins: 8, flank: true },
  H: { preset: 'heavy', name: 'ভারী যোদ্ধা', hp: 160, speed: 2.1, dmg: 26, reach: 2.6, attacks: ['heavy'], coins: 18, breaker: true, poise: 3 },
  P: { preset: 'spear', name: 'বর্শাধারী', hp: 75, speed: 2.8, dmg: 14, reach: 3.1, attacks: ['thrust'], coins: 9 },
  A: { preset: 'archer', name: 'তীরন্দাজ', hp: 40, speed: 2.8, dmg: 10, reach: 16, attacks: ['cast'], coins: 8, ranged: true },
  Y: { preset: 'yokai', name: 'ইয়োকাই', hp: 85, speed: 3, dmg: 13, reach: 2.1, attacks: ['light1', 'light3', 'heavy'], coins: 10, smoke: true },
  B: { preset: 'beast', name: 'পশু-দানব', hp: 110, speed: 5.2, dmg: 16, reach: 2.2, attacks: ['light2', 'leap'], coins: 14 }
};
const BOSSES = {
  genzo: { name: 'ক্রিমসন ওনি সেনাপতি', hp: 650, speed: 3, dmg: 20, reach: 3.1, phases: 2, moves: ['light1', 'light2', 'heavy'], special: 'flame', color: 0xff5a1a },
  fox: { name: 'শ্বেত শিয়াল জাদুকরী', hp: 700, speed: 4.6, dmg: 17, reach: 2.4, phases: 2, moves: ['light1', 'light2', 'thrust'], special: 'frost', color: 0x8fd8ff },
  monk: { name: 'লৌহ সন্ন্যাসী', hp: 1000, speed: 2.4, dmg: 27, reach: 3.4, phases: 2, moves: ['heavy', 'light1'], special: 'bell', color: 0x3aa0ff },
  monkey: { name: 'পাথরে-জন্মা বানর রাজ', hp: 1050, speed: 5.2, dmg: 20, reach: 3, phases: 2, moves: ['light1', 'light2', 'thrust', 'leap'], special: 'staff', color: 0xffc629 },
  kurayami: { name: 'অন্তহীন রাতের শোগুন কুরায়ামি', hp: 1600, speed: 4.2, dmg: 24, reach: 3.3, phases: 3, moves: ['light1', 'light2', 'light3', 'heavy', 'thrust'], special: 'night', color: 0xff1533, timeResist: 0.35 }
};
const DUR = { light1: 0.5, light2: 0.5, light3: 0.65, heavy: 0.95, thrust: 0.6, cast: 0.6, dodge: 0.5, hit: 0.35, kneel: 2.4, die: 1.1, leap: 1.1, draw: 0.7 };
const ACTIVE = { light1: [0.32, 0.62], light2: [0.32, 0.62], light3: [0.38, 0.65], heavy: [0.47, 0.72], thrust: [0.48, 0.7], leap: [0.72, 0.9] };
export const COOLDOWN = { fire: 9, ice: 12, water: 10, time: 22 };

export function createGame(view, ui) {
  const { scene, camera, grade } = view;
  const vfx = createVFX(scene);
  const G = { running: false, paused: false, cutscene: null, photo: false, fp: false, level: 0, progress: null, onComplete: null };
  let world, def, text, player, enemies = [], props = [], zones = [], activeZone = null;
  let fill, timeStop = 0, hitStop = 0, slowMo = 0, shake = 0, hurt = 0, clock = 0, bannerEnemy = null;
  const cam = { yaw: 0, pitch: 0.18, blend: 0, fov: 62, lock: null };
  const tmp = { a: V(), b: V(), c: V() };

  // ---------- অভিনেতা ----------
  function actor(preset, pos, yaw = 0) {
    const ch = createCharacter(PRESETS[preset]);
    const a = { ch, pos: pos.clone(), yaw, vel: V(), clip: null, t: 0, dur: 1, phase: Math.random() * 6, speed: 0, time: Math.random() * 9, talking: false, hitSet: new Set() };
    a.pos.y = world.nav.height(a.pos.x, a.pos.z);
    ch.group.position.copy(a.pos); ch.group.rotation.y = yaw; world.group.add(ch.group);
    return a;
  }
  const play = (a, clip, dur) => { a.clip = clip; a.t = 0; a.dur = dur || DUR[clip] || 1; a.hitSet.clear(); };
  function syncActor(a, dt) {
    a.time += dt; a.phase += dt * a.speed * 2.1;
    if (a.clip && a.clip !== 'block') { a.t += dt / a.dur; if (a.t >= 1) { if (a.clip === 'die') a.t = 1; else { a.clip = null; a.t = 0; } } }
    if (a.clip === 'block') a.t = Math.min(0.9, a.t + dt * 6);
    a.ch.group.position.copy(a.pos); a.ch.group.rotation.y = a.yaw;
    animate(a.ch, a, dt);
  }

  // ---------- লেভেল লোড ----------
  function load(index, { menu = false } = {}) {
    unload();
    G.level = index; def = LEVELS[index]; text = LEVEL_TEXT[index];
    world = buildLevel(def, index, view.renderer);
    scene.add(world.group); scene.fog = world.fog; scene.environment = world.env;
    scene.environmentIntensity = 0.55; view.renderer.toneMappingExposure = 1.15;
    const n = world.nav.nodes, e = world.nav.edges[0];
    const yaw0 = Math.atan2(e.dx, e.dz);
    player = actor('kaito', V(n[0].x, n[0].y, n[0].z), yaw0);
    Object.assign(player, { hp: 100, stamina: 100, combo: 0, comboT: 0, blockAt: -9, inv: 0, cds: { fire: 0, ice: 0, water: 0, time: 0 }, queued: null, stepT: 0, aura: 0 });
    player.maxHp = 100 + (G.progress?.up.armor || 0) * 25;
    player.hp = player.maxHp;
    buildScarf();
    fill = new THREE.PointLight(0xbfd0ff, 0, 9, 1.4); world.group.add(fill);
    cam.yaw = yaw0; cam.pitch = 0.16; cam.lock = null;
    camera.position.set(player.pos.x - Math.sin(yaw0) * 4, player.pos.y + 2.4, player.pos.z - Math.cos(yaw0) * 4);
    ambience(['rain', 'storm'].includes(def.weather) ? 1 : def.weather === 'spray' ? 0.8 : 0, ['snow', 'storm', 'ash', 'leaves'].includes(def.weather) ? 1 : 0.35);
    if (menu) { player.yaw = yaw0 + Math.PI; G.running = false; G.menuMode = true; music('menu'); return; }
    G.menuMode = false;

    zones = def.zones.map(z => ({ ...z, node: n[z.n], wave: 0, state: 'idle', spawned: [] }));
    zones.forEach(z => { if (z.idle) spawnWave(z); });
    const spot = (i, ang, k = 0.6) => V(n[i].x + Math.sin(ang) * n[i].r * k, n[i].y, n[i].z + Math.cos(ang) * n[i].r * k);

    (def.rescue || []).forEach(([i, preset], k) => {
      const a = actor(preset, spot(i, 2 + k * 2, 0.75)); a.relaxed = true; a.clip = 'kneel'; a.t = 0.5; a.dur = 1e9;
      props.push({ kind: 'rescue', actor: a, pos: a.pos, done: false, required: true, zone: i, mark: marker(a.pos, 0x66ffaa) });
    });
    (def.lanterns || []).forEach((i, k) => {
      const p = spot(i, k * 2.2 + 0.4, 0.55);
      const g = new THREE.Group(); g.position.copy(p);
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.6, 8).translate(0, 0.8, 0), new THREE.MeshStandardMaterial({ color: 0x222228 })));
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12).scale(1, 1.3, 1).translate(0, 2, 0), new THREE.MeshBasicMaterial({ color: 0x8fd8ff })));
      world.group.add(g);
      props.push({ kind: 'lantern', obj: g, pos: p, hp: 2, done: false, required: true, mark: marker(p, 0x8fd8ff) });
    });
    (def.gates || []).forEach(([a, b]) => {
      const edge = world.nav.edges.find(x => x.a === a && x.b === b); edge.locked = true;
      const t = 0.5, p = V(edge.A.x + edge.dx * t, world.nav.edgeY(edge, t), edge.A.z + edge.dz * t);
      const g = new THREE.Group(); g.position.copy(p); g.rotation.y = Math.atan2(edge.dx, edge.dz);
      const wood = new THREE.MeshStandardMaterial({ color: 0x3a2112, roughness: 0.6 }), iron = new THREE.MeshStandardMaterial({ color: 0x55555c, metalness: 0.8, roughness: 0.4 });
      g.add(new THREE.Mesh(new THREE.BoxGeometry(edge.w * 2 + 0.6, 4, 0.4).translate(0, 2, 0), wood));
      for (let y = 0.6; y < 4; y += 1.2) g.add(new THREE.Mesh(new THREE.BoxGeometry(edge.w * 2 + 0.7, 0.16, 0.5).translate(0, y, 0), iron));
      world.group.add(g);
      props.push({ kind: 'gate', obj: g, pos: p, hp: 4, edge, done: false, required: false });
    });
    // কয়েন, গোপন পথের পুরস্কার ও লোর স্ক্রল
    world.nav.edges.forEach((ed, k) => { for (let i = 1; i <= 3; i++) coin(V(ed.A.x + ed.dx * i / 4 + Math.sin(k + i), 0, ed.A.z + ed.dz * i / 4 + Math.cos(k * i)), 2); });
    const s = n[def.secret];
    for (let i = 0; i < 12; i++) coin(V(s.x + Math.sin(i * 0.52) * 2.6, 0, s.z + Math.cos(i * 0.52) * 2.6), 5);
    if (!G.progress.scrolls.includes(index)) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 10).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf0ddb0, emissive: 0xb08a30, emissiveIntensity: 0.8 }));
      m.position.set(s.x, s.y + 1, s.z); world.group.add(m);
      props.push({ kind: 'scroll', obj: m, pos: m.position, done: false });
    }
    if (def.aya) { const l = n[def.exit]; const aya = actor('aya', V(l.x, l.y, l.z + l.r - 6), Math.PI); aya.relaxed = true; props.push({ kind: 'aya', actor: aya, pos: aya.pos, done: false }); }

    const renji = [0, 2, 4, 6, 8, 9].includes(index);
    let buddy = null;
    if (renji) { buddy = actor('renji', V(n[0].x + Math.cos(yaw0) * 1.6, n[0].y, n[0].z - Math.sin(yaw0) * 1.6 + 1), yaw0 + Math.PI); buddy.relaxed = true; props.push({ kind: 'buddy', actor: buddy, pos: buddy.pos, done: false }); }

    G.running = true; G.stats = { kills: 0, coins: 0, time: 0, revives: 0 };
    music('explore');
    ui.hud(true); ui.title(`লেভেল ${index + 1}`, text.name, text.sub);
    ui.objective(objectiveText());
    cutscene(text.intro, [player, buddy].filter(Boolean));
  }
  function unload() {
    G.running = false; G.cutscene = null; G.completed = false; stopVoice(); setFrozen(false);
    if (world) { scene.remove(world.group); world.dispose(); world = null; }
    vfx.clear(); enemies = []; props = []; zones = []; activeZone = null; timeStop = hitStop = slowMo = hurt = 0; bannerEnemy = null;
    ui.boss(null); ui.letterbox(false); ui.subtitle(null);
  }
  function marker(pos, color) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.copy(pos).y += 2.4; s.scale.setScalar(0.8); world.group.add(s); return s;
  }
  const coinGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.04, 14).rotateX(Math.PI / 2);
  const coinMat = new THREE.MeshStandardMaterial({ color: 0xffc94a, metalness: 1, roughness: 0.25, emissive: 0x6a4a00 });
  function coin(p, value) {
    world.nav.clamp(p); p.y = world.nav.height(p.x, p.z) + 0.6;
    const m = new THREE.Mesh(coinGeo, coinMat); m.position.copy(p); world.group.add(m);
    props.push({ kind: 'coin', obj: m, pos: m.position, value, done: false });
  }

  // ---------- কাটসিন ----------
  function cutscene(lines, actors, after) {
    if (!lines?.length) { after?.(); return; }
    G.cutscene = { lines, actors, i: -1, t: 0, after };
    input.releaseAll(); ui.letterbox(true, endCutscene); document.exitPointerLock?.();
    nextLine();
  }
  function nextLine() {
    const c = G.cutscene; if (!c) return;
    c.actors.forEach(a => (a.talking = false));
    if (++c.i >= c.lines.length) return endCutscene();
    const l = c.lines[c.i];
    stopVoice();
    c.t = speak(`L${G.level + 1}_${c.i}_${l.who}`, l.text, l.who);
    c.age = 0;
    c.who = l.who === 'kaito' ? player : c.actors.find(a => a !== player) || player;
    ui.subtitle(SPEAKERS[l.who], l.text);
  }
  function endCutscene() {
    const c = G.cutscene; if (!c) return;
    G.cutscene = null; c.actors.forEach(a => (a.talking = false)); stopVoice(); ui.letterbox(false); ui.subtitle(null);
    c.after?.();
  }

  // ---------- শত্রু ----------
  function spawnWave(z) {
    if (z.boss) return spawnBoss(z);
    const code = z.waves[z.wave], n = z.node;
    z.spawned = [...code].map((c, i) => {
      const base = TYPES[c], far = player ? angleTo(player.pos, n) : 0;
      const ang = z.idle ? i * 2.4 + z.n : far + (i - (code.length - 1) / 2) * 0.7;
      const p = V(n.x + Math.sin(ang) * n.r * 0.65, 0, n.z + Math.cos(ang) * n.r * 0.65);
      world.nav.clamp(p, 0.8);
      const e = actor(base.preset, p, ang + Math.PI);
      const scale = 1 + G.level * 0.11;
      Object.assign(e, { type: base, hp: base.hp * scale, maxHp: base.hp * scale, dmg: base.dmg * (1 + G.level * 0.07), ai: z.idle ? 'guard' : 'chase', cool: 1 + Math.random() * 1.5, frozen: 0, burn: 0, knock: V(), home: p.clone(), stagger: 0 });
      vfx.burst(e.pos.clone().add(V(0, 1, 0)), 0x6a7088, 26, 3, 0.5, -0.5, 0.8, false);
      enemies.push(e); return e;
    });
  }
  function spawnBoss(z) {
    const B = BOSSES[z.boss], n = z.node;
    const e = actor(z.boss, V(n.x, n.y, n.z + n.r * 0.35), Math.PI);
    Object.assign(e, { type: B, boss: z.boss, hp: B.hp, maxHp: B.hp, dmg: B.dmg, ai: 'chase', cool: 2, specialT: 6, phase_: 1, frozen: 0, burn: 0, knock: V(), stagger: 0 });
    enemies.push(e); z.spawned = [e]; bannerEnemy = e;
  }
  function startZone(z) {
    activeZone = z; z.state = 'fight';
    world.nav.edges.forEach(e => { if ((e.a === z.n || e.b === z.n) && !e.locked) { e.locked = true; e.byZone = true; } });
    if (z.boss) {
      spawnWave(z); const b = z.spawned[0];
      cutscene(text.boss, [player, b], () => { ui.boss(b.type.name, 1, 1); music('boss'); sfx('roar'); });
      if (!text.boss) { ui.boss(b.type.name, 1, 1); music('boss'); }
    } else {
      if (!z.idle) spawnWave(z);
      if (!z.idle) { music('combat'); ui.toast(z.waves.length > 1 ? `ঢেউ ১ / ${z.waves.length}` : 'শত্রু!'); }
    }
    ui.objective(objectiveText());
  }
  function clearZone(z) {
    z.state = 'done'; activeZone = null;
    world.nav.edges.forEach(e => { if (e.byZone) { e.locked = false; e.byZone = false; } });
    player.hp = Math.min(player.maxHp, player.hp + 30);
    ui.boss(null); music('explore'); ui.toast('এলাকা মুক্ত। অগ্রগতি সংরক্ষিত।');
    ui.objective(objectiveText());
    if (z.camp && text.camp) cutscene(text.camp, [player]);
    else banter();
  }
  async function banter() {
    if (!settings.banterUrl) return;
    try {
      const r = await fetch(settings.banterUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ level: text.name, hp: Math.round(player.hp) }) });
      const { line } = await r.json();
      if (line && G.running) ui.toast(`রেনজি: ${String(line).slice(0, 160)}`);
    } catch { /* অফলাইনে চুপচাপ বাদ */ }
  }
  function objectiveText() {
    const left = k => props.filter(p => p.kind === k && !p.done).length;
    let s = text.goal;
    if (def.rescue) s += `\nউদ্ধার বাকি: ${left('rescue')}`;
    if (def.lanterns) s += `\nলণ্ঠন বাকি: ${left('lantern')}`;
    if (def.gates) s += `\nবন্ধ ফটক: ${left('gate')}`;
    s += `\nএলাকা: ${zones.filter(z => z.state === 'done').length} / ${zones.length}`;
    return s;
  }

  // ---------- আঘাত ----------
  function damageEnemy(e, amount, { from = player.pos, knock = 2, element = null, heavy = false } = {}) {
    if (e.hp <= 0) return;
    if (e.ai === 'guard') { const facing = Math.abs(turn(0, angleTo(e.pos, player.pos) - e.yaw, 1)); if (facing > 1.6) { amount *= 6; ui.toast('গুপ্ত আঘাত'); } alert(e); }
    if (timeStop > 0) amount *= 1.25;
    if (e.frozen > 0 && heavy) { amount *= 1.8; e.frozen = 0; vfx.burst(e.pos.clone().add(V(0, 1, 0)), 0xbfe8ff, 70, 7, 0.14, 12, 0.9); sfx('ice'); }
    e.hp -= amount;
    const dir = tmp.a.copy(e.pos).sub(from).setY(0).normalize();
    e.knock.addScaledVector(dir, knock / (e.boss ? 4 : e.type.poise || 1));
    const hitP = e.pos.clone().add(V(0, 1.2 * e.ch.spec.height, 0));
    if (element === null) { vfx.burst(hitP, 0xffd27a, 18, 6, 0.08, 14, 0.35); vfx.burst(hitP, 0x7a0c10, 14, 3, 0.11, 12, 0.5, false); sfx('hit'); }
    if (!e.boss && !e.type.poise && timeStop <= 0 && e.frozen <= 0) play(e, 'hit');
    else if (e.type.poise && heavy) play(e, 'hit', 0.5);
    if (e.hp <= 0) kill(e);
    else if (e.boss) bossPhase(e);
  }
  function kill(e) {
    play(e, 'die'); e.ai = 'dead'; e.deadT = 0; G.stats.kills++;
    const value = e.boss ? 150 + G.level * 30 : e.type.coins;
    for (let i = 0; i < Math.min(8, Math.ceil(value / 5)); i++) coin(e.pos.clone().add(V((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2)), Math.ceil(value / Math.min(8, Math.ceil(value / 5))));
    if (cam.lock === e) cam.lock = null;
    const alive = enemies.filter(x => x.hp > 0 && x.ai !== 'guard').length;
    if (e.boss) { slowMo = 2.2; vfx.burst(e.pos.clone().add(V(0, 1.4, 0)), e.type.color, 200, 9, 0.2, 2, 2.2); vfx.ring(e.pos, e.type.color, 14, 1.6); sfx('roar'); sfx('gold'); ui.boss(null); music('victory'); enemies.forEach(x => { if (x !== e && x.clone && x.hp > 0) { x.hp = 0; play(x, 'die'); x.ai = 'dead'; x.deadT = 0; } }); }
    else if (alive === 0 && activeZone) slowMo = 0.8;
  }
  function bossPhase(e) {
    ui.boss(e.type.name, e.hp / e.maxHp, e.phase_);
    const P = e.type.phases;
    if (e.phase_ < P && e.hp / e.maxHp < 1 - e.phase_ / P) {
      e.phase_++; e.cool = 1.2; e.specialT = 0.6; e.frozen = 0; e.burn = 0;
      vfx.ring(e.pos, e.type.color, 9, 1); vfx.burst(e.pos.clone().add(V(0, 1.5, 0)), e.type.color, 100, 8, 0.2, 0, 1); sfx('roar'); shake = 0.5;
      ui.toast(`${e.type.name}: পর্যায় ${e.phase_}`); ui.boss(e.type.name, e.hp / e.maxHp, e.phase_);
      if (player.pos.distanceTo(e.pos) < 7) { const d = player.pos.clone().sub(e.pos).setY(0).normalize(); player.pos.addScaledVector(d, 3); }
    }
  }
  function damagePlayer(amount, src, { unblockable = false } = {}) {
    const p = player;
    if (p.inv > 0 || p.clip === 'kneel' || G.completed) return;
    const facing = src ? Math.abs(Math.atan2(Math.sin(angleTo(p.pos, src.pos) - p.yaw), Math.cos(angleTo(p.pos, src.pos) - p.yaw))) < 1.5 : false;
    if (p.clip === 'block' && facing && !unblockable) {
      const spot = p.pos.clone().add(V(Math.sin(p.yaw) * 0.7, 1.3, Math.cos(p.yaw) * 0.7));
      if (clock - p.blockAt < 0.22 + (G.progress.up.stance * 0.04)) { // প্যারি
        sfx('parry'); vfx.burst(spot, 0xfff2b0, 50, 8, 0.1, 10, 0.5); slowMo = 0.45; hitStop = 0.08; input.rumble(0.8, 100); ui.toast('প্যারি!');
        if (src.hp > 0) { play(src, 'hit', 1.1); src.cool = 2; src.stagger = 1.1; }
        return;
      }
      sfx('clash'); vfx.burst(spot, 0xffc060, 22, 6, 0.08, 12, 0.3); p.stamina -= amount * 1.4; input.rumble(0.4, 80);
      amount = p.stamina > 0 ? amount * 0.12 : amount * 0.6;
    } else { play(p, 'hit'); sfx('hit'); vfx.burst(p.pos.clone().add(V(0, 1.2, 0)), 0x8a0a10, 14, 3, 0.1, 12, 0.5, false); hurt = 0.8; shake = 0.25; input.rumble(0.7, 160); }
    p.hp -= amount * (1 - G.progress.up.armor * 0.08);
    p.inv = 0.35;
    if (p.hp <= 0) { // অমর পুনরুত্থান
      p.hp = 0; G.stats.revives++; play(p, 'kneel'); p.inv = 4; p.aura = 2.6; sfx('gold');
      ui.toast('শপথ এখনো শেষ হয়নি');
      speak('revive', 'আমার শপথ এখনো শেষ হয়নি।', 'kaito');
      setTimeout(() => { if (!G.running) return; p.hp = p.maxHp * 0.7; p.stamina = 100; vfx.ring(p.pos, 0xffc940, 8, 0.9); vfx.burst(p.pos.clone().add(V(0, 1, 0)), 0xffd860, 120, 7, 0.18, -1, 1.2); enemies.forEach(e => { if (e.hp > 0 && flatDist(e.pos, p.pos) < 7) { e.knock.add(e.pos.clone().sub(p.pos).setY(0).normalize().multiplyScalar(9)); e.cool = 2; } }); }, 1700);
    }
  }

  // ---------- চার শক্তি ----------
  function cast(kind) {
    const p = player;
    if (p.cds[kind] > 0 || p.clip === 'kneel') return;
    const lv = G.progress.up[kind];
    p.cds[kind] = COOLDOWN[kind] * (1 - lv * 0.12);
    const target = cam.lock || nearestEnemy(12);
    if (target) p.yaw = angleTo(p.pos, target.pos);
    const dir = V(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    play(p, 'cast');
    sfx(kind);
    const inCone = (range, arc) => enemies.filter(e => e.hp > 0 && flatDist(e.pos, p.pos) < range && Math.abs(Math.atan2(Math.sin(angleTo(p.pos, e.pos) - p.yaw), Math.cos(angleTo(p.pos, e.pos) - p.yaw))) < arc);
    const power = 1 + lv * 0.35;
    if (kind === 'fire') {
      for (let i = 1; i < 9; i++) { const q = p.pos.clone().addScaledVector(dir, i); vfx.burst(q.add(V(0, 0.8, 0)), 0xff6a14, 26, 2.5 + i * 0.2, 0.45, -3, 0.9); }
      inCone(9, 0.7).forEach(e => { damageEnemy(e, 45 * power, { element: 'fire', knock: 1 }); e.burn = 4; });
    } else if (kind === 'ice') {
      const c = target ? target.pos.clone() : p.pos.clone().addScaledVector(dir, 4);
      vfx.spikes(c, 0x9fdcff, 11); vfx.ring(c, 0x9fdcff, 4.5, 0.7);
      enemies.filter(e => e.hp > 0 && flatDist(e.pos, c) < 4.5).forEach(e => { damageEnemy(e, 20 * power, { element: 'ice', knock: 0 }); if (e.hp > 0) e.frozen = e.boss ? 1.6 : 4.5 + lv; });
    } else if (kind === 'water') {
      vfx.wave(p.pos.clone().addScaledVector(dir, 1.2), dir, 0x2a86d8); vfx.puddle(p.pos.clone().addScaledVector(dir, 4), 0x123a60);
      inCone(12, 0.9).forEach(e => { damageEnemy(e, 30 * power, { element: 'water', knock: 14 }); e.frozen = 0; e.burn = 0; if (!e.boss && e.hp > 0) play(e, 'hit', 1.2); });
    } else {
      timeStop = 4.5 + lv; setFrozen(true); vfx.ring(p.pos, 0xc8d4ff, 24, 0.8);
    }
    cam.fov += 7;
  }
  const nearestEnemy = range => enemies.filter(e => e.hp > 0).map(e => [e, flatDist(e.pos, player.pos)]).filter(x => x[1] < range).sort((a, b) => a[1] - b[1])[0]?.[0];
  function alert(e) { if (e.ai !== 'guard') return; zones.forEach(z => { if (z.spawned.includes(e)) z.spawned.forEach(o => { if (o.ai === 'guard') { o.ai = 'chase'; o.cool = 0.8 + Math.random(); } }); }); music('combat'); ui.toast('ধরা পড়ে গেছ!'); }

  // ---------- তলোয়ারের সংঘর্ষ ----------
  const bladePoints = a => {
    const w = a.ch.weapon; if (!w) return null;
    w.updateWorldMatrix(true, false);
    return [w.localToWorld(tmp.b.copy(w.userData.base)), w.localToWorld(tmp.c.copy(w.userData.tip))];
  };
  function playerStrikes(window_) {
    const p = player, clip = p.clip, heavy = clip === 'heavy' || clip === 'light3';
    const dmg = ({ light1: 20, light2: 22, light3: 36, heavy: 52 }[clip] || 20) * (1 + G.progress.up.blade * 0.2);
    const pts = bladePoints(p);
    const targets = [...enemies.filter(e => e.hp > 0), ...props.filter(o => (o.kind === 'lantern' || o.kind === 'gate') && !o.done)];
    for (const e of targets) {
      if (p.hitSet.has(e)) continue;
      const d = flatDist(e.pos, p.pos), size = e.ch ? e.ch.spec.height * e.ch.spec.bulk : e.kind === 'gate' ? 3.5 : 1;
      const arc = Math.abs(Math.atan2(Math.sin(angleTo(p.pos, e.pos) - p.yaw), Math.cos(angleTo(p.pos, e.pos) - p.yaw)));
      let touch = false;
      if (pts) for (let i = 0; i <= 5 && !touch; i++) { const s = pts[0].clone().lerp(pts[1], i / 5); if (Math.hypot(s.x - e.pos.x, s.z - e.pos.z) < 0.55 * size && s.y > e.pos.y - 0.2 && s.y < e.pos.y + 2.3 * size) touch = true; }
      if (!touch && window_ > 0.5 && d < 1.9 + 0.35 * size && arc < 1.15) touch = true; // ছোট সহনশীলতা
      if (!touch || Math.abs(e.pos.y - p.pos.y) > 2) continue;
      p.hitSet.add(e);
      hitStop = heavy ? 0.075 : 0.04; shake = heavy ? 0.22 : 0.09; input.rumble(heavy ? 0.7 : 0.35, 90);
      if (e.ch) damageEnemy(e, dmg, { heavy, knock: heavy ? 5 : 2 });
      else {
        if (e.kind === 'gate' && !heavy) { sfx('clash'); ui.toast('ভারী আঘাত দাও'); continue; }
        e.hp--; sfx(e.hp > 0 ? 'clash' : 'break'); vfx.burst(e.pos.clone().add(V(0, 2, 0)), e.kind === 'gate' ? 0xc08040 : 0x8fd8ff, 30, 6, 0.15, 10, 0.6);
        if (e.hp <= 0) { e.done = true; world.group.remove(e.obj); if (e.mark) world.group.remove(e.mark); if (e.edge) e.edge.locked = false; vfx.burst(e.pos.clone().add(V(0, 1.5, 0)), 0xffffff, 90, 9, 0.18, 10, 1); ui.objective(objectiveText()); }
      }
    }
  }

  // ---------- খেলোয়াড় ----------
  function updatePlayer(dt) {
    const p = player, mv = input.moveVector(), busy = p.clip && p.clip !== 'block';
    p.inv = Math.max(0, p.inv - dt);
    for (const k in p.cds) p.cds[k] = Math.max(0, p.cds[k] - dt);
    p.stamina = Math.min(100, p.stamina + dt * (p.clip === 'block' ? 5 : 22));
    if ((p.comboT -= dt) < 0) p.combo = 0;
    if (p.aura > 0) { p.aura -= dt; vfx.burst(p.pos.clone().add(V((Math.random() - 0.5), Math.random() * 1.6, (Math.random() - 0.5))), 0xffc940, 3, 1, 0.2, -3, 0.7); }

    if (input.wasPressed('light')) p.queued = 'light';
    if (input.wasPressed('heavy')) p.queued = 'heavy';
    if (input.wasPressed('view')) { G.fp = !G.fp; ui.toast(G.fp ? 'ফার্স্ট পার্সন' : 'থার্ড পার্সন'); }
    if (input.wasPressed('lock')) cam.lock = cam.lock ? null : nearestEnemy(20) || null;
    for (const k of ['fire', 'ice', 'water', 'time']) if (input.wasPressed(k)) cast(k);

    const moveYaw = Math.atan2(-mv.x * Math.cos(cam.yaw) + mv.y * Math.sin(cam.yaw), mv.x * Math.sin(cam.yaw) + mv.y * Math.cos(cam.yaw));
    const moving = Math.hypot(mv.x, mv.y) > 0.1;
    if (input.wasPressed('dodge') && p.clip !== 'kneel' && p.clip !== 'dodge' && p.stamina > 18) {
      p.stamina -= 18; play(p, 'dodge'); p.inv = 0.36; p.dodgeYaw = moving ? moveYaw : p.yaw + Math.PI; cam.fov += 8; sfx('swing'); p.queued = null;
    }
    const canAct = !p.clip || p.clip === 'block' || (p.clip.startsWith('light') && p.t > 0.68);
    if (p.queued && canAct) {
      const tgt = cam.lock || nearestEnemy(4.2);
      if (tgt) p.yaw = angleTo(p.pos, tgt.pos); else if (moving) p.yaw = moveYaw; else if (G.fp) p.yaw = cam.yaw;
      if (p.queued === 'heavy' && p.stamina > 15) { p.stamina -= 22; play(p, 'heavy', DUR.heavy * (1 - G.progress.up.stance * 0.08)); sfx('heavy'); }
      else { p.combo = (p.combo % 3) + 1; p.comboT = 1.1; const c = 'light' + p.combo; play(p, c, DUR[c] * (1 - G.progress.up.stance * 0.08)); sfx('swing'); }
      p.queued = null;
    }
    if (input.blocking() && !p.clip) { play(p, 'block'); p.blockAt = clock; }
    if (p.clip === 'block' && !input.blocking()) { p.clip = null; }

    let speed = 0;
    if (p.clip === 'dodge') {
      const s = 10 * (1 - p.t * 0.8); p.pos.x += Math.sin(p.dodgeYaw) * s * dt; p.pos.z += Math.cos(p.dodgeYaw) * s * dt;
    } else if (!busy && moving) {
      const run = input.sprinting() && p.stamina > 2 && p.clip !== 'block';
      if (run) p.stamina -= dt * 30;
      speed = p.clip === 'block' || input.sneaking() ? 1.8 : run ? 7.2 : 4.4;
      speed *= Math.min(1, Math.hypot(mv.x, mv.y));
      p.pos.x += Math.sin(moveYaw) * speed * dt; p.pos.z += Math.cos(moveYaw) * speed * dt;
      p.yaw = turn(p.yaw, cam.lock ? angleTo(p.pos, cam.lock.pos) : G.fp ? cam.yaw : moveYaw, 1 - Math.exp(-dt * 14));
      if ((p.stepT -= dt * speed) < 0) { p.stepT = 1.7; if (!input.sneaking()) sfx('step'); if (['rain', 'storm'].includes(def.weather)) vfx.burst(p.pos, 0x9fc0e0, 6, 1.6, 0.07, 9, 0.3); }
    } else if (!busy && G.fp) p.yaw = turn(p.yaw, cam.yaw, 1 - Math.exp(-dt * 14));
    else if (p.clip && ACTIVE[p.clip]) { // আঘাতের সময় সামান্য সামনে ধাক্কা
      const [a, b] = ACTIVE[p.clip]; if (p.t > a - 0.12 && p.t < b - 0.1) { const near = nearestEnemy(1.4); if (!near) { p.pos.x += Math.sin(p.yaw) * 3 * dt; p.pos.z += Math.cos(p.yaw) * 3 * dt; } }
    }
    p.speed = speed;
    for (const e of enemies) if (e.hp > 0) { const d = flatDist(e.pos, p.pos), m = 0.75 * e.ch.spec.bulk; if (d < m && d > 0.01 && p.clip !== 'dodge') { p.pos.x += (p.pos.x - e.pos.x) / d * (m - d); p.pos.z += (p.pos.z - e.pos.z) / d * (m - d); } }
    world.nav.clamp(p.pos);
    p.pos.y = THREE.MathUtils.damp(p.pos.y, world.nav.height(p.pos.x, p.pos.z), 14, dt);
    p.talking = G.cutscene?.who === p && isSpeaking();
    syncActor(p, dt);
    if (p.clip && ACTIVE[p.clip]) { const [a, b] = ACTIVE[p.clip]; if (p.t >= a && p.t <= b) playerStrikes((p.t - a) / (b - a)); }
  }

  // ---------- শত্রু AI ----------
  function updateEnemies(dt, realDt) {
    let attackers = enemies.filter(e => e.hp > 0 && e.clip && ACTIVE[e.clip]).length;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      let edt = dt;
      if (timeStop > 0) edt = dt * (e.type.timeResist || 0);
      if (e.ai === 'dead') {
        e.deadT += edt; syncActor(e, edt);
        if (e.deadT > 1.6) e.pos.y -= edt * 0.5;
        if (e.deadT > 4) { world.group.remove(e.ch.group); enemies.splice(i, 1); }
        continue;
      }
      // নক-ব্যাক
      e.pos.addScaledVector(e.knock, Math.min(dt, 0.05)); e.knock.multiplyScalar(Math.exp(-dt * 6));
      if (e.burn > 0 && timeStop <= 0) {
        e.burn -= dt; e.hp -= dt * (6 + G.progress.up.fire * 3);
        if (Math.random() < dt * 20) vfx.burst(e.pos.clone().add(V((Math.random() - 0.5) * 0.5, 0.4 + Math.random() * 1.4, (Math.random() - 0.5) * 0.5)), 0xff6a14, 4, 0.8, 0.28, -3, 0.6);
        if (e.hp <= 0) { kill(e); continue; }
        if (e.boss) bossPhase(e);
      }
      if (e.frozen > 0) {
        e.frozen -= edt;
        if (!e.ice) { e.ice = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshPhysicalMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.38, roughness: 0.05, metalness: 0.2, flatShading: true, depthWrite: false })); e.ice.scale.set(0.55, 1.05, 0.5); e.ice.position.y = 1; e.ch.group.add(e.ice); }
        if (e.frozen <= 0) { vfx.burst(e.pos.clone().add(V(0, 1, 0)), 0xbfe8ff, 50, 5, 0.12, 12, 0.8); sfx('ice'); }
        e.ch.group.position.copy(e.pos); continue;
      }
      if (e.ice) { e.ch.group.remove(e.ice); e.ice = null; }
      if (e.type.smoke && edt > 0 && Math.random() < edt * 8) vfx.burst(e.pos.clone().add(V(0, 0.4, 0)), 0x1c5a50, 2, 0.5, 0.5, -1, 1.2, false);
      if (edt === 0) { e.ch.group.position.copy(e.pos); continue; }

      const p = player, d = flatDist(e.pos, p.pos), T = e.type, face = angleTo(e.pos, p.pos);
      e.speed = 0; e.cool -= edt; e.stagger -= edt;
      if (e.ai === 'guard') {
        const rel = Math.abs(Math.atan2(Math.sin(face - e.yaw), Math.cos(face - e.yaw)));
        const range = input.sneaking() ? 4.5 : input.sprinting() && p.speed > 5 ? 14 : 10;
        if ((d < range && rel < 0.9) || d < (input.sneaking() ? 1 : 3)) alert(e);
        e.yaw += Math.sin(e.time * 0.5) * edt * 0.6; e.relaxed = false;
      } else if (!e.clip && e.stagger <= 0) {
        e.yaw = turn(e.yaw, face, 1 - Math.exp(-edt * 7));
        const enraged = e.boss ? 1 + (e.phase_ - 1) * 0.18 : 1;
        if (e.boss) bossSpecial(e, edt, d);
        let want = 0, side = 0;
        if (T.ranged) { want = d > 13 ? 1 : d < 7 ? -1 : 0; side = Math.sin(e.time * 0.7) * 0.5; }
        else {
          const mayClose = attackers < 2 || e.boss || e.cool < 0.3;
          want = d > (mayClose ? T.reach * 0.85 : 4.2) ? 1 : d < 1.2 ? -1 : 0;
          if (!mayClose || (T.flank && d < 7 && e.cool > 0.4)) side = Math.sin(e.time * 0.6 + i) > 0 ? 1 : -1;
        }
        const sp = T.speed * enraged;
        const dx = Math.sin(e.yaw) * want + Math.cos(e.yaw) * side * 0.6, dz = Math.cos(e.yaw) * want - Math.sin(e.yaw) * side * 0.6;
        e.pos.x += dx * sp * edt; e.pos.z += dz * sp * edt; e.speed = Math.hypot(dx, dz) * sp;
        if (e.cool <= 0 && d < T.reach && (attackers < 2 || e.boss || T.ranged) && p.clip !== 'kneel' && !e.speed_block) {
          const list = e.boss ? T.moves : T.attacks, move = list[(Math.random() * list.length) | 0];
          play(e, move, (DUR[move] || 0.6) * (move === 'leap' ? 1.1 : 1.55) / enraged);
          e.cool = (e.boss ? 1.6 : 2.4 + Math.random() * 1.6) / enraged; attackers++; e.shot = false;
          e.unblockable = move === 'heavy' && (e.boss || T.breaker);
          // আঘাতের আগাম সংকেত
          vfx.burst(e.pos.clone().add(V(0, 2 * e.ch.spec.height, 0)), e.unblockable ? 0xff1010 : 0xffffff, e.unblockable ? 24 : 7, 0.7, e.unblockable ? 0.35 : 0.18, 0, 0.35);
        }
      }
      if (e.clip && ACTIVE[e.clip]) {
        const [a, b] = ACTIVE[e.clip];
        if (e.t < a * 0.7) e.yaw = turn(e.yaw, face, 1 - Math.exp(-edt * 6));
        if (e.clip === 'leap' && e.t > 0.3 && e.t < 0.8) { const step = Math.min(d, 9 * edt); e.pos.x += Math.sin(face) * step; e.pos.z += Math.cos(face) * step; }
        else if (e.t > a - 0.1 && e.t < b && d > 1.4) { e.pos.x += Math.sin(e.yaw) * 3 * edt; e.pos.z += Math.cos(e.yaw) * 3 * edt; }
        if (e.t >= a && e.t <= b && !e.hitSet.has(p)) {
          const rel = Math.abs(Math.atan2(Math.sin(face - e.yaw), Math.cos(face - e.yaw)));
          const area = e.clip === 'leap';
          if (d < T.reach + 0.4 && (rel < (e.clip === 'thrust' ? 0.45 : 1.2) || area) && Math.abs(e.pos.y - p.pos.y) < 2) { e.hitSet.add(p); damagePlayer(e.dmg * (e.clip === 'heavy' ? 1.4 : 1), e, { unblockable: e.unblockable || area }); }
          if (area && !e.slammed) { e.slammed = true; vfx.ring(e.pos, 0xd0b080, 4, 0.5); shake = 0.25; }
        }
        if (e.t > b) e.slammed = false;
      }
      if (e.clip === 'cast' && T.ranged && e.t > 0.6 && !e.shot) {
        e.shot = true; sfx('arrow');
        const from = e.pos.clone().add(V(0, 1.45, 0)), to = p.pos.clone().add(V(0, 1.1, 0));
        vfx.arrow(from, to.sub(from).normalize().multiplyScalar(19), pos => { if (pos.distanceTo(tmp.a.copy(player.pos).setY(player.pos.y + 1.1)) < 0.7) { damagePlayer(e.dmg, { pos: e.pos, hp: 0 }); return true; } return false; });
      }
      for (const o of enemies) if (o !== e && o.hp > 0) { const dd = flatDist(o.pos, e.pos); if (dd < 1.1 && dd > 0.01) { e.pos.x += (e.pos.x - o.pos.x) / dd * (1.1 - dd) * 0.5; e.pos.z += (e.pos.z - o.pos.z) / dd * (1.1 - dd) * 0.5; } }
      world.nav.clamp(e.pos, 0.5);
      e.pos.y = THREE.MathUtils.damp(e.pos.y, world.nav.height(e.pos.x, e.pos.z), 14, edt);
      e.talking = G.cutscene?.who === e && isSpeaking();
      syncActor(e, edt);
    }
  }

  // ---------- বসের বিশেষ আক্রমণ ----------
  function hazard(center, radius, delay, color, dmg, after) {
    vfx.ring(center, color, radius, delay + 0.15, 0.05);
    pending.push({ t: delay, fn: () => { vfx.ring(center, color, radius, 0.45, 0.35); vfx.burst(center.clone().add(V(0, 0.4, 0)), color, 40, 5, 0.3, 4, 0.7); if (flatDist(player.pos, center) < radius) damagePlayer(dmg, { pos: center, hp: 0 }, { unblockable: true }); after?.(); } });
  }
  let pending = [];
  function bossSpecial(e, dt, d) {
    if ((e.specialT -= dt) > 0) return;
    const ph = e.phase_, p = player, dmg = e.dmg * 0.9;
    e.specialT = 9 - ph * 1.6;
    play(e, 'cast', 1);
    let kind = e.type.special;
    if (kind === 'night') kind = ['flame', 'frost', 'bell'][(Math.random() * ph) | 0];
    if (kind === 'flame') { sfx('fire'); const a = angleTo(e.pos, p.pos); for (const off of ph > 1 ? [-0.5, 0, 0.5] : [0]) for (let i = 2; i < 14; i += 2.2) hazard(V(e.pos.x + Math.sin(a + off) * i, p.pos.y, e.pos.z + Math.cos(a + off) * i), 1.3, 0.5 + i * 0.06, e.type.color, dmg); }
    if (kind === 'frost') {
      sfx('ice'); for (let i = 0; i < 2 + ph; i++) hazard(p.pos.clone().add(V((Math.random() - 0.5) * 6 * (i ? 1 : 0), 0, (Math.random() - 0.5) * 6 * (i ? 1 : 0))), 1.7, 0.9 + i * 0.3, e.type.color, dmg, null);
      if (e.boss === 'fox' || ph === 3) { teleport(e); spawnClones(e, ph); }
    }
    if (kind === 'bell') { sfx('bell'); shake = 0.3; [4, 7.5].slice(0, ph).forEach((r, i) => hazard(e.pos.clone(), r, 1 + i * 0.7, e.type.color, dmg)); if (e.boss === 'monk' && ph > 1) vfx.wave(e.pos.clone(), p.pos.clone().sub(e.pos).setY(0).normalize(), 0x2a86d8); }
    if (kind === 'staff') {
      sfx('heavy'); const a = angleTo(e.pos, p.pos); // লম্বা হওয়া লাঠি
      for (let i = 1; i < 16; i += 1.5) hazard(V(e.pos.x + Math.sin(a) * i, p.pos.y, e.pos.z + Math.cos(a) * i), 0.9, 0.75, e.type.color, dmg);
      if (ph > 1) spawnClones(e, ph);
    }
    if (e.boss === 'kurayami' && ph > 1) for (let i = -ph + 1; i < ph; i++) {
      const a = angleTo(e.pos, p.pos) + i * 0.35;
      vfx.orb(e.pos.clone().add(V(0, 1.5, 0)), V(Math.sin(a) * 9, 0, Math.cos(a) * 9), 0xff1533, 3, pos => { if (timeStop <= 0 && flatDist(pos, player.pos) < 0.8) { damagePlayer(14, { pos: e.pos, hp: 0 }); return true; } return false; });
    }
  }
  function teleport(e) {
    vfx.burst(e.pos.clone().add(V(0, 1, 0)), e.type.color, 60, 4, 0.25, 0, 0.8);
    const a = Math.random() * 6.28; e.pos.set(player.pos.x + Math.sin(a) * 6, player.pos.y, player.pos.z + Math.cos(a) * 6); world.nav.clamp(e.pos, 0.8);
    vfx.burst(e.pos.clone().add(V(0, 1, 0)), e.type.color, 60, 4, 0.25, 0, 0.8);
  }
  function spawnClones(boss, n) {
    if (enemies.filter(e => e.clone && e.hp > 0).length) return;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.28, c = actor(boss.boss, V(player.pos.x + Math.sin(a) * 5, 0, player.pos.z + Math.cos(a) * 5));
      world.nav.clamp(c.pos, 0.8);
      Object.assign(c, { type: { ...boss.type, name: 'মায়া', coins: 0, speed: boss.type.speed * 0.8, moves: undefined, attacks: ['light1', 'thrust'], timeResist: 0 }, clone: true, hp: 30, maxHp: 30, dmg: 7, ai: 'chase', cool: 1.5 + i * 0.5, frozen: 0, burn: 0, knock: V(), stagger: 0 });
      vfx.burst(c.pos.clone().add(V(0, 1, 0)), boss.type.color, 30, 3, 0.25, 0, 0.6);
      enemies.push(c);
    }
  }

  // ---------- মিশন ----------
  function updateMission(dt) {
    for (const z of zones) {
      if (z.state === 'idle' && !activeZone && flatDist(player.pos, z.node) < z.node.r * 0.72) startZone(z);
      else if (z.state === 'idle' && z.idle && z.spawned.every(e => e.hp <= 0)) { z.state = 'done'; ui.objective(objectiveText()); }
    }
    if (activeZone && activeZone.spawned.every(e => e.hp <= 0) && !G.cutscene) {
      const z = activeZone;
      if (!z.boss && z.wave < z.waves.length - 1) { z.wave++; spawnWave(z); ui.toast(`ঢেউ ${z.wave + 1} / ${z.waves.length}`); }
      else clearZone(z);
    }
    for (const o of props) {
      if (o.done) continue;
      if (o.kind === 'coin') { o.obj.rotation.y += dt * 3; const d = flatDist(o.pos, player.pos); if (d < 2.2) o.pos.lerp(tmp.a.copy(player.pos).setY(player.pos.y + 0.9), Math.min(1, dt * 10)); if (d < 0.6) { o.done = true; world.group.remove(o.obj); G.progress.coins += o.value; G.stats.coins += o.value; sfx('coin'); } }
      else if (o.kind === 'scroll') { o.obj.rotation.y += dt; if (flatDist(o.pos, player.pos) < 1.3) { o.done = true; world.group.remove(o.obj); G.progress.scrolls.push(G.level); sfx('gold'); ui.scroll(SCROLLS[G.level]); } }
      else if (o.kind === 'rescue') {
        syncActor(o.actor, dt);
        if (flatDist(o.pos, player.pos) < 2.2 && !enemies.some(e => e.hp > 0 && flatDist(e.pos, o.pos) < 8)) {
          ui.prompt('E চাপো: মুক্ত করো');
          if (input.wasPressed('interact')) { o.done = true; o.actor.clip = null; o.actor.t = 0; world.group.remove(o.mark); sfx('gold'); speak('rescue', 'ধন্যবাদ, যোদ্ধা!', 'villager'); ui.toast('ধন্যবাদ, যোদ্ধা!'); ui.objective(objectiveText()); }
        }
      } else if (o.kind === 'buddy' || o.kind === 'aya') { o.actor.talking = G.cutscene?.who === o.actor && isSpeaking(); o.actor.yaw = turn(o.actor.yaw, angleTo(o.actor.pos, player.pos), dt * 3); syncActor(o.actor, dt); }
    }
    pending = pending.filter(h => { if (timeStop > 0) return true; h.t -= dt; if (h.t > 0) return true; h.fn(); return false; });
    // শেষ শর্ত
    const exit = world.nav.nodes[def.exit];
    const missing = props.filter(o => o.required && !o.done);
    const zonesLeft = zones.filter(z => z.state !== 'done' && !z.idle);
    if (!G.completed && !zonesLeft.length && !activeZone) {
      if (missing.length) ui.prompt(`আগে কাজ শেষ করো (মানচিত্রে সবুজ/নীল চিহ্ন)`);
      else if (flatDist(player.pos, exit) < exit.r) complete();
    }
  }
  function complete() {
    G.completed = true; music('victory'); sfx('gold'); ui.toast('মিশন সম্পন্ন'); ui.boss(null);
    if (def.aya) speak('aya_end', 'কাইতো, আমি জানতাম তুমি আসবে।', 'aya');
    setTimeout(() => { if (G.completed && G.running) { G.running = false; document.exitPointerLock?.(); G.onComplete(G.level, G.stats, text.after); } }, 3200);
  }

  // ---------- স্কার্ফ (verlet) ----------
  let scarf;
  function buildScarf() {
    const N = 11, geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 6), idx = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
    const colors = [0x9c1620, 0x1d3f8a, 0x111111, 0xc9a12e];
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colors[G.progress?.up.scarf || 0], roughness: 0.8, side: THREE.DoubleSide }));
    mesh.frustumCulled = false; mesh.castShadow = true; world.group.add(mesh);
    const root = player.pos.clone().add(V(0, 1.48, 0));
    scarf = { mesh, geo, pos, pts: Array.from({ length: N }, () => ({ p: root.clone(), o: root.clone() })) };
  }
  function updateScarf(dt) {
    const s = scarf, P = s.pts, back = V(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    player.ch.bone.neck.getWorldPosition(P[0].p); P[0].p.addScaledVector(back, 0.09);
    const wind = V(Math.sin(clock * 1.7) * 2 + 1.5, Math.sin(clock * 5) * 0.8, Math.cos(clock * 1.3) * 1.2).addScaledVector(back, 3);
    for (let i = 1; i < P.length; i++) {
      const n = P[i], v = n.p.clone().sub(n.o).multiplyScalar(0.9); n.o.copy(n.p);
      n.p.add(v).addScaledVector(V(wind.x, wind.y - 8, wind.z), dt * dt);
      const d = n.p.clone().sub(P[i - 1].p); n.p.copy(P[i - 1].p).addScaledVector(d.normalize(), 0.1);
    }
    const side = V(Math.cos(player.yaw), 0.3, -Math.sin(player.yaw)).normalize();
    P.forEach((n, i) => { const w = 0.09 * (1 - i / P.length * 0.5); s.pos.set([n.p.x + side.x * w, n.p.y + side.y * w, n.p.z + side.z * w, n.p.x - side.x * w, n.p.y - side.y * w, n.p.z - side.z * w], i * 6); });
    s.geo.attributes.position.needsUpdate = true; s.geo.computeVertexNormals(); s.mesh.visible = !G.fp;
  }

  // ---------- ক্যামেরা ----------
  function updateCamera(dt) {
    const p = player, sens = 0.0024 * (G.fp ? settings.fpSens : settings.sens);
    cam.yaw -= input.look.x * sens;
    cam.pitch = clamp(cam.pitch + input.look.y * sens * (settings.invertY ? -1 : 1), G.fp ? -1.1 : -0.5, G.fp ? 1.1 : 1.15);
    if (cam.lock && (cam.lock.hp <= 0 || flatDist(cam.lock.pos, p.pos) > 26)) cam.lock = null;
    if (cam.lock) cam.yaw = turn(cam.yaw, angleTo(p.pos, cam.lock.pos), 1 - Math.exp(-dt * 6));
    else if (!input.look.x && p.speed > 3 && !G.fp && input.moveVector().y > 0.2) cam.yaw = turn(cam.yaw, p.yaw, dt * 0.7);
    cam.blend = THREE.MathUtils.damp(cam.blend, G.fp ? 1 : 0, 10, dt);
    const boss = bannerEnemy?.hp > 0 && activeZone?.boss;
    const fwd = V(Math.sin(cam.yaw) * Math.cos(cam.pitch), -Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch));
    const right = V(-Math.cos(cam.yaw), 0, Math.sin(cam.yaw));
    const pivot = p.pos.clone().add(V(0, 1.6, 0));
    let dist = boss ? 5.6 : cam.lock ? 4.6 : 4;
    // দেয়াল/পথের বাইরে গেলে ক্যামেরা কাছে আসে
    const probe = V();
    for (let d = 1; d <= dist; d += 0.5) { probe.copy(pivot).addScaledVector(fwd, -d); if (world.nav.clearance(probe.x, probe.z) > 1.8 || probe.y < world.nav.height(probe.x, probe.z) + 0.25) { dist = Math.max(1.6, d - 0.4); break; } }
    const tp = pivot.clone().addScaledVector(fwd, -dist).addScaledVector(right, 0.55).add(V(0, 0.25, 0));
    const head = p.ch.bone.head.getWorldPosition(V()).add(V(0, 0.1 + Math.sin(clock * 2) * 0.006, 0)).addScaledVector(V(Math.sin(cam.yaw), 0, Math.cos(cam.yaw)), 0.08);
    const target = tp.lerp(head, cam.blend);
    if (G.fp && cam.blend > 0.9) camera.position.copy(target); else camera.position.lerp(target, 1 - Math.exp(-dt * 16));
    const lookAt = camera.position.clone().addScaledVector(fwd, 8);
    if (shake > 0) { lookAt.x += (Math.random() - 0.5) * shake; lookAt.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 1.4); }
    camera.lookAt(lookAt);
    cam.fov = THREE.MathUtils.damp(cam.fov, (G.fp ? 74 : 60) + (p.speed > 5 ? 8 : 0) - (timeStop > 0 ? 5 : 0), 6, dt);
    camera.fov = cam.fov; camera.updateProjectionMatrix();
    p.ch.headMeshes.forEach(m => (m.visible = cam.blend < 0.6));
    grade.uniforms.lens.value = G.fp && ['rain', 'storm', 'spray'].includes(def.weather) ? 1 : 0;
  }
  function cutCamera(dt) {
    const c = G.cutscene, s = c.who, other = c.actors.find(a => a !== s) || player;
    c.age += dt;
    const a = angleTo(s.pos, other === s ? s.pos.clone().add(V(Math.sin(s.yaw), 0, Math.cos(s.yaw))) : other.pos);
    s.yaw = turn(s.yaw, a, dt * 4);
    const h = s.ch.spec.height, orbit = (c.i % 2 ? -0.55 : 0.55) + c.age * 0.04;
    const pos = V(s.pos.x + Math.sin(a + orbit) * 2.1 * h, s.pos.y + 1.6 * h, s.pos.z + Math.cos(a + orbit) * 2.1 * h);
    if (c.age < 0.06) camera.position.copy(pos); else camera.position.lerp(pos, 1 - Math.exp(-dt * 4));
    camera.lookAt(s.pos.x, s.pos.y + 1.48 * h, s.pos.z);
    camera.fov = 42; camera.updateProjectionMatrix();
    player.ch.headMeshes.forEach(m => (m.visible = true));
    fill.position.set(pos.x + 0.8, pos.y + 0.5, pos.z); fill.intensity = 7;
    if ((c.t -= dt) <= -0.35) nextLine();
  }

  // ---------- ফ্রেম ----------
  function update(rawDt) {
    if (!world) return;
    clock += rawDt;
    if (G.menuMode) {
      player.talking = false; player.relaxed = false; player.speed = 0; syncActor(player, rawDt); updateScarf(rawDt);
      const a = player.yaw + Math.sin(clock * 0.12) * 0.3 + 0.25;
      camera.position.set(player.pos.x + Math.sin(a) * 3.3, player.pos.y + 1.45, player.pos.z + Math.cos(a) * 3.3);
      camera.lookAt(player.pos.x - Math.cos(a) * 0.95, player.pos.y + 1.2, player.pos.z + Math.sin(a) * 0.95);
      fill.position.set(player.pos.x + Math.sin(a - 0.7) * 2, player.pos.y + 2.2, player.pos.z + Math.cos(a - 0.7) * 2); fill.intensity = 9;
      camera.fov = 50; camera.updateProjectionMatrix();
      world.update(rawDt, player.pos, () => sfx('thunder'), false); vfx.update(rawDt, false);
      return;
    }
    if (G.paused) return;
    if (G.photo) {
      const s = 0.004; cam.yaw -= input.look.x * s; cam.pitch = clamp(cam.pitch + input.look.y * s, -0.6, 1.3);
      const mv = input.moveVector(); cam.photoDist = clamp((cam.photoDist || 4) - mv.y * rawDt * 4, 1.2, 14);
      const d = cam.photoDist;
      camera.position.set(player.pos.x - Math.sin(cam.yaw) * Math.cos(cam.pitch) * d, player.pos.y + 1.3 + Math.sin(cam.pitch) * d, player.pos.z - Math.cos(cam.yaw) * Math.cos(cam.pitch) * d);
      camera.lookAt(player.pos.x, player.pos.y + 1.2, player.pos.z);
      player.ch.headMeshes.forEach(m => (m.visible = true)); scarf.mesh.visible = true;
      return;
    }
    let dt = rawDt;
    if (hitStop > 0) { hitStop -= rawDt; dt *= 0.05; }
    if (slowMo > 0) { slowMo -= rawDt; dt *= 0.35; }
    if (timeStop > 0) { timeStop -= rawDt; if (timeStop <= 0) { setFrozen(false); sfx('resume'); vfx.ring(player.pos, 0xffffff, 16, 0.6); enemies.forEach(e => { if (e.hp > 0 && flatDist(e.pos, player.pos) < 8) damageEnemy(e, 12, { element: 'time', knock: 4 }); }); } }
    G.stats.time += rawDt;
    ui.prompt(null);
    if (G.cutscene) {
      cutCamera(rawDt);
      player.speed = 0; player.talking = G.cutscene?.who === player && isSpeaking(); syncActor(player, rawDt);
      enemies.forEach(e => { e.speed = 0; e.talking = G.cutscene?.who === e && isSpeaking(); syncActor(e, rawDt); });
      props.forEach(o => { if (o.actor) { o.actor.talking = G.cutscene?.who === o.actor && isSpeaking(); syncActor(o.actor, rawDt); } });
    } else {
      updatePlayer(dt);
      updateEnemies(dt, rawDt);
      updateMission(dt);
      updateCamera(rawDt);
      fill.position.copy(camera.position).y += 0.6; fill.intensity = G.fp ? 1.5 : 4;
      const boss = activeZone?.boss && activeZone.spawned[0];
      if (boss?.hp > 0) music('boss', 1 - boss.hp / boss.maxHp);
    }
    updateScarf(Math.min(rawDt, 0.033));
    world.update(dt, player.pos, () => sfx('thunder'), timeStop > 0);
    vfx.update(dt, timeStop > 0);
    const pts = bladePoints(player);
    if (pts) vfx.updateTrail(pts[0], pts[1], !!(player.clip && ACTIVE[player.clip] && player.t > 0.28 && player.t < 0.72));
    hurt = Math.max(0, hurt - rawDt * 1.6);
    grade.uniforms.time.value = clock;
    grade.uniforms.hurt.value = Math.max(hurt, player.hp < player.maxHp * 0.25 ? 0.35 : 0);
    grade.uniforms.stop.value = THREE.MathUtils.damp(grade.uniforms.stop.value, timeStop > 0 ? 1 : 0, 10, rawDt);
    const lockPos = cam.lock ? cam.lock.pos.clone().add(V(0, 1.2 * cam.lock.ch.spec.height, 0)).project(camera) : null;
    ui.frame({ player, progress: G.progress, lock: lockPos, map: world.nav, enemies, props, zones, camYaw: cam.yaw });
  }

  return Object.assign(G, {
    load, unload, update, endCutscene,
    togglePhoto(on) { G.photo = on; cam.photoDist = 4; },
    stats: { kills: 0, coins: 0, time: 0, revives: 0 },
    debug: () => ({ player, enemies, props, zones, world, def })
  });
}
