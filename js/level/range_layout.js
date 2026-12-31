// ПОЛИГОН: подвальный тир 14 на 58 метров. Своя геометрия, свои лампы и свой запечённый свет (node tools/lightbake/bake.mjs 80 range).
// Стоит в стороне от здания (x от 100), поэтому планировка миссии его не касается. Огневой рубеж z = 49, стрелять в сторону -Z.
import { Builder } from './builder.js';
import { P } from './props.js';
export const X0 = 100, X1 = 114, Z1 = 58, RH = 3.7, LINE = 49;
export const BOUNDS = { x0: X0 + .3, x1: X1 - .3, z0: 3.6, z1: Z1 - .3 }, SPAWN = { x: 107.2, z: 53.2, yaw: 0 }, AREA = { x0: 98.5, z0: -1.5, nx: 12, nz: 42 };
export const LANES = [101, 103, 105];
// Лампы. Каналы: 1 рубеж, 2 середина, 3 дальняя часть, 6 верстак, 7 фанерная комната, 8 табло над дверью
const tube = (id, ch, x, z) => ({ ch, id, kind: 'tube', x, y: RH - .20, z, r: .07, len: 1.2, dir: [0, -1, 0], cone: -.12, power: 3.4, color: 0xdbe8e8, flicker: 'none' });
export const TUBES = [55.6, 51.4, 45.6, 41, 36.4, 32.6, 28, 21.4, 17.2, 10.4, 5].flatMap((z, i) => [103.5, 110.5].map((x, k) => tube('t' + i + k, i < 2 ? 1 : i < 7 ? 2 : 3, x, z)));
const flood = (id, x, z, dx = 0) => ({ ch: 3, id, kind: 'flood', x, y: RH - .50, z: z - .17, r: .09, dir: [dx, -.36, -.93], cone: .55, power: 9, color: 0xdbe8e8, flicker: 'none' });
export const FLOODS = [flood('f1', 103, 8.6), flood('f2', 107, 8.6), flood('f3', 111, 8.6)];
export const LAMPS = [...TUBES, ...FLOODS,
  { ch: 6, id: 'desk', kind: 'bulb', x: 111.1, y: 1.42, z: 57.1, r: .05, dir: [0, -1, 0], cone: -.25, power: .8, color: 0xffcf94, flicker: 'none' },
  { ch: 7, id: 'bulb', kind: 'bulb', x: 110.4, y: 2.15, z: 9.9, r: .045, power: .9, color: 0xffcf98, flicker: 'none' },
  { ch: 8, id: 'exit', kind: 'panel', x: 104.2, y: 2.45, z: 57.86, r: .1, dir: [0, -.3, -1], cone: -.3, power: .07, color: 0x59ff9a, flicker: 'none' }];
export const MOON = { dir: [0, 1, 0], power: 0, sky: 0, color: 0x000000 };
export const PROBE = { x0: 100.55, y0: .35, z0: .6, d: 1.075, dy: .8, nx: 13, ny: 5, nz: 54 };
export function assembleRange() {
  const b = new Builder(20261225); b.glass = []; b.lamps = {}; b.lamp = () => {}; const C = 'concrete', walk = { co: { walk: true } };
  // коробка тира
  b.solid(X0, -.4, 0, X1, 0, Z1, C, { mat: 'f_concrete', faces: 'Y', dens: 11, co: { slab: true, walk: true } }); b.solid(X0, RH, 0, X1, RH + .4, Z1, C, { mat: 'c_concrete', faces: 'y', dens: 6, co: { slab: true, walk: true } });
  const side = (x0, x1, f) => { b.solid(x0, 0, 0, x1, 1.35, Z1, C, { mat: 'w_paint_green', faces: f, dens: 10 }); b.solid(x0, 1.35, 0, x1, RH, Z1, C, { mat: 'w_plaster', faces: f, dens: 10 }); }; side(X0 - .4, X0, 'X'); side(X1, X1 + .4, 'x');
  b.solid(X0 - .4, 0, Z1, X1 + .4, 1.35, Z1 + .4, C, { mat: 'w_paint_green', faces: 'z', dens: 14 }); b.solid(X0 - .4, 1.35, Z1, X1 + .4, RH, Z1 + .4, C, { mat: 'w_plaster', faces: 'z', dens: 14 }); b.solid(X0 - .4, 0, -.4, X1 + .4, RH, 0, C, { mat: 'w_concrete', faces: 'Z', dens: 8 });
  for (let z = 8; z < 58; z += 8) { for (const [a, c] of [[X0, X0 + .32], [X1 - .32, X1]]) b.solid(a, 0, z - .26, c, RH, z + .26, C, { mat: 'w_concrete', faces: 'xXzZ', dens: 10 }); b.solid(X0 + .32, RH - .36, z - .2, X1 - .32, RH, z + .2, C, { mat: 'c_concrete', faces: 'yzZ', dens: 7, ...walk }); }
  // пулеулавливатель: вал из песка у дальней стены
  for (let i = 0; i < 10; i++) b.extrude('dirt', [[.02, 0], [3.1, 0], [2.4, .75], [1.55, 1.55], [.75, 2.35], [.02, 2.7]].map(([z, y], k) => [z + (k && k < 5 ? Math.sin(i * 2.1 + k) * .05 : 0), y]), X0 + i * 1.4, X0 + (i + 1) * 1.4, { c: 0 });
  for (const [z, h] of [[2.7, .5], [2.0, 1.15], [1.2, 1.9], [.4, 2.6]]) b.collide(107, h / 2, z, 14, h, .8, 'dirt'); for (let i = 0; i < 9; i++) for (let k = 0; k < 2; k++) if (!(k && i % 3 === 1)) b.box('sandbag', X0 + 1.1 + i * 1.45 + k * .3, .12 + k * .21, 3.42 + b.r(-.05, .05), .62, .22, .34, { c: .085, seg: .16, ry: b.r(-.12, .12) }); b.collide(107, .22, 3.42, 13.2, .44, .36, 'dirt', { low: true });
  // лампы, короба, кабели
  for (const l of TUBES) b.at(l.x, RH, l.z, 0, () => { b.box('paintwhite', 0, -.05, 0, 1.38, .08, .2, { c: .01 }); for (const s of [-1, 1]) b.cyl('glow_tube' + l.ch, 0, -.115, s * .05, .013, .013, 1.22, { rz: Math.PI / 2, seg: 8 }); for (const s of [-1, 1]) b.box('plasticgrey', s * .64, -.115, 0, .03, .05, .16, { c: .004 }); });
  for (const l of FLOODS) b.at(l.x, l.y + .08, l.z + .17, 0, () => { b.push(0, 0, 0, 0, .36); b.box('metaldark', 0, 0, .06, .34, .26, .1, { c: .012 }); b.box('glow_halogen', 0, 0, .006, .27, .19, .008, { c: 0 }); b.pop(); b.cyl('metaldark', 0, .22, .07, .014, .014, .4, { seg: 8 }); });
  for (const x of [X0 + .22, X1 - .22]) b.box('galv', x, RH - .42, 29, .28, .3, 57.2, { c: .006, seg: 1.4 }); b.tube('metal', [[107, RH - .1, .3], [107, RH - .1, 57.6]], .02, 6); for (let z = 2; z < 57; z += 4) b.box('metaldark', 107, RH - .07, z, .1, .1, .03, { c: .004 });
  // щиты под потолком закрывают лампы от пуль
  for (const z of [46.6, 38.6, 30.9, 15.4]) { b.push(107, RH - .30, z, 0, -.5); b.box('woodpale', 0, 0, 0, 13.2, .5, .06, { c: .006, seg: .5 }); b.pop(); }
  // огневой рубеж: перегородки и стойки трёх галерей
  for (let i = 0; i < 4; i++) { const x = X0 + .06 + i * 2; b.box('woodpale', x, 1.02, LINE + .52, .05, 2.04, 1.5, { c: .006, seg: .25 }); b.box('paintgrey', x, 1.02, LINE - .24, .07, 2.04, .05, { c: .006 }); b.box('paintgrey', x, 1.02, LINE + 1.28, .07, 2.04, .05, { c: .006 }); b.collide(x, 1.02, LINE + .52, .07, 2.04, 1.56, 'wood', { structure: true }); }
  for (const x of LANES) { b.box('planks', x + .06, .97, LINE - .02, 1.92, .05, .46, { c: .008 }); b.box('paintgrey', x + .06, .55, LINE - .18, 1.92, .8, .04, { c: .005 }); b.box('rubber', x + .06, .999, LINE + .02, 1.1, .008, .34, { c: 0 }); b.collide(x + .06, .5, LINE - .02, 1.94, 1.0, .46, 'wood', { low: true }); b.tube('metal', [[x, RH - .2, LINE - .6], [x, RH - .2, 4.4]], .011, 6); }
  b.box('paintred', 111, .002, LINE - .1, 5.8, .004, .1, { c: 0 }); for (let i = 0; i < 24; i++) if (i % 2) b.box('paintred', 108.2 + i * .24, .002, LINE + .1, .12, .004, .1, { c: 0 });
  // верстак со снаряжением у входа, шкафы, ящики
  b.at(111.6, 0, 57.2, Math.PI, () => { P.workbench(b); b.collide(0, .43, 0, 2.2, .88, .7, 'wood', { low: true }); b.push(.5, .875, .05, 0); P.desklamp(b); b.pop(); b.at(0, 1.72, -.33, 0, () => P.toolboard(b)); b.at(-.45, .24, 0, .1, () => P.ammoBox(b)); b.at(.1, .24, .02, -.2, () => P.ammoBox(b)); }); for (const [x, z, ry] of [[109.7, 57.3, .1], [109.25, 57.25, -.3], [109.5, 57.28, .2]]) b.at(x, x === 109.5 ? .23 : 0, z, ry, () => P.ammoBox(b)); b.collide(109.5, .22, 57.27, .9, .44, .3, 'metal', { low: true });
  b.at(113.72, 0, 54.6, -Math.PI / 2, () => P.locker(b, { n: 5, open: 2 })); b.at(113.6, 0, 51.6, -Math.PI / 2, () => P.shelf(b, { w: 1.8, h: 2 })); b.at(100.6, 0, 56.9, .2, () => P.crate(b, { w: .9, h: .55, d: .6 })); b.at(100.62, .55, 56.95, -.1, () => P.crate(b, { w: .7, h: .4, d: .5 })); b.at(101.6, 0, 57.4, 0, () => P.extinguisher(b)); b.at(102.4, 0, 57.35, Math.PI, () => { P.table(b, { w: 1.1, d: .5, h: .45, m: 'woodpale' }); });
  // железная дверь выхода (закрыта)
  b.at(104.2, 0, Z1, Math.PI, () => { b.box('paintgrey', 0, 1.06, .02, 1.12, 2.16, .05, { c: .006 }); b.box('steelgrey', 0, 1.04, .05, .98, 2.05, .04, { c: .01 }); for (const y of [.35, 1.05, 1.75]) b.box('steelgrey', 0, y, .075, .86, .05, .02, { c: .006 }); b.cyl('metal', .38, 1.02, .11, .012, .012, .16, { rz: Math.PI / 2, seg: 8 }); b.box('plasticgrey', 0, 2.45, .03, .44, .2, .06, { c: .01 }); b.box('glow_exit', 0, 2.45, .064, .39, .15, .006, { c: 0 }); });
  // правая сторона: стол с бутылками, фанерные укрытия для движущихся мишеней, бочки
  b.at(109.4, 0, 42, 0, () => P.table(b, { w: 1.8, d: .5, h: .9, m: 'planks' })); const ply = (x, z, w, h = 2.05, ry = 0) => b.at(x, 0, z, ry, () => { b.box('woodpale', 0, h / 2, 0, w, h, .03, { c: .003, seg: .28 }); for (const s of [-1, 0, 1]) b.box('planks', s * (w / 2 - .05), h / 2, -.05, .08, h, .06, { c: .004 }); for (const s of [-1, 1]) b.box('planks', s * (w / 2 - .05), .03, -.32, .07, .06, .7, { c: .004 }); b.collide(0, h / 2, -.02, w, h, .05, 'wood', { structure: true }); });
  ply(107.9, 38.3, 1.3); ply(113.05, 38.3, 1.3); ply(101.0, 22.6, 1.6); ply(107.3, 22.9, 1.1, 1.25); ply(113.0, 22.6, 1.6); for (const [x, z, m] of [[104.2, 26.8, 'rust'], [104.75, 26.9, 'paintgreen'], [112.9, 32.4, 'rust']]) b.at(x, 0, z, 0, () => P.barrel(b, { m }));
  b.at(108.6, 0, 26.4, .1, () => P.crate(b, { w: 1, h: .8, d: .7 })); b.at(112.6, 0, 26.2, -.2, () => P.crate(b, { w: 1.1, h: 1.0, d: .7 })); b.at(101.1, 0, 32.6, .3, () => P.crate(b, { w: .8, h: .6, d: .6 })); for (let i = 0; i < 3; i++) b.at(101.0 + i * .03, i * .19, 41.4, i, () => P.tire(b)); b.collide(101.0, .28, 41.4, .6, .56, .6, 'fabric', { low: true });
  // фанерная комната: тонкие стены, вход без двери и окно. Пригодится и для гранат
  const S = (x0, x1, z, open) => { let u = x0; for (const o of [...open, null]) { const l = o ? o[0] : x1; if (l > u) { const w = l - u, x = (u + l) / 2; b.box('woodpale', x, 1.15, z, w, 2.3, .035, { c: .003, seg: .3 }); b.collide(x, 1.15, z, w, 2.3, .05, 'wood', { structure: true }); for (let q = u + .04; q <= l; q += Math.max(.5, w)) b.box('planks', Math.min(q, l - .04), 1.15, z - .055, .07, 2.3, .07, { c: .004 }); } if (o) { const w = o[1] - o[0], x = (o[0] + o[1]) / 2; for (const [y0, y1] of [[0, o[2]], [o[3], 2.3]]) if (y1 - y0 > .02) { b.box('woodpale', x, (y0 + y1) / 2, z, w, y1 - y0, .035, { c: .003 }); b.collide(x, (y0 + y1) / 2, z, w, y1 - y0, .05, 'wood', { structure: true }); } u = o[1]; } } };
  S(107.6, 113.4, 13.0, [[108.8, 109.75, 0, 2.05], [111.2, 112.3, .95, 1.75]]); S(107.6, 113.4, 7.0, []); for (const x of [107.6, 113.4]) { b.box('woodpale', x, 1.15, 10, .035, 2.3, 6, { c: .003, seg: .3 }); b.collide(x, 1.15, 10, .05, 2.3, 6, 'wood', { structure: true }); for (let z = 7.1; z < 13; z += 1.45) b.box('planks', x + (x < 110 ? .055 : -.055), 1.15, z, .07, 2.3, .07, { c: .004 }); }
  b.box('planks', 110.5, 2.33, 10, 5.9, .06, .1, { c: .004 }); b.tube('black', [[110.4, 2.33, 9.9], [110.4, 2.24, 9.9]], .006, 6); b.cyl('plasticblack', 110.4, 2.22, 9.9, .02, .025, .07, { seg: 10 }); b.sphere('glow_bulb', 110.4, 2.15, 9.9, .036, { seg: 12 }); b.at(112.6, 0, 8.0, 0, () => P.table(b, { w: 1.1, d: .6 })); b.at(108.4, 0, 8.3, .6, () => P.chair(b)); b.at(108.3, 0, 11.9, 0, () => P.crate(b, { w: .7, h: .5, d: .5 }));
  // рама с гонгами
  b.at(102.2, 0, 8.6, 0, () => { for (const x of [-1.05, 1.05]) { b.tube('rust', [[x, 0, .4], [x, 1.75, 0], [x, 0, -.4]], .025, 7); } b.tube('rust', [[-1.1, 1.75, 0], [1.1, 1.75, 0]], .025, 7); });
  b.faces({ bare: true }); b.pack(1024); return b;
}
export const RANGE = { id: 'range', dir: 'range/', assemble: assembleRange, LAMPS, MOON, PROBE, DOORS: [], area: AREA, gain: 1.6, fog: .3, oneFloor: true, zoneOf: () => 'range' };
