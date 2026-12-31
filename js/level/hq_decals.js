// ДЕКАЛИ ОФИСА: пятна, трещины, царапины, пыль, потёки и следы колёс. Рисуются кодом, ложатся на стены и пол и берут свет из той же карты, что и поверхность под ними.
import * as THREE from 'three';
import { noiseTile } from './hq_textures.js';
import { roomAt } from './hq_layout.js';
const S = 512, COLS = 4, ROWS = 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// ячейка: цвет, шероховатость, глубина рельефа
const CELL = { crackA: [0, [34, 32, 30], 235, 1], crackB: [1, [38, 36, 33], 235, 1], scratch: [2, [52, 48, 44], 150, .35], ring: [3, [58, 46, 34], 92, .05], blot: [4, [30, 27, 24], 70, .05], dust: [5, [128, 122, 112], 245, 0], drip: [6, [66, 58, 48], 120, .05], track: [7, [28, 27, 26], 150, .1] };
export function paintDecals(dataTexture) {
  const W = S * COLS, H = S * ROWS, C = new Uint8Array(W * H * 4), N = new Uint8Array(W * H * 4), F = noiseTile(); let s = 991; const r = () => (s = s * 1664525 + 1013904223 >>> 0) / 4294967296;
  const lo = (x, y, o = 0) => F.lo[((y + o & 511) << 9) + (x + o * 3 & 511)], hi = (x, y) => F.hi[((y & 511) << 9) + (x & 511)];
  const lines = draw => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }); x.lineCap = 'round'; draw(x); return x.getImageData(0, 0, S, S).data; };
  const crack = (x, px, py, a, len, w) => { x.beginPath(); x.moveTo(px, py); for (let i = 0; i < len; i++) { a += (r() - .5) * .95; px += Math.cos(a) * 9; py += Math.sin(a) * 9; x.lineTo(px, py); if (w > .9 && r() < .13) { const q = [px, py, a + (r() < .5 ? 1 : -1) * (.5 + r() * .7)]; x.lineWidth = w; x.strokeStyle = `rgba(255,255,255,${.55 + r() * .4})`; x.stroke(); crack(x, ...q, len * .45 | 0, w * .6); x.beginPath(); x.moveTo(px, py); } } x.lineWidth = w; x.strokeStyle = 'rgba(255,255,255,.9)'; x.stroke(); };
  const L = { crackA: lines(x => { crack(x, 30, 60, .75, 58, 3); crack(x, 250, 260, -.6, 26, 1.6); }), crackB: lines(x => { for (let i = 0; i < 6; i++) crack(x, 256, 250, i * 1.05 + r() * .5, 24, 2.2); }),
    scratch: lines(x => { for (let i = 0; i < 26; i++) { const px = 40 + r() * 380, py = 90 + r() * 330, a = -.25 + r() * .5, l = 40 + r() * 190; x.lineWidth = .7 + r() * 2.4; x.strokeStyle = `rgba(255,255,255,${.25 + r() * .7})`; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * l * .5, py + Math.sin(a) * l * .5 + r() * 12, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); } }) };
  const fade = (x, y) => { const e = Math.min(x, y, S - 1 - x, S - 1 - y); return step(0, 46, e); };
  const mask = { crackA: (x, y, i) => L.crackA[i] / 255 * fade(x, y) * .95 + .14 * step(.55, .75, lo(x, y)) * fade(x, y) * 0, crackB: (x, y, i) => L.crackB[i] / 255 * fade(x, y) * .95, scratch: (x, y, i) => L.scratch[i] / 255 * (.45 + .7 * hi(x, y)) * .75 * fade(x, y),
    ring: (x, y) => { const u = (x - 256) / 200, v = (y - 256) / 200, d = Math.hypot(u, v) + (lo(x, y) - .5) * .9; return (.20 * step(1, .9, d) + .55 * step(.10, .0, Math.abs(d - .90)) + .18 * step(.06, 0, Math.abs(d - .62))) * (.7 + .6 * hi(x, y)) * fade(x, y); },
    blot: (x, y) => { const u = (x - 256) / 230, v = (y - 256) / 230, d = Math.hypot(u, v) + (lo(x, y, 90) - .5) * 1.5; return clamp(.62 * step(.86, .52, d) + .5 * step(.78, .84, hi(x, y)) * step(1.2, .8, d), 0, .8) * fade(x, y); },
    dust: (x, y) => { const u = (x - 256) / 250, v = (y - 256) / 250, d = Math.hypot(u, v); return step(1, .35, d) * step(.38, .68, lo(x, y, 41) * .75 + hi(x, y) * .3) * .42; },
    drip: (x, y) => { let a = 0; for (let k = 0; k < 11; k++) { const q = Math.sin(k * 91.7) * 43758.5, f = q - Math.floor(q), c = 46 + k * 41 + f * 22 + (lo(k * 40, y) - .5) * 20, w = 5 + f * 13, len = 150 + f * 330; a = Math.max(a, step(w, w * .3, Math.abs(x - c)) * step(len, len * .35, y) * (.35 + .4 * f)); } return Math.max(a, .5 * step(46, 0, y + (lo(x, 7) - .5) * 60)) * (.6 + .7 * lo(x, y, 9)) * step(0, 26, x) * step(S, S - 26, x); },
    track: (x, y) => { let a = 0; for (const c of [150, 362]) { const e = c + (lo(5, x) - .5) * 26, t = .55 + .45 * Math.sin(x * .36 + Math.abs(y - e) * .22); a = Math.max(a, step(44, 34, Math.abs(y - e)) * step(-.1, .7, t)); } return a * step(.34, .62, lo(x, y, 17)) * .5 * step(0, 70, x) * step(S, S - 70, x); } };
  for (const [name, [cell, col, rough, depth]] of Object.entries(CELL)) { const ox = cell % COLS * S, oy = (cell / COLS | 0) * S, A = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) A[y * S + x] = clamp(mask[name](x, y, (y * S + x) * 4 + 3) * 1.4, 0, .92);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = ((oy + y) * W + ox + x) * 4, k = .8 + .4 * hi(x, y), a = A[y * S + x], dx = A[y * S + Math.min(S - 1, x + 1)] - A[y * S + Math.max(0, x - 1)], dy = A[Math.min(S - 1, y + 1) * S + x] - A[Math.max(0, y - 1) * S + x]; for (let e = 0; e < 3; e++) C[i + e] = col[e] * k; C[i + 3] = a * 255; N[i] = clamp(128 + dx * 150 * depth, 0, 255); N[i + 1] = clamp(128 + dy * 150 * depth, 0, 255); N[i + 2] = rough; N[i + 3] = 255; } }
  return { c: dataTexture(C, W, H, true), n: dataTexture(N, W, H) };
}
// Комната: [вид, пол или стена, сколько, размер от, до, низ, верх для стен]. У каждой свой набор
const SET = {
  A: [['crackA', 'w', 4, .9, 1.5, 1.2, 3.4], ['drip', 'w', 5, .9, 1.4, 9, 9], ['dust', 'w', 4, 1, 1.6, .4, 1.2], ['scratch', 'f', 4, .6, .9], ['dust', 'f', 4, .7, 1.2]],
  R1: [['scratch', 'f', 9, .7, 1.3], ['ring', 'f', 3, .4, .7], ['dust', 'f', 7, 1, 1.8], ['scratch', 'w', 5, .5, .9, .3, 1.0], ['crackA', 'w', 3, .8, 1.3, 1.8, 2.5], ['dust', 'w', 4, 1, 1.6, .4, .8]],
  R2: [['blot', 'f', 7, .5, 1.1], ['ring', 'f', 6, .4, .8], ['dust', 'f', 9, 1.2, 2], ['drip', 'w', 6, 1, 1.6, 9, 9], ['scratch', 'w', 6, .5, .9, .4, 1.1], ['crackA', 'w', 3, .9, 1.5, 2.4, 3.3]],
  R3: [['track', 'f', 6, 1.4, 2], ['scratch', 'f', 6, .7, 1.2], ['scratch', 'w', 12, .6, 1.2, .5, 1.2], ['dust', 'f', 5, .9, 1.4], ['blot', 'f', 3, .4, .8], ['crackB', 'w', 3, .7, 1.1, 1.6, 2.4]],
  R4: [['crackB', 'f', 6, .7, 1.2], ['crackA', 'f', 6, .9, 1.5], ['ring', 'f', 7, .6, 1.2], ['dust', 'f', 9, 1.3, 2.2], ['drip', 'w', 9, 1.1, 1.8, 9, 9], ['crackA', 'w', 5, 1, 1.7, 1.8, 3.3], ['scratch', 'w', 4, .6, 1, .4, 1]],
  R5: [['blot', 'f', 11, .6, 1.4], ['track', 'f', 9, 1.6, 2.4], ['crackA', 'f', 9, 1.1, 1.8], ['dust', 'f', 8, 1.2, 2], ['drip', 'w', 8, 1, 1.5, 9, 9], ['crackB', 'w', 5, .8, 1.3, 1, 2.4], ['scratch', 'w', 6, .6, 1.1, .3, 1.2]],
  B: [['drip', 'w', 8, 1, 1.6, 9, 9], ['crackA', 'w', 5, 1, 1.6, .6, 2.4], ['blot', 'f', 4, .5, .9], ['dust', 'f', 4, .7, 1.1]],
};
export function hqDecals(level) { // декаль режется по граням, на которые попала: у проёмов она обрывается вместе со стеной
  const b = level.data, zoneOf = level.def.zoneOf; let s = 4242; const r = () => (s = s * 1664525 + 1013904223 >>> 0) / 4294967296, faces = {}, sets = {};
  for (const q of b.quads) { const lo = [0, 1, 2].map(k => Math.min(...q.p.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...q.p.map(p => p[k]))), c = lo.map((v, k) => (v + hi[k]) / 2); c[q.ax] += q.sg * .08; const zn = zoneOf(...c), wall = q.ax !== 1; if (!SET[zn] || !wall && q.sg < 0) continue; (faces[zn + (wall ? 'w' : 'f')] ??= []).push({ q, lo, hi, area: wall ? (hi[1] - lo[1]) * (hi[0] - lo[0] + hi[2] - lo[2]) : (hi[0] - lo[0]) * (hi[2] - lo[2]) }); }
  for (const [zn, list] of Object.entries(SET)) for (const [name, on, count, a, c, y0, y1] of list) {
    const all = faces[zn + on]; if (!all) continue; const total = all.reduce((v, f) => v + f.area, 0), cell = CELL[name][0], flip = name !== 'drip' && r() < .5;
    for (let k = 0; k < count * 1.7; k++) { let t = r() * total, f = all[0]; for (const g of all) if ((t -= g.area) <= 0) { f = g; break; } const { q } = f, wall = on === 'w', U = q.ax === 0 ? 2 : 0, V = wall ? 1 : 2, size = a + r() * (c - a), cu = f.lo[U] + r() * (f.hi[U] - f.lo[U]), room = roomAt(q.ax === 0 ? q.p[0][0] + q.sg * .08 : cu, q.ax === 2 ? q.p[0][2] + q.sg * .08 : wall ? cu : f.lo[2] + .1), top = room?.h ?? 3;
      const cv = !wall ? f.lo[2] + r() * (f.hi[2] - f.lo[2]) : y0 === 9 ? top - size / 2 : y0 + r() * (y1 - y0), box = [cu - size / 2, cv - size / 2, cu + size / 2, cv + size / 2], turn = !wall && r() < .5, mu = r() < .5, plane = q.p[0][q.ax];
      for (const g of all) { if (g.q.ax !== q.ax || g.q.sg !== q.sg || Math.abs(g.q.p[0][q.ax] - plane) > .001) continue; const x0 = Math.max(box[0], g.lo[U]), x1 = Math.min(box[2], g.hi[U]), v0 = Math.max(box[1], g.lo[V]), v1 = Math.min(box[3], g.hi[V]); if (x1 - x0 < .02 || v1 - v0 < .02) continue;
        const o = sets[zn] ??= { p: [], n: [], u: [], l: [], i: [] }, base = o.p.length / 3, [A, B, , E] = g.q.p, [la, lb, , le] = g.q.uv1, uA = Math.abs(B[U] - A[U]) > 1e-6, n = [0, 0, 0]; n[q.ax] = q.sg;
        for (const [x, y] of [[x0, v0], [x1, v0], [x1, v1], [x0, v1]]) { const p = [0, 0, 0]; p[q.ax] = plane + q.sg * (.0012 + .0004 * (k % 4)); p[U] = x; p[V] = y; o.p.push(...p); o.n.push(...n);
          const ka = uA ? (x - A[U]) / (B[U] - A[U]) : (y - A[V]) / (B[V] - A[V]), kb = uA ? (y - A[V]) / (E[V] - A[V]) : (x - A[U]) / (E[U] - A[U]); o.l.push(la[0] + (lb[0] - la[0]) * ka + (le[0] - la[0]) * kb, la[1] + (lb[1] - la[1]) * ka + (le[1] - la[1]) * kb);
          let u = (x - box[0]) / size, v = wall ? 1 - (y - box[1]) / size : (y - box[1]) / size; if (mu) u = 1 - u; if (turn) [u, v] = [v, 1 - u]; if (flip && !wall) v = 1 - v; o.u.push((cell % COLS + .004 + u * .992) / COLS, ((cell / COLS | 0) + .004 + v * .992) / ROWS); }
        const w = (q.ax === 2 ? 1 : -1) * q.sg < 0; o.i.push(...(w ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).map(e => base + e)); } } }
  level.decals = Object.entries(sets).map(([zn, o]) => { const m = level._add(zn, 'hq_decal', o.p, o.n, o.u, o.i, { lmuv: new THREE.BufferAttribute(new Float32Array(o.l), 2) }, 'lm'); m.castShadow = false; m.renderOrder = 1; return m; });
}
