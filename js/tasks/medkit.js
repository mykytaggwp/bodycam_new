// МЕДИЦИНА: турникет, перевязочный пакет, рулон, подушка, витки бинта, кровь на ткани, сумка, шприц. Всё собрано из своей геометрии и своих текстур.
// Система конечности: ось Y вдоль неё, угол θ: x = cos θ (к глазам бойца), z = sin θ. R(y, θ) даёт радиус поверхности.
import * as THREE from 'three';
import { Builder } from '../level/builder.js';
import { material } from '../materials.js';
import { toGroup } from '../weapons/models.js';
import { clamp, lerp, smooth, mulberry } from '../util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, TAU = PI * 2;
const lit = (m, amb) => { if (amb) { for (let i = 0; i < 6; i++) m.userData.amb[i] = amb[i]; if (amb.sun) m.userData.u.uSunK = amb.sun; } return m; };
export const mat = (n, amb, c, o) => { const m = lit(material(n, 'amb'), amb); if (c !== undefined) m.color.set(c); m.userData.u.uGrime.value *= .35; return Object.assign(m, o); };
/* ---------- текстуры, нарисованные в коде: один раз на загрузку ---------- */
const TX = {};
function tex(key, n, f, o = {}) {
  if (TX[key]) return TX[key]; const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n), a = d.data; for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) { const q = f(i / n, j / n); a[k] = q[0]; a[k + 1] = q[1]; a[k + 2] = q[2]; a[k + 3] = (q[3] ?? 1) * 255; } x.putImageData(d, 0, 0);
  const t = TX[key] = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (!o.clamp) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// Плавный шум с периодом p
const noise = seed => { const R = mulberry(seed), G = Float32Array.from({ length: 4096 }, () => R()); return (x, y, p) => { x *= p; y *= p; const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), g = (a, b) => G[((a % p + p) % p + ((b % p + p) % p) * 61) & 4095]; return lerp(lerp(g(i, j), g(i + 1, j), s), lerp(g(i, j + 1), g(i + 1, j + 1), s), t); }; };
const gauzeTex = () => { const N = noise(3); return tex('gauze', 256, (u, v) => { const a = Math.sin(u * TAU * 44), b = Math.sin(v * TAU * 44), w = a * b > 0 ? Math.abs(a) : Math.abs(b), k = .80 + .20 * w - .09 * N(u, v, 9) - .07 * Math.pow(Math.abs(Math.sin(v * TAU * 6)), 14) - (Math.abs(a) < .22 && Math.abs(b) < .22 ? .22 : 0); return [236 * k, 229 * k, 212 * k]; }); };
const spiralTex = () => { const N = noise(5); return tex('spiral', 256, (u, v) => { const x = u - .5, y = v - .5, r = Math.hypot(x, y) * 2, a = Math.atan2(y, x) / TAU, f = r * 13 + a, s = f - Math.floor(f), g = smooth(0, .20, s) * smooth(1, .72, s), k = (r < .10 ? .20 : .46 + .54 * g) * (.94 + .12 * N(u, v, 24)); return [234 * k, 227 * k, 210 * k]; }, { clamp: true }); };
const bloodTex = () => { const N = noise(11), M = noise(17); return tex('blood', 256, (u, v) => { const x = (u - .5) * 2, y = (v - .5) * 2, r = Math.hypot(x * .92, y * 1.05), n = N(u, v, 6) * .55 + M(u, v, 13) * .30 + N(u, v, 29) * .15, d = r + (n - .5) * .95, a = smooth(.80, .52, d), wet = smooth(.50, .16, d), sl = Math.abs(y - x * .25 + (M(u, v, 21) - .5) * .09), tear = smooth(.060, .030, sl + Math.max(0, Math.abs(x) - .17) * .55); const k = .72 + .5 * N(u, v, 23); let c = [lerp(58, 66, wet) * k, lerp(9, 4, wet) * k, lerp(7, 4, wet) * k]; if (tear > 0) c = c.map((q, i) => lerp(q, [26, 3, 3][i], tear)); const fr = smooth(.10, .055, sl + Math.max(0, Math.abs(x) - .20) * .5) * (1 - tear) * smooth(.45, .8, M(u, v, 60)); c = c.map((q, i) => lerp(q, [96, 60, 48][i], fr * .7)); return [...c, Math.max(a * (.80 + .20 * wet), tear)]; }, { clamp: true }); };
const labelTex = () => tex('label', 128, (u, v) => { const row = Math.floor(v * 9), f = v * 9 - row, h = [.72, .5, .86, .62, .8, .4, .75, .66, .3][row] ?? .5, on = f > .34 && f < .62 && u > .10 && u < .10 + h * .8 && Math.sin(u * 190 + row * 9) > -.72; return on ? [70, 72, 66] : [196, 194, 178]; }, { clamp: true });
/* ---------- пятно крови на бинте: растёт от раны, верхние витки остаются чистыми ---------- */
function stained(m, u) {
  const f = m.onBeforeCompile, k = m.customProgramCacheKey; m.onBeforeCompile = s => { f(s); s.uniforms.uSt = u; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSt; varying vec3 vSt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSt = aSt;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSt; uniform float uSt;').replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 q = vSt.xy; float n = texture2D(uDetail, q * 7. + .3).b * .55 + texture2D(uDetail, q * 23.).g * .45, g = max(0., uSt - vSt.z * .34), d = length(q * vec2(1.15, .9)) + (n - .5) * .017, r = .046 * sqrt(g), a = smoothstep(r, r * .45 - .002, d) * step(.001, g), c = smoothstep(r * .75, 0., d);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(.62, .13, .09), vec3(.30, .018, .014), c), a * .96); }`); }; m.customProgramCacheKey = () => k.call(m) + '|st'; return m;
}
/* ---------- ленты вокруг конечности ---------- */
const mesh = (p, uv, I, m, x) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); if (x) for (const [n, a, s] of x) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)); g.setIndex(I); g.computeVertexNormals(); const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.receiveShadow = true; return q; };
export const bridge = (R, y, a) => Math.max(R(y, a), (R(y, a - .2) + R(y, a + .2)) / 2, (R(y - .009, a) + R(y + .009, a)) / 2) + .0004;   // лента не проваливается в складки
// E: сечение [[поперёк -.5...5, высота], ...]
export function band(R, y, h, E, a0, a1, m, T = .05) {
  const S = Math.ceil(Math.abs(a1 - a0) / .11), n = E.length, p = [], uv = [], I = []; for (let i = 0; i <= S; i++) { const a = a0 + (a1 - a0) * i / S, c = Math.cos(a), s = Math.sin(a); for (const [u, t] of E) { const Y = y + u * h, r = bridge(R, Y, a) + t; p.push(c * r, Y, s * r); uv.push(a * .05 / T, u * h / T); } }
  for (let i = 0; i < S; i++) for (let k = 0; k < n - 1; k++) { const q = i * n + k, w = q + n; I.push(q, q + 1, w, q + 1, w + 1, w); } return mesh(p, uv, I, m);
}
const NYLON = [[-.5, 0], [-.5, .0014], [-.45, .0021], [0, .0024], [.45, .0021], [.5, .0014], [.5, 0]];
// Живая лента по точкам: хвост турникета, натянутый бинт. side: направление поперёк
export class Ribbon {
  constructor(n, w, m, T = .05) { this.n = n; this.w = w; this.T = T; const p = new Float32Array((n + 1) * 9), uv = new Float32Array((n + 1) * 6), I = []; for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const q = i * 3 + k; I.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); } const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aSt', new THREE.BufferAttribute(new Float32Array((n + 1) * 9).fill(9), 3)); g.setIndex(I); m.side = THREE.DoubleSide; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; }
  // pts[i]: точка, side: общий или свой у каждой точки
  set(pts, side, crown = .0008) { const P = this.g.attributes.position, U = this.g.attributes.uv, S = V(), t = V(), nrm = V(), n = this.n; let l = 0; for (let i = 0; i <= n; i++) { const p = pts[i]; if (i) l += p.distanceTo(pts[i - 1]); S.copy(Array.isArray(side) ? side[i] : side); t.copy(pts[Math.min(n, i + 1)]).sub(pts[Math.max(0, i - 1)]); nrm.crossVectors(S, t).normalize(); for (let k = 0; k < 3; k++) { const u = (k - 1) * .5 * this.w, c = k === 1 ? crown : 0; P.setXYZ(i * 3 + k, p.x + S.x * u + nrm.x * c, p.y + S.y * u + nrm.y * c, p.z + S.z * u + nrm.z * c); U.setXY(i * 3 + k, l / this.T, u / this.T); } } P.needsUpdate = U.needsUpdate = true; this.g.computeVertexNormals(); }
}
// Деталь на поверхности: X наружу, Y вдоль конечности, Z по окружности в сторону роста угла
export const seat = (o, y, a, r) => { o.position.set(r * Math.cos(a), y, r * Math.sin(a)); o.rotation.set(0, -a, 0); return o; };
/* ---------- турникет ---------- */
export class Tourniquet {
  // aw: угол основания с воротком, ab: угол пряжки, dir: в какую сторону от пряжки уходит хвост
  constructor(R, ys, amb, aw = .55, ab = 1.55, dir = 1) {
    this.R = R; this.ys = ys; this.aw = aw; this.ab = ab; this.dir = dir; this.g = new THREE.Group(); this.w = .036; const web = this.web = mat('strap', amb, 0x33352f); web.normalScale.set(1.3, 1.3); web.side = THREE.DoubleSide;
    this.r0 = bridge(R, ys, aw); this.rb = bridge(R, ys, ab); this.belt = band(R, ys, this.w, NYLON, ab, ab + TAU, web, .024); this.g.add(this.belt);
    const gb = s => { const b = new Builder(s); b.edges = true; return b; }, P = this.plate = new THREE.Group(), r = this.r0, b = gb(3); this.g.add(P); const base = band(() => r, 0, .041, [[-.5, .0008], [-.5, .0040], [-.42, .0056], [.42, .0056], [.5, .0040], [.5, .0008]], -.0363 / r, .0363 / r, mat('g_poly', amb, 0x4c4e4c), .06); base.position.x = -r; P.add(base);
    // стойка с прорезью, крюк-фиксатор и петля для бирки времени
    b.box('plasticgrey', .0085, 0, 0, .0090, .0200, .0150, { c: .0022 }); b.box('plasticgrey', .0110, .0105, .0275, .0180, .0032, .0120, { c: .0012 }); b.box('plasticgrey', .0072, -.0105, .0275, .0100, .0032, .0120, { c: .0012 }); b.box('plasticgrey', .0206, .0060, .0275, .0032, .0110, .0120, { c: .0012 }); b.box('plasticgrey', .0040, 0, .0275, .0050, .0240, .0140, { c: .0012 }); P.add(toGroup(b, amb, false, { plasticgrey: 0x4d504c }));
    const tag = new THREE.Mesh(new THREE.BoxGeometry(.0016, .034, .0125), mat('strap', amb, 0xb9b6a6)); { const f = .0275 / r; tag.position.set((r + .0052) * Math.cos(f) - r, 0, -(r + .0052) * Math.sin(f)); tag.rotation.y = f; } P.add(tag);
    // вороток: гранёный стержень с насечкой и утолщениями на концах
    const q = gb(4), L = .0430, pr = []; for (let i = 0; i <= 24; i++) { const u = i / 24 * 2 - 1, e = Math.abs(u), rr = .0043 + .0010 * smooth(.62, .90, e) - .0053 * smooth(.955, 1, e) ** 2 + (e > .30 && e < .9 ? .0003 * Math.cos(u * 74) : 0); pr.push([Math.max(.0004, rr), u * L]); } q.lathe('plasticgrey', 0, 0, 0, pr, { seg: 14, rx: PI / 2 }); q.box('plasticgrey', 0, 0, 0, .0088, .0088, .0170, { c: .0018 }); this.rod = new THREE.Group(); this.rod.add(toGroup(q, amb, false, { plasticgrey: 0x8f8a78 })); const lace = new THREE.Mesh(new THREE.BoxGeometry(.0110, .0128, .0064), web); lace.position.x = -.002; this.rod.add(lace); this.rod.position.x = .0165; P.add(this.rod); this.L = L * .86;
    // пряжка: рамка и две перекладины
    const B = this.buckle = new THREE.Group(), k = gb(6); for (const s of [-1, 1]) k.box('plasticgrey', .0036, s * .0215, 0, .0052, .0044, .0300, { c: .0014 }); for (const z of [-.0130, .0010, .0130]) k.box('plasticgrey', .0044, 0, z, .0044, .0430, .0042, { c: .0014 }); B.add(toGroup(k, amb, false, { plasticgrey: 0x5b5e59 })); this.g.add(B);
    // свободный конец ленты: язычок яркий, чтобы его было видно в темноте
    const tm = mat('strap', amb, 0xffffff); tm.vertexColors = true; tm.normalScale.set(1.3, 1.3); this.N = 26; this.tail = new Ribbon(this.N, .0335, tm, .024); const c = new Float32Array((this.N + 1) * 9), dk = new THREE.Color(0x3a3c35), or = new THREE.Color(0xc2541c); for (let i = 0; i <= this.N; i++) for (let j = 0; j < 3; j++) (i > this.N - 4 ? or : dk).toArray(c, (i * 3 + j) * 3); this.tail.g.setAttribute('color', new THREE.BufferAttribute(c, 3)); this.g.add(this.tail.mesh); this.T0 = .085; this.pts = Array.from({ length: this.N + 1 }, () => V()); this.end = V(); this.set(0, 1, 0, null, 0);
  }
  // y: сдвиг вдоль руки, s: насколько петля свободна, turn: угол воротка, to: куда тянут хвост (направление, to.k вес), laid: какая доля хвоста прижата к ленте
  set(y, s, turn, to, laid, lift = 0) {
    const R0 = this.rb * s, len = this.T0 + TAU * this.r0 * Math.max(0, 1.34 - s) * .8; this.g.position.y = y; this.belt.scale.set(s, 1, s); seat(this.plate, this.ys, this.aw, this.r0 * s + .0012); seat(this.buckle, this.ys, this.ab, R0 + .0016); this.rod.rotation.x = turn; this.rod.position.x = .0165 + lift;
    // хвост: прижатая часть идёт по окружности поверх ленты, остаток прямой к точке to
    const N = this.N, E = this.dir, a0 = this.ab + E * .10, rr = R0 + .0062, out = this._o ??= V(), tan = this._t ??= V(), dir = this._d ??= V(), pl = len * laid, a1 = a0 + E * pl / rr; out.set(Math.cos(a1), 0, Math.sin(a1)); tan.set(-Math.sin(a1) * E, 0, Math.cos(a1) * E); const b = this._b ??= V(); b.copy(out).multiplyScalar(rr).setY(this.ys); dir.copy(tan).multiplyScalar(.75).addScaledVector(out, .35).normalize(); if (to) dir.lerp(to, to.k ?? 1).normalize(); const sag = 1 - (to?.k ?? 0);
    for (let i = 0; i <= N; i++) { const l = i / N * len, p = this.pts[i]; if (l <= pl) { const a = a0 + E * l / rr; p.set(Math.cos(a) * rr, this.ys, Math.sin(a) * rr); } else { const q = l - pl; p.copy(b).addScaledVector(dir, q); p.addScaledVector(out, -q * q * 2.2 * sag); } } this.tail.set(this.pts, SIDE); this.end.copy(this.pts[N - 3]).setY(this.ys + y); this.len = len;
  }
  // Конец воротка в системе конечности. e: +1 или -1
  tip(o, e = 1) { const t = this.rod.rotation.x, x = this.rod.position.x, a = this.aw, r = this.plate.position; const ly = -Math.sin(t) * this.L * e, lz = Math.cos(t) * this.L * e; return o.set(r.x + Math.cos(a) * x - Math.sin(a) * lz, this.g.position.y + r.y + ly, r.z + Math.sin(a) * x + Math.cos(a) * lz); }
}
const SIDE = V(0, 1, 0);
/* ---------- бинт: рулон, подушка, витки, натянутая полоса ---------- */
export class Dressing {
  // yw, aw: рана (вдоль и угол); y0: где начинается первый виток; a0: с какого угла; N: витков; dir: +1 рулон идёт в сторону роста угла
  constructor(R, o, amb) {
    Object.assign(this, { w: .046, pitch: .0125, th: .0015, N: 3, a0: -.35, y0: 0, yw: 0, aw: .1, dir: 1, r1: .0205, r2: .0085 }, o); this.R = R; this.g = new THREE.Group(); this.u = { value: 0 }; const G = gauzeTex(), gz = () => { const m = stained(mat('mattress', amb, 0xffffff), this.u); m.map = G; m.normalScale.set(.8, .8); m.roughness = 1; return m; }, plain = () => { const m = mat('mattress', amb, 0xffffff); m.map = G; m.normalScale.set(.7, .7); return m; };
    const PH = .0075, py = .037, pa = .031, padH = (y, a) => { let d = a - this.aw; d = Math.atan2(Math.sin(d), Math.cos(d)); const u = (y - this.yw) / py, v = d * R(this.yw, this.aw) / pa; return Math.abs(u) > 1 || Math.abs(v) > 1 ? 0 : PH * (1 - u ** 6) * (1 - v ** 6); }; this.padH = padH;
    { const n = 20, p = [], uv = [], st = [], I = [], r = R(this.yw, this.aw); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, v = j / n * 2 - 1, y = this.yw + u * py, a = this.aw + v * pa / r, e = (1 - u ** 8) * (1 - v ** 8), q = bridge(R, y, a) + .0004 + PH * Math.pow(e, .45) - .0006 * (Math.abs(Math.sin(u * 9)) ** 9 + Math.abs(Math.sin(v * 7)) ** 9); p.push(q * Math.cos(a), y, q * Math.sin(a)); uv.push(v * .7, u * .9); st.push(u * py, v * pa, 0); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i, t = q + n + 1; I.push(q, q + 1, t, q + 1, t + 1, t); } this.pad = mesh(p, uv, I, gz(), [['aSt', st, 3]]); this.g.add(this.pad); }
    // витки одной спиралью; высота ленты учитывает, сколько витков уже лежит под ней
    const K = this.K = 60, C = 9, S = Math.ceil(this.N * K), p = [], uv = [], st = [], I = [], cy = s => this.y0 + this.pitch * s, D = this.dir; this.rows = [];
    for (let i = 0; i <= S; i++) { const s = i / K, a = this.a0 + D * s * TAU, row = []; for (let k = 0; k < C; k++) { const u = k / (C - 1) - .5, y = cy(s) + u * this.w; let cnt = 0; for (let j = 1; j <= s + 1e-6; j++) cnt += smooth(this.w / 2 + .0016, this.w / 2 - .0030, Math.abs(y - cy(s - j))); const e = smooth(.5, .40, Math.abs(u)), r = bridge(R, y, a) + padH(y, a) * .85 + .0006 + this.th * (cnt * .95 + .25 + .75 * e) + .00045 * Math.sin(a * 5 + y * 410 + s * 3) * e; p.push(Math.cos(a) * r, y, Math.sin(a) * r); uv.push(s * TAU * .05 / .06, y / .06); let d = a - this.aw; d = Math.atan2(Math.sin(d), Math.cos(d)) * .05; st.push(y - this.yw, d, .7 + Math.floor(s + .5) * .9); row.push(r); } this.rows.push(row); }
    for (let i = 0; i < S; i++) for (let k = 0; k < C - 1; k++) { const q = i * C + k, w = q + C; D > 0 ? I.push(q, q + 1, w, q + 1, w + 1, w) : I.push(q, w, q + 1, q + 1, w, w + 1); } const m = gz(); m.side = THREE.DoubleSide; this.turns = mesh(p, uv, I, m, [['aSt', st, 3]]); this.C = C; this.g.add(this.turns);
    { const r = this.rows[S][4] + .0012, e = this.a0 + D * this.N * TAU, m = mat('strap', amb, 0x9a917a); m.side = THREE.DoubleSide; this.tab = band(() => r, cy(this.N), this.w * .62, [[-.5, -.0008], [-.46, .0004], [.46, .0004], [.5, -.0008]], Math.min(e, e - D * .034 / r), Math.max(e, e - D * .034 / r) + .012 / r, m, .024); this.tab.visible = false; this.g.add(this.tab); }
    this.strip = new Ribbon(14, this.w, plain()); this.strip.T = .06; this.g.add(this.strip.mesh); this.pts = Array.from({ length: 15 }, () => V()); this.roll = new THREE.Group(); const cap = mat('mattress', amb, 0xffffff); cap.map = spiralTex(); cap.normalScale.set(.3, .3); const side = plain(), cg = new THREE.CylinderGeometry(1, 1, this.w * .98, 30, 1); { const U = cg.attributes.uv; for (let i = 0; i < 62; i++) U.setXY(i, U.getX(i) * 2.2, U.getY(i) * .75); } this.roll.add(new THREE.Mesh(cg, [side, cap, cap])); this.roll.children[0].receiveShadow = true;
    const pg = new THREE.BoxGeometry(.062, .009, .050, 6, 2, 6), pp = pg.attributes.position; for (let i = 0; i < pp.count; i++) { const x = pp.getX(i) / .031, z = pp.getZ(i) / .025; pp.setY(i, pp.getY(i) * (1.15 - .75 * Math.max(x ** 6, z ** 6))); } pg.computeVertexNormals(); this.hpad = new THREE.Mesh(pg, plain()); this.hpad.frustumCulled = false; this.lay(-1);
  }
  rho(s) { return Math.sqrt(lerp(this.r1 ** 2, this.r2 ** 2, clamp(s / this.N, 0, 1))); }   // длина уходит равномерно, значит площадь торца убывает линейно
  yc(s) { return this.y0 + this.pitch * clamp(s, 0, this.N); }
  // ar: угол рулона, gap: насколько рулон отстоит от руки. Возвращает центр рулона в системе конечности. on: полоса видна
  lay(ar, gap = .01, on = true, end = 0) {
    const c = this.c ??= V(), D = this.dir, s0 = Math.max(0, D * (ar - this.a0) / TAU), rho = this.rho(s0), R0 = this.R(this.yc(s0), ar) + .004 + this.th * Math.min(3, s0), d = R0 + rho + gap, del = Math.acos(clamp((R0 + rho) / d, -1, 1)), s = clamp(s0 - del / TAU, 0, this.N), i = Math.floor(s * this.K); this.s = s; this.turns.visible = s > 0; this.tab.visible = s >= this.N - .004; this.turns.geometry.setDrawRange(0, i * (this.C - 1) * 6);
    c.set(Math.cos(ar) * d, this.yc(s0), Math.sin(ar) * d); this.pin(c, rho, s0); const St = this.strip.mesh; St.visible = on && ar > -1 + this.a0 && s0 > 0; if (!St.visible) return c;
    // полоса: от последней уложенной строки до точки касания и по прямой к рулону
    const P = this.pts, al = this.a0 + D * s * TAU, a0 = this.a0 + D * i / this.K * TAU, r = (this.rows[Math.min(i, this.rows.length - 1)]?.[4] ?? R0) + .0002, y = this.yc(s), nx = Math.cos(al), nz = Math.sin(al), n = 14; for (let k = 0; k <= 4; k++) { const a = lerp(a0, al, k / 4); P[k].set(Math.cos(a) * r, y, Math.sin(a) * r); }
    const e = this._e ??= V(); e.set(c.x - nx * rho, c.y, c.z - nz * rho); for (let k = 5; k <= n; k++) { const u = (k - 4) / (n - 4), q = P[k].copy(P[4]).lerp(e, u); q.addScaledVector(this._n ??= V(), 0); q.x += nx * end * Math.sin(u * PI); q.z += nz * end * Math.sin(u * PI); } this.strip.set(P, SIDE, .0004); return c;
  }
  pin(c, rho, s) { this.rollR = rho; this.rollA = -this.dir * s * TAU * 3.2; }
}
/* ---------- кровь на ткани вокруг раны ---------- */
export function wound(R, y, a, amb, sy = .052, sa = .046) {
  const n = 22, p = [], uv = [], I = [], r = R(y, a); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, v = j / n * 2 - 1, Y = y + u * sy, A = a + v * sa / r, q = R(Y, A) + .0007; p.push(q * Math.cos(A), Y, q * Math.sin(A)); uv.push(i / n, j / n); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i, t = q + n + 1; I.push(q, q + 1, t, q + 1, t + 1, t); }
  const m = mat('leather', amb, 0xffffff); m.map = bloodTex(); m.transparent = true; m.depthWrite = false; m.roughness = 1.1; m.normalScale.set(.9, .9); m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; const q = mesh(p, uv, I, m); q.renderOrder = 1; return q;
}
/* ---------- перевязочный пакет: запаянный, верхняя полоска отрывается ---------- */
// Локально: Y вдоль, лицо +Z, полоска отрыва сверху
function pillow(y0, y1, W, D, H, m) {
  const nx = 18, ny = Math.max(4, Math.round((y1 - y0) / .006)), p = [], uv = [], I = [], N = noise(23); for (const sd of [1, -1]) { const base = p.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, y = lerp(y0, y1, j / ny), v = y / (H / 2), b = Math.pow(Math.max(0, 1 - Math.abs(u) ** 3.2), .6) * Math.pow(Math.max(0, 1 - Math.abs(v / .80) ** 4), .6), wr = (N(u * .5 + .5, v * .5 + .5 + sd, 9) - .5) * .0050 * b + (N(u * .5 + .5, v * .5 + .5, 26) - .5) * .0014; p.push(u * W / 2 * (1 - .05 * b), y, sd * (.0006 + D / 2 * b + wr * (b > 0 ? 1 : .3))); uv.push(u * .5 + .5, v * .5 + .5); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = base + j * (nx + 1) + i, t = q + nx + 1; sd > 0 ? I.push(q, q + 1, t, q + 1, t + 1, t) : I.push(q, t, q + 1, q + 1, t, t + 1); } } return mesh(p, uv, I, m);
}
export function packet(amb, W = .068, H = .092, D = .044) {
  const g = new THREE.Group(), m = mat('tape', amb, 0x6d7358), body = new THREE.Group(), strip = new THREE.Group(); m.roughness = .95; m.normalScale.set(.4, .4); m.side = THREE.DoubleSide; const yc = H / 2 - .017; body.add(pillow(-H / 2, yc, W, D, H, m)); strip.add(pillow(yc, H / 2, W, D, H, m)); const lb = mat('page', amb, 0xffffff); lb.map = labelTex(); lb.normalScale.set(0, 0);
  { const q = new THREE.PlaneGeometry(W * .56, H * .36, 8, 6), P = q.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i) / (W / 2), v = (P.getY(i) - .012) / (H / 2); P.setZ(i, D / 2 * Math.pow(Math.max(0, 1 - Math.abs(u) ** 3.2), .6) * Math.pow(Math.max(0, 1 - Math.abs(v / .8) ** 4), .6) + .0016); } q.computeVertexNormals(); const l = new THREE.Mesh(q, lb); l.position.y = -.012; body.add(l); }
  const tb = new THREE.Mesh(new THREE.BoxGeometry(.020, .014, .0016), mat('plasticred', amb, 0xb0402a)); tb.position.set(W / 2 - .006, H / 2 - .006, .0010); strip.add(tb); g.add(body, strip); g.userData = { body, strip, yc, W, H }; return g;
}
/* ---------- сумка-медпакет: раскладушка, внутри всё на резинках ---------- */
// Локально: X вправо, Y к верхнему краю, Z к бойцу. Крышка на петле внизу. items: что можно вынуть
export function medbag(amb) {
  const g = new THREE.Group(), lid = new THREE.Group(), W = .176, H = .205, gb = s => { const b = new Builder(s); b.edges = true; return b; }, b = gb(31), OL = { rig_olive: 0x34392b, strap: 0x2a2d25, plasticgrey: 0x8d9088, plasticred: 0xb0522c, plasticblue: 0x3f6f8c }; b.box('rig_olive', 0, 0, -.004, W, H, .034, { c: .009 }); b.box('strap', 0, 0, .0125, W - .016, H - .016, .003, { c: .001 });
  for (const [x, y, w, r] of [[-.043, .062, .070, 0], [-.043, -.006, .070, 0], [.044, .040, .068, 0], [.044, -.062, .068, 0]]) b.box('strap', x, y, .0165 + r, w, .013, .0040, { c: .0012 });   // резинки
  // ножницы: рукояти, ось, скошенные лезвия
  b.push(.044, -.020, .0185, 0, 0, .10); for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * TAU; pts.push([s * .0125 + Math.cos(a) * .0105, .046 + Math.sin(a) * .0150, s * .0010]); } b.tube('plasticred', pts, .0030, 7); b.box('g_steel', s * .0028, .008, s * .0010, .0070, .050, .0016, { rz: s * .10, c: .0005 }); b.box('g_steel', -s * .0024, -.036, s * .0010, .0074, .046, .0016, { rz: -s * .05, c: .0005 }); } b.cyl('g_steel', 0, -.012, 0, .0034, .0034, .0060, { rx: PI / 2, seg: 12 }); b.pop();
  // перчатки рулончиком, ампула маркера
  b.cyl('plasticblue', .044, -.076, .0230, .0135, .0135, .056, { rz: PI / 2, seg: 16 }); b.cyl('strap', .044, -.076, .0230, .0140, .0140, .010, { rz: PI / 2, seg: 16 }); g.add(toGroup(b, amb, false, OL));
  const tq = new THREE.Group(), q = gb(32); for (let i = 0; i < 4; i++) q.box('strap', 0, 0, -.006 + i * .0036, .034 - i * .0010, .094 - i * .005, .0030, { c: .0013 }); q.box('plasticgrey', 0, .006, .0095, .0095, .074, .0085, { c: .0030 }); q.box('g_poly', 0, .004, .0070, .030, .030, .0040, { c: .0012 }); q.box('plasticred', 0, -.043, .0068, .033, .010, .0032, { c: .001 }); tq.add(toGroup(q, amb, false, { ...OL, strap: 0x33352f, plasticgrey: 0x8f8a78, plasticred: 0xc2541c })); tq.position.set(-.043, .030, .0300); g.add(tq);
  const pk = packet(amb, .066, .080, .030); pk.position.set(.044, .052, .0290); g.add(pk); const pk2 = packet(amb, .066, .062, .026); pk2.position.set(-.043, -.066, .0270); pk2.rotation.z = PI / 2; g.add(pk2);
  // крышка: снаружи ткань и липучка, внутри сетчатый карман с пакетиками
  const l = gb(33); l.box('rig_olive', 0, H / 2, .011, W, H, .026, { c: .009 }); l.box('strap', 0, H / 2, -.0028, W - .018, H - .018, .0026, { c: .001 }); l.box('strap', 0, H * .60, .0245, .094, .052, .0024, { c: .001 }); l.box('strap', 0, H * .28, .0245, W - .012, .022, .0024, { c: .001 }); l.box('page', -.030, H * .60, -.0052, .066, .080, .0022, { c: .0008, rz: .06 }); l.box('page', .040, H * .56, -.0058, .054, .070, .0022, { c: .0008, rz: -.10 }); l.box('strap', 0, H * .36, -.0070, W - .030, .072, .0016, { c: .0006 }); l.box('plasticgrey', 0, H * .535, -.0076, W - .030, .0040, .0020, { c: .0006 }); lid.add(toGroup(l, amb, false, OL)); lid.position.set(0, -H / 2, .0145); g.add(lid);
  const t = gb(34); t.box('plasticgrey', 0, 0, 0, .0070, .0100, .0040, { c: .0012 }); t.box('plasticred', 0, .016, 0, .0075, .024, .0036, { c: .0016 }); const tab = new THREE.Group(); tab.add(toGroup(t, amb, false, OL)); g.add(tab); g.userData = { lid, tq, pack: pk, pack2: pk2, tab, W, H }; return g;
}
/* ---------- шприц ---------- */
// Локально: +Y к игле, начало у упора для пальцев. userData.set(k): 0 поршень оттянут, 1 дожат до конца
export const SYR = { L: .080, r: .0084, back: .042, end: .0045, tip: .124, cap: .108 };
// деления на цилиндре: длинные через одну, три одинаковые шкалы по окружности
const scaleTex = () => tex('scale', 256, (u, v) => { const k = (u * 3) % 1, y = (v - .04) / .092, i = Math.round(y), on = i >= 0 && i <= 10 && Math.abs(y - i) < .055 && k < (i % 2 ? .24 : .40); return [24, 26, 28, on ? .92 : 0]; });
export function syringe(amb) {
  const g = new THREE.Group(), gb = s => { const b = new Builder(s); b.edges = true; return b; }, { L, r } = SYR, C = { plasticgrey: 0xd9dcd8, strap: 0x17181a, plasticblue: 0x3f7f9c, plasticred: 0xd8611c, g_steel: 0xc9ced2 };
  const b = gb(41); b.box('plasticgrey', 0, -.0010, 0, .0440, .0026, .0170, { c: .0012 }); b.cyl('plasticgrey', 0, .0030, 0, r + .0009, r + .0009, .0060, { seg: 20 }); b.lathe('plasticgrey', 0, 0, 0, [[r, L - .0015], [r - .0010, L + .0010], [.0030, L + .0020], [.0024, L + .0080]], { seg: 20 }); b.cyl('plasticblue', 0, L + .0110, 0, .0030, .0042, .0120, { seg: 12 }); b.cyl('g_steel', 0, L + .0300, 0, .00042, .00070, .0280, { seg: 8 });
  g.add(toGroup(b, amb, false, C));
  // поршень: крестовина, упор под большой палец, чёрная манжета
  const q = gb(42), P = new THREE.Group(), e = L - .002; q.box('plasticgrey', 0, e / 2 - .004, 0, .0024, e - .006, .0116, { c: .0006 }); q.box('plasticgrey', 0, e / 2 - .004, 0, .0116, e - .006, .0024, { c: .0006 }); q.cyl('plasticgrey', 0, 0, 0, .0092, .0092, .0028, { seg: 20 }); q.cyl('strap', 0, e, 0, r - .0009, r - .0009, .0085, { seg: 18 }); P.add(toGroup(q, amb, false, C)); g.add(P);
  // раствор и прозрачный цилиндр
  const tube = (rad, h, c, o) => { const y = new THREE.CylinderGeometry(rad, rad, h, 22, 1, true); y.translate(0, h / 2, 0); const m = mat('plasticgrey', amb, c, { transparent: true, opacity: o, depthWrite: false, roughness: .16 }); m.normalScale.set(.05, .05); return new THREE.Mesh(y, m); }, liq = tube(r - .0010, 1, 0xc67a16, .50), glass = tube(r, L, 0xe8f0f2, .20), marks = tube(r + .00012, L - .014, 0xffffff, 1); marks.material.map = scaleTex(); marks.position.y = .008; liq.renderOrder = 2; glass.renderOrder = 3; marks.renderOrder = 4; g.add(liq, glass, marks);
  const c = gb(43); c.lathe('plasticred', 0, 0, 0, [[.0040, -.0214], [.0054, -.0212], [.0050, -.0200], [.0036, .0190], [.0030, .0205], [.0001, .0210]], { seg: 14 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; c.box('plasticred', Math.cos(a) * .0048, -.010, Math.sin(a) * .0048, .0012, .0180, .0012, { ry: -a, c: .0004 }); } const cap = new THREE.Group(); cap.add(toGroup(c, amb, false, C)); cap.position.y = SYR.cap; g.add(cap);
  const u = g.userData = { cap, set: k => { const y = -SYR.back * (1 - k) - SYR.end * k; P.position.y = y; const f = y + e + .0042; liq.position.y = f; liq.scale.y = Math.max(.0004, L - .0010 - f); liq.visible = L - f > .0015; } }; u.set(0); return g;
}
