// পোজ-ভিত্তিক অ্যানিমেশন। প্রতিটা পোজ = হাড়ের ঘূর্ণন [x,y,z]। y = কোমরের উচ্চতার পরিবর্তন।
const STANCE = {
  chest: [0.05, 0.1, 0], head: [0, -0.1, 0],
  armR: [-0.45, 0, -0.16], foreR: [-0.95, 0, 0], handR: [0.15, 0, 0],
  armL: [-0.6, 0, -0.18], foreL: [-0.75, -0.3, -0.35],
  legL: [-0.18, 0, 0.07], shinL: [0.22, 0, 0], legR: [0.12, 0, -0.07], shinR: [0.14, 0, 0]
};
const P = o => ({ ...STANCE, ...o });
const lunge = { legL: [-0.75, 0, 0.1], shinL: [0.8, 0, 0], legR: [0.45, 0, -0.1], shinR: [0.25, 0, 0], y: -0.12 };

// [সময় ০..১, পোজ]
export const CLIPS = {
  light1: [[0, P({})], [0.3, P({ chest: [0, -0.9, 0], armR: [-1.4, 0, -1.2], foreR: [-0.5, 0, 0], handR: [1.4, 0, 0], armL: [-0.9, 0, -0.4] })], [0.52, P({ ...lunge, chest: [0.15, 0.85, 0], armR: [-1.45, 0, 0.35], foreR: [-0.15, 0, 0], handR: [1.45, 0, 0] })], [0.75, P({ ...lunge, chest: [0.15, 1, 0], armR: [-1.2, 0, 0.5], foreR: [-0.3, 0, 0], handR: [1.35, 0, 0] })], [1, P({})]],
  light2: [[0, P({})], [0.3, P({ chest: [0, 0.95, 0], armR: [-1.45, 0, 0.6], foreR: [-0.7, 0, 0], handR: [1.3, 0, 1.2] })], [0.52, P({ ...lunge, chest: [0.1, -0.8, 0], armR: [-1.45, 0, -1.1], foreR: [-0.1, 0, 0], handR: [1.45, 0, 0] })], [1, P({})]],
  light3: [[0, P({})], [0.35, P({ chest: [-0.25, 0, 0], armR: [-2.9, 0, -0.15], foreR: [-0.5, 0, 0], armL: [-2.8, 0, 0.15], foreL: [-0.6, 0, -0.4], y: 0.04 })], [0.55, P({ ...lunge, chest: [0.5, 0, 0], head: [-0.3, 0, 0], armR: [-0.85, 0, 0], foreR: [-0.1, 0, 0], handR: [1.25, 0, 0], armL: [-0.9, 0, -0.35], foreL: [-0.2, 0, -0.3] })], [0.8, P({ ...lunge, chest: [0.55, 0, 0], armR: [-0.7, 0, 0], foreR: [-0.15, 0, 0], handR: [1.3, 0, 0] })], [1, P({})]],
  heavy: [[0, P({})], [0.45, P({ chest: [-0.35, -0.7, 0], armR: [-2.7, 0, -0.7], foreR: [-0.9, 0, 0], armL: [-2.4, 0, -0.3], legL: [-0.4, 0, 0.1], y: 0.05 })], [0.62, P({ ...lunge, y: -0.25, chest: [0.6, 0.55, 0], head: [-0.35, 0, 0], armR: [-0.8, 0, 0.2], foreR: [-0.05, 0, 0], handR: [1.35, 0, 0], armL: [-0.9, 0, -0.45] })], [0.82, P({ ...lunge, y: -0.26, chest: [0.65, 0.6, 0], armR: [-0.65, 0, 0.25], foreR: [-0.1, 0, 0], handR: [1.4, 0, 0] })], [1, P({})]],
  thrust: [[0, P({})], [0.45, P({ chest: [0, -0.6, 0], armR: [0.4, 0, -0.3], foreR: [-1.7, 0, 0], handR: [1.3, 0, 0] })], [0.6, P({ ...lunge, chest: [0.25, 0.35, 0], armR: [-1.55, 0, 0.1], foreR: [0, 0, 0], handR: [1.55, 0, 0] })], [1, P({})]],
  block: [[0, P({})], [0.15, P({ chest: [0, 0.25, 0], armR: [-1.1, 0, 0.25], foreR: [-1.2, 0, 0], handR: [0.5, 0, 1.25], armL: [-1.3, 0, -0.25], foreL: [-0.9, 0, -0.5], legL: [-0.3, 0, 0.12], legR: [0.2, 0, -0.12], shinL: [0.45, 0, 0], shinR: [0.35, 0, 0], y: -0.08 })], [1, null]],
  draw: [[0, P({})], [0.5, P({ armR: [-2.6, 0, -0.5], foreR: [-0.4, 0, 0] })], [1, P({})]],
  cast: [[0, P({})], [0.35, P({ chest: [-0.2, -0.3, 0], armL: [-1.6, 0, 0.2], foreL: [-1.5, 0, -0.6] })], [0.6, P({ ...lunge, chest: [0.25, 0.2, 0], armL: [-1.55, 0, 0], foreL: [-0.05, 0, 0] })], [1, P({})]],
  dodge: [[0, P({})], [0.3, P({ y: -0.4, chest: [0.7, 0, 0], legL: [-1.3, 0, 0], shinL: [1.6, 0, 0], legR: [0.3, 0, 0], shinR: [1.2, 0, 0], armL: [0.7, 0, 0.5], armR: [0.6, 0, -0.6] })], [1, P({})]],
  hit: [[0, P({})], [0.25, P({ chest: [-0.45, 0.25, 0], head: [-0.4, 0, 0], armL: [-0.2, 0, 0.7], armR: [-0.2, 0, -0.7], legR: [0.35, 0, 0], y: -0.05 })], [1, P({})]],
  kneel: [[0, P({})], [0.25, P({ y: -0.45, chest: [0.45, 0, 0], head: [0.35, 0, 0], legL: [-1.5, 0, 0.1], shinL: [1.55, 0, 0], legR: [0.15, 0, -0.1], shinR: [1.55, 0, 0], armR: [-0.7, 0, -0.1], foreR: [-0.3, 0, 0], handR: [2.3, 0, 0], armL: [-0.4, 0, 0.1] })], [0.75, null], [1, P({ chest: [-0.2, 0, 0], armR: [-0.3, 0, -0.8], armL: [-0.3, 0, 0.8] })]],
  die: [[0, P({})], [0.35, P({ y: -0.35, chest: [-0.5, 0.3, 0], legL: [-0.9, 0, 0], shinL: [1.5, 0, 0], shinR: [1.3, 0, 0], armL: [-0.5, 0, 1], armR: [-0.5, 0, -1] })], [1, P({ y: -0.82, hips: [-1.52, 0, 0], head: [-0.2, 0.4, 0], armL: [-0.3, 0, 1.4], armR: [-0.3, 0, -1.4], legL: [-0.1, 0, 0.2], shinL: [0.1, 0, 0], legR: [0.05, 0, -0.2] })]],
  leap: [[0, P({})], [0.25, P({ y: -0.35, legL: [-1, 0, 0], shinL: [1.5, 0, 0], legR: [-1, 0, 0], shinR: [1.5, 0, 0] })], [0.6, P({ armR: [-2.8, 0, -0.2], armL: [-2.7, 0, 0.2], legL: [-1.4, 0, 0], shinL: [1.6, 0, 0], legR: [0.3, 0, 0], shinR: [1.2, 0, 0], chest: [-0.3, 0, 0] })], [0.8, P({ y: -0.4, chest: [0.6, 0, 0], armR: [-0.7, 0, 0], foreR: [0, 0, 0], handR: [1.4, 0, 0], legL: [-0.9, 0, 0], shinL: [1.2, 0, 0], shinR: [1, 0, 0] })], [1, P({})]]
};

const ZERO = [0, 0, 0];
const lerp = (a, b, t) => a + (b - a) * t;

function sample(clip, t) {
  let i = 0; while (i < clip.length - 2 && t > clip[i + 1][0]) i++;
  const [ta, a] = clip[i]; let [tb, b] = clip[i + 1]; b ||= a;
  const k = Math.min(1, Math.max(0, (t - ta) / (tb - ta || 1)));
  return [a || b, b, k * k * (3 - 2 * k)];
}

/** প্রতি ফ্রেমে ডাকুন। state: {clip, t, speed, phase, time, relaxed, talking} */
export function animate(ch, state, dt) {
  let a, b, k;
  if (state.clip) [a, b, k] = sample(CLIPS[state.clip], state.t);
  else { a = b = STANCE; k = 0; }
  const moving = !state.clip || state.clip === 'block';
  const sp = state.speed || 0, run = Math.min(1, sp / 6), walk = Math.min(1, sp / 1.5);
  const ph = state.phase || 0, breathe = Math.sin(state.time * 2.1) * 0.02;
  const rate = 1 - Math.exp(-dt * (state.clip ? 28 : 12));
  for (const name in ch.bone) {
    if (name === 'jaw') continue;
    const x = a[name] || ZERO, y = b[name] || ZERO;
    let rx = lerp(x[0], y[0], k), ry = lerp(x[1], y[1], k), rz = lerp(x[2], y[2], k);
    if (moving) {
      if (state.relaxed) {
        if (name === 'armR' || name === 'armL') { rx = 0; rz = name === 'armR' ? -0.07 : 0.07; }
        if (name === 'foreR' || name === 'foreL') { rx = -0.15; ry = 0; rz = 0; }
        if (name === 'handR') rx = 1.1;
      }
      if (walk > 0.02) {
        const s = Math.sin(ph), amp = walk * (0.45 + run * 0.45);
        if (name === 'legL') rx = lerp(rx, -s * amp - run * 0.15, walk);
        if (name === 'legR') rx = lerp(rx, s * amp - run * 0.15, walk);
        if (name === 'shinL') rx = lerp(rx, Math.max(0, Math.cos(ph)) * amp * 1.7 + 0.1, walk);
        if (name === 'shinR') rx = lerp(rx, Math.max(0, -Math.cos(ph)) * amp * 1.7 + 0.1, walk);
        if (name === 'chest' && state.clip !== 'block') { rx += run * 0.28; ry += s * amp * 0.15; }
        if (state.relaxed && name === 'armL') rx = s * amp * 0.8;
        if (state.relaxed && name === 'armR') rx = -s * amp * 0.8;
      }
      if (name === 'chest') rx += breathe;
    }
    const r = ch.bone[name].rotation;
    r.x += (rx - r.x) * rate; r.y += (ry - r.y) * rate; r.z += (rz - r.z) * rate;
  }
  const hy = lerp(a.y || 0, b.y || 0, k) + (moving && sp > 0.2 ? Math.abs(Math.cos(ph)) * 0.05 * run - 0.04 * run : breathe * 0.2);
  ch.bone.hips.position.y += (0.95 + hy - ch.bone.hips.position.y) * rate;
  // লিপ-সিঙ্ক
  ch.bone.jaw.position.y = 0.03 - (state.talking ? Math.abs(Math.sin(state.time * 13) * Math.sin(state.time * 7.3)) * 0.016 : 0);
}
