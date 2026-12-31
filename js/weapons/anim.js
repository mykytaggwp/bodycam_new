// АНИМАЦИИ РУК И ОРУЖИЯ. Клип: дорожки ключевых поз во времени (секунды). Ведущий: оружие; магазин живёт в своей дорожке; кисть приклеена к тому, что держит.
// Каждый ключ стоит в своём пространстве (камера, оружие, магазин) и пересчитывается в каждом кадре, поэтому касание не скользит, даже если оружие качнулось.
// Между ключами кривая Эрмита: в касаниях скорость нулевая, проходные ключи не останавливают руку, удар (hit) приходит с набранной скоростью.
import * as THREE from 'three';
import { clamp } from '../util.js';
import { orient, mix, FINGERS, pose as blank } from './hands.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), D = Math.PI / 180, E = new THREE.Euler(0, 0, 0, 'YXZ');
export const rot = (p, y, r) => Q().setFromEuler(E.set(p * D, y * D, r * D, 'YXZ'));   // наклон вверх, поворот влево, крен (+ верхом влево), градусы
// Предмет по двум направлениям: куда смотрит верх (+Y) и перёд (-Z)
export function basis(top, front) { const y = V(...top).normalize(), z = V(...front).normalize().negate(); z.addScaledVector(y, -y.dot(z)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z)); }
const _a = V(), _b = V(), _c = V(), _qa = Q(), _qb = Q(), _qc = Q();
const log = (q, o) => { let w = q.w, s = 1; if (w < 0) { w = -w; s = -1; } const l = Math.hypot(q.x, q.y, q.z), k = l < 1e-6 ? 2 : 2 * Math.atan2(l, w) / l; return o.set(q.x * s * k, q.y * s * k, q.z * s * k); };
const exp = (v, o) => { const a = v.length(), k = a < 1e-6 ? .5 : Math.sin(a / 2) / a; return o.set(v.x * k, v.y * k, v.z * k, Math.cos(a / 2)); };
/* ---------- дорожка ---------- */
// Ключ: { t, at(ctx, p, q), stop, hit, ten }. at пишет положение и поворот в осях камеры. stop: касание или замирание. hit: во сколько раз быстрее средней скорости приходит в точку
export class Track {
  constructor(keys) { this.k = keys; this.n = keys.length; this.P = keys.map(() => V()); this.Q = keys.map(() => Q()); this.i = 0; }
  _key(i, c) { this.k[i].at(c, this.P[i], this.Q[i]); }
  // Скорость в ключе: сторона s = -1 вход, +1 выход
  _tan(i, s, c, vp, vq) {
    const K = this.k, k = K[i]; if (k.hit && s < 0 && i) { const h = K[i].t - K[i - 1].t; vp.copy(this.P[i]).sub(this.P[i - 1]).multiplyScalar(k.hit / h); log(_qc.copy(this.Q[i]).invert().multiply(this.Q[i - 1]).invert(), vq).multiplyScalar(k.hit / h); return; }
    if (k.stop || k.hit || !i || i === this.n - 1) { vp.set(0, 0, 0); vq.set(0, 0, 0); return; }
    const h0 = K[i].t - K[i - 1].t, h1 = K[i + 1].t - K[i].t, w = 1 - (k.ten ?? 0); _b.copy(this.P[i]).sub(this.P[i - 1]).divideScalar(h0); _c.copy(this.P[i + 1]).sub(this.P[i]).divideScalar(h1); vp.copy(_b).multiplyScalar(h1).addScaledVector(_c, h0).multiplyScalar(w / (h0 + h1)); lim(vp, _b, _c);
    log(_qc.copy(this.Q[i]).invert().multiply(this.Q[i - 1]).invert(), _b).divideScalar(h0); log(_qc.copy(this.Q[i]).invert().multiply(this.Q[i + 1]), _c).divideScalar(h1); vq.copy(_b).multiplyScalar(h1).addScaledVector(_c, h0).multiplyScalar(w / (h0 + h1)); lim(vq, _b, _c);
  }
  at(t, c, p, q) {
    const K = this.k, n = this.n; if (n === 1 || t <= K[0].t) { this._key(0, c); p.copy(this.P[0]); q.copy(this.Q[0]); return 0; } if (t >= K[n - 1].t) { this._key(n - 1, c); p.copy(this.P[n - 1]); q.copy(this.Q[n - 1]); return n - 1; }
    let i = this.i; if (!(t >= K[i].t && t < K[i + 1]?.t)) { i = 0; while (t >= K[i + 1].t) i++; this.i = i; } for (let j = Math.max(0, i - 1); j <= Math.min(n - 1, i + 2); j++) this._key(j, c);
    const h = K[i + 1].t - K[i].t, u = (t - K[i].t) / h, u2 = u * u, u3 = u2 * u, m0 = this.m0 ??= V(), m1 = this.m1 ??= V(), w0 = this.w0 ??= V(), w1 = this.w1 ??= V(), A = this.Q[i], B = this.Q[i + 1]; this._tan(i, 1, c, m0, w0); this._tan(i + 1, -1, c, m1, w1);
    const a = 2 * u3 - 3 * u2 + 1, b = (u3 - 2 * u2 + u) * h, d = 3 * u2 - 2 * u3, e = (u3 - u2) * h; p.copy(this.P[i]).multiplyScalar(a).addScaledVector(m0, b).addScaledVector(this.P[i + 1], d).addScaledVector(m1, e);
    log(_qa.copy(A).invert().multiply(B), _a); w1.applyQuaternion(_qa); _a.multiplyScalar(d).addScaledVector(w0, b).addScaledVector(w1, e); q.copy(A).multiply(exp(_a, _qb)); return i;
  }
}
// Без перелёта: по каждой оси наклон не круче утроенного меньшего соседнего, а в крайней точке плавно гаснет
function lim(v, a, b) { for (const k of ['x', 'y', 'z']) { const p = a[k] * b[k], m = 2.4 * Math.min(Math.abs(a[k]), Math.abs(b[k])); if (p <= 0) v[k] *= .25; else if (Math.abs(v[k]) > m) v[k] = Math.sign(v[k]) * m; } }
/* ---------- пространства ---------- */
// ctx: { bp, bq: стойка; gp, gq: оружие; mp, mq: магазин; home: магазин в шахте; G: хваты }. Всё в осях камеры
const inGun = (c, p, q) => { p.applyQuaternion(c.gq).add(c.gp); q.premultiply(c.gq); };
const inMag = (c, p, q) => { p.applyQuaternion(c.mq).add(c.mp); q.premultiply(c.mq); };
const inMag2 = (c, p, q) => { p.applyQuaternion(c.nq).add(c.np); q.premultiply(c.nq); };
const fixed = (P, R) => (c, p, q) => { p.copy(P); q.copy(R); }, R0 = Q();
const flags = (o, x) => Object.assign(o, { stop: x.stop, hit: x.hit, ten: x.ten });
// Оружие: ['B'] живая стойка; [t, x,y,z, наклон,поворот,крен, {флаги}] в осях камеры; {t, d:[...]} добавка к стойке
export function gunTrack(rows) {
  return new Track(rows.map(r => { const [t, x, y, z, a, b, c, f = {}] = r; if (x === 'B') { const f = y ?? {}, o = f.d ? V(...f.d.slice(0, 3)) : null, R = f.d ? rot(...f.d.slice(3)) : null; return flags({ t, at: (s, p, q) => { p.copy(s.bp); q.copy(s.bq); if (o) { p.add(o); q.multiply(R); } } }, f); } { const P0 = V(x, y, z), R1 = rot(a, b, c); return flags({ t, at: (s, p, q) => { p.copy(P0).add(s.sp); q.copy(s.sq).multiply(R1); } }, f); } }));
}
// Магазин: on:'mag2' в одной руке со вторым магазином (o, r в его осях); 'well' в шахте (o: сдвиг вдоль осей оружия, r: поворот); {cam:[x,y,z], top, front} в осях камеры; {gun:[x,y,z], r}
export function magTrack(rows) {
  return new Track(rows.map(k => { if (k.cam) return flags({ t: k.t, at: fixed(V(...k.cam), basis(k.top, k.front)) }, k); const o = V(...(k.o ?? [0, 0, 0])), R = k.r ? rot(...k.r) : R0; if (k.on === 'mag2') return flags({ t: k.t, at: (s, p, q) => { p.copy(o); q.copy(R); inMag2(s, p, q); } }, { stop: true, ...k }); return flags({ t: k.t, at: (s, p, q) => { p.copy(s.home).add(o); q.copy(R); inGun(s, p, q); } }, { stop: true, ...k }); }));
}
// Кисть. on: 'guard' | 'grip' | 'mag' | имя хвата из grips.js (slap, rack); {cam:[x,y,z] точка между пальцами, dir, palm}; {gun:[...], dir, palm} всё в осях оружия; {at:[...]} точка на оружии, а dir и palm в осях камеры. o: сдвиг, r: доворот в осях кисти
const MID = .083;
export function handTrack(rows, side, G) {
  return new Track(rows.map(k => {
    const o = k.o ? V(...k.o) : null, R = k.r ? rot(...k.r) : null, fin = (p, q) => { if (o) p.add(o); if (R) q.multiply(R); };
    if (k.cam || k.gun) { const q0 = orient(V(...k.dir), V(...k.palm)), p0 = V(...(k.cam ?? k.gun)).addScaledVector(V(0, 0, -1).applyQuaternion(q0), -MID).addScaledVector(V(0, -1, 0).applyQuaternion(q0), -.022), g = !!k.gun; return flags({ t: k.t, at: (s, p, q) => { p.copy(p0); q.copy(q0); fin(p, q); if (g) inGun(s, p, q); } }, k); }
    if (k.at) { const q0 = orient(V(...k.dir), V(...k.palm)), a = V(...k.at), h = V(0, 0, -1).applyQuaternion(q0).multiplyScalar(-MID).addScaledVector(V(0, -1, 0).applyQuaternion(q0), -.022); return flags({ t: k.t, at: (s, p, q) => { p.copy(a).applyQuaternion(s.gq).add(s.gp).add(h); q.copy(q0); fin(p, q); } }, k); }
    const sp = k.on === 'mag' ? inMag : k.on === 'mag2' ? inMag2 : inGun, g = sp !== inGun ? G[k.as ?? 'mag'] : k.on === 'guard' ? G.Left : k.on === 'grip' ? G.Right : G[k.on]; if (!g) throw new Error('нет хвата ' + k.on);
    return flags({ t: k.t, at: (s, p, q) => { p.copy(g.p); q.copy(g.q); if (k.pull) p.z += s.pull ?? 0; fin(p, q); sp(s, p, q); } }, { stop: true, ...k });
  }));
}
/* ---------- пальцы ---------- */
// [t, поза, d]: к моменту t поза принята полностью, на переход ушло d секунд. Пальцы идут веером: от указательного к мизинцу
const LAG = [0, .0, .10, .18, .26];
export class Fingers {
  constructor(rows, get) { this.k = rows.map(([t, n, d = .14]) => ({ t, p: typeof n === 'string' ? get(n) : n, d })); this.o = blank(); }
  at(t) {
    const K = this.k; let i = 0; while (i < K.length - 1 && t >= K[i + 1].t - K[i + 1].d) i++; const a = K[Math.max(0, i - 1)], b = K[i]; if (!i) return b.p; const u = (t - b.t + b.d) / b.d; if (u >= 1.3) return b.p;
    FINGERS.forEach((f, n) => { const v = clamp((u - LAG[n] * .8) / (1 - LAG[n] * .25), 0, 1), s = v * v * (3 - 2 * v), A = a.p[f], B = b.p[f], O = this.o[f]; for (let j = 0; j < 4; j++) O[j] = A[j] + (B[j] - A[j]) * clamp(s * (1.16 - .08 * j) - (j === 0 ? 0 : 0), 0, 1); }); return this.o;
  }
}
/* ---------- удар по оружию: пружина с заметным, но быстрым откликом ---------- */
export class Bump {
  constructor() { this.x = new Float64Array(6); this.v = new Float64Array(6); this.K = [900, 900, 900, 620, 620, 520]; this.C = [27, 27, 27, 19, 19, 17]; }
  // p: м/с вдоль осей камеры, r: град/с наклон, поворот, крен
  hit(p = [0, 0, 0], r = [0, 0, 0]) { for (let i = 0; i < 3; i++) { this.v[i] += p[i]; this.v[i + 3] += r[i] * D; } }
  update(dt) { const n = Math.max(1, Math.ceil(dt / .004)), h = dt / n; for (let s = 0; s < n; s++) for (let i = 0; i < 6; i++) { this.v[i] += (-this.x[i] * this.K[i] - this.v[i] * this.C[i]) * h; this.x[i] += this.v[i] * h; } }
  apply(p, q) { const x = this.x; p.x += x[0]; p.y += x[1]; p.z += x[2]; q.multiply(_qa.setFromEuler(E.set(x[3], x[4], x[5], 'YXZ'))); }
}
/* ---------- клип ---------- */
// def: { T, gun, mag, L, R, fl, fr, cam:[[t, наклон, поворот, крен]], elL, elR:[[t, x,y,z]], ev:[[t, имя, ...]] }. get(имя, сторона) отдаёт позу пальцев
export class Clip {
  constructor(def, G, get) {
    this.def = def; this.T = def.T; this.t = 0; this.e = 0; this.rate = 1; this.w = 1; this.gun = gunTrack(def.gun); this.mag = def.mag ? magTrack(def.mag) : null; this.L = def.L ? handTrack(def.L, 'Left', G) : null; this.R = def.R ? handTrack(def.R, 'Right', G) : null;
    this.fl = def.fl ? new Fingers(def.fl, n => get(n, 'Left')) : null; this.fr = def.fr ? new Fingers(def.fr, n => get(n, 'Right')) : null; this.ev = [...(def.ev ?? [])].sort((a, b) => a[0] - b[0]); this.out = 0;
  }
  // Шаг времени: события вызываются по порядку
  step(dt, fire) { this.t += dt * this.rate; while (this.e < this.ev.length && this.t >= this.ev[this.e][0]) { const e = this.ev[this.e++]; fire(e[1], ...e.slice(2)); } return this.t >= this.T; }
  row(name, o) { const K = this.def[name]; if (!K) return null; return curve(K, this.t, o); }
}
// Простая плавная кривая по строкам [t, a, b, c]
export function curve(K, t, o = [0, 0, 0]) { const n = K.length; let i = 0; if (t <= K[0][0]) { for (let j = 0; j < o.length; j++) o[j] = K[0][j + 1]; return o; } if (t >= K[n - 1][0]) { for (let j = 0; j < o.length; j++) o[j] = K[n - 1][j + 1]; return o; } while (t >= K[i + 1][0]) i++; const A = K[i], B = K[i + 1], u = (t - A[0]) / (B[0] - A[0]), s = u * u * u * (u * (6 * u - 15) + 10); for (let j = 0; j < o.length; j++) o[j] = A[j + 1] + (B[j + 1] - A[j + 1]) * s; return o; }
export { mix };
