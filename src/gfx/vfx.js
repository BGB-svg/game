import * as THREE from 'three';
import { softDot } from './textures.js';

export function createVFX(scene) {
  const live = [];
  const root = new THREE.Group(); scene.add(root);
  const add = (obj, life, step, frozenOk = false) => { root.add(obj); live.push({ obj, life, max: life, step, frozenOk }); return obj; };

  function burst(p, color, n = 24, speed = 5, size = 0.12, grav = 9, life = 0.6, additive = true) {
    const pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) {
      pos.set([p.x, p.y, p.z], i * 3);
      vel.push(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.3 + Math.random())));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color, size, map: softDot(), transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    add(new THREE.Points(g, m), life, (dt, k) => {
      vel.forEach((v, i) => { v.y -= grav * dt; pos[i * 3] += v.x * dt; pos[i * 3 + 1] += v.y * dt; pos[i * 3 + 2] += v.z * dt; });
      g.attributes.position.needsUpdate = true; m.opacity = k;
    });
  }
  function ring(p, color, radius, life = 0.6, width = 0.14) {
    const m = new THREE.Mesh(new THREE.RingGeometry(1 - width, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.copy(p).y += 0.08;
    add(m, life, (dt, k) => { m.scale.setScalar(Math.max(0.01, radius * (1 - k * k))); m.material.opacity = k; });
  }
  function spikes(p, color, n = 9) {
    const g = new THREE.Group(); g.position.copy(p);
    const mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.75, emissive: color, emissiveIntensity: 0.25 });
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, h = 0.6 + Math.random() * 1.1;
      const s = new THREE.Mesh(new THREE.ConeGeometry(0.14, h, 5).translate(0, h / 2, 0), mat);
      s.position.set(Math.sin(a) * 0.6, 0, Math.cos(a) * 0.6); s.rotation.set(Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4); g.add(s);
    }
    add(g, 2.2, (dt, k) => { g.scale.y = Math.min(1, (1 - k) * 9); mat.opacity = Math.min(0.75, k * 2); });
  }
  function wave(from, dir, color) {
    const geo = new THREE.TorusGeometry(2.2, 0.55, 10, 32, Math.PI);
    const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: 0.7, roughness: 0.05, emissive: color, emissiveIntensity: 0.2, side: THREE.DoubleSide }));
    m.position.copy(from); m.rotation.y = Math.atan2(dir.x, dir.z);
    add(m, 0.9, (dt, k) => { m.position.addScaledVector(dir, dt * 12); m.scale.set(1, 0.4 + k * 0.6, 1); m.material.opacity = k * 0.7; burst(m.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 1, 0)), 0xcfeaff, 6, 3, 0.14, 9, 0.5); });
  }
  function puddle(p, color) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1.2, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, roughness: 0.04, metalness: 0.8, transparent: true, depthWrite: false }));
    m.position.copy(p).y += 0.03;
    add(m, 6, (dt, k) => { m.material.opacity = Math.min(0.6, k * 2); });
  }
  function orb(p, vel, color, life, onStep) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshBasicMaterial({ color }));
    m.position.copy(p);
    const e = add(m, life, dt => { m.position.addScaledVector(vel, dt); burst(m.position, color, 2, 0.6, 0.3, 0, 0.3); if (onStep(m.position)) e && (e.life = 0); }, false);
    const rec = live[live.length - 1];
    rec.step = dt => { m.position.addScaledVector(vel, dt); burst(m.position, color, 2, 0.6, 0.3, 0, 0.3); if (onStep(m.position)) rec.life = 0; };
  }
  function arrow(p, vel, onStep) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.8, 5).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })));
    g.add(new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 5).rotateX(Math.PI / 2).translate(0, 0, 0.45), new THREE.MeshBasicMaterial({ color: 0xffffff })));
    g.position.copy(p); g.lookAt(p.clone().add(vel));
    add(g, 3, () => {}); const rec = live[live.length - 1];
    rec.step = dt => { g.position.addScaledVector(vel, dt); if (onStep(g.position)) rec.life = 0; };
  }
  // তলোয়ারের ফিতে-রেখা
  const N = 14, trailPos = new Float32Array(N * 6), trailCol = new Float32Array(N * 6), hist = [];
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(trailPos, 3)); tg.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
  const idx = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } tg.setIndex(idx);
  const trail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  trail.frustumCulled = false; scene.add(trail);
  function updateTrail(base, tip, active) {
    hist.unshift(active ? [base.clone(), tip.clone()] : null); if (hist.length > N) hist.pop();
    let lastSeg = [base, base];
    for (let i = 0; i < N; i++) {
      const h = hist[i] || lastSeg; if (hist[i]) lastSeg = [h[1], h[1]];
      trailPos.set([h[0].x, h[0].y, h[0].z, h[1].x, h[1].y, h[1].z], i * 6);
      const k = hist[i] ? (1 - i / N) * 0.5 : 0; trailCol.set([k * 0.2, k * 0.3, k * 0.5, k * 0.8, k * 0.9, k], i * 6);
    }
    tg.attributes.position.needsUpdate = true; tg.attributes.color.needsUpdate = true;
  }
  function update(dt, frozen) {
    for (let i = live.length - 1; i >= 0; i--) {
      const e = live[i];
      if (frozen && !e.frozenOk) continue;
      e.life -= dt;
      if (e.life <= 0) { root.remove(e.obj); e.obj.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); live.splice(i, 1); continue; }
      e.step(dt, e.life / e.max);
    }
  }
  function clear() { live.forEach(e => root.remove(e.obj)); live.length = 0; hist.length = 0; }
  return { burst, ring, spikes, wave, puddle, orb, arrow, updateTrail, update, clear };
}
