// ОКРЕСТНОСТИ: улица за воротами, дома, гаражи, промзона, лес. Не запекаются: солнце или луна, три фонаря и дымка считаются в шейдере (outshade.js).
// Вся статика сливается в одну сетку, деревья, трава, листья и камни рисуются экземплярами (flora.js).
import * as THREE from 'three';
import { Builder } from './builder.js';
import { mulberry } from '../util.js';
import { HDR_ENCODE, shared } from '../materials.js';
import { OUT_GLSL, outUniforms, outUpdate, outEnv } from './outshade.js';
import { STREET, STREET_ID } from './ground.js';
import { Flora } from './flora.js';
import { barrel, Fire } from './fire.js';
const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// Цвет, шероховатость рисунка, свечение
const PAL = { burnt: [.12, .078, .058], char: [.012, .010, .009], ember: [1, .30, .05], ground: [.085, .078, .058], asphalt: [.052, .054, .058], kerb: [.23, .23, .22], conc: [.27, .265, .25], concd: [.17, .165, .155], brick: [.21, .125, .095], panel: [.29, .285, .265], seam: [.10, .10, .10], win: [.012, .015, .020], frame: [.30, .30, .29], roof: [.06, .06, .062], metal: [.12, .125, .13], rust: [.15, .085, .055], gate1: [.10, .15, .13], gate2: [.16, .10, .08], gate3: [.12, .13, .16], wood: [.13, .105, .08], black: [.015, .015, .016], line: [.34, .34, .32], bark: [.075, .066, .056], bush: [.06, .058, .038], car1: [.20, .21, .22], car2: [.06, .075, .12], car3: [.17, .05, .045], glass: [.02, .024, .03], warm: [.30, .19, .08], cold: [.12, .17, .22], lamp: [1, .55, .2], red: [1, .05, .03], tv: [.08, .13, .26] };
// Какой слой текстур у материала. -1 без рисунка, -2 стекло, -3 лак машин
const LAY = { burnt: 'metalp', ember: -4, ground: 'leafy', asphalt: 'asphalt', kerb: 'concrete', conc: 'concrete', concd: 'concrete', brick: 'brick', panel: 'panels', seam: 'concrete', frame: 'concrete', roof: 'concdark', metal: 'metalp', rust: 'metalp', gate1: 'metalp', gate2: 'metalp', gate3: 'metalp', wood: 'planks', bark: 'oakbark', bush: 'mossy', line: 'asphalt', win: -2, glass: -2, warm: -2, cold: -2, tv: -2, car1: -3, car2: -3, car3: -3 };
const GLOW = { ember: 1.6, warm: .10, cold: .07, lamp: 5.5, red: 2.6, tv: .10 };
export const STREET_LAMPS = [{ x: -13, z: 27.2, on: 1 }, { x: 5, z: 27.2, on: 0 }, { x: 23, z: 27.2, on: 1 }, { x: 41, z: 27.2, on: 1 }, { x: -31, z: 27.2, on: 0 }];
/* ---------- объекты ---------- */
function house(b, x, z, ry, o) { // панельный дом: секции, швы, окна, балконы. Фасад смотрит в -Z
  const { n = 12, f = 5, d = 11, w = 3.1, h = 2.85, mat = 'panel', lit = .08 } = o, W = n * w, Hh = f * h + 1; b.at(x, 0, z, ry, () => {
    b.box(mat, 0, Hh / 2, 0, W, Hh, d, { c: 0, seg: 40 }); b.box('roof', 0, Hh + .12, 0, W + .4, .28, d + .4, { c: 0, seg: 40 }); b.box('concd', 0, .5, 0, W + .06, 1.0, d + .06, { c: 0, seg: 40 }); for (let i = 1; i < n; i++) for (const s of [-1, 1]) b.box('seam', -W / 2 + i * w, Hh / 2 + .4, s * (d / 2 + .006), .045, Hh - 1, .01, { c: 0, seg: 40 }); for (let j = 0; j <= f; j++) for (const s of [-1, 1]) b.box('seam', 0, 1 + j * h, s * (d / 2 + .006), W, .045, .01, { c: 0, seg: 60 });
    for (let j = 0; j < f; j++) for (let i = 0; i < n; i++) { const cx = -W / 2 + (i + .5) * w, cy = 1 + j * h + 1.45, st = i % 4 === 1; for (const s of [-1, 1]) { const zf = s * (d / 2 + .02), r = b.r(), m = r < lit * .7 ? 'warm' : r < lit ? (b.r() < .5 ? 'cold' : 'tv') : 'win', ww = st ? 1.1 : 1.55; if (st && s < 0 && j === 0) { b.box('metal', cx, 1.05, zf - .02, 1.1, 2.1, .06, { c: 0 }); b.box('conc', cx, 2.55, zf - .55, 1.9, .14, 1.2, { c: 0 }); continue; } b.box('frame', cx, cy, zf, ww + .12, 1.52, .03, { c: 0 }); b.box(m, cx, cy, zf + s * .02, ww, 1.4, .02, { c: 0 }); b.box('frame', cx, cy, zf + s * .035, .05, 1.4, .02, { c: 0 }); if (!st && i % 4 === 3 && j > 0) { b.box('concd', cx, cy - .95, zf + s * .5, 2.7, .1, 1.0, { c: 0 }); b.box(b.r() < .5 ? 'gate1' : 'conc', cx, cy - .45, zf + s * .98, 2.7, .95, .05, { c: 0 }); if (b.r() < .45) { b.box('frame', cx, cy + .5, zf + s * .97, 2.7, 1.0, .03, { c: 0 }); b.box('glass', cx, cy + .5, zf + s * .99, 2.55, .85, .02, { c: 0 }); } } } }
    for (let i = 0; i < 4; i++) b.box('concd', -W / 2 + W * (i + .5) / 4, Hh + .9, 0, 1.4, 1.5, 1.8, { c: 0 }); for (let i = 0; i < 5; i++) { const ax = b.r(-W / 2 + 1, W / 2 - 1), az = b.r(-3, 3), ah = b.r(1.5, 3.6); b.tube('metal', [[ax, Hh + .2, az], [ax, Hh + ah, az]], .025, 3); for (let k = 0; k < 3; k++) b.tube('metal', [[ax - .5, Hh + ah - .1 - k * .22, az], [ax + .5, Hh + ah - .1 - k * .22, az]], .012, 3); }
  });
}
function garages(b, x, z, ry, n) { b.at(x, 0, z, ry, () => { for (let i = 0; i < n; i++) { const h = 2.5 + b.r(-.12, .2), m = b.r() < .6 ? 'brick' : 'conc'; b.box(m, i * 3.3, h / 2, 0, 3.26, h, 5.8, { c: 0, seg: 20 }); b.box('roof', i * 3.3, h + .05, 0, 3.4, .1, 6.1, { c: 0, seg: 20, rz: b.r(-.02, .02) }); const g = ['gate1', 'gate2', 'gate3', 'rust'][Math.floor(b.r(4))]; for (const s of [-1, 1]) b.box(g, i * 3.3 + s * .62, 1.08, 2.93, 1.22, 2.1, .05, { c: 0 }); b.box('metal', i * 3.3, 2.18, 2.95, 2.6, .1, .08, { c: 0 }); b.box('black', i * 3.3 + .1, 1.1, 2.97, .09, .14, .04, { c: 0 }); if (b.r() < .4) b.box('bush', i * 3.3 + b.r(-1, 1), h + .15, b.r(-2, 2), 1.2, .12, .9, { c: 0 }); } }); }
function sedan(b, x, z, ry, m) { b.at(x, .0, z, ry, () => { b.extrude(m, [[-2.05, .3], [-2.08, .62], [-2.0, .84], [-1.05, .92], [.95, .92], [1.9, .8], [2.04, .62], [2.02, .3]], -.82, .82, { c: .06 }); b.extrude('glass', [[-1.35, .9], [-1.05, 1.36], [.35, 1.38], [1.02, .9]], -.70, .70, { c: .05 }); b.box(m, 0, 1.4, -.35, 1.34, .05, 1.2, { c: .02 }); for (const wz of [-1.3, 1.28]) for (const s of [-1, 1]) b.cyl('black', s * .74, .31, wz, .31, .31, .2, { rz: PI / 2, seg: 12 }); for (const s of [-1, 1]) { b.box('frame', s * .6, .66, 2.02, .3, .14, .04, { c: 0 }); b.box('car3', s * .64, .68, -2.06, .26, .13, .03, { c: 0 }); } }); }
function pole(b, x, z, h, arm) { b.cyl('conc', x, h / 2, z, .14, .09, h, { seg: 8, caps: false }); b.box('wood', x, h - .35, z, 1.9, .1, .1, { c: 0 }); for (const s of [-.85, -.3, .3, .85]) b.cyl('frame', x + s, h - .22, z, .035, .05, .16, { seg: 6 }); if (arm) { b.tube('metal', [[x, h - 1.0, z], [x, h - .55, z + .8], [x, h - .5, z + 1.7]], .035, 5); b.box(arm.on ? 'metal' : 'metal', x, h - .5, z + 1.95, .26, .12, .6, { c: 0 }); b.box(arm.on ? 'lamp' : 'glass', x, h - .575, z + 1.98, .2, .03, .42, { c: 0 }); } }
function wires(b, a, c, sag, n = 9) { for (const s of [-.85, -.3, .3, .85]) { const p = []; for (let i = 0; i <= n; i++) { const t = i / n; p.push([a[0] + (c[0] - a[0]) * t + s, a[1] + (c[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (c[2] - a[2]) * t]); } b.tube('black', p, .013, 3); } }
function build(b) {
  barrel(b);
  // земля ниже уровня двора, чтобы не спорить с ним по глубине
  const G = (m, x0, z0, x1, z1, y, s = 6) => { const nx = Math.ceil((x1 - x0) / s), nz = Math.ceil((z1 - z0) / s), ms = b.mesh(m), base = ms.count; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) b.vert(ms, x0 + (x1 - x0) * i / nx, y, z0 + (z1 - z0) * j / nz, 0, 1, 0, 0, 0); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = base + j * (nx + 1) + i, t = q + nx + 1; ms.i.push(q, t, q + 1, q + 1, t, t + 1); } };
  G('ground', -72, -72, 90, 26, -.09); G('ground', -72, 26, 90, 92, -.09); G('asphalt', -72, 28.2, 90, 35.6, -.045); G('asphalt', 6.6, 22.4, 11.4, 28.4, -.04, 2); G('asphalt', 60, 35, 65, 92, -.045); for (const z of [28.12, 35.68]) for (const [a, c] of z < 30 ? [[-72, 6.4], [11.6, 90]] : [[-72, 59.8], [65.2, 90]]) b.box('kerb', (a + c) / 2, .0, z, c - a, .16, .18, { c: 0, seg: 80 }); G('concd', -72, 25.6, 6.4, 28.0, -.02); G('concd', 11.6, 25.6, 90, 28.0, -.02); G('concd', -72, 35.8, 59.8, 38, -.02); for (let x = -70; x < 88; x += 5) b.box('line', x, -.038, 31.9, 2.4, .006, .12, { c: 0 });
  // улица: столбы, провода, фонари, машины, остановка, ларёк
  const H = 8.2, L = STREET_LAMPS.map(l => l.x).sort((p, q) => p - q); for (const l of STREET_LAMPS) pole(b, l.x, l.z, H, l); pole(b, 59, 27.2, H); pole(b, -49, 27.2, H); const X = [-49, ...L, 59]; for (let i = 0; i < X.length - 1; i++) wires(b, [X[i], H - .12, 27.2], [X[i + 1], H - .12, 27.2], .55); wires(b, [5, H - .12, 27.2], [5.6, 6.6, 12.4], .35);
  sedan(b, -7.5, 29.4, PI / 2, 'car1'); sedan(b, 30.2, 29.4, PI / 2 + .02, 'car2'); sedan(b, 17.8, 34.4, -PI / 2, 'car3'); sedan(b, -24, 34.5, -PI / 2 - .03, 'car2');
  b.at(-2, 0, 37.6, 0, () => { b.box('concd', 0, .06, 0, 5, .12, 2.2, { c: 0 }); b.box('brick', 0, 1.3, .95, 4.6, 2.4, .2, { c: 0 }); for (const s of [-1, 1]) b.box('brick', s * 2.2, 1.3, .4, .2, 2.4, 1.2, { c: 0 }); b.box('conc', 0, 2.6, 0, 5.2, .18, 2.6, { c: 0 }); b.box('wood', 0, .5, .5, 3.6, .06, .4, { c: 0 }); }); b.at(13.5, 0, 39.2, .04, () => { b.box('gate3', 0, 1.35, 0, 4.4, 2.7, 2.6, { c: .02 }); b.box('roof', 0, 2.78, 0, 4.8, .16, 3.1, { c: 0 }); b.box('metal', -.5, 1.55, -1.32, 2.6, 1.3, .05, { c: 0 }); b.box('frame', -.5, 2.42, -1.34, 3.2, .34, .06, { c: 0 }); b.box('gate2', 1.55, 1.1, -1.32, .85, 2.1, .05, { c: 0 }); });
  // дома через дорогу
  house(b, -22, 50, 0, { n: 16, f: 5, lit: .09 }); house(b, 33, 52, .03, { n: 14, f: 5, lit: .07, mat: 'conc' }); house(b, 6, 71, 0, { n: 10, f: 9, d: 12, lit: .10 }); house(b, -58, 44, PI / 2 + .1, { n: 10, f: 5, lit: .08, mat: 'brick' }); house(b, 74, 58, -PI / 2, { n: 10, f: 9, lit: .09 }); house(b, -34, 80, .1, { n: 12, f: 9, lit: .1 }); house(b, 48, 82, -.1, { n: 12, f: 9, lit: .08, mat: 'conc' });
  // запад: гаражи, водонапорная башня. Восток: цех, труба, теплотрасса. Север: ангар и лес
  garages(b, -20.5, 19.5, PI / 2, 8); garages(b, -31, -7, -PI / 2, 8); b.at(-44, 0, -16, 0, () => { b.cyl('brick', 0, 8, 0, 2.6, 2.2, 16, { seg: 18, caps: false }); b.cyl('concd', 0, 18, 0, 2.9, 3.4, 4.2, { seg: 20 }); b.cyl('roof', 0, 20.9, 0, 3.6, .3, 1.7, { seg: 20 }); for (let i = 0; i < 4; i++) b.box('win', 0, 4 + i * 3.4, 2.42 - i * .07, .6, 1.1, .1, { c: 0 }); });
  b.at(48, 0, 6, 0, () => { b.box('conc', 0, 4.6, 0, 26, 9.2, 38, { c: 0, seg: 60 }); b.box('roof', 0, 9.4, 0, 26.6, .4, 38.6, { c: 0, seg: 60 }); for (let i = 0; i < 3; i++) b.extrude('concd', [[-19 + i * 12.6, 9.4], [-19 + i * 12.6, 11.6], [-8 + i * 12.6, 9.4]], -13, 13, { c: 0 }); for (let i = 0; i < 9; i++) { b.box('win', -13.05, 6.2, -16 + i * 4, .1, 2.6, 3.1, { c: 0 }); for (let k = 1; k < 4; k++) b.box('frame', -13.12, 6.2, -17.55 + i * 4 + k * .78, .04, 2.6, .05, { c: 0 }); b.box('frame', -13.12, 6.2, -16 + i * 4, .04, .05, 3.1, { c: 0 }); } b.box('rust', -13.1, 2.4, 6, .14, 4.8, 5, { c: 0 }); b.box('metal', -13.05, 1.1, -8, .12, 2.2, 1.1, { c: 0 }); });
  b.at(58, 0, -28, 0, () => { b.cyl('brick', 0, 17, 0, 1.9, 1.15, 34, { seg: 16, caps: false }); for (const y of [33.4, 22]) { b.cyl('concd', 0, y, 0, 1.45, 1.4, .5, { seg: 16 }); for (const a of [.4, 2.5, 4.6]) b.sphere('red', Math.cos(a) * 1.5, y + .35, Math.sin(a) * 1.5, .16, { seg: 6, rows: 4 }); } }); for (const q of [0, .9]) { const p = []; for (let i = 0; i <= 10; i++) p.push([30.6 + q, 1.5, -40 + i * 6.6]); b.tube('metal', p, .34, 9); } for (let i = 0; i < 11; i++) b.box('conc', 31.05, .6, -38 + i * 6, 1.9, 1.2, .35, { c: 0 });
  b.at(9, 0, -36, .06, () => { b.box('metal', 0, 2.6, 0, 24, 5.2, 11, { c: 0, seg: 40 }); b.extrude('roof', [[-5.9, 5.2], [0, 7.3], [5.9, 5.2]], -12.3, 12.3, { c: 0 }); b.box('rust', -4, 2.1, 5.55, 4.2, 4.2, .08, { c: 0 }); for (let i = 0; i < 5; i++) b.box('win', 1.5 + i * 2.1, 3.4, 5.54, 1.4, 1, .06, { c: 0 }); });
  for (const [x, z] of [[-22, -20], [22, -24], [66, -14]]) { const h = 19; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.tube('metal', [[x + a * 1.6, 0, z + c * 1.6], [x + a * .5, h * .62, z + c * .5], [x, h, z]], .06, 4); for (let k = 0; k < 6; k++) { const w = 1.6 - k * .2, y = k * 2; for (const [p, q] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) b.tube('metal', [[x + p[0] * w, y, z + p[1] * w], [x + q[0] * (w - .2), y + 2, z + q[1] * (w - .2)]], .025, 3); } for (const y of [h * .66, h * .8, h * .93]) b.box('metal', x, y, z, 5.4 - (y - h * .66) * .4, .12, .12, { c: 0 }); }
  for (const [y, o] of [[12.4, 2.5], [12.4, -2.5], [15.1, 2.2], [15.1, -2.2], [17.5, 1.9], [17.5, -1.9]]) for (const [p, q] of [[[-22, -20], [22, -24]], [[22, -24], [66, -14]], [[-72, -16], [-22, -20]]]) { const r = []; for (let i = 0; i <= 12; i++) { const t = i / 12; r.push([p[0] + (q[0] - p[0]) * t + o, y - 9 * t * (1 - t), p[1] + (q[1] - p[1]) * t]); } b.tube('black', r, .02, 3); }
  // забор вдоль дороги напротив и мусор на обочине
  for (let x = -70; x < -6; x += 2.5) if (b.r() < .92) b.box('concd', x, .75, 38.6, 2.44, 1.6, .1, { c: 0, rz: b.r(-.015, .015) }); for (let i = 0; i < 46; i++) { const x = b.r(-40, 60), z = b.r() < .5 ? b.r(23.2, 25.4) : b.r(38.8, 43); b.box('concd', x, 0, z, b.r(.15, .6), b.r(.1, .35), b.r(.15, .5), { c: 0, ry: b.r(3), rz: b.r(-.3, .3) }); }
}
function merge(b) { // все материалы в одну сетку: цвет и свечение в вершинах
  let nv = 0, ni = 0; for (const m of Object.values(b.meshes)) { nv += m.count; ni += m.i.length; } const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 4), Z = new Float32Array(nv), I = new Uint32Array(ni); let v = 0, k = 0;
  for (const [name, m] of Object.entries(b.meshes)) { const c = PAL[name] ?? [.2, .2, .2], g = GLOW[name] ?? 0, l = LAY[name] ?? -1; Z.fill(typeof l === 'string' ? STREET_ID[l] : l, v, v + m.count); P.set(m.p, v * 3); N.set(m.n, v * 3); for (let i = 0; i < m.count; i++) { C[(v + i) * 4] = c[0]; C[(v + i) * 4 + 1] = c[1]; C[(v + i) * 4 + 2] = c[2]; C[(v + i) * 4 + 3] = g; } for (let i = 0; i < m.i.length; i++) I[k++] = m.i[i] + v; v += m.count; }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setAttribute('aC', new THREE.BufferAttribute(C, 4)); G.setAttribute('aL', new THREE.BufferAttribute(Z, 1)); G.setIndex(new THREE.BufferAttribute(I, 1)); return G;
}
// Улица разрезана на восемь секторов вокруг дома: рисуются только те, что попали в кадр
const SEC = 8, sector = (x, z) => Math.min(SEC - 1, Math.floor((Math.atan2(z - 6, x - 9) / Math.PI + 1) * SEC / 2));
function slices(G) {
  const P = G.attributes.position, I = G.index.array, L = Array.from({ length: SEC }, () => []); for (let i = 0; i < I.length; i += 3) { const x = (P.getX(I[i]) + P.getX(I[i + 1]) + P.getX(I[i + 2])) / 3, z = (P.getZ(I[i]) + P.getZ(I[i + 1]) + P.getZ(I[i + 2])) / 3; L[sector(x, z)].push(I[i], I[i + 1], I[i + 2]); }
  return L.filter(l => l.length).map(l => { const g = new THREE.BufferGeometry(), b = new THREE.Box3(), v = V(); for (const k in G.attributes) g.setAttribute(k, G.attributes[k]); g.setIndex(new THREE.BufferAttribute(new Uint32Array(l), 1)); for (const i of l) b.expandByPoint(v.fromBufferAttribute(P, i)); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); return g; });
}
/* ---------- шейдер домов, дорог, машин и камней ---------- */
const VS = `attribute vec4 aC; attribute float aL; varying vec3 vP, vN; varying vec4 vC; flat varying float vL;
  #ifdef INST
  attribute vec4 iT; uniform vec2 uFade; varying vec3 vO;
  #endif
  void main(){ vec4 p = vec4(position, 1.); vec3 n = normal; vC = aC; vL = aL;
  #ifdef INST
    vO = position*length(instanceMatrix[0].xyz) + iT.w*3.; p = instanceMatrix*p; n = normalize(mat3(instanceMatrix)*n); vC.rgb *= iT.rgb; vec3 o = instanceMatrix[3].xyz; p.xyz = mix(p.xyz, o - vec3(0., .05, 0.), smoothstep(uFade.x*(.5 + .5*iT.w), uFade.y*(.5 + .5*iT.w), distance(cameraPosition, o)));
  #endif
  vP = (modelMatrix*p).xyz; vN = n; gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.); }`;
const FS = OUT_GLSL + `varying vec3 vP, vN; varying vec4 vC; flat varying float vL; uniform highp sampler2DArray uOc, uOn; const float TS[${Object.keys(STREET).length}] = float[](${Object.values(STREET).map(v => v.toFixed(2)).join(', ')});
  #ifdef INST
  varying vec3 vO;
  #endif
  vec4 col(float l, vec2 u) { vec4 c = texture(uOc, vec3(u/TS[int(l)], l)); vec3 a = textureLod(uOc, vec3(.5, .5, l), 9.).rgb; c.rgb = min(c.rgb*c.rgb/max(a*a, vec3(.004)), vec3(3.)); return c; }   // рисунок относительно среднего цвета слоя
  void main(){ vec3 n = normalize(vN), q = n*n, v = normalize(cameraPosition - vP), T, B, alb = vC.rgb; if (!gl_FrontFacing) n = -n; float L = vL + .01, ao = 1., rough = .9; vec2 uv;
  #ifdef INST
    vec3 P = vO;
  #else
    vec3 P = vP;
  #endif
    if (q.y > .6) { uv = P.xz; T = vec3(1., 0., 0.); B = vec3(0., 0., 1.); } else if (q.x > q.z) { uv = P.zy; T = vec3(0., 0., 1.); B = vec3(0., 1., 0.); } else { uv = P.xy; T = vec3(1., 0., 0.); B = vec3(0., 1., 0.); }
    vec3 t = texture2D(uDetail, uv*.07).rgb, t2 = texture2D(uDetail, uv*.31 + .4).rgb; vec3 g = n;
    if (L > 0.) { vec4 c, w; float l = floor(L);
      #ifndef INST
      if (l < .5) { // земля: дёрн, лесная подстилка, голая грязь пятнами
        float k = smoothstep(.42, .60, texture2D(uDetail, uv*.043).b + (t2.b - .5)*.4), m = smoothstep(.50, .64, texture2D(uDetail, uv*.057 + .37).b*.7 + t2.b*.3); c = mix(mix(col(0., uv), col(${STREET_ID.forest}., uv*1.03 + .4), k), col(${STREET_ID.ground}., uv), m); w = mix(texture(uOn, vec3(uv/2.6, 0.)), texture(uOn, vec3(uv/2.2, ${STREET_ID.ground}.)), m); c.rgb *= mix(vec3(1.05, 1.05, .82), vec3(.85, .74, .62), m); }
      else
      #endif
      { c = col(l, uv); w = texture(uOn, vec3(uv/TS[int(l)], l)); }
      alb *= c.rgb; vec2 d = w.xy*2. - 1.; float fd = smoothstep(60., 12., distance(vP, cameraPosition)); n = normalize(n + (T*d.x + B*d.y)*1.25*(.3 + .7*fd)); if (dot(n, v) < 0.) n = g; ao = w.a; rough = w.b;
      #ifndef INST
      float run = texture2D(uDetail, vec2(uv.x*.31, uv.y*.021 + .3)).b*.6 + texture2D(uDetail, vec2(uv.x*1.3, uv.y*.05)).b*.4, wl = 1. - smoothstep(.3, .6, q.y); alb *= mix(vec3(1.), vec3(.50, .47, .42), smoothstep(.50, .64, run)*wl*.75); alb = mix(alb, vec3(.050, .058, .026), smoothstep(1.3, 0., vP.y + (t2.b - .5)*1.6)*wl*.55);
      if (l == ${STREET_ID.metalp}.) { float r = smoothstep(.48, .62, t2.b*.6 + texture2D(uDetail, uv*.9).b*.4); alb = mix(alb, vec3(.12, .055, .026)*(.6 + .8*t2.r), r*.8); rough = mix(.5, .95, r); }
      #endif
    }
    if (L < -3.5) alb *= .03; alb *= .62 + .48*t.r + .30*t2.b; vec3 amb = cube(n)*mix(.5, 1., smoothstep(0., 3., vP.y + step(.7, g.y)*3.))*ao; float wet = uRain*smoothstep(.2, .9, g.y); alb *= 1. - uRain*.35; rough = mix(rough, .25, wet);
    vec3 o = outLight(vP, n, v, alb, amb, 0., vec2(mix(.02, .35, 1. - rough), mix(60., 6., rough)), sunAt(vP, g)); 
    { vec3 r = reflect(-v, n); float f = pow(1. - max(dot(n, v), 0.), 5.), k = L < -3.5 ? 0. : L < -1.5 ? (L < -2.5 ? .035 : .06) + .55*f : (.02 + .6*f)*(1. - rough)*(L > 0. ? .8 : .1) + wet*f*.5; vec3 sk = mix(uHor, uSky, pow(max(r.y, 0.), .45))*mix(.25, 1., smoothstep(-.08, .12, r.y)) + uSunC*pow(max(dot(r, SUND), 0.), 220.)*2.*step(L, -1.5); if (L < -1.5 && L > -2.5) sk *= .35 + .5*step(.55, fract(sin(dot(floor(vec2(vP.x + vP.z, vP.y)/vec2(1.55, 2.85)), vec2(12.9, 78.2)))*437.5)); o = o*(1. - k) + sk*k; }   // стёкла, лак и мокрый камень отражают небо
    o += vC.rgb*vC.a*(L < -3.5 ? uFireC.x*.42 : uGk); gl_FragColor = vec4(outFog(o, vP), 1.); ${HDR_ENCODE} }`;
export class Outskirts {
  constructor(parent, level) {
    const L = STREET_LAMPS.filter(l => l.on); this.L = L; const u = this.u = outUniforms(L); this.group = new THREE.Group(); parent.add(this.group); const add = m => { m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = false; m.layers.enable(1); this.group.add(m); return m; };
    const b = new Builder(51); b.rng = mulberry(5151); b.seg = 1e3; build(b); const g = merge(b), sm = new THREE.ShaderMaterial({ uniforms: u, defines: { NL: L.length }, vertexShader: VS, fragmentShader: FS }); for (const q of slices(g)) add(new THREE.Mesh(q, sm)); this.tris = g.index.count / 3;
    this.flora = new Flora(this.group, u, L.length); this.tris += this.flora.tris; this._stones(new THREE.ShaderMaterial({ uniforms: { ...u, uFade: { value: new THREE.Vector2(9, 15) } }, defines: { NL: L.length, INST: 1 }, vertexShader: VS, fragmentShader: FS }));
    this.fire = new Fire(this.group);
    for (const m of parent.children) if (m.name === 'bark') { m.visible = false; m.userData.noSun = true; }   // старые стволы заменены новыми деревьями
  }
  // Щебень, обломки кирпича, ветки: россыпью по двору, гуще у стен и на грязи
  _stones(mat) {
    const R = mulberry(3131), r = (a, c) => a + (c - a) * R(), F = this.flora, G = (geo, c, l) => { const n = geo.attributes.position.count, C = new Float32Array(n * 4); for (let i = 0; i < n; i++) C.set([...c, 0], i * 4); geo.setAttribute('aC', new THREE.BufferAttribute(C, 4)); geo.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(n).fill(l), 1)); geo.deleteAttribute('uv'); geo.computeBoundingSphere(); geo.computeBoundingBox(); return geo; };
    const rough = (seed, sx, sy, sz) => { const g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position, q = V(); for (let i = 0; i < P.count; i++) { q.fromBufferAttribute(P, i); const k = 1 + .28 * Math.sin(q.x * 3.1 + seed) * Math.sin(q.y * 2.7 + seed * 2) + .16 * Math.sin(q.z * 5.3 + seed * 3); P.setXYZ(i, q.x * k * sx, q.y * k * sy, q.z * k * sz); } g.computeVertexNormals(); g.setIndex([...Array(P.count).keys()]); return g; };
    const brick = new THREE.BoxGeometry(1.6, .9, 1).toNonIndexed(); { const P = brick.attributes.position, q = V(); for (let i = 0; i < P.count; i++) { q.fromBufferAttribute(P, i); const k = q.x > 0 ? .72 + .3 * Math.sin(q.y * 9 + q.z * 5) : 1; P.setX(i, q.x * k); } brick.computeVertexNormals(); brick.setIndex([...Array(P.count).keys()]); }
    const tb = new Builder(9); tb.tube('bark', [[-1, .02, 0], [-.4, .05, .06], [.2, .03, -.05], [1, .04, .10]], .022, 4); tb.tube('bark', [[-.1, .04, .0], [.3, .10, .28]], .013, 3); const tm = tb.meshes.bark, twig = new THREE.BufferGeometry(); twig.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tm.p), 3)); twig.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(tm.n), 3)); twig.setIndex([...tm.i]);
    const kinds = [G(rough(1, 1, .62, .8), [.20, .19, .175], STREET_ID.concrete), G(rough(4, .9, .7, 1.1), [.155, .145, .13], STREET_ID.concrete), G(brick, [.22, .115, .08], STREET_ID.brick), G(twig, [.085, .070, .055], STREET_ID.oakbark)], S = [[], [], [], []], cell = (x, z) => Math.floor((x + 30) / 9) * 1e3 + Math.floor((z + 30) / 9), q = F.q;
    const put = (k, x, z, s) => { const t = r(.75, 1.25); if (x > -9.3 && x < 27.3 && z > -7.4 && z < 22.4 && !(x > -.4 && x < 18.4 && z > -.4 && z < 12.4) && !(Math.abs(x - 9.1) < 1.1 && z > 13)) S[k].push([x, k === 3 ? .002 : s * .12, z, s, R() * 6.28, k === 3 ? 0 : r(-.5, .5), [t, t * r(.95, 1.02), t * r(.9, 1), R()]]); };
    for (let i = 0; i < 3600 * q; i++) { const x = r(-9.3, 27.3), z = r(-7.4, 22.4), m = F.mask(x, z, 1), d = Math.max(-.36 - x, x - 18.36, -.36 - z, z - 12.36), w = Math.exp(-Math.max(d, 0) * 1.6); if (R() < .16 + m * .45 + w * .8) put(R() < .10 + w * .35 ? 2 : R() * 2 | 0, x, z, .007 + Math.pow(R(), 3.2) * (.045 + w * .035)); }
    for (let i = 0; i < 420 * q; i++) { const t = [[-3, 17], [20.5, 21], [24, 14], [-6, 9], [1.5, 22], [16, 22]][R() * 6 | 0], a = R() * 6.28, e = Math.pow(R(), .7) * 4.6; put(3, t[0] + Math.cos(a) * e, t[1] + Math.sin(a) * e, r(.07, .30)); }
    kinds.forEach((g, i) => F.put(g, mat, S[i], cell, { yard: true })); F.count += S.reduce((s, l) => s + l.length, 0);
  }
  // Погода и время: солнце, небо, дымка, фонари, свет у травы
  setEnv(e, level) { outEnv(this.u, e); this.lampK = e.lamps; this.fire.setEnv(e); this.flora.light(level); this._amb(level); }
  _amb(level) { const L = shared.uLamp.value[0], k = L.clone(); L.set(0, 0, 0); level.ambient(24, 3.5, 20, this.u.uA.value); L.copy(k); }
  update(dt, game) { this.fire.update(dt); this.t = (this.t ?? 0) + dt; const u = this.u, f = Math.sin(this.t * 31) > .2 && Math.sin(this.t * 1.7) > .82 ? .25 : 1; outUpdate(u, dt, game); u.uL.value.forEach((v, i) => { v.w = (i === 1 ? f : 1) * (this.lampK ?? 1); }); }
}
