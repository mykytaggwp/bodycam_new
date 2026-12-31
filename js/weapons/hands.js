// КИСТИ: анатомическая модель руки (WebXR generic-hand, MIT) в тактической перчатке (glove.js). 25 суставов, позы считаются сами:
// пальцы сгибаются, пока не лягут на поверхность рукояти, цевья, ножа или перекладины.
// Система кисти: начало в запястье, пальцы вперёд (-Z), тыльная сторона вверх (+Y), ладонь вниз. У левой большой палец справа (+X), у правой слева.
import * as THREE from 'three';
import { patch, TEX } from '../materials.js';
import { clamp } from '../util.js';
import { gloveGeo } from './glove.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4();
export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
const JOINTS = { thumb: ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'] }; for (const f of FINGERS.slice(1)) JOINTS[f] = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map(n => `${f}-finger-${n}`);
const RAD = { thumb: [.0135, .0115, .0100, .0085], index: [.012, .0100, .0088, .0080, .0068], middle: [.012, .0102, .0090, .0081, .0069], ring: [.012, .0098, .0086, .0078, .0066], pinky: [.011, .0088, .0076, .0069, .0060] };   // толщина пальца вместе с перчаткой
const LIM = { thumb: [[-.6, .9], [-.35, .95], [-.25, 1.25]], finger: [[-.35, 1.58], [0, 1.85], [0, 1.25]] };
/* ---------- скелет и геометрия: один раз на загрузку ---------- */
const RIG = {};
function rig(gltf, side) {
  if (RIG[side]) return RIG[side]; let mesh; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(o => { if (o.isSkinnedMesh) mesh = o; }); const sk = mesh.skeleton, idx = {}, rest = {}, m = side === 'Left' ? 1 : -1; sk.bones.forEach((b, i) => { idx[b.name] = i; const p = V(), q = Q(), s = V(); M4().copy(sk.boneInverses[i]).invert().decompose(p, q, s); rest[b.name] = M4().compose(p, q, V(1, 1, 1)); });
  const W = rest.wrist, Wi = W.clone().invert(), R = { idx, names: sk.bones.map(b => b.name), W, chain: {}, m }; for (const f of FINGERS) { let par = W; R.chain[f] = JOINTS[f].map(n => { const L = par.clone().invert().multiply(rest[n]); par = rest[n]; return { n, i: idx[n], L }; }); }
  R.inv = sk.bones.map(b => rest[b.name].clone().invert()); R.pos = {}; for (const n in rest) R.pos[n] = V().setFromMatrixPosition(Wi.clone().multiply(rest[n]));
  // к суставам добавлены половинные кости: сустав гнётся дугой в два приёма и не сплющивается. Кость предплечья ведёт манжету
  const add = (n, src) => { if (!(n in idx)) { idx[n] = R.names.length; R.names.push(n); R.inv.push(R.inv[idx[src]].clone()); } }; for (const f of FINGERS) R.chain[f].forEach((c, k) => { if (jointRot(f, k, [0, 0, 0, 0], m)) { add(c.n + '~', c.n); c.h = idx[c.n + '~']; } }); add('forearm', 'wrist'); add('wrist~', 'wrist'); R.fore = idx.forearm; R.half = idx['wrist~'];
  R.g = gloveGeo(side, n => idx[n]); R.inv = R.inv.map(q => q.clone().multiply(W)); return RIG[side] = R;   // сетка уже в системе запястья
}
/* ---------- кисть ---------- */
export class Hand {
  constructor(gltf, side, amb, blood) {
    const R = this.R = rig(gltf, side); this.side = side; this.m = R.m; this.obj = new THREE.Group(); this.obj.matrixAutoUpdate = false; this.bones = R.names.map(n => { const b = new THREE.Bone(); b.name = n; b.matrixAutoUpdate = false; this.obj.add(b); return b; }); this.flex = new Float32Array(16); this.bend = new THREE.Vector2(); const mat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.glove.c, normalMap: TEX.glove.n, roughness: 1, metalness: 0 }), 'amb', { arm: 'glove', hand: { flex: this.flex, bend: this.bend }, blood }); for (let i = 0; i < 6; i++) mat.userData.amb[i] = amb[i]; if (amb.sun) mat.userData.u.uSunK = amb.sun;
    this.mesh = new THREE.SkinnedMesh(R.g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.bind(new THREE.Skeleton(this.bones, R.inv.map(m => m.clone())), M4()); this.obj.add(this.mesh); this.cur = pose(); this.vel = {}; this.apply(this.cur);
  }
  // Прямая кинематика: углы -> матрицы костей в системе запястья
  apply(p) {
    this.bones[this.R.idx.wrist].matrix.identity(); FINGERS.forEach((f, i) => { const c = this.R.chain[f], a = p[f], h = _h; for (let k = 0; k < 4; k++) h[k] = a[k] * .5; let par = _I; for (let k = 0; k < c.length; k++) { const b = this.bones[c[k].i].matrix; b.multiplyMatrices(par, c[k].L); if (c[k].h) this.bones[c[k].h].matrix.multiplyMatrices(b, _R.makeRotationFromQuaternion(jointRot(f, k, h, this.m))); const r = jointRot(f, k, a, this.m); if (r) b.multiply(_R.makeRotationFromQuaternion(r)); par = b; }
      const F = this.flex, o = i * 3; F[o] = i ? clamp(a[1] / 1.35, 0, 1) : clamp((.12 - a[0]) * 1.6 + a[1] * .55, 0, 1); F[o + 1] = clamp(a[2] / 1.35, 0, 1); F[o + 2] = clamp(a[3] / 1.05, 0, 1); });   // насколько собрана ткань на каждом сгибе
  }
  // Куда уходит предплечье: d направление от запястья к локтю в системе кисти
  fore(d) { this.bend.set(d.x, d.y).multiplyScalar(1.5); _q.setFromUnitVectors(Z, d); this.bones[this.R.fore].matrix.makeRotationFromQuaternion(_q); this.bones[this.R.half].matrix.makeRotationFromQuaternion(_q2.identity().slerp(_q, .5)); }
  // Плавно к позе: пальцы идут чуть вразнобой, как у живой руки
  to(p, dt, rate = 16) { const c = this.cur; FINGERS.forEach((f, i) => { const k = 1 - Math.exp(-rate * [1, 1.15, 1, .9, .82][i] * dt); for (let j = 0; j < 4; j++) c[f][j] += (p[f][j] - c[f][j]) * k; }); this.apply(c); }
}
const _h = [0, 0, 0, 0], _I = M4(), _R = M4(), _q = Q(), _q2 = Q(), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
// a: [отведение, сгиб1, сгиб2, сгиб3]; у большого пальца: [отведение, противопоставление, сгиб2, сгиб3]
function jointRot(f, k, a, m) {
  if (f === 'thumb') { if (k === 0) return _q.setFromAxisAngle(Y, m * -a[0]).multiply(_q2.setFromAxisAngle(Z, m * a[1] * .9)).multiply(_q2.setFromAxisAngle(X, -a[1] * .25)); if (k === 1) return _q.setFromAxisAngle(X, -a[2]); if (k === 2) return _q.setFromAxisAngle(X, -a[3]); return null; }
  if (k === 1) return _q.setFromAxisAngle(Y, m * -a[0]).multiply(_q2.setFromAxisAngle(X, -a[1])); if (k === 2) return _q.setFromAxisAngle(X, -a[2]); if (k === 3) return _q.setFromAxisAngle(X, -a[3]); return null;
}
export const pose = (o = {}) => { const r = {}; for (const f of FINGERS) r[f] = [...(o[f] ?? (f === 'thumb' ? [0, .1, .1, .1] : [0, .15, .2, .15]))]; return r; };
export const curled = (c, fan = .05, th = [.1, .3, .25, .3]) => pose({ thumb: th, index: [fan, c[0] * .92, c[1] * .92, c[2] * .9], middle: [0, ...c], ring: [-fan * .7, c[0] * 1.05, c[1] * 1.05, c[2] * 1.05], pinky: [-fan * 1.9, c[0] * 1.1, c[1] * 1.1, c[2] * 1.1] });
export const mix = (a, b, k) => { const r = {}; for (const f of FINGERS) r[f] = a[f].map((v, i) => v + (b[f][i] - v) * k); return r; };
/* ---------- форма предметов ---------- */
export const box = (cx, cy, cz, hx, hy, hz, rx = 0, r = .004) => { const c = Math.cos(rx), s = Math.sin(rx); return p => { const x = Math.abs(p.x - cx) - hx + r, y0 = p.y - cy, z0 = p.z - cz, y = Math.abs(y0 * c + z0 * s) - hy + r, z = Math.abs(-y0 * s + z0 * c) - hz + r; return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r; }; };
export const capsule = (a, b, r) => { const d = V().copy(b).sub(a), l = d.lengthSq(); return p => { const t = clamp(((p.x - a.x) * d.x + (p.y - a.y) * d.y + (p.z - a.z) * d.z) / l, 0, 1); return Math.hypot(p.x - a.x - d.x * t, p.y - a.y - d.y * t, p.z - a.z - d.z * t) - r; }; };
export const union = (...f) => p => { let d = 1e9; for (const q of f) d = Math.min(d, q(p)); return d; };
// Ориентация кисти по направлению пальцев и ладони
export function orient(dir, palm) { const z = V().copy(dir).normalize().negate(), y = V().copy(palm).normalize().negate(); y.addScaledVector(z, -y.dot(z)).normalize(); return Q().setFromRotationMatrix(M4().makeBasis(V().crossVectors(y, z), y, z)); }
/* ---------- подбор позы ---------- */
const _w = V(), _a = V(), _b = V();
function chainPts(R, f, a, M, out) { let par = _I; const c = R.chain[f]; for (let k = 0; k < c.length; k++) { const m = out.m[k] ??= M4(); m.multiplyMatrices(par, c[k].L); const r = jointRot(f, k, a, R.m); if (r) m.multiply(_R.makeRotationFromQuaternion(r)); par = m; (out.p[k] ??= V()).setFromMatrixPosition(m).applyMatrix4(M); } { const e = out.p[c.length] ??= V(); e.copy(out.p[c.length - 1]).addScaledVector(_a.copy(out.p[c.length - 1]).sub(out.p[c.length - 2]).normalize(), .006); } return out; }
function clear(out, f, sdf, from = 1) { // наименьший зазор между пальцем и предметом
  const r = RAD[f], n = out.p.length; let d = 1e9; for (let k = Math.max(from, 0); k < n - 1; k++) for (const t of [0, .33, .66, 1]) { _w.copy(out.p[k]).lerp(out.p[k + 1], t); const rr = (r[k] ?? r[r.length - 1]) + ((r[k + 1] ?? r[r.length - 1]) - (r[k] ?? r[r.length - 1])) * t; d = Math.min(d, sdf(_w) - rr); } return d;
}
// wrap: сгибать до касания; tip: кончик пальца в заданную точку. M: матрица кисти в системе предмета
export function solve(R, M, sdf, spec) {
  const res = pose(), out = { m: [], p: [] }; for (const f of FINGERS) {
    const s = spec[f] ?? { wrap: 1 }; if (Array.isArray(s)) { res[f] = [...s]; continue; } const a = res[f], T = f === 'thumb', L = T ? LIM.thumb : LIM.finger; a[0] = s.fan ?? 0;
    if (s.tip) { // покоординатный спуск: достать точку, не пройдя сквозь предмет
      const cost = q => { chainPts(R, f, q, M, out); const e = out.p[R.chain[f].length - 1].distanceTo(s.tip), g = clear(out, f, sdf, T ? 1 : 1); let c = e * e * 1e4 + Math.max(0, -g - .0012) ** 2 * 4e4 + (q[0] ** 2) * .05 + (q[3] - q[2] * .6) ** 2 * .02; if (s.dir) { _b.copy(out.p[R.chain[f].length - 1]).sub(out.p[R.chain[f].length - 2]).normalize(); c += (1 - _b.dot(s.dir)) * .35; } return c; }, lim = T ? [[-.75, .75], ...L] : [[-.35, .35], ...L]; let best = null, bc = 1e9; for (const st of s.starts ?? (T ? [[0, .3, .2, .2], [.3, .7, .4, .4], [-.4, 0, .1, .2]] : [[0, .3, .4, .3], [0, 1, .8, .4], [.1, .05, .1, .1]])) { const q = [...st]; let c = cost(q), h = .3; while (h > .004) { let imp = false; for (let i = 0; i < 4; i++) for (const d of [h, -h]) { const o = q[i]; q[i] = clamp(o + d, lim[i][0], lim[i][1]); const n = cost(q); if (n < c - 1e-7) { c = n; imp = true; } else q[i] = o; } if (!imp) h *= .5; } if (c < bc) { bc = c; best = [...q]; } } res[f] = best; continue; }
    // обхват: все суставы сгибаются вместе, коснувшийся сегмент останавливается, дальние продолжают
    const w = s.ratio ?? [1, 1.12, .72], lim = L, e = s.eps ?? .0006, st = .02; let lock = 0; a[1] = s.from ?? 0; a[2] = a[3] = .05; for (let i = 0; i < 160 && lock < 3; i++) { const o = [...a]; for (let k = lock; k < 3; k++) a[k + 1] = Math.min(lim[k][1], a[k + 1] + st * w[k]); chainPts(R, f, a, M, out); let hit = -1; const r = RAD[f]; for (let k = lock; k < 3 && hit < 0; k++) for (const t of [.25, .5, .75, 1]) { const i0 = k + 1; _w.copy(out.p[i0]).lerp(out.p[i0 + 1], t); if (sdf(_w) - (r[i0] ?? .007) < -e) { hit = k; break; } } if (hit >= 0) { for (let k = lock; k <= hit; k++) a[k + 1] = o[k + 1]; for (let k = hit + 1; k < 3; k++) a[k + 1] = o[k + 1]; lock = hit + 1; } else if (a.slice(1).every((v, k) => k < lock || v >= lim[k][1] - 1e-6)) break; }
  } return res;
}
export { rig };
export const fk = (R, f, a, M) => { const o = chainPts(R, f, a, M, { m: [], p: [] }); return o.p.map(p => p.clone()); };
