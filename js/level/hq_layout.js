// ЗДАНИЕ «ОФИС», верхний этаж: только геометрия, мебель, свет и текстуры. Координаты этажа: x вправо, y плана -> z мира.
// Свет запекается: node tools/lightbake/bake.mjs 24 hq
import { Builder } from './builder.js';
import { T0 } from './tower_layout.js';
export const X0 = 400, Z0 = 0, H = 3, HH = 4, RISE = .17, STEPS = 8, RUN = .28;
const WX = x => X0 + x, T = .1, DW = 1.1, DH = 2.2;
// id, x, z, ширина, глубина, высота, пол, стены, потолок
const R = (id, name, x, z, w, d, h, floor, wall, ceil) => ({ id, name, x0: x, z0: z, x1: x + w, z1: z + d, h, floor: 'hq_' + floor, wall: 'hq_' + wall, ceil: 'hq_' + ceil });
export const ROOMS = [
  R('A', 'Лестница с крыши', 0, 0, 5, 5, H + STEPS * RISE, 'stepA', 'brickA', 'ceilConc'),
  R('R1', 'Приёмная', 5, 0, 10, 7, H, 'herring', 'plaster', 'ceilTile'),
  R('R2', 'Опенспейс', 0, 7, 15, 10, HH, 'carpetTile', 'paintSage', 'ceilTile'),
  R('R3', 'Коридор', 15, 10.5, 7, 3, H, 'linoBlue', 'corrWall', 'ceilTile'),
  R('R3b', 'Коридор', 19, 13.5, 3, 8.5, H, 'linoBlue', 'corrWall', 'ceilTile'),
  R('R4', 'Зал', 10, 22, 18, 8, HH, 'checker', 'paintBlue', 'ceilConc'),
  R('R5', 'Склад-лабиринт', 28, 21, 14, 10, H, 'concFloor', 'block', 'ceilConc'),
  R('B', 'Лестница вниз', 33, 16, 5, 5, H, 'stepB', 'boardB', 'ceilConc'),
];
export const room = id => ROOMS.find(r => r.id === id);
// двери на пути: комнаты, x, z, v (стена вдоль Z), куда открывается (+1/-1), вид
const PATH = [['A', 'R1', 5, 2.5, 1, 1, 'hqwood'], ['R1', 'R2', 10, 7, 0, 1, 'hqwood'], ['R2', 'R3', 15, 12, 1, 1, 'hqwood'], ['R3b', 'R4', 20.5, 22, 0, 1, 'hqwood'], ['R4', 'R5', 28, 26, 1, 1, 'hqsteel'], ['R5', 'B', 35.5, 21, 0, -1, 'hqsteel']];
export const DOORS = PATH.map(([a, c, x, z, v, sw, look]) => ({ id: `${a}-${c}`.replace('R3b', 'R3'), rooms: [a, c], x, z, y: 0, ax: v ? 'z' : 'x', c: v ? WX(x) : z, at: v ? z : WX(x), w: DW, h: DH, hinge: -1, swing: sw, open: 0, m: 'metal', look }));
// служебные (закрытые) двери: комната, стена n/s/w/e, координата вдоль стены, вид
const FAKE = [['R1', 'e', 3.5, 'hq_doorWood'], ['R2', 's', 5, 'hq_doorWood'], ['R4', 'n', 13, 'hq_doorSteel'], ['R5', 'e', 26, 'hq_doorSteel']];
// окна: комната, стена, от, до, чем прикрыто, канал света
export const WIN = [['R2', 'w', 8, 10, 'blinds', 2], ['R2', 'w', 11, 13, 'curtain', 2], ['R2', 'w', 14, 16, 'blinds', 2], ['R4', 's', 12, 15, 'curtain', 3], ['R4', 's', 17, 20, 'blinds', 3], ['R4', 's', 22, 25, 'curtain', 3]];
export const QTE_SPOT = [WX(40.9), 0, 22.1];   // свободная площадка 2×2 м в лабиринте под будущую сцену
export const SPAWN = { x: WX(.8), y: STEPS * RISE, z: 2.5, yaw: -90 }, BOUNDS = { x0: X0 + .2, x1: X0 + 41.8, z0: .2, z1: 30.8 };
/* ---------- лестницы ---------- */
const FZ = 1.4, BX0 = 34.4, FW = 2.2, AX = 1.4, BZ = 19.6, FL = STEPS * RUN;
export function ground(x, z) {
  const u = x - X0;
  if (u < 5 && z < 5 && u >= -1) return u <= AX ? STEPS * RISE : u < AX + FL ? RISE * (STEPS - Math.ceil((u - AX) / RUN)) : 0;
  if (u >= 33 && u < 38 && z >= 16 && z < 21) return z >= BZ ? 0 : z > BZ - FL ? -RISE * Math.ceil((BZ - z) / RUN) : -RISE * STEPS;
  return 0;
}
export const roomAt = (x, z) => ROOMS.find(r => x - X0 >= r.x0 && x - X0 < r.x1 && z >= r.z0 && z < r.z1);
export const zoneOf = (x, y, z) => (roomAt(x, z)?.id ?? 'out').replace('R3b', 'R3');

/* ---------- свет ---------- */
export const LAMPS = [];
const MOON = { dir: [0, 1, 0], power: 0, sky: 0, glow: 0, color: 0x000000 };
export const PROBE = { x0: X0 + .45, y0: .35, z0: .45, d: 1.25, dy: .9, nx: 35, ny: 5, nz: 26 };
let lampN = 0;
// настенный аварийный светильник: литой корпус, выпуклый плафон, проволочная решётка. +Z от стены
function redLamp(b, x, y, z, ry, power = RED) {
  const n = lampN++, nx = Math.sin(ry), nz = Math.cos(ry);
  b.at(x, y, z, ry, () => {
    b.box('metaldark', 0, 0, .025, .34, .17, .05, { c: .014 }); b.cyl('plasticgrey', 0, 0, .06, .075, .085, .03, { rx: Math.PI / 2, seg: 14 });
    b.push(0, 0, .085); b.sphere('hq_lens1', 0, 0, 0, .055, { seg: 14 }); b.pop();
    for (const u of [-.05, 0, .05]) b.tube('metaldark', [[u, -.085, .06], [u, -.05, .14], [u, 0, .16], [u, .05, .14], [u, .085, .06]], .005, 5);
    b.tube('metaldark', [[-.09, 0, .07], [-.05, 0, .14], [0, 0, .162], [.05, 0, .14], [.09, 0, .07]], .005, 5);
    b.tube('plasticblack', [[.12, .08, .012], [.12, .42, .012]], .011, 6);
  });
  // len < 0 — дальность света в метрах: красное только пятнами
  LAMPS.push({ ch: 1, id: 'red' + n, kind: 'panel', x: x + nx * .3, y: y - .06, z: z + nz * .3, r: .08, len: -3.8, dir: [nx * .35, -.94, nz * .35], cone: -.5, power, color: 0xff2a14, flicker: 'none' });
}
// яркости источников (правятся здесь; в игре группы регулируются ползунками в паузе)
export const RED = 2.0, WINDOW = .2, BEAM = .1, FILL = .36, DEBUG = 2.4;
const lamp = (ch, id, x, y, z, dir, cone, power, color, r = .2) => LAMPS.push({ ch, id, kind: 'panel', x, y, z, r, dir, cone, power, color, flicker: 'none' });
// стена комнаты: точка на внутренней грани и поворот «лицом в комнату»
const onWall = (r, s, u) => s === 'n' ? [WX(u), r.z0 + T, 0] : s === 's' ? [WX(u), r.z1 - T, Math.PI] : s === 'w' ? [WX(r.x0 + T), u, Math.PI / 2] : [WX(r.x1 - T), u, -Math.PI / 2];

/* ---------- мебель ---------- */
const F = {
  // стойки, тумбы и шкафы 1.0-1.2 м: укрытия
  counter(b, w) { b.box('t_walnut', 0, .53, 0, w, 1.06, .5, { c: .012 }); b.box('t_marble', 0, 1.085, .04, w + .08, .05, .62, { c: .01 }); for (let u = -w / 2 + .3; u < w / 2; u += .6) b.box('black', u, .55, .253, .012, .9, .004, { c: 0 }); b.box('metaldark', 0, .06, .255, w, .12, .01, { c: 0 }); b.collide(0, .56, 0, w, 1.12, .55, 'wood', { low: true }); },
  files(b, n) { const w = n * .48; b.box('t_steel', 0, .575, 0, w, 1.15, .5, { c: .008 }); for (let i = 0; i < n; i++) { const u = -w / 2 + .24 + i * .48; for (let j = 0; j < 4; j++) { const y = .17 + j * .275; b.box('plasticgrey', u, y, .254, .43, .25, .012, { c: .004 }); b.box('metal', u, y + .06, .268, .14, .018, .018, { c: .004 }); b.box('paper', u, y - .02, .262, .09, .05, .002, { c: 0 }); } } b.box('t_walnut', 0, 1.165, 0, w + .04, .03, .54, { c: .006 }); b.collide(0, .59, 0, w, 1.18, .52, 'metal', { low: true }); },
  sideboard(b, w) { b.box('t_walnut', 0, .56, 0, w, .88, .48, { c: .012 }); for (const u of [-w / 2 + .1, w / 2 - .1]) for (const v of [-.18, .18]) b.cyl('metaldark', u, .06, v, .018, .018, .12, { seg: 8 }); const n = Math.round(w / .5); for (let i = 0; i < n; i++) { const u = -w / 2 + (i + .5) * w / n; b.box('t_walnut', u, .56, .247, w / n - .02, .82, .012, { c: .004 }); b.box('brass', u + w / n * .3, .62, .262, .018, .12, .018, { c: .004 }); } b.box('t_marble', 0, 1.02, 0, w + .04, .04, .52, { c: .008 }); b.collide(0, .52, 0, w, 1.04, .5, 'wood', { low: true }); },
  pillar(b, m) { b.box(m, 0, .65, 0, .6, 1.3, .6, { c: .02 }); b.box('t_steel', 0, .07, 0, .66, .14, .66, { c: .01 }); b.box('t_steel', 0, 1.31, 0, .66, .04, .66, { c: .008 }); b.collide(0, .66, 0, .6, 1.32, .6, 'concrete', { low: true }); },
  column(b, h, m) { b.box(m, 0, h / 2, 0, .5, h, .5, { c: .02 }); b.box('t_steel', 0, .09, 0, .56, .18, .56, { c: .01 }); b.box('t_steel', 0, h - .09, 0, .56, .18, .56, { c: .01 }); b.collide(0, h / 2, 0, .52, h, .52, 'concrete'); },
  crates(b, R) { for (const [u, y, v] of [[-.32, 0, 0], [.32, 0, 0], [-.3, .55, .02]]) { b.push(u, y, v, R() * .12 - .06); b.box('planks', 0, .27, 0, .6, .54, .6, { c: .006 }); for (const s of [-1, 1]) { b.box('woodpale', 0, .27 + s * .23, .302, .6, .07, .02, { c: .003 }); b.box('woodpale', s * .265, .27, .302, .07, .54, .02, { c: .003 }); } b.box('woodpale', 0, .27, .304, .07, .66, .016, { c: 0, rz: .83 }); b.pop(); } b.collide(0, .54, 0, 1.24, 1.08, .62, 'wood', { low: true }); },
  shelves(b, R, w) { for (const u of [-w / 2, 0, w / 2]) for (const v of [-.24, .24]) b.box('t_steel', u, 1.15, v, .04, 2.3, .04, { c: 0 }); for (const y of [.15, .8, 1.45, 2.1]) { b.box('galv', 0, y, 0, w, .03, .52, { c: .003 }); for (let u = -w / 2 + .3; u < w / 2 - .2; u += .55) if (R() < .75) { const hh = .22 + R() * .3; b.box(R() < .7 ? 'cardboard' : 'plasticblue', u, y + .02 + hh / 2, R() * .06 - .03, .34 + R() * .14, hh, .38, { c: .008, ry: R() * .2 - .1 }); } } b.collide(0, 1.15, 0, w + .05, 2.3, .54, 'metal'); },
  lockers(b, n, h = 1.95) { const w = n * .4; b.box('paintgrey', 0, h / 2, 0, w, h, .5, { c: .008 }); for (let i = 0; i < n; i++) { const u = -w / 2 + .2 + i * .4; for (const s of [1, -1]) { b.box('steelgrey', u, h / 2 + .03, s * .254, .37, h - .14, .01, { c: .003 }); for (let k = 0; k < 4; k++) b.box('black', u, h - .2 - k * .04, s * .262, .2, .012, .004, { c: 0 }); b.box('metal', u + .12, h * .5, s * .266, .02, .09, .018, { c: .004 }); } } b.collide(0, h / 2, 0, w, h, .52, 'metal', h < 1.3 ? { low: true } : {}); },
  coats(b, R) { for (const u of [-.9, .9]) { b.cyl('metaldark', u, .85, 0, .022, .022, 1.7, { seg: 8 }); b.box('metaldark', u, .02, 0, .06, .04, .5, { c: 0 }); } b.tube('metal', [[-.9, 1.68, 0], [.9, 1.68, 0]], .016, 8); for (let u = -.7; u < .75; u += .28) if (R() < .8) { const m = ['fabricgrey', 'fabricblue', 'black', 'fabricgreen'][R() * 4 | 0]; b.box(m, u, 1.22, 0, .12, .8, .42, { c: .05 }); b.box(m, u, 1.6, 0, .1, .1, .5, { c: .04 }); b.tube('metal', [[u, 1.63, 0], [u, 1.7, 0]], .005, 4); } b.collide(0, .9, 0, 1.85, 1.7, .5, 'fabric'); },
  pod(b, R) { // четыре рабочих места крест-накрест с перегородками 1.15 м
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.push(sx * .78, 0, sz * .43, sz > 0 ? 0 : Math.PI); T0.desk(b, 1.45, .72); b.at(0, .745, -.16, R() * .3 - .15, () => T0.mon(b)); b.box('plasticblack', .05, .755, .15, .42, .015, .14, { c: .002 }); b.box('paper', -.45, .752, .1, .2, .006, .28, { c: 0 }); b.at(R() * .2 - .1, 0, .62, Math.PI + R() * .8 - .4, () => T0.ochair(b)); b.pop(); }
    b.box('t_felt', 0, .86, 0, 3.1, .58, .05, { c: .012 }); b.box('t_alu', 0, 1.16, 0, 3.12, .025, .065, { c: .004 }); for (const sx of [-1.55, 0, 1.55]) b.box('t_felt', sx, .86, 0, .05, .58, 1.55, { c: .012 }); b.collide(0, .57, 0, 3.15, 1.15, 1.6, 'wood', { low: true }); },
  table(b, w, d, R) { b.box('t_walnut', 0, .74, 0, w, .05, d, { c: .016 }); for (const u of [-w / 2 + .5, w / 2 - .5]) { b.box('metaldark', u, .37, 0, .1, .72, .5, { c: .01 }); b.box('metaldark', u, .02, 0, .5, .04, .7, { c: .008 }); } for (let u = -w / 2 + .45; u < w / 2; u += .85) for (const s of [-1, 1]) b.at(u, 0, s * (d / 2 + .12), (s > 0 ? Math.PI : 0) + R() * .5 - .25, () => T0.ochair(b)); b.box('paper', .3, .77, .1, .3, .008, .22, { c: 0 }); b.collide(0, .39, 0, w, .78, d, 'wood', { low: true }); },
  vitrine(b) { b.box('t_walnut', 0, .45, 0, 1.3, .9, .6, { c: .014 }); b.box('t_felt', 0, .91, 0, 1.22, .02, .52, { c: 0 }); for (const u of [-.63, .63]) for (const v of [-.28, .28]) b.box('brass', u, 1.04, v, .02, .28, .02, { c: .003 }); for (const v of [-.28, .28]) b.box('brass', 0, 1.18, v, 1.28, .02, .02, { c: .003 }); for (const u of [-.63, .63]) b.box('brass', u, 1.18, 0, .02, .02, .58, { c: .003 }); b.lathe('brass', -.25, .92, 0, [[.001, 0], [.09, 0], [.04, .05], [.08, .18], [.001, .19]], { seg: 14 }); b.box('ceramic', .28, .96, 0, .22, .08, .18, { c: .02 }); b.collide(0, .6, 0, 1.3, 1.2, .6, 'wood', { low: true }); },
  bigShelf(b, R) { const w = 3; for (const u of [-1.47, 0, 1.47]) for (const v of [-.37, .37]) b.box('t_steel', u, 1.1, v, .06, 2.2, .06, { c: 0 }); for (const y of [.08, .62, 1.16, 1.7, 2.18]) { b.box('galv', 0, y, 0, w, .04, .8, { c: .004 }); if (y < 2) for (let u = -1.22; u < 1.3; u += .49) { const hh = .34 + R() * .15; b.box(R() < .75 ? 'cardboard' : 'plasticblue', u, y + .02 + hh / 2, R() * .04 - .02, .44, hh, .68, { c: .008, ry: R() * .08 - .04 }); } } b.collide(0, 1.1, 0, w, 2.2, .8, 'metal'); },
  tallRack(b, w) { const n = Math.round(w / .53), q = w / n; for (let i = 0; i < n; i++) { const u = -w / 2 + q / 2 + i * q; b.box('metaldark', u, 1, 0, q - .02, 2, .78, { c: .01 }); for (const s of [1, -1]) for (let k = 0; k < 11; k++) { const y = .18 + k * .165; b.box('steelgrey', u, y, s * .392, q - .12, .14, .012, { c: .003 }); for (let e = 0; e < 4; e++) b.box('black', u - .12 + e * .06, y, s * .4, .035, .08, .004, { c: 0 }); } } b.box('t_steel', 0, 2.015, 0, w, .03, .8, { c: .006 }); b.collide(0, 1, 0, w, 2, .8, 'metal'); },
  bigCrate(b, R) { b.box('planks', 0, .5, 0, .96, .96, .96, { c: .008 }); for (const s of [-1, 1]) { for (const y of [.06, .94]) { b.box('woodpale', 0, y, s * .49, 1, .11, .025, { c: .003 }); b.box('woodpale', s * .49, y, 0, .025, .11, 1, { c: .003 }); } for (const t of [-1, 1]) b.box('woodpale', s * .44, .5, t * .49, .11, .8, .025, { c: .003 }); } b.collide(0, .5, 0, 1, 1, 1, 'wood', { low: true }); },
  pallet(b, R) { for (const v of [-.25, 0, .25]) b.box('planks', 0, .05, v, 1.2, .1, .09, { c: .004 }); for (let u = -.52; u < .6; u += .21) b.box('woodpale', u, .115, 0, .17, .022, .6, { c: .003 }); for (const [u, y] of [[-.3, .36], [.29, .36], [-.05, .82]]) b.box('cardboard', u, y, R() * .04, .54, .46, .52, { c: .01, ry: R() * .12 - .06 }); b.collide(0, .53, 0, 1.2, 1.06, .6, 'wood', { low: true }); },
  vending(b) { b.box('t_steel', 0, .93, 0, .9, 1.86, .7, { c: .02 }); b.box('black', -.12, 1.15, .352, .56, 1.2, .012, { c: .004 }); for (let j = 0; j < 4; j++) { b.box('t_alu', -.12, .66 + j * .29, .362, .56, .015, .02, { c: 0 }); for (let i = 0; i < 5; i++) b.cyl((i + j) % 3 === 0 ? 'plasticblue' : (i + j) % 3 === 1 ? 'brass' : 'paintwhite', -.34 + i * .11, .75 + j * .29, .365, .032, .032, .15, { seg: 10 }); } b.box('plasticgrey', .3, 1.2, .356, .16, .5, .016, { c: .006 }); b.box('black', -.12, .3, .355, .5, .2, .016, { c: .006 }); b.collide(0, .93, 0, .9, 1.86, .72, 'metal'); },
  bench(b) { T0.bench(b); b.collide(0, .25, 0, 1.6, .5, .4, 'wood', { low: true }); },
  desks(b, R) { // два стола спинками друг к другу с перегородкой 1.2 м
    for (const s of [-1, 1]) { b.push(0, 0, s * .42, s > 0 ? 0 : Math.PI); T0.desk(b, 1.6, .74); b.at(0, .745, -.17, R() * .2 - .1, () => T0.mon(b)); b.box('plasticblack', .05, .755, .15, .42, .015, .14, { c: .002 }); b.at(R() * .2 - .1, 0, .6, Math.PI + R() * .6 - .3, () => T0.ochair(b)); b.pop(); }
    b.box('t_felt', 0, .89, 0, 1.7, .6, .05, { c: .012 }); b.box('t_alu', 0, 1.2, 0, 1.72, .025, .065, { c: .004 }); b.collide(0, .6, 0, 1.7, 1.2, 1.6, 'wood', { low: true }); },
  deskCover(b, R) { T0.desk(b, 1.6, .74); b.box('t_walnut', 0, .48, -.34, 1.56, .5, .03, { c: .006 }); b.at(.3, .745, -.15, R() * .3 - .15, () => T0.mon(b)); b.box('cardboard', -.5, .86, 0, .36, .22, .3, { c: .008 }); b.collide(0, .48, 0, 1.6, .96, .76, 'wood', { low: true }); },
  screen(b, w) { for (const u of [-w / 2, 0, w / 2]) { b.box('t_alu', u, .65, 0, .05, 1.3, .06, { c: .006 }); b.box('metaldark', u, .02, 0, .07, .04, .5, { c: 0 }); } for (const u of [-w / 4, w / 4]) b.box('t_felt', u, .71, 0, w / 2 - .05, 1.1, .05, { c: .012 }); b.box('t_alu', 0, 1.29, 0, w + .05, .03, .07, { c: .004 }); b.collide(0, .65, 0, w + .06, 1.3, .14, 'wood', { low: true }); },
  bar(b, w) { b.box('t_walnut', 0, .53, 0, w, 1.06, .46, { c: .012 }); b.box('t_marble', 0, 1.085, .03, w + .1, .05, .6, { c: .01 }); for (let u = -w / 2 + .12; u < w / 2; u += .16) b.box('woodpale', u, .55, .236, .05, .96, .012, { c: .003 }); b.tube('brass', [[-w / 2, .18, .34], [w / 2, .18, .34]], .022, 8); for (const u of [-w / 2 + .15, w / 2 - .15]) b.tube('brass', [[u, .18, .23], [u, .18, .34]], .014, 6); b.collide(0, .56, 0, w, 1.12, .56, 'wood', { low: true }); },
  racks(b, n) { const w = n * .62; for (let i = 0; i < n; i++) { const u = -w / 2 + .31 + i * .62; b.box('metaldark', u, .63, 0, .6, 1.26, .7, { c: .01 }); for (const s of [1, -1]) { for (let k = 0; k < 7; k++) { const y = .16 + k * .155; b.box('steelgrey', u, y, s * .352, .5, .13, .012, { c: .003 }); for (let q = 0; q < 5; q++) b.box('black', u - .17 + q * .06, y, s * .36, .035, .07, .004, { c: 0 }); b.box('metal', u + .2, y, s * .364, .04, .02, .012, { c: .003 }); } } } b.box('t_steel', 0, 1.275, 0, w + .03, .03, .74, { c: .006 }); b.collide(0, .65, 0, w, 1.3, .72, 'metal', { low: true }); },
  lowShelf(b, R, w) { for (const u of [-w / 2, 0, w / 2]) for (const v of [-.24, .24]) b.box('t_steel', u, .65, v, .045, 1.3, .045, { c: 0 }); for (const y of [.1, .7, 1.28]) { b.box('galv', 0, y, 0, w, .035, .52, { c: .003 }); if (y < 1) for (let u = -w / 2 + .3; u < w / 2 - .2; u += .52) { const hh = .3 + R() * .22; b.box(R() < .7 ? 'cardboard' : 'plasticblue', u, y + .02 + hh / 2, R() * .06 - .03, .4 + R() * .08, hh, .4, { c: .008, ry: R() * .16 - .08 }); } } b.collide(0, .65, 0, w + .05, 1.3, .54, 'metal', { low: true }); },
};
const COL = (b, u, y, v, w, h, d, m) => b.collide(u, y, v, w, h, d, m, { low: true });

function furnish(b, R) {
  const at = (x, z, ry, fn) => b.group({ kind: 'item', level: 0 }, () => b.at(WX(x), 0, z, ry, fn)), P = Math.PI;
  const sofa = x => { at(x, .65, 0, () => { T0.sofa(b, 2.0); COL(b, 0, .45, 0, 2.0, .9, .9, 'fabric'); }); };
  const plant = (x, z, h = 1.1) => at(x, z, 0, () => { T0.plant(b, R, h); COL(b, 0, .3, 0, .4, .6, .4, 'wood'); });
  const cooler = (x, z) => at(x, z, 0, () => { T0.cooler(b); COL(b, 0, .65, 0, .34, 1.3, .34, 'metal'); });
  const printer = (x, z, ry) => at(x, z, ry, () => { T0.printer(b); COL(b, 0, .48, 0, .6, .96, .55, 'metal'); });
  // R1 приёмная
  at(12.9, 1.8, 0, () => F.counter(b, 2.4)); at(12.9, .8, P, () => T0.ochair(b)); at(13.4, 1.8, 0, () => b.at(0, 1.11, 0, 0, () => T0.mon(b)));
  sofa(7.2); sofa(9.5); at(8.3, 1.95, 0, () => { T0.ctable(b, 1.1, .6); COL(b, 0, .22, 0, 1.1, .44, .6, 'wood'); });
  plant(5.5, 6.45, 1.2); plant(14.5, 6.45); cooler(14.6, .45);
  // R2 опенспейс: проход 2 м вдоль x 9–11 и z 11–13, остальное заставлено
  for (const [x, z] of [[3, 9.2], [6.9, 9.2], [3, 13], [7, 13.9], [13, 9.1]]) at(x, z, 0, () => F.desks(b, R));
  at(8.75, 9.2, P / 2, () => F.screen(b, 2.2)); at(11.25, 9.2, P / 2, () => F.screen(b, 2.2)); at(5, 11.2, 0, () => F.screen(b, 2.0));
  at(12.3, 13.6, 0, () => F.sideboard(b, 2.2)); at(14.55, 15.2, -P / 2, () => F.files(b, 4)); printer(12.4, 16.45, P); at(9.4, 16.86, P, () => b.at(0, 1.55, 0, 0, () => T0.whiteboard(b)));
  at(7.6, 16.6, P, () => F.lockers(b, 4)); at(1.9, 16.6, P, () => F.files(b, 4)); at(12.6, 15.1, 0, () => F.desks(b, R)); plant(14.5, 7.45); plant(.55, 16.5); cooler(10.9, 16.6);
  // R3 коридор: предметы по очереди с разных сторон, проход не уже 1,6 м
  at(17, 10.85, 0, () => F.bench(b)); at(18.3, 13.14, 0, () => F.lockers(b, 3)); at(19.9, 10.98, 0, () => F.vending(b)); plant(21.6, 10.9);
  cooler(21.65, 14.9); at(19.33, 16.2, P / 2, () => F.bench(b)); at(21.62, 17.8, -P / 2, () => F.lockers(b, 3)); printer(19.42, 19, P / 2); plant(21.6, 20); plant(19.4, 20.55);
  // R4 зал: 10 укрытий тремя рядами, у южных окон пусто
  at(13.5, 23.9, 0, () => F.screen(b, 2.4)); at(14.3, 25.3, 0, () => F.pillar(b, 'hq_woodPanel')); at(13, 26.5, 0, () => F.deskCover(b, R)); at(13.8, 27.6, 0, () => F.files(b, 3));
  at(18.2, 23.3, 0, () => F.deskCover(b, R)); at(18.2, 25.3, 0, () => F.bar(b, 2.0)); at(18, 27.4, 0, () => F.pillar(b, 'hq_woodPanel'));
  at(23.3, 22.8, 0, () => F.files(b, 3)); at(23.9, 24.3, 0, () => F.screen(b, 2.0)); at(23.5, 27.5, 0, () => F.deskCover(b, R));
  // R5 лабиринт: 16 элементов. u, v — от левого верхнего угла склада
  const m = (u, v, ry, fn) => at(28 + u, 21 + v, ry, fn), shelf = (u, v) => m(u, v, 0, () => F.bigShelf(b, R));
  shelf(1.6, 2.6); shelf(4.6, 2.6); shelf(10.8, 2.6); m(6.9, 2.6, 0, () => F.tallRack(b, 1.6));
  shelf(3.2, 5); shelf(7.8, 5); shelf(10.8, 5); m(6.9, 3.8, P / 2, () => F.tallRack(b, 1.6));
  shelf(3.2, 7.4); shelf(6.2, 7.4); shelf(10.8, 7.4);
  shelf(1.6, 1.75); m(3.6, 1.68, .03, () => F.bigCrate(b, R)); m(4.7, 1.68, -.04, () => F.bigCrate(b, R)); m(1.3, .72, 0, () => F.pallet(b, R)); m(4.3, .72, 0, () => F.pallet(b, R));
}
export const WINS = [];   // окна как источники света для шейдера и лучей
export function assembleHQ() {
  const b = new Builder(41), rng = () => b.r(); LAMPS.length = 0; WINS.length = 0; lampN = 0;
  const S = (x0, y0, z0, x1, y1, z1, mat, faces, o = {}, col = 'concrete') => b.solid(x0, y0, z0, x1, y1, z1, col, { mat, faces, dens: 22, ...o });
  for (const r of ROOMS) {
    const { x0, z0, x1, z1, h } = r, m = r.wall, gaps = s => DOORS.filter(d => d.rooms.includes(r.id) && (s === 'n' ? d.ax === 'x' && d.z === z0 : s === 's' ? d.ax === 'x' && d.z === z1 : s === 'w' ? d.ax === 'z' && d.x === x0 : d.ax === 'z' && d.x === x1));
    const y0 = r.id === 'B' ? -STEPS * RISE : 0;
    // пол и потолок
    if (r.id !== 'A' && r.id !== 'B') S(WX(x0), -.2, z0, WX(x1), 0, z1, r.floor, 'Y', { dens: 26, co: { walk: true, slab: true } });
    S(WX(x0), h, z0, WX(x1), h + .15, z1, r.ceil, 'y', { dens: 12, co: { slab: true } });
    // стены: по слою 10 см с каждой стороны общей границы
    for (const s of 'nswe') {
      if (r.id === 'R3b' && s === 'n') continue;
      const ax = s === 'n' || s === 's', c0 = s === 'n' ? z0 : s === 's' ? z1 - T : s === 'w' ? WX(x0) : WX(x1) - T, u0 = ax ? WX(x0) : z0 + (r.id === 'R3b' ? 0 : T), u1 = ax ? WX(x1) : z1 - T;
      const open = gaps(s).map(d => ({ at: ax ? WX(d.x) : d.z, w: DW + .1, h: DH + .05 })).sort((a, c) => a.at - c.at);
      const W = (a, c, ya, yb, faces) => ax ? S(a, ya, c0, c, yb, c0 + T, m, faces) : S(c0, ya, a, c0 + T, yb, c, m, faces);
      if (r.id === 'R3' && s === 's') open.push({ at: WX(20.5), w: 3 - 2 * T, h });
      for (const [id, side, a, c] of WIN) if (id === r.id && side === s) open.push({ at: ax ? WX((a + c) / 2) : (a + c) / 2, w: c - a, h: 2.9, sill: .9 });
      open.sort((a, c) => a.at - c.at);
      let u = u0; for (const p of open) { W(u, p.at - p.w / 2, y0, h, 'xXzZY'); W(p.at - p.w / 2, p.at + p.w / 2, p.h, h, 'xXzZyY'); if (p.sill) W(p.at - p.w / 2, p.at + p.w / 2, y0, p.sill, 'xXzZyY'); if (y0 < 0) W(p.at - p.w / 2, p.at + p.w / 2, y0, 0, 'xXzZY'); u = p.at + p.w / 2; }
      W(u, u1, y0, h, 'xXzZY');
    }
    // плинтус
    if (r.id !== 'A' && r.id !== 'B' && r.id !== 'R3' && r.id !== 'R3b') for (const s of 'nswe') { const ax = s === 'n' || s === 's', len = ax ? x1 - x0 : z1 - z0, cuts = gaps(s).map(d => (ax ? d.x - x0 : d.z - z0)).sort((a, c) => a - c); let u = T; for (const e of [...cuts.map(c => [c - .65, c + .65]), [len - T, len]]) { if (e[0] > u) { const [px, pz, ry] = onWall(r, s, ax ? x0 + (u + e[0]) / 2 : z0 + (u + e[0]) / 2); b.at(px, 0, pz, ry, () => b.box('t_walnut', 0, .045, .008, e[0] - u, .09, .016, { c: .003 })); } u = e[1]; } }
  }
  // коробки дверей на пути
  for (const d of DOORS) b.at(WX(d.x), 0, d.z, d.ax === 'x' ? 0 : Math.PI / 2, () => { for (const s of [-1, 1]) b.box('t_steel', s * (DW / 2 + .02), (DH + .05) / 2, 0, .06, DH + .05, .24, { c: .006 }); b.box('t_steel', 0, DH + .025, 0, DW + .1, .05, .24, { c: .006 }); b.box('t_alu', 0, .006, 0, DW, .012, .22, { c: 0 }); });
  // лестницы: цельные ступени, боковые стены, поручни. A вдоль X (вверх), B вдоль Z (вниз на север)
  { const r = room('A'), top = STEPS * RISE, step = 'hq_stepA', flat = (a, c, y) => S(WX(a), -.2, FZ, WX(c), y, FZ + FW, step, 'xXY', { dens: 18, co: { walk: true } });
    for (const [a, c] of [[T, FZ], [FZ + FW, 5 - T]]) { S(WX(T), 0, a, WX(AX + FL), r.h, c, r.wall, 'xXzZ'); S(WX(AX + FL), -.2, a, WX(5 - T), 0, c, step, 'Y', { co: { walk: true } }); }
    flat(T, AX, top); flat(AX + FL, 5 - T, 0);
    for (let i = 0; i < STEPS; i++) { const y = (STEPS - 1 - i) * RISE, u = AX + i * RUN; flat(u, u + RUN, y); b.box('t_alu', WX(u), y + RISE + .006, FZ + FW / 2, .05, .012, FW, { c: .003 }); }
    for (const [z, q] of [[FZ, 1], [FZ + FW, -1]]) { const pts = [[.25, top + .95], [AX, top + .95], [AX + FL, .95]].map(([u, y]) => [WX(u), y, z + q * .08]); b.tube('t_rail', pts, .028, 10); for (const p of pts) b.tube('t_rail', [p, [p[0], p[1] - .06, z]], .012, 6); } }
  { const r = room('B'), base = -STEPS * RISE, step = 'hq_stepB', flat = (za, zc, y) => S(WX(BX0), base - .2, za, WX(BX0 + FW), y, zc, step, 'zZY', { dens: 18, co: { walk: true } });
    for (const [a, c] of [[33 + T, BX0], [BX0 + FW, 38 - T]]) { S(WX(a), base, r.z0 + T, WX(c), r.h, BZ, r.wall, 'xXzZ'); S(WX(a), base - .2, BZ, WX(c), 0, 21 - T, step, 'Y', { co: { walk: true } }); }
    flat(BZ, 21 - T, 0); flat(16 + T, BZ - FL, base);
    for (let i = 0; i < STEPS; i++) { const y = -(i + 1) * RISE, z = BZ - i * RUN; flat(z - RUN, z, y); b.box('t_alu', WX(BX0 + FW / 2), y + RISE + .006, z, FW, .012, .05, { c: .003 }); }
    for (const [x, q] of [[BX0, 1], [BX0 + FW, -1]]) { const pts = [[20.8, .95], [BZ, .95], [BZ - FL, base + .95], [16.25, base + .95]].map(([z, y]) => [WX(x + q * .08), y, z]); b.tube('t_rail', pts, .028, 10); for (const p of pts) b.tube('t_rail', [p, [WX(x), p[1] - .06, p[2]]], .012, 6); } }
  // дверь на крышу и дверь на нижний этаж: пока закрыты
  const fake = (x, y, z, ry, mat = 'hq_doorSteel', sign = true) => b.group({ kind: 'item', label: 'fakedoor', level: 0 }, () => b.at(x, y, z, ry, () => {
    for (const s of [-1, 1]) b.box('t_steel', s * .58, 1.12, .03, .07, 2.24, .06, { c: .008 }); b.box('t_steel', 0, 2.26, .03, 1.23, .07, .06, { c: .008 });
    b.box(mat, 0, 1.1, .02, 1.08, 2.2, .04, { c: .006 }); for (const yy of [.55, 1.45]) b.box(mat, 0, yy, .046, .82, .68, .014, { c: .006 });
    b.box('t_steel', .4, 1.02, .05, .06, .2, .02, { c: .004 }); b.cyl('t_steel', .4, 1.05, .075, .011, .011, .05, { rx: Math.PI / 2, seg: 8 }); b.box('t_steel', .34, 1.05, .1, .14, .022, .018, { c: .006 });
    if (sign) b.box('hq_sign', 0, 1.62, .06, .34, .11, .006, { c: 0, uv: 1 / .34, ou: .5, ov: .5 });
  }));
  for (const [id, s, u, mat] of FAKE) { const [x, z, ry] = onWall(room(id), s, u); fake(x, 0, z, ry, mat); }
  fake(WX(T), STEPS * RISE, 2.5, Math.PI / 2, 'hq_doorSteel', false); fake(WX(35.5), -STEPS * RISE, 16 + T, 0, 'hq_doorSteel', false);
  // окна: ночной город за стеклом, переплёт, наполовину жалюзи или шторы
  let wn = 0;
  for (const [id, s, a, c, cover, ch] of WIN) {
    const r = room(id), w = c - a, [x, z, ry] = onWall(r, s, (a + c) / 2), y0 = .9, y1 = 2.9, hh = y1 - y0;
    b.at(x, y0, z, ry, () => {
      for (let q = 0; q <= Math.round(w); q++) b.box('t_alu', -w / 2 + q * w / Math.round(w), hh / 2, -.04, .045, hh + .06, .06, { c: .004 });
      for (const y of [0, hh]) b.box('t_alu', 0, y, -.04, w + .06, .06, .06, { c: .004 }); b.box('t_walnut', 0, -.03, .05, w + .16, .04, .16, { c: .006 });
      if (cover === 'blinds') { b.box('plasticgrey', 0, hh - .02, .06, w, .06, .07, { c: .006 }); for (let y = hh - .12; y > .08; y -= .12) b.box('plasticgrey', 0, y, .05, w - .04, .006, .078, { c: 0, rx: .55 }); for (const u of [-w / 2 + .2, w / 2 - .2]) b.box('plasticgrey', u, hh / 2, .045, .012, hh - .1, .004, { c: 0 }); }
      else { b.tube('metaldark', [[-w / 2 - .15, hh + .1, .12], [w / 2 + .15, hh + .1, .12]], .016, 8); for (const q of [-1, 1]) for (let k = 0; k < Math.round(w * .26 / .11); k++) b.box('fabricblue', q * (w / 2 - .02 - k * .11), hh / 2 - .02, .1 + (k % 2) * .045, .14, hh + .2, .035, { c: .016 }); }
    });
    { const c0 = [Math.sin(ry), Math.cos(ry)], tx = Math.abs(c0[1]) > .5; b.collide(x - c0[0] * .05, y0 + hh / 2, z - c0[1] * .05, tx ? w : .06, hh, tx ? .06 : w, 'concrete'); }
    const n = [Math.sin(ry), Math.cos(ry)];
    lamp(ch, 'win' + wn++, x + n[0] * .3, 2.1, z + n[1] * .3, [n[0] * .85, -.53, n[1] * .85], -.35, WINDOW * w, 0x3d66b8, .4);
    // свет города косо через проём: тени мебели запечены, рама и полосы жалюзи накладываются в шейдере
    { const alongX = s === 'n' || s === 's', dir = [n[0] * .80 + (alongX ? .24 : 0), -.56, n[1] * .80 + (alongX ? 0 : .20)], cx = alongX ? x : WX(r.x0), cz = alongX ? r.z1 : z; LAMPS.push({ ch: ch + 4, id: 'beam' + wn, kind: 'beam', x: cx, y: y0 + hh / 2, z: cz, r: w / 2, len: hh / 2, dir, cone: alongX ? -10 : -9, power: BEAM, color: 0x3d66b8, flicker: 'none' });
      WINS.push({ zone: id, x: cx, y: y0 + hh / 2, z: cz, ch: ch - 2, hw: w / 2, hh: hh / 2, kind: cover === 'blinds' ? 0 : 1, power: BEAM, dir, alongX }); }
  }
  furnish(b, rng);
  // общий холодный свет (канал 4) и белый отладочный (канал 5, клавиша L): сетка под потолком
  for (const r of ROOMS) { const nx = Math.max(1, Math.round((r.x1 - r.x0) / 5)), nz = Math.max(1, Math.round((r.z1 - r.z0) / 5));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { let x = r.x0 + (i + .5) * (r.x1 - r.x0) / nx, z = r.z0 + (j + .5) * (r.z1 - r.z0) / nz; if (r.id === 'A') x = 2.6, z = 2.5; if (r.id === 'B') x = 35.5, z = 19;
      lamp(4, 'fill' + LAMPS.length, WX(x), r.h - .25, z, [0, -1, 0], -.6, FILL, 0x8c9db8, .5); lamp(5, 'dbg' + LAMPS.length, WX(x), r.h - .25, z, [0, -1, 0], -.6, DEBUG, 0xf2f4ff, .5); } }
  // красные лампы: по одной на каждую дверь и проход, плюс у входа там, где нет окон
  const wallLamp = (id, s, u, y = 2.5) => { const [x, z, ry] = onWall(room(id), s, u); redLamp(b, x, y, z, ry); };
  wallLamp('A', 'e', 2.5); wallLamp('R1', 's', 10); wallLamp('R2', 'e', 12); wallLamp('R3b', 'w', 21); wallLamp('R4', 'e', 26, 2.6); wallLamp('R5', 'n', 35.5);
  wallLamp('R1', 'e', 3.5); wallLamp('R2', 's', 5, 2.6); wallLamp('R4', 'n', 13, 2.6); wallLamp('R5', 'e', 26);
  wallLamp('R3', 'n', 16); wallLamp('R5', 'w', 27.3); redLamp(b, WX(BX0 + FW), 2.2, 20.5, -Math.PI / 2);
  b.faces({ bare: true }); b.pack(2048); b.glass = []; b.lamps = {}; return b;
}
// Красные лампы с дальностью, зоной и коробкой своей комнаты: для бликов и лучей
export const redLamps = () => LAMPS.filter(l => l.ch === 1).map(l => ({ ...l, range: -l.len, zone: zoneOf(l.x, l.y, l.z), room: roomAt(l.x, l.z) }));
export const HQ = { id: 'hq', dir: 'hq/', assemble: assembleHQ, get LAMPS() { return LAMPS; }, MOON, PROBE, get DOORS() { return DOORS; }, area: { x0: X0 - 2, z0: -2, nx: 39, nz: 26, ground, noVault: (x, z) => !!['A', 'B'].includes(roomAt(x, z)?.id) }, gain: 1, oneFloor: true, floorH: 0, zoneOf, glass: { color: 0x2a3438, opacity: .2 } };
