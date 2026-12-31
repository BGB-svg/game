// কীবোর্ড, মাউস (পয়েন্টার লক), টাচ ও গেমপ্যাড: সব একই অ্যাকশনে রূপান্তর
import { settings, isTouch } from './save.js';

const KEYS = { Space: 'dodge', KeyL: 'block', KeyQ: 'lock', KeyV: 'view', KeyE: 'interact', KeyJ: 'light', KeyK: 'heavy', Digit1: 'fire', Digit2: 'ice', Digit3: 'water', Digit4: 'time', Escape: 'pause', KeyP: 'photo', KeyM: 'pause' };
const held = new Set(), pressed = new Set();
export const look = { x: 0, y: 0 };
const stick = { x: 0, y: 0 };
let pad = { x: 0, y: 0, sprint: false, block: false }, padPrev = [];

export const isHeld = a => held.has(a);
export const wasPressed = a => pressed.has(a);
export const press = a => pressed.add(a);
export function endFrame() { pressed.clear(); look.x = look.y = 0; }
export function releaseAll() { held.clear(); pressed.clear(); stick.x = stick.y = 0; }

export function moveVector() {
  let x = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0) + stick.x + pad.x;
  let y = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0) + stick.y - pad.y;
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  return { x, y };
}
export const sprinting = () => held.has('ShiftLeft') || held.has('ShiftRight') || pad.sprint || Math.hypot(stick.x, stick.y) > 0.96;
export const sneaking = () => held.has('KeyC') || held.has('sneak');
export const blocking = () => held.has('block') || pad.block;

export function initInput(canvas, isPlaying) {
  addEventListener('keydown', e => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    held.add(e.code);
    const a = KEYS[e.code]; if (a) { held.add(a); if (!e.repeat) pressed.add(a); }
  });
  addEventListener('keyup', e => { held.delete(e.code); const a = KEYS[e.code]; if (a) held.delete(a); });
  addEventListener('blur', releaseAll);

  let drag = null;
  canvas.addEventListener('mousedown', e => {
    if (!isPlaying() || isTouch) return;
    if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.()?.catch?.(() => {}); drag = e; return; }
    pressed.add(e.button === 2 ? 'heavy' : 'light');
  });
  addEventListener('mouseup', e => {
    // পয়েন্টার লক না পেলে: টেনে না সরালে ক্লিক = আঘাত
    if (drag && document.pointerLockElement !== canvas && Math.hypot(e.clientX - drag.clientX, e.clientY - drag.clientY) < 6 && isPlaying()) pressed.add(e.button === 2 ? 'heavy' : 'light');
    drag = null;
  });
  addEventListener('mousemove', e => {
    if (document.pointerLockElement === canvas || drag) { look.x += e.movementX; look.y += e.movementY; }
  });
  addEventListener('contextmenu', e => e.preventDefault());
}

export function initTouch(root) {
  const zone = root.querySelector('#look'), base = root.querySelector('#stick'), knob = base.firstElementChild;
  let sid = null, origin, lid = null, last;
  base.addEventListener('pointerdown', e => { sid = e.pointerId; base.setPointerCapture(sid); const r = base.getBoundingClientRect(); origin = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; move(e); });
  const move = e => {
    if (e.pointerId !== sid) return;
    let dx = (e.clientX - origin.x) / 55, dy = (e.clientY - origin.y) / 55; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    stick.x = dx; stick.y = -dy; knob.style.transform = `translate(${dx * 40}px,${dy * 40}px)`;
  };
  const end = e => { if (e.pointerId === sid) { sid = null; stick.x = stick.y = 0; knob.style.transform = ''; } };
  base.addEventListener('pointermove', move); base.addEventListener('pointerup', end); base.addEventListener('pointercancel', end);
  zone.addEventListener('pointerdown', e => { lid = e.pointerId; zone.setPointerCapture(lid); last = e; });
  zone.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; look.x += (e.clientX - last.clientX) * 1.8; look.y += (e.clientY - last.clientY) * 1.8; last = e; });
  zone.addEventListener('pointerup', () => (lid = null));
  root.querySelectorAll('[data-act]').forEach(btn => {
    const a = btn.dataset.act;
    btn.addEventListener('pointerdown', e => { e.preventDefault(); if (a === 'sneak') { held.has(a) ? held.delete(a) : held.add(a); btn.classList.toggle('on'); return; } held.add(a); pressed.add(a); });
    const up = () => { if (a !== 'sneak') held.delete(a); };
    btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('pointerleave', up);
  });
}

export function pollPad(dt) {
  const g = [...(navigator.getGamepads?.() || [])].find(Boolean);
  if (!g) { pad = { x: 0, y: 0, sprint: false, block: false }; return; }
  const dz = v => (Math.abs(v) < 0.18 ? 0 : v);
  pad = { x: dz(g.axes[0]), y: dz(g.axes[1]), sprint: !!g.buttons[10]?.pressed, block: !!g.buttons[4]?.pressed };
  look.x += dz(g.axes[2] || 0) * 900 * dt; look.y += dz(g.axes[3] || 0) * 600 * dt;
  const map = { 0: 'dodge', 2: 'light', 3: 'heavy', 1: 'interact', 4: 'block', 5: 'lock', 8: 'view', 9: 'pause', 12: 'fire', 13: 'ice', 14: 'water', 15: 'time' };
  g.buttons.forEach((b, i) => { if (b.pressed && !padPrev[i] && map[i]) pressed.add(map[i]); padPrev[i] = b.pressed; });
}
export function rumble(strong = 0.5, ms = 120) {
  if (!settings.rumble) return;
  const g = [...(navigator.getGamepads?.() || [])].find(Boolean);
  g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong }).catch(() => {});
  if (isTouch) navigator.vibrate?.(Math.min(60, ms));
}
