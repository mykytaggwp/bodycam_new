// ДЕЙСТВИЯ РУКАМИ БЕЗ ОРУЖИЯ: дорожки кистей с касаниями предметов и частей тела. Дополнение к weapons/anim.js для задач из tasks.
import * as THREE from 'three';
import { clamp } from '../util.js';
import { Track, Fingers } from '../weapons/anim.js';
import { orient, curled, solve, rig, fk, capsule, box, union } from '../weapons/hands.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const HOLD = V(0, -.022, -.083);   // точка между пальцами в осях кисти
const _p = V(), _t = V();
/* ---------- система конечности: Y вдоль, X к глазам, угол растёт от X к Z ---------- */
export class Frame {
  constructor(O, u, eye = V()) { this.O0 = O.clone(); const y = u.clone().normalize(), x = eye.clone().sub(O).sub(y.clone().multiplyScalar(eye.clone().sub(O).dot(y))).normalize(); this.q0 = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, V().crossVectors(x, y))); this.O = this.O0.clone(); this.q = this.q0.clone(); this.dq = Q(); this.i0 = this.q0.clone().invert(); this.group = new THREE.Group(); }
  to(O, q) { this.O.copy(O); this.q.copy(q); this.dq.copy(q).multiply(this.i0); this.group.position.copy(O); this.group.quaternion.copy(q); }
  local(y, a, r, o = V()) { return o.set(r * Math.cos(a), y, r * Math.sin(a)); }
  out(p, o = p) { return o.copy(p).applyQuaternion(this.q).add(this.O); }   // из осей конечности в оси камеры
}
/* ---------- кисть ---------- */
// Ключ: {t, gun:'R'} там, где держали оружие; {t, cam:[x,y,z], dir, palm}; {t, cyl:[вдоль, угол°, радиус], dir, palm} точка у конечности; {t, pt:'имя', dir, palm} точка предмета. dir и palm всюду в осях камеры, у cyl и pt доворачиваются вместе с конечностью, кроме ключей с fix.
// h: какая точка кисти приходит в цель, o: сдвиг цели в осях камеры
export function handTrack(rows, F) {
  return new Track(rows.map(k => {
    const q0 = k.dir ? orient(V(...k.dir), V(...k.palm)) : null, h = k.h ? V(...k.h) : HOLD, o = k.o ? V(...k.o) : null; let at; if (k.gun) at = (c, p, q) => { const g = c.gun[k.gun]; p.copy(g.p); q.copy(g.q); }; else if (k.cam) { const p0 = V(...k.cam).sub(h.clone().applyQuaternion(q0)); at = (c, p, q) => { p.copy(p0).add(c.sway); q.copy(q0); }; }
    else { const L = k.cyl ? F.local(k.cyl[0], k.cyl[1] * Math.PI / 180, k.cyl[2]) : null; at = (c, p, q) => { if (k.fix) q.copy(q0); else q.copy(F.dq).multiply(q0); if (L) F.out(L, p); else p.copy(c.pts[k.pt]); if (o) p.add(_t.copy(o).applyQuaternion(F.dq)); p.sub(_p.copy(h).applyQuaternion(q)); }; }
    return { t: k.t, at, stop: k.stop, hit: k.hit, ten: k.ten };
  }));
}
/* ---------- пальцы ---------- */
export const POSE = {
  open: { thumb: [-.26, .12, .08, .08], index: [.12, .16, .24, .14], middle: [.02, .14, .24, .14], ring: [-.08, .20, .30, .18], pinky: [-.20, .28, .34, .22] },
  reach: { thumb: [-.18, .30, .12, .12], index: [.08, .26, .36, .22], middle: [.01, .32, .42, .26], ring: [-.06, .42, .50, .32], pinky: [-.14, .52, .56, .36] },
  slim: { thumb: [.30, .45, .25, .25], index: [-.02, .10, .14, .08], middle: [0, .08, .12, .08], ring: [.03, .10, .14, .10], pinky: [.06, .16, .18, .12] },
  loose: { thumb: [-.05, .35, .22, .20], index: [.05, .40, .50, .30], middle: [0, .52, .64, .38], ring: [-.04, .62, .72, .44], pinky: [-.10, .70, .78, .48] },
  half: { thumb: [0, .55, .40, .35], index: [.03, .78, .92, .58], middle: [0, .88, 1.0, .64], ring: [-.03, .96, 1.06, .66], pinky: [-.08, 1.02, 1.08, .68] },
  fist: { thumb: [.12, .80, .75, .60], index: [.02, 1.26, 1.46, .95], middle: [0, 1.32, 1.50, 1.0], ring: [-.02, 1.38, 1.52, 1.0], pinky: [-.05, 1.42, 1.54, 1.0] },
  flat: { thumb: [-.05, .12, .06, .06], index: [.04, .05, .10, .06], middle: [0, .04, .08, .06], ring: [-.03, .06, .10, .07], pinky: [-.08, .10, .13, .08] },
  cup: { thumb: [-.20, .40, .18, .16], index: [.05, .34, .44, .28], middle: [0, .36, .46, .30], ring: [-.04, .40, .50, .32], pinky: [-.10, .46, .54, .34] },
  hug: { thumb: [-.10, .95, .35, .30], index: [.06, .10, .16, .10], middle: [.01, .12, .18, .10], ring: [-.05, .14, .20, .12], pinky: [-.12, .20, .24, .16] },
  tug: { thumb: [.02, .78, .62, .42], index: [.03, 1.12, 1.30, .72], middle: [0, 1.22, 1.38, .84], ring: [-.02, 1.28, 1.42, .88], pinky: [-.06, 1.32, 1.44, .90] },
};
// Хваты под форму предмета в осях правой кисти: щипок конца стержня, рулон между большим и остальными, край пакета. Считаются один раз
// Кулак: большой палец ложится поверх указательного и среднего, а не торчит
const FIST = {}; export function fist(arms, side, k = 1) {
  const key = side + k; if (FIST[key]) return FIST[key]; const R = rig(arms.gl[side], side), I = new THREE.Matrix4(), p = { index: [.02, 1.22, 1.46, .95], middle: [0, 1.28, 1.50, 1.0], ring: [-.02, 1.34, 1.52, 1.0], pinky: [-.05, 1.38, 1.54, 1.0] }; for (const f in p) p[f] = p[f].map((v, i) => i ? v * k : v); const c = []; for (const f in p) { const q = fk(R, f, p[f], I); for (let i = 1; i < q.length - 1; i++) c.push(capsule(q[i], q[i + 1], .0088)); }
  const a = fk(R, 'index', p.index, I), b = fk(R, 'middle', p.middle, I), t = a[2].clone().lerp(a[3], .5).lerp(b[2].clone().lerp(b[3], .5), .62), out = V(0, 0, 0).sub(V(0, .2, -.25)).normalize(); t.addScaledVector(V(0, -.75, -.66), .0165); return FIST[key] = solve(R, I, union(...c), { thumb: { tip: t, dir: V(R.m * -.86, -.1, .2).normalize(), starts: [[.1, .8, .8, .7], [.3, 1.2, .9, .8], [-.1, .9, 1, 1], [.3, .6, 1.1, 1.1]] }, ...p });
}
let G = null; export const PIN = [-.026, -.056, -.108], ROLL = [-.010, -.058, -.102], PACK = [-.030, -.050, -.102];   // где в правой кисти предмет; у левой x с другим знаком
export const lf = p => [-p[0], p[1], p[2]];
export function holds(arms) {
  if (G) return G; POSE.tug = fist(arms, 'Right', .93); POSE.tugL = fist(arms, 'Left', .93); POSE.fistL = fist(arms, 'Left', 1); POSE.fist = fist(arms, 'Right', 1); G = {};
  for (const side of ['Right', 'Left']) {
    const m = side === 'Left' ? -1 : 1, n = side === 'Left' ? 'L' : '', R = rig(arms.gl[side], side), I = new THREE.Matrix4(), g = G, c = (x0, y0, z0, x1, y1, z1, r) => capsule(V(x0 * m, y0, z0), V(x1 * m, y1, z1), r), T = (x, y, z, dx, dy, dz) => ({ tip: V(x * m, y, z), dir: V(dx * m, dy, dz).normalize() });
    const roll = r => solve(R, I, c(-.030, -.058, -.102, .014, -.058, -.102, r), { thumb: T(-.024, -.060, -.102 + r + .007, .2, -.5, -.8), index: T(-.022, -.066, -.102 - r - .006, .1, -.92, .4), middle: T(-.002, -.066, -.102 - r - .006, .0, -.92, .4), ring: T(.014, -.062, -.102 - r - .004, .0, -.92, .4), pinky: [-.10, .80, 1.0, .6] });
    g['roll' + n] = roll(.020); g['rollS' + n] = roll(.011); const pin = c(-.026, -.056, -.108, -.025, -.056, -.108, .0052); g['pin' + n] = solve(R, I, pin, { thumb: T(-.031, -.061, -.098, .5, -.35, -.8), index: T(-.0245, -.050, -.1185, -.1, -.9, .1), middle: T(-.010, -.057, -.1165, -.5, -.8, .1), ring: [-.02, .92, 1.10, .70], pinky: [-.08, 1.0, 1.15, .75] });
    const pk = union(c(-.055, -.050, -.102, .000, -.050, -.102, .018), box(-.030 * m, -.050, -.102, .044, .008, .034, 0, .006)); g['pack' + n] = solve(R, I, pk, { thumb: T(-.034, -.074, -.098, -.1, -.1, -.95), index: T(-.026, -.036, -.142, -.1, -.6, -.7), middle: T(-.006, -.036, -.146, 0, -.6, -.7), ring: T(.012, -.040, -.138, 0, -.7, -.6), pinky: [-.10, .50, .60, .40] });
  } return G;
}
/* ---------- сечения рукава: дальняя точка ткани в каждом направлении, в осях кости предплечья ---------- */
// Ткань меняет форму по углу локтя и закручивается вслед за кистью (это делает шейдер рукава), поэтому сечения считаются для той позы, в которой рука стоит сейчас
let SEC = null, SECK = '';
export function sleeveR(arms) {
  const U = arms.bendU, w1 = U.elb.x, w2 = U.elb.y, tw = U.tw.x, key = [w1, w2, tw].map(v => v.toFixed(2)).join(); if (SEC && key === SECK) return SEC; SECK = key; const NT = 40, NA = 32, F = arms.bones.LeftForeArm, L = arms.len.Left[1], T = Array.from({ length: NT }, () => new Float32Array(NA)), p = V(), q = V(), rq = Q();
  for (const m of arms.meshes) { const i = m.skeleton.bones.indexOf(F), g = m.geometry.attributes; if (i < 0) continue; const M = new THREE.Matrix4().multiplyMatrices(m.skeleton.boneInverses[i], m.bindMatrix); for (let v = 0; v < g.position.count; v++) { let w = 0; for (let k = 0; k < 4; k++) if (g.skinIndex.getComponent(v, k) === i) w += g.skinWeight.getComponent(v, k); if (w < .4) continue; p.fromBufferAttribute(g.position, v); if (p.x <= 0) continue; if (g.aP1) { p.addScaledVector(q.fromBufferAttribute(g.aP1, v), w1).addScaledVector(q.fromBufferAttribute(g.aP2, v), w2).sub(U.at[0]).applyQuaternion(rq.setFromAxisAngle(U.dir[0], tw * g.aReg.getX(v))).add(U.at[0]); } p.applyMatrix4(M); const t = Math.round(p.y / L * (NT - 1)), a = Math.floor((Math.atan2(p.z, p.x) / 6.2832 + 1) % 1 * NA); if (t >= 0 && t < NT) T[t][a] = Math.max(T[t][a], Math.hypot(p.x, p.z)); } }
  for (let n = 0; n < 8; n++) for (let t = 0; t < NT; t++) for (let a = 0; a < NA; a++) if (!T[t][a]) T[t][a] = Math.max(T[t][(a + 1) % NA], T[t][(a + NA - 1) % NA], n > 2 ? T[Math.max(0, t - 1)][a] : 0, n > 2 ? T[Math.min(NT - 1, t + 1)][a] : 0);
  return SEC = (y, a) => { const t = clamp(y / L * (NT - 1), 0, NT - 1.001), i = Math.floor(t), u = ((a / 6.2832 % 1) + 1) % 1 * NA - .5, j = Math.floor(u), f = u - j, q = k => { const r = T[k]; return r[(j + NA) % NA] * (1 - f) + r[(j + 1) % NA] * f; }; return q(i) * (1 - t + i) + q(i + 1) * (t - i); };
}
export const snd = (t, n, k = 1, o) => [t, 'snd', n, k, o], cam = (t, p, y = 0, r = 0, j = 0) => [t, 'cam', p, y, r, j];
export const TUG = [-.004, -.034, -.074];   // лента в кулаке
export { Fingers, orient, curled, clamp };
