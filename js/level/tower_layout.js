// НЕБОСКРЁБ, версия 3: крыша и три этажа офисной башни ночью. Планировка, двери, пути, отметки врагов и источники света
// берутся из конфига js/level/tower_plan.js (там же схема: меню → «Схема башни», в сцене клавиша M). Здесь только постройка.
// Маршрут: крыша → лестница А → этаж 1 (руководство) → лестница Б → этаж 2 (офис) → лестница А → этаж 3 (охрана, техника) → лестница Б вниз.
// Свет запекается отдельно: node tools/lightbake/bake.mjs 24 tower. Башня стоит в стороне от дома и полигона (x от 200).
import { Builder } from './builder.js';
import { P as PROPS } from './props.js';
import { PLAN } from './tower_plan.js';
import { walls as planWalls, route } from './tower_plan_lib.js';
export const X0 = 200, Z0 = 0, X1 = X0 + PLAN.size[0], Z1 = Z0 + PLAN.size[1], CEIL = PLAN.ceiling, FH = PLAN.floorH, NF = PLAN.floors.length, ROOF = NF * FH, HEAD = 3.2;
export const FLOORS = PLAN.floors.map(f => f.name);
// уровень этажа: этаж 1 из конфига — верхний (под крышей)
export const levelOf = F => NF - F.id, floorAt = k => PLAN.floors.find(F => levelOf(F) === k);
const WX = x => X0 + x, WZ = z => Z0 + z;
// лестницы: площадка этажа у юга (z до ZL), марши вдоль Z, средняя площадка у севера (от ZM)
const ZL = 12.2, ZM = 15;
const shaft = (r, kmin, kmax, bottom) => ({ x0: WX(r[0]), x1: WX(r[2]), z0: WZ(r[1]), z1: WZ(r[3]), xm: WX((r[0] + r[2]) / 2), zl: WZ(ZL), zm: WZ(ZM), kmin, kmax, bottom });
export const SA = shaft(PLAN.stairs.A.rect, 0, NF, 0), SB = shaft(PLAN.stairs.B.rect, -1, NF - 1, -1);
export const ST = SA;
const roofDoor = PLAN.roof.doors[0].p;
export const DOOR_X = WX(roofDoor[0]), DOOR_Z = WZ(roofDoor[1]);
export const HEADBOX = [WX(0), WZ(10), WX(9), WZ(16)];   // будка лестницы и машинное на крыше
const inR = (r, x, z, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
const sp = PLAN.roof.paths.main[0];
export const BOUNDS = { x0: X0 + .3, x1: X1 - .3, z0: Z0 + .3, z1: Z1 - .3 }, SPAWN = { x: WX(sp[0]), y: ROOF, z: WZ(sp[1]), yaw: 93 }, AREA = { x0: X0 - 2, z0: Z0 - 2, nx: 22, nz: 14 };

/* ---------- высота пола: этажи, лестницы, крыша ---------- */
export function stairH(S, x, z, s) { const b = s * FH; if (z <= S.zl) return b; if (z >= S.zm) return b + FH / 2; const t = (z - S.zl) / (S.zm - S.zl); return x > S.xm ? b + FH / 2 * t : b + FH / 2 + FH / 2 * (1 - t); }
const shaftAt = (x, z) => inR(SA, x, z, .05) ? SA : inR(SB, x, z, .05) ? SB : null;
function ok(S, x, z, s) { // есть ли у этой лестницы такая высота
  if (s < S.kmin || s > S.kmax) return false;
  if (s === S.kmax && z > S.zl) return false;                   // верхняя площадка, выше маршей нет
  if (S.bottom < 0 && s === -1 && (z <= S.zl || x > S.xm)) return false;   // под нижним этажом только марш вниз к выходу
  return true;
}
export function ground(x, z, y) {
  if (x < X0 || x > X1 || z < Z0 || z > Z1) return -500;
  const S = shaftAt(x, z);
  if (S) { const k = Math.floor((y + .3) / FH); let best = -1e9; for (let s = k - 1; s <= k + 1; s++) { if (!ok(S, x, z, s)) continue; const h = stairH(S, x, z, s); if (h <= y + .45 && h > best) best = h; } return best > -1e8 ? best : Math.max(0, Math.min(NF, k)) * FH; }
  if (y > ROOF - .7) return ROOF; return Math.max(0, Math.min(NF - 1, Math.floor((y + .7) / FH))) * FH;
}
// на лестницах перелезать нечего: ступени и перила — не препятствия
export const noVault = (x, z) => !!shaftAt(x, z);
// Зона: этаж f0..f2, лестница s0..s2, будка head, крыша roof, снаружи out
export function zoneOf(x, y, z) {
  if (x < X0 + .08 || x > X1 - .08 || z < Z0 + .08 || z > Z1 - .08) return 'out';
  if (y >= ROOF - .02) { if (inR(SA, x, z) && y < ROOF + HEAD + .02) return 'head'; return 'roof'; }
  const k = Math.max(0, Math.min(NF - 1, Math.floor(y / FH))); return shaftAt(x, z) ? 's' + k : 'f' + k;
}
// комната под точкой (для звука шагов и эха)
export function roomAt(x, y, z) { const k = Math.max(0, Math.min(NF - 1, Math.floor((y + .2) / FH))), F = y > ROOF - .3 ? PLAN.roof : floorAt(k), px = x - X0, pz = z - Z0; return F?.rooms.find(r => px >= r.rect[0] && px <= r.rect[2] && pz >= r.rect[1] && pz <= r.rect[3]) ?? null; }

/* ---------- свет ---------- */
// Каналы: 0 город снизу (через окна на потолки), 9 небо. На каждом этаже свои 1-4 (горят только у этажа с игроком):
// горящие лампы этажа делятся на 4 группы по месту. Общие: 6 лестницы, 5 фонарь над дверью на крышу, 7 прожектор крыши, 8 красные огни.
export const LAMPS = [], DOORS = [];
const L = (ch, id, kind, x, y, z, o = {}) => { const l = { ch, id, kind, x, y, z, r: .08, dir: [0, -1, 0], cone: -.2, power: 2, color: 0xffffff, flicker: 'none', ...o }; LAMPS.push(l); return l; };
const MOON = { dir: [0, 1, 0], power: 0, sky: 1, glow: .55, color: 0x000000 };
export const PROBE = { x0: X0 + .45, y0: .35, z0: Z0 + .45, d: 1.25, dy: .9, nx: 23, ny: 15, nz: 13 };

/* ---------- мебель и оборудование ---------- */
// первый вызванный предмет даёт имя объекту в редакторе; стулья — всегда отдельные объекты
const named = set => Object.fromEntries(Object.entries(set).map(([k, f]) => [k, (b, ...a) => { const m = b.meta; if (!m) return f(b, ...a); if (k === 'chair' || k === 'ochair') { if (m.kind !== 'chair') { let r; b.group({ kind: 'chair', level: m.level, room: m.room }, () => { r = f(b, ...a); }); return r; } } else m.label ??= k; return f(b, ...a); }]));
const P = named(PROPS);
export const T0 = {
  desk(b, w = 1.5, d = .75, m = 't_desk') { b.box(m, 0, .73, 0, w, .03, d, { c: .004 }); for (const s of [-1, 1]) b.box(m === 't_desk' ? 'paintwhite' : m, s * (w / 2 - .03), .36, 0, .04, .72, d - .06, { c: 0 }); b.box(m === 't_desk' ? 'paintwhite' : m, 0, .45, -d / 2 + .04, w - .08, .5, .02, { c: 0 }); b.collide(0, .37, 0, w, .74, d, 'furniture', { low: true, block: true }); },
  ochair(b, m = 't_chair') { for (let i = 0; i < 5; i++) { const a = i * 1.2566; b.box('black', Math.cos(a) * .16, .045, Math.sin(a) * .16, .34, .04, .05, { ry: -a, c: 0 }); } b.cyl('metaldark', 0, .26, 0, .025, .025, .4, { seg: 6, caps: false }); b.box(m, 0, .47, 0, .48, .07, .46, { c: .025 }); b.box(m, 0, .8, -.22, .44, .54, .06, { c: .02, rx: -.1 }); for (const s of [-1, 1]) b.box('black', s * .25, .62, -.02, .04, .03, .28, { c: 0 }); b.collide(0, .45, 0, .55, .9, .55, 'furniture', { low: true, see: true }); },
  mon(b, glow) { b.box('plasticblack', 0, .01, 0, .22, .02, .16, { c: 0 }); b.box('plasticblack', 0, .12, -.03, .05, .2, .025, { c: 0 }); b.box('plasticblack', 0, .3, 0, .56, .33, .03, { c: 0 }); b.box(glow ?? 't_screen', 0, .3, .016, .52, .29, .002, { c: 0 }); },
  pc(b) { b.box('plasticblack', 0, .2, 0, .19, .4, .42, { c: 0 }); },
  workplace(b, R, glow) { T.desk(b); b.push(R() * .3 - .15, .745, -.18, R() * .3 - .15); T.mon(b, glow); b.pop(); b.at(.5, 0, .05, 0, () => T.pc(b)); if (R() < .8) b.at(R() * .4 - .2, 0, .7, Math.PI + R() * 1.4 - .7, () => T.ochair(b)); },
  cabinet(b) { b.box('t_steel', 0, .36, 0, .5, .72, .6, { c: 0 }); for (let i = 0; i < 3; i++) b.box('metal', 0, .14 + i * .23, .305, .14, .015, .02, { c: 0 }); b.collide(0, .36, 0, .5, .72, .6, 'metal', { low: true }); },
  // сансевиерия: прямые узкие листья из горшка
  plant(b, R, h = 1) { b.lathe('t_pot', 0, 0, 0, [[.001, 0], [.16, 0], [.19, .4], [.2, .42], [.18, .43], [.001, .43]], { seg: 16 }); b.cyl('dirt', 0, .41, 0, .17, .17, .02, { seg: 14 }); for (let i = 0; i < 13; i++) { const a = i * 2.39 + R() * .4, r = .03 + (i % 4) * .03, lh = (.45 + R() * .45) * h, tl = .06 + R() * .12; b.push(Math.cos(a) * r, .42, Math.sin(a) * r, a, Math.sin(a) * tl, Math.cos(a) * tl); b.box('t_plant', 0, lh / 2, 0, .055, lh, .012, { c: 0 }); b.box('t_plant', 0, lh + .03, 0, .03, .07, .01, { c: 0 }); b.pop(); } b.collide(0, .45, 0, .42, .9, .42, 'fabric', { low: true, see: true }); },
  printer(b) { b.box('plasticgrey', 0, .45, 0, .6, .9, .55, { c: .02 }); b.box('black', 0, .93, .05, .5, .04, .3, { c: .004 }); b.collide(0, .45, 0, .6, .9, .55, 'metal', { low: true }); },
  cooler(b) { b.box('paintwhite', 0, .5, 0, .32, 1.0, .32, { c: .02 }); b.cyl('plasticblue', 0, 1.2, 0, .14, .14, .4, { seg: 14 }); b.collide(0, .6, 0, .34, 1.2, .34, 'metal', { low: true }); },
  rack(b, R, led = 'glow_led3') { b.box('t_rack', 0, 1.0, 0, .6, 2.0, 1.0, { c: .006 }); b.box('black', 0, 1.0, .505, .54, 1.9, .01, { c: 0 }); for (let i = 0; i < 16; i++) { const y = .18 + i * .108; if (i % 2) b.box('metaldark', 0, y, .512, .5, .09, .006, { c: 0 }); if (R() < .8) b.box(led, -.2 + R() * .1, y, .517, .012, .012, .004, { c: 0 }); if (R() < .45) b.box(led, .1 + R() * .12, y + .02, .517, .01, .01, .004, { c: 0 }); } b.collide(0, 1, 0, .6, 2, 1, 'metal'); },
  tray(b, len) { b.box('galv', 0, 0, 0, .4, .02, len, { c: .002 }); for (const s of [-1, 1]) b.box('galv', s * .2, .04, 0, .01, .08, len, { c: 0 }); for (let i = 0; i < 4; i++) b.box(i % 2 ? 'black' : 'plasticblue', -.12 + i * .08, .03, 0, .05, .04, len, { c: .01 }); },
  // аварийный светильник: две фары на коробке с аккумулятором
  emerg(b, glow) { b.box('plasticgrey', 0, 0, .06, .34, .14, .12, { c: .02 }); for (const s of [-1, 1]) { b.push(s * .12, -.1, .1, 0, .5); b.cyl('plasticblack', 0, 0, 0, .045, .05, .07, { seg: 10 }); b.cyl(glow ?? 'paintwhite', 0, -.036, 0, .038, .038, .004, { seg: 10 }); b.pop(); } },
  exit(b) { b.box('plasticgrey', 0, 0, 0, .36, .16, .05, { c: .006 }); b.box('glow_exit6', 0, 0, .027, .32, .12, .004, { c: 0 }); },
  down(b) { b.cyl('metaldark', 0, -.01, 0, .09, .09, .02, { seg: 14 }); b.cyl('paintwhite', 0, -.022, 0, .065, .065, .004, { seg: 14 }); },
  panel(b) { b.box('paintwhite', 0, -.012, 0, .62, .024, .62, { c: 0 }); },
  // гостиница
  bed(b, R) { b.box('t_walnut', 0, .2, 0, 2.05, .3, 1.62, { c: .02 }); b.box('t_linen', .05, .44, 0, 1.95, .2, 1.56, { c: .05 }); b.box('t_felt', .3, .55, 0, 1.45, .05, 1.6, { c: .03, rz: -.01 }); for (const s of [-1, 1]) b.box('t_linen', -.72, .6, s * .38, .4, .14, .62, { c: .05, rz: .25 }); b.box('t_walnut', -1.0, .7, 0, .08, 1.1, 1.9, { c: .01 }); b.collide(.0, .3, 0, 2.1, .6, 1.65, 'fabric', { low: true }); },
  nightstand(b, lamp) { b.box('t_walnut', 0, .27, 0, .45, .54, .4, { c: .01 }); b.box('metal', 0, .4, .205, .12, .015, .01, { c: 0 }); b.cyl('brass', 0, .56, 0, .06, .07, .03, { seg: 12 }); b.cyl('brass', 0, .72, 0, .012, .012, .3, { seg: 6 }); b.lathe('t_linen', 0, .78, 0, [[.1, 0], [.16, .2]], { seg: 16, caps: false }); if (lamp) b.sphere(lamp, 0, .86, 0, .045, { seg: 10 }); b.collide(0, .27, 0, .45, .54, .4, 'wood', { low: true }); },
  tvflat(b, glow) { b.box('plasticblack', 0, 0, 0, 1.12, .66, .05, { c: .004 }); b.box(glow ?? 't_screen', 0, .01, .026, 1.06, .6, .003, { c: 0 }); },
  wardrobe(b) { b.box('t_walnut', 0, 1.05, 0, 1.2, 2.1, .6, { c: .008 }); b.box('black', 0, 1.05, .301, .006, 2.0, .004, { c: 0 }); for (const s of [-1, 1]) b.box('brass', s * .06, 1.1, .31, .015, .3, .015, { c: 0 }); b.collide(0, 1.05, 0, 1.2, 2.1, .6, 'wood'); },
  armchair(b, m = 't_leather') { b.box(m, 0, .22, 0, .8, .3, .8, { c: .05 }); b.box(m, 0, .4, .02, .62, .12, .64, { c: .05 }); b.box(m, 0, .66, -.33, .8, .5, .16, { c: .05 }); for (const s of [-1, 1]) b.box(m, s * .34, .5, 0, .12, .26, .78, { c: .04 }); b.collide(0, .4, 0, .8, .8, .8, 'fabric', { low: true }); },
  sofa(b, w = 2.1, m = 't_leather') { b.box(m, 0, .22, 0, w, .3, .9, { c: .05 }); for (let i = 0; i < 3; i++) b.box(m, (i - 1) * (w - .3) / 3, .42, .04, (w - .3) / 3 - .02, .12, .7, { c: .05 }); b.box(m, 0, .66, -.36, w, .5, .18, { c: .05 }); for (const s of [-1, 1]) b.box(m, s * (w / 2 - .08), .48, 0, .16, .26, .88, { c: .04 }); b.collide(0, .4, 0, w, .8, .9, 'fabric', { low: true }); },
  ctable(b, w = 1.2, d = .65) { b.box('t_walnut', 0, .4, 0, w, .04, d, { c: .01 }); b.box('metaldark', 0, .2, 0, w * .6, .36, d * .4, { c: 0 }); b.collide(0, .2, 0, w, .42, d, 'wood', { low: true }); },
  toilet(b) { b.box('ceramic', 0, .2, 0, .36, .4, .5, { c: .06 }); b.box('ceramic', 0, .62, -.26, .4, .42, .16, { c: .03 }); b.box('ceramic', 0, .41, .02, .38, .03, .46, { c: .02 }); b.collide(0, .4, 0, .4, .8, .6, 'metal', { low: true }); },
  vanity(b) { b.box('t_marble', 0, .84, 0, 1.0, .04, .5, { c: .004 }); b.box('t_walnut', 0, .5, 0, .96, .64, .46, { c: .006 }); b.box('ceramic', 0, .87, .02, .42, .03, .32, { c: .01 }); b.box('t_screen', 0, 1.55, -.24, .9, .8, .02, { c: 0 }); b.collide(0, .44, 0, 1, .88, .5, 'wood', { low: true }); },
  cart(b) { b.box('t_steel', 0, .45, 0, 1.1, .05, .5, { c: .006 }); b.box('t_steel', 0, .12, 0, 1.1, .05, .5, { c: .006 }); for (const x of [-1, 1]) for (const z of [-1, 1]) b.cyl('t_steel', x * .52, .5, z * .22, .015, .015, 1.0, { seg: 6 }); for (let i = 0; i < 3; i++) b.box('t_linen', -.3 + i * .3, .6, 0, .28, .22, .42, { c: .03 }); b.box('plasticblue', .3, .3, 0, .4, .3, .4, { c: .02 }); b.collide(0, .5, 0, 1.1, 1, .5, 'metal', { low: true }); },
  // охрана и техника
  monwall(b, gl) { for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) { const x = -1.4 + c * .7, y = 1.05 + r * .42; b.box('plasticblack', x, y, 0, .68, .4, .06, { c: .004 }); b.box(gl[(r + c) % gl.length], x, y, .032, .64, .36, .004, { c: 0 }); } b.box('t_steel', 0, .55, 0, 3.6, 1.1, .12, { c: .004 }); },
  console(b, gl) { b.box('t_desk', 0, .76, 0, 2.6, .04, .8, { c: .004 }); b.box('t_steel', 0, .37, -.15, 2.5, .72, .45, { c: .004 }); for (const x of [-.8, 0, .8]) { b.push(x, .78, -.15); T.mon(b, gl); b.pop(); } b.box('black', .3, .79, .15, .45, .02, .15, { c: .002 }); b.collide(0, .4, 0, 2.6, .8, .8, 'furniture', { low: true, block: true }); },
  battery(b) { b.box('t_rack', 0, .95, 0, .8, 1.9, .7, { c: .006 }); for (let i = 0; i < 5; i++) b.box('metaldark', 0, .25 + i * .34, .352, .7, .26, .006, { c: 0 }); b.box('glow_led3', .3, 1.75, .356, .02, .02, .004, { c: 0 }); b.collide(0, .95, 0, .8, 1.9, .7, 'metal'); },
  vending(b, glow) { b.box('t_rack', 0, .95, 0, .9, 1.9, .8, { c: .01 }); b.box(glow ?? 't_screen', -.1, 1.15, .402, .62, 1.3, .004, { c: 0 }); for (let i = 0; i < 5; i++) b.box('metal', -.1, .6 + i * .26, .41, .6, .01, .02, { c: 0 }); b.box('black', .34, .55, .402, .12, .3, .004, { c: 0 }); b.collide(0, .95, 0, .9, 1.9, .8, 'metal'); },
  maptable(b) { b.box('t_steel', 0, .45, 0, 1.8, .9, 1.0, { c: .006 }); b.box('cardboard', -.2, .905, .05, .9, .003, .6, { c: 0, ry: .1 }); b.box('paintwhite', .5, .906, -.1, .3, .002, .4, { c: 0, ry: -.2 }); b.collide(0, .45, 0, 1.8, .9, 1, 'metal', { low: true }); },
  whiteboard(b) { b.box('t_alu', 0, 0, 0, 1.8, 1.1, .03, { c: .004 }); b.box('paintwhite', 0, 0, .016, 1.74, 1.04, .004, { c: 0 }); },
  bench(b) { b.box('t_walnut', 0, .44, 0, 1.6, .05, .36, { c: .006 }); for (const x of [-.7, .7]) b.box('t_steel', x, .21, 0, .05, .42, .32, { c: 0 }); b.collide(0, .23, 0, 1.6, .46, .36, 'wood', { low: true }); },
  // представительский
  bar(b, glow) { b.box('t_walnut', 0, .55, 0, 4.2, 1.1, .6, { c: .01 }); b.box('t_marble', 0, 1.12, .05, 4.3, .05, .72, { c: .006 }); b.box('t_screen', 0, 1.5, -1.3, 4.2, 2.2, .04, { c: 0 }); for (let r = 0; r < 3; r++) { b.box('t_walnut', 0, 1.0 + r * .5, -1.18, 4.0, .03, .26, { c: 0 }); b.box(glow ?? 'paintwhite', 0, .985 + r * .5, -1.07, 3.9, .008, .02, { c: 0 }); for (let i = 0; i < 16; i++) b.cyl(i % 3 ? 't_plant' : 'brass', -1.85 + i * .245, 1.15 + r * .5, -1.2, .035, .03, .26, { seg: 8 }); } b.collide(0, .55, 0, 4.3, 1.15, .72, 'wood', { low: true, block: true }); },
  banker(b, glow) { b.cyl('brass', 0, .01, 0, .08, .09, .02, { seg: 14 }); b.cyl('brass', 0, .2, 0, .012, .012, .38, { seg: 6 }); b.push(0, .4, .06, 0, .1); b.lathe('paintgreen', 0, 0, 0, [[.05, .05], [.18, -.02], [.2, -.05]], { seg: 16, caps: false }); if (glow) b.box(glow, 0, -.03, 0, .3, .01, .05, { c: 0 }); b.pop(); },
  exdesk(b) { b.box('t_walnut', 0, .74, 0, 2.4, .06, 1.05, { c: .01 }); for (const s of [-1, 1]) b.box('t_walnut', s * .95, .37, 0, .5, .72, .95, { c: .006 }); b.box('t_walnut', 0, .45, -.45, 1.4, .5, .04, { c: 0 }); b.collide(0, .38, 0, 2.4, .77, 1.05, 'wood', { low: true, block: true }); },
  pedestal(b, R) { b.box('t_marble', 0, .55, 0, .45, 1.1, .45, { c: .01 }); b.lathe('brass', 0, 1.1, 0, [[.001, 0], [.12, .02], [.06, .25], [.14, .42], [.001, .5]], { seg: 14 }); b.collide(0, .6, 0, .45, 1.2, .45, 'concrete', { low: true }); },
  art(b, w = 1.2, h = .9) { b.box('t_walnut', 0, 0, 0, w + .08, h + .08, .04, { c: .004 }); b.box('t_felt', 0, 0, .021, w, h, .004, { c: 0 }); },
  boardtable(b) { b.box('t_walnut', 0, .74, 0, 6.4, .06, 1.6, { c: .02 }); for (const x of [-2.2, 0, 2.2]) b.box('metaldark', x, .37, 0, .6, .7, .6, { c: .01 }); b.collide(0, .38, 0, 6.4, .78, 1.6, 'furniture', { low: true, block: true }); },
  // крыша
  rtu(b, w = 4.4, d = 2.2, h = 1.9) { b.box('t_hvac', 0, h / 2 + .15, 0, w, h, d, { c: .025, seg: .8 }); b.box('t_steel', 0, .075, 0, w + .2, .15, d + .2, { c: .01 }); for (let i = 0; i < 2; i++) { const x = -w / 4 + i * w / 2; b.cyl('metaldark', x, h + .16, 0, .62, .62, .06, { seg: 24 }); b.cyl('black', x, h + .19, 0, .56, .56, .02, { seg: 24 }); for (let k = 0; k < 6; k++) b.box('metaldark', x, h + .2, 0, 1.08, .01, .03, { ry: k * .52, c: 0 }); } for (let i = 0; i < 9; i++) b.box('metaldark', -w / 2 + .5 + i * (w - 1) / 8, .9, d / 2 + .005, .04, 1.2, .01, { c: 0 }); b.collide(0, (h + .15) / 2, 0, w + .2, h + .15, d + .2, 'metal'); },
  mushroom(b) { b.cyl('t_hvac', 0, .35, 0, .25, .25, .7, { seg: 16 }); b.cyl('t_hvac', 0, .78, 0, .5, .3, .18, { seg: 18 }); b.cyl('t_hvac', 0, .9, 0, .08, .52, .08, { seg: 18 }); b.collide(0, .45, 0, .6, .9, .6, 'metal', { low: true }); },
  duct(b, len, h = .55) { b.box('galv', 0, h, 0, .7, .5, len, { c: .01, seg: 1.2 }); for (let z = -len / 2 + .5; z < len / 2; z += 1.6) { for (const s of [-1, 1]) b.box('t_steel', s * .3, h / 2 - .06, z, .05, h - .25, .05, { c: .003 }); b.box('t_steel', 0, .04, z, .8, .08, .2, { c: .004 }); } b.collide(0, h, 0, .72, .52, len, 'metal', { low: true }); },
  block(b, w = 1.2) { b.box('t_parapet', 0, .4, 0, w, .8, .6, { c: .03 }); b.box('t_parapet', 0, .06, 0, w + .2, .12, .7, { c: .02 }); b.collide(0, .4, 0, w + .2, .8, .7, 'concrete', { low: true }); },
  dish(b) { b.box('t_steel', 0, .1, 0, .9, .2, .9, { c: .01 }); b.cyl('t_steel', 0, .7, 0, .05, .05, 1.1, { seg: 8 }); b.push(0, 1.25, 0, 0, -.55); b.lathe('t_hvac', 0, 0, 0, [[.001, -.12], [.4, -.03], [.6, .1], [.62, .12]], { seg: 22 }); b.tube('t_steel', [[.45, .1, 0], [0, .55, 0], [-.45, .1, 0]], .012, 5); b.pop(); b.collide(0, .7, 0, .9, 1.4, .9, 'metal', { low: true, see: true }); },
  spool(b) { b.cyl('woodpale', 0, .55, 0, .55, .55, .06, { seg: 18, rx: Math.PI / 2 }); b.push(0, 0, -.5); b.cyl('woodpale', 0, .55, 0, .55, .55, .06, { seg: 18, rx: Math.PI / 2 }); b.pop(); b.cyl('black', 0, .55, -.25, .38, .38, .44, { seg: 18, rx: Math.PI / 2 }); b.collide(0, .55, -.25, .6, 1.1, 1.1, 'wood', { low: true }); },
};

const T = named(T0);
/* ---------- материалы по типу комнаты ---------- */
const FLOOR = { exec: 't_carpet3', lobby: 't_carpet3', lounge: 't_carpet3', meeting: 't_carpet3', office: 't_carpet', corridor: 't_carpet2', vest: 't_stair', kitchen: 't_marble', wc: 't_marble', service: 't_stair', storage: 't_stair', server: 't_raised', security: 't_carpet', machine: 't_stair' };
const WALL = { exec: 't_wallh', lobby: 't_wallh', lounge: 't_wallh', meeting: 't_wall', office: 't_wall', corridor: 't_wall', vest: 't_wallg', kitchen: 't_wall', wc: 't_marble', service: 't_wallg', storage: 't_shaft', server: 't_wallg', security: 't_wallg', machine: 't_shaft', stair: 't_shaft' };
const CEILM = { service: 'c_concrete', storage: 'c_concrete', machine: 'c_concrete', vest: 'c_concrete', server: 'c_office' };
// характер этажа: тёплый (руководство), холодный (офис), технический
const THEME = {
  warm: { wall: { corridor: 't_wallh', exec: 't_walnut', lounge: 't_walnut', lobby: 't_walnut', meeting: 't_wallh', vest: 't_wallh', service: 't_wallh' }, floor: { corridor: 't_carpet3', vest: 't_carpet3' }, ceil: {}, panel: [0xffc58a, 2.2, 'none'], lamp: [0xffb062, 2.2], red: [0xff2a14, 1.1] },
  cold: { wall: { exec: 't_wall', lobby: 't_wall', vest: 't_wall' }, floor: { corridor: 't_carpet', vest: 't_carpet' }, ceil: { vest: 'c_office' }, panel: [0xd8e6ff, 1.9, 'none'], lamp: [0xe8eeff, .8], red: [0xff2a14, 1.0] },
  tech: { wall: { corridor: 't_shaft', lobby: 't_wallg', vest: 't_shaft' }, floor: { corridor: 't_stair', lobby: 't_stair', security: 't_raised' }, ceil: { corridor: 'c_concrete', lobby: 'c_concrete', security: 'c_concrete' }, panel: [0xd2e0a6, 1.1, 'gas'], lamp: [0xffd9a0, .7], red: [0xff2010, 1.7] },
};
const matOf = (F, kind, t) => THEME[F.theme]?.[kind]?.[t] ?? (kind === 'wall' ? WALL[t] ?? 't_wall' : kind === 'floor' ? FLOOR[t] ?? 't_carpet' : CEILM[t] ?? 'c_office');
const DOORLOOK = { door: 'office', stair: 'stair', service: 'service', fire: 'fire', glass: 'glass', metal: 'metal', locked: 'metal' };

/* ---------- сборка ---------- */
let made = null;
export function assembleTower() {
  if (made) return made; const b = made = new Builder(20261231); b.glass = []; b.lamps = {}; b.lamp = () => { }; LAMPS.length = 0; DOORS.length = 0; const R = () => b.r(), C = 'concrete';
  const S = (x0, y0, z0, x1, y1, z1, mat, faces, col = C, o = {}) => b.solid(x0, y0, z0, x1, y1, z1, col, { mat, faces, dens: o.dens ?? 5, ...o });
  const glass = (x, y, z, ry, w, h, zone, ext) => { b.push(x, y, z, ry); b.glass.push({ m: b.m.slice(), w, h, y: 0, z: 0, zone, ext, obj: b.cur }); b.collide(0, 0, 0, w + .02, h + .02, .03, 'glass', { see: true, glass: b.glass.length - 1 }); b.pop(); };
  const K = { b, S, glass, R, C };
  for (const F of PLAN.floors) floor(K, F);
  b.group({ kind: 'stair', label: 'Лестница А' }, () => stairs(K, SA, 'A')); b.group({ kind: 'stair', label: 'Лестница Б' }, () => stairs(K, SB, 'B')); roof(K);
  b.faces({ bare: true }); b.pack(2048); return b;
}

// отрезок пути и прямоугольник: ближе d?
const segRect = (a, c, r, d) => { const [x0, z0, x1, z1] = r; for (let t = 0; t <= 1.0001; t += .05) { const x = a[0] + (c[0] - a[0]) * t, z = a[1] + (c[1] - a[1]) * t, dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1); if (dx * dx + dz * dz < d * d) return true; } return false; };
const overlap = (a, c, m = 0) => a[0] < c[2] + m && a[2] > c[0] - m && a[1] < c[3] + m && a[3] > c[1] - m;

/* ---------- этаж ---------- */
function floor(K, F) {
  const { b, S, glass, R, C } = K, k = levelOf(F), y = k * FH, yc = y + CEIL, fz = 'f' + k;
  const vents = (F.vents ?? []).map(v => v), W0 = planWalls(F, PLAN.size);
  // лазы вентиляции режут стены как узкие низкие проёмы
  const ventDoors = [];
  for (const v of vents) for (let i = 1; i < v.length; i++) { const [ax, az] = v[i - 1], [bx, bz] = v[i];
    for (const s of W0.segs) { if (s.rect) continue; if (s.h && Math.abs(az - bz) > .01 && (az - s.a[1]) * (bz - s.a[1]) < 0 && ax > s.a[0] && ax < s.b[0]) ventDoors.push({ p: [ax, s.a[1]], kind: 'vent', w: 1.0, h: 1.3 });
      if (!s.h && Math.abs(ax - bx) > .01 && (ax - s.a[0]) * (bx - s.a[0]) < 0 && az > s.a[1] && az < s.b[1]) ventDoors.push({ p: [s.a[0], az], kind: 'vent', w: 1.0, h: 1.3 }); } }
  const Fv = { ...F, doors: [...F.doors, ...ventDoors] }, Wl = planWalls(Fv, PLAN.size);
  const room = (px, pz) => F.rooms.find(r => px > r.rect[0] - 1e-6 && px < r.rect[2] + 1e-6 && pz > r.rect[1] - 1e-6 && pz < r.rect[3] + 1e-6);
  const broken = (F.landmarks ?? []).filter(m => /Разбитое окно/.test(m.name)).map(m => m.p);
  // пол и потолок по комнатам (у лестниц свои площадки)
  for (const r of F.rooms) { if (r.type === 'stair') continue; const [x0, z0, x1, z1] = r.rect.map((v, i) => i % 2 ? WZ(v) : WX(v)), M = { level: k, room: r.name };
    b.group({ kind: 'floor', ...M }, () => S(x0, y - .4, z0, x1, y, z1, matOf(F, 'floor', r.type), 'Y', C, { dens: 3, co: { slab: true, walk: true } }));
    b.group({ kind: 'ceil', ...M }, () => S(x0, yc, z0, x1, yc + .12, z1, matOf(F, 'ceil', r.type), 'y', C, { dens: 2.6, co: { slab: true, walk: true } })); }
  // стены: каждая сторона своим материалом, торцы у проёмов — откосы
  const gapEnds = []; for (const d of Wl.doors) if (d.ok) gapEnds.push({ h: d.seg.h, c: d.seg.h ? d.p[1] : d.p[0], u0: (d.seg.h ? d.p[0] : d.p[1]) - d.w / 2, u1: (d.seg.h ? d.p[0] : d.p[1]) + d.w / 2 });
  const isGapEnd = (h, c, u) => gapEnds.some(g => g.h === h && Math.abs(g.c - c) < .02 && (Math.abs(g.u0 - u) < .02 || Math.abs(g.u1 - u) < .02));
  for (const s of Wl.segs) {
    if (s.rect) { const q = room((s.rect[0] + s.rect[2]) / 2, (s.rect[1] + s.rect[3]) / 2); b.group({ kind: 'b_' + s.type, level: k, room: q?.name }, () => wallBlock(K, F, s, y, room)); continue; }
    const mid = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2], near = room(mid[0] - (s.h ? 0 : .3), mid[1] - (s.h ? .3 : 0)) ?? room(mid[0] + (s.h ? 0 : .3), mid[1] + (s.h ? .3 : 0)), side = s.type === 'facade' ? (s.h ? (mid[1] < 1 ? 'север' : 'юг') : (mid[0] < 1 ? 'запад' : 'восток')) : '';
    b.group({ kind: s.type === 'facade' ? 'facade' : s.type === 'glass' ? 'gwall' : 'wall', level: k, room: side || near?.name }, () => {
    const h = s.h, c = h ? s.a[1] : s.a[0]; let u0 = h ? s.a[0] : s.a[1], u1 = h ? s.b[0] : s.b[1];
    if (s.type === 'facade') { facade(K, F, s, y, fz, broken); return; }
    const e0 = isGapEnd(h, c, u0) ? 0 : .06, e1 = isGapEnd(h, c, u1) ? 0 : .06; u0 -= e0; u1 += e1;
    if (s.type === 'glass') { gwall(K, h, c, u0 + e0, u1 - e1, y, fz); return; }
    const t = s.type === 'solid' ? .1 : .06, rA = room(h ? (u0 + u1) / 2 : c - .3, h ? c - .3 : (u0 + u1) / 2), rB = room(h ? (u0 + u1) / 2 : c + .3, h ? c + .3 : (u0 + u1) / 2);
    const mA = s.type === 'solid' && !rA ? 't_parapet' : matOf(F, 'wall', rA?.type), mB = s.type === 'solid' && !rB ? 't_parapet' : matOf(F, 'wall', rB?.type);
    if (h) { S(WX(u0), y, WZ(c - t), WX(u1), yc, WZ(c), mA, 'zxX', C, { dens: 4 }); S(WX(u0), y, WZ(c), WX(u1), yc, WZ(c + t), mB, 'ZxX', C, { dens: 4 }); }
    else { S(WX(c - t), y, WZ(u0), WX(c), yc, WZ(u1), mA, 'xzZ', C, { dens: 4 }); S(WX(c), y, WZ(u0), WX(c + t), yc, WZ(u1), mB, 'XzZ', C, { dens: 4 }); }
    // плинтус
    for (const [side, mm] of [[-1, rA], [1, rB]]) if (mm && !['stair', 'service', 'storage', 'machine', 'wc'].includes(mm.type)) h ? b.box('t_alu', WX((u0 + u1) / 2), y + .04, WZ(c + side * (t + .006)), u1 - u0, .08, .012, { c: 0 }) : b.box('t_alu', WX(c + side * (t + .006)), y + .04, WZ((u0 + u1) / 2), .012, .08, u1 - u0, { c: 0 });
    });
  }
  // проёмы: перемычка до потолка, металлическая коробка на всю толщину стены, полотно
  F.doors.forEach((d, i) => { const D = Wl.doors[i]; if (!D.ok) return; const q = room(D.p[0] + (D.seg.h ? 0 : .4), D.p[1] + (D.seg.h ? .4 : 0)); b.group({ kind: D.kind === 'opening' ? 'opening' : 'door', level: k, room: q?.name }, m => { const n = DOORS.length; doorway(K, F, D, k, y, yc, room, i); if (DOORS.length > n) m.door = DOORS[n].id; }); });
  for (const v of ventDoors) { const D = Wl.doors.find(d => d.kind === 'vent' && d.p[0] === v.p[0] && d.p[1] === v.p[1]); if (D?.ok) b.group({ kind: 'vent', level: k }, () => vent(K, D, y, yc)); }
  for (const v of vents) b.group({ kind: 'duct', level: k }, () => ventDuct(K, v, y));
  for (const [x, z] of F.columns ?? []) b.group({ kind: 'column', level: k, room: room(x, z)?.name }, () => { S(WX(x - .3), y, WZ(z - .3), WX(x + .3), yc, WZ(z + .3), 't_parapet', 'xXzZ', C, { dens: 3 }); b.box('t_alu', WX(x), y + .05, WZ(z), .62, .1, .62, { c: 0 }); });
  for (const r of F.rooms) furnish(K, F, r, y, yc);
  for (const c of F.cover ?? []) cubicles(K, F, c, y, R);
  landmarks(K, F, y, yc);
  lights(K, F, k, y, yc);
}

/* стена-блок из конфига: стеллаж, стойки, оборудование, перегородка */
function wallBlock(K, F, s, y, room) {
  const { b, S, R, C } = K, [x0, z0, x1, z1] = s.rect, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, long = w >= d, L = Math.max(w, d), r = room(cx, cz), yc = y + CEIL;
  const at = (fn, ry = long ? 0 : Math.PI / 2) => b.at(WX(cx), y, WZ(cz), ry, fn);
  if (s.type === 'screen') { // офисная ширма 1.8 м: ткань в алюминиевой раме
    at(() => { b.box('t_felt', 0, .92, 0, L, 1.76, Math.min(w, d) * .6, { c: .01 }); for (const u of [-L / 2, L / 2]) b.box('t_alu', u, .9, 0, .04, 1.8, Math.min(w, d), { c: 0 }); b.box('t_alu', 0, 1.81, 0, L, .03, Math.min(w, d), { c: 0 }); for (const u of [-L / 2 + .1, L / 2 - .1]) b.box('metaldark', u, .02, 0, .08, .04, .4, { c: 0 }); }); b.collide(WX(cx), y + .9, WZ(cz), w, 1.8, d, 'fabric'); return; }
  if (s.type === 'crates') { const n = Math.max(1, Math.round(L / .75)); for (let i = 0; i < n; i++) b.at(WX(long ? x0 + (i + .5) * w / n : cx), y, WZ(long ? cz : z0 + (i + .5) * d / n), R() * .2, () => { P.crate(b, { w: Math.min(.72, L / n - .04), h: .6, d: Math.min(w, d) - .04 }); if (R() < .6) { b.push(0, .6, 0, R() * .4); P.crate(b, { w: .55, h: .4, d: .45 }); b.pop(); } }); b.collide(WX(cx), y + .5, WZ(cz), w, 1.0, d, 'wood', { low: true }); return; }
  if (s.type === 'vent') { at(() => { b.box('t_hvac', 0, .55, 0, L, 1.1, Math.min(w, d), { c: .02 }); for (let i = 0; i < 6; i++) b.box('metaldark', -L / 2 + .1 + i * (L - .2) / 5, .6, Math.min(w, d) / 2 + .005, .03, .8, .01, { c: 0 }); b.cyl('galv', 0, 1.35, 0, .2, .2, .5, { seg: 14 }); b.cyl('galv', 0, 1.62, 0, .34, .22, .06, { seg: 14 }); }); b.collide(WX(cx), y + .7, WZ(cz), w, 1.4, d, 'metal', { low: true }); return; }
  if (s.type === 'antenna') { at(() => { b.box('t_steel', 0, .08, 0, L, .16, Math.min(w, d), { c: .01 }); for (const u of [-.18, .18]) b.cyl('t_steel', u, 1.0, 0, .035, .035, 1.9, { seg: 8 }); b.box('t_steel', 0, 1.0, 0, .45, .04, .04, { c: 0 }); b.box('t_steel', 0, 1.9, 0, .45, .04, .04, { c: 0 }); b.box('t_hvac', .25, 1.5, 0, .1, .7, .35, { c: .02 }); b.box('t_hvac', -.25, 1.2, .05, .1, .6, .3, { c: .02 }); b.cyl('black', 0, .5, .2, .02, .02, .9, { seg: 6 }); }); b.collide(WX(cx), y + 1.0, WZ(cz), w, 2.0, d, 'metal', { see: true }); return; }
  if (s.type === 'shelf' && ['exec', 'lounge', 'lobby', 'meeting'].includes(r?.type)) { const n = Math.max(1, Math.round(L / 1)); for (let i = 0; i < n; i++) at(() => { b.push(-L / 2 + (i + .5) * L / n, 0, 0); P.bookshelf(b, { w: L / n - .02, h: 2.1 }); b.pop(); b.push(-L / 2 + (i + .5) * L / n, 0, 0, Math.PI); P.bookshelf(b, { w: L / n - .02, h: 2.1 }); b.pop(); }); b.collide(WX(cx), y + 1.05, WZ(cz), w, 2.1, d, 'wood'); return; }
  if (s.type === 'shelf') { at(() => shelfRun(b, R, L, Math.min(w, d))); b.collide(WX(cx), y + 1.1, WZ(cz), w, 2.2, d, 'metal'); return; }
  if (s.type === 'rack') { const n = Math.max(1, Math.floor(L / .62)); for (let i = 0; i < n; i++) { const u = -L / 2 + (i + .5) * L / n; b.at(WX(long ? cx + u : cx), y, WZ(long ? cz : cz + u), long ? 0 : Math.PI / 2, () => T.rack(b, R, 'glow_led3')); } return; }
  if (s.type === 'part') { // перегородка до 2.2 м: стойка ресепшна, кабинка санузла, ширма
    const m = r?.type === 'wc' ? 't_marble' : r?.type === 'lobby' ? 't_walnut' : 't_wallg'; S(WX(x0), y, WZ(z0), WX(x1), y + 2.2, WZ(z1), m, 'xXzZY', C, { dens: 4 });
    if (r?.type === 'lobby') { b.at(WX(cx), y, WZ(cz), long ? 0 : Math.PI / 2, () => { b.box('t_marble', 0, 1.12, 0, L + .1, .04, Math.min(w, d) + .3, { c: .004 }); }); } return; }
  // оборудование: по комнате
  const t = r?.type;
  if (t === 'meeting' || t === 'exec' || t === 'office') { S(WX(x0), y, WZ(z0), WX(x1), y + 2.3, WZ(z1), 't_walnut', 'xXzZY', C, { dens: 4 }); for (let u = -L / 2 + .5; u < L / 2 - .3; u += .9) at(() => b.box('brass', u, 1.15, Math.min(w, d) / 2 + .005, .02, .3, .01, { c: 0 })); return; }   // стенка-шкаф
  if (t === 'kitchen') { for (let u = -L / 2; u < L / 2 - .3; u += .7) b.at(WX(long ? cx + u + .35 : cx), y, WZ(long ? cz : cz + u + .35), long ? 0 : Math.PI / 2, () => { b.box('t_steel', 0, 1.0, 0, .68, 2.0, Math.min(w, d), { c: .01 }); b.box('metal', .26, 1.1, Math.min(w, d) / 2 + .01, .02, .5, .02, { c: 0 }); }); b.collide(WX(cx), y + 1, WZ(cz), w, 2, d, 'metal'); return; }
  if (t === 'roof') { b.at(WX(cx), y, WZ(cz), long ? 0 : Math.PI / 2, () => L > 2.5 ? T.rtu(b, L - .2, Math.min(w, d) - .2) : T.block(b, L - .2)); return; }
  // техника: короб с трубами (стояк, насос, котёл)
  const H = t === 'machine' ? 1.9 : yc - y; S(WX(x0), y, WZ(z0), WX(x1), y + H, WZ(z1), t === 'machine' ? 't_hvac' : 't_hvac', 'xXzZY', C, { dens: 3 });
  if (t === 'machine') { at(() => { for (let i = 0; i < 3; i++) b.cyl('t_steel', -L / 2 + .3 + i * (L - .6) / 2, 2.4, 0, .07, .07, 1.0, { seg: 10 }); b.box('t_yellow', 0, H + .02, 0, L * .6, .04, .1, { c: 0 }); b.cyl('plasticred', L / 2 - .3, 1.2, Math.min(w, d) / 2 + .05, .09, .09, .04, { seg: 12, rx: Math.PI / 2 }); }); }
  else at(() => { for (let i = 0; i < 2; i++) b.cyl('t_steel', -L / 4 + i * L / 2, H / 2, Math.min(w, d) / 2 + .08, .05, .05, H, { seg: 8 }); });
}

/* фасад: подоконник, глухой пояс над потолком, стойки, стёкла; разбитое окно — без стекла, с перилами-упором */
function facade(K, F, s, y, fz, broken) {
  const { b, S, glass, C } = K, h = s.h, c = h ? s.a[1] : s.a[0], u0 = h ? s.a[0] : s.a[1], u1 = h ? s.b[0] : s.b[1], out = h ? (c < 1 ? -1 : 1) : (c < 1 ? -1 : 1), yc = y + CEIL;
  const box = (a0, a1, y0, y1, m, t0, t1, faces) => h ? S(WX(a0), y0, WZ(c + Math.min(t0, t1)), WX(a1), y1, WZ(c + Math.max(t0, t1)), m, faces, C, { dens: 2 }) : S(WX(c + Math.min(t0, t1)), y0, WZ(a0), WX(c + Math.max(t0, t1)), y1, WZ(a1), m, faces, C, { dens: 2 });
  const inF = h ? (out < 0 ? 'Z' : 'z') : (out < 0 ? 'X' : 'x'), outF = h ? (out < 0 ? 'z' : 'Z') : (out < 0 ? 'x' : 'X');
  box(u0, u1, y, y + .12, 't_alu', 0, out * .15, 'Y' + inF); box(u0, u1, yc, y + FH, 't_spandrel', 0, out * .15, inF + outF);
  const n = Math.max(1, Math.round((u1 - u0) / 1.5)), w = (u1 - u0) / n;
  for (let i = 0; i <= n; i++) { const u = u0 + i * w; h ? b.box('t_alu', WX(u), y + (CEIL + .12) / 2, WZ(c + out * .1), .06, CEIL - .12, .18, { c: 0, seg: 3 }) : b.box('t_alu', WX(c + out * .1), y + (CEIL + .12) / 2, WZ(u), .18, CEIL - .12, .06, { c: 0, seg: 3 }); }
  for (let i = 0; i < n; i++) { const u = u0 + (i + .5) * w, px = h ? u : c, pz = h ? c : u;
    if (broken.some(p => Math.hypot(p[0] - px, p[1] - pz) < w * .6)) { // разбитое: осколки по краям рамы, упор
      for (let j = 0; j < 7; j++) { const t = (j / 6 - .5) * (w - .1), hh = .1 + K.R() * .35; h ? b.box('glassg', WX(u + t), y + .12 + hh / 2, WZ(c + out * .06), w / 7, hh, .01, { c: 0, rz: (K.R() - .5) * .6 }) : b.box('glassg', WX(c + out * .06), y + .12 + hh / 2, WZ(u + t), .01, hh, w / 7, { c: 0, rx: (K.R() - .5) * .6 }); }
      h ? b.collide(WX(u), y + 1.2, WZ(c + out * .06), w, 2.4, .08, 'metal', { see: true }) : b.collide(WX(c + out * .06), y + 1.2, WZ(u), .08, 2.4, w, 'metal', { see: true }); continue; }
    glass(h ? WX(u) : WX(c + out * .06), y + .12 + (CEIL - .12) / 2, h ? WZ(c + out * .06) : WZ(u), h ? 0 : Math.PI / 2, w - .06, CEIL - .12, fz, true); }
}

/* стеклянная перегородка от пола до потолка в алюминиевых стойках */
function gwall(K, h, c, a0, a1, y, fz) {
  const { b, glass } = K, n = Math.max(1, Math.round((a1 - a0) / 1.2)), w = (a1 - a0) / n, P = (u, v) => h ? [WX(u), WZ(v)] : [WX(v), WZ(u)];
  for (let i = 0; i <= n; i++) { const [x, z] = P(a0 + i * w, c); b.box('t_alu', x, y + CEIL / 2, z, h ? .05 : .08, CEIL, h ? .08 : .05, { c: 0, seg: 3 }); }
  for (let i = 0; i < n; i++) { const [x, z] = P(a0 + (i + .5) * w, c); glass(x, y + CEIL / 2, z, h ? 0 : Math.PI / 2, w - .05, CEIL - .02, fz); b.box('t_alu', x, y + .02, z, h ? w : .08, .04, h ? .08 : w, { c: 0 }); b.box('t_alu', x, y + CEIL - .03, z, h ? w : .08, .06, h ? .08 : w, { c: 0 }); b.box('paintwhite', x, y + 1.2, z, h ? w - .05 : .084, .08, h ? .084 : w - .05, { c: 0 }); }   // матовая полоса на уровне глаз
}

/* дверной проём */
function doorway(K, F, D, k, y, yc, room, i) {
  const { b, S, C } = K, h = D.seg.h, [px, pz] = D.p, w = D.w, glassWall = D.seg.type === 'glass', H = D.kind === 'opening' ? 2.4 : 2.15, t = .06;
  const u = h ? px : pz, c = h ? pz : px;
  // перемычка
  if (glassWall) h ? b.box('t_alu', WX(u), y + H + .03, WZ(c), w, .06, .1, { c: 0 }) : b.box('t_alu', WX(c), y + H + .03, WZ(u), .1, .06, w, { c: 0 });
  else { const rA = room(h ? u : c - .3, h ? c - .3 : u), rB = room(h ? u : c + .3, h ? c + .3 : u), mA = matOf(F, 'wall', rA?.type), mB = matOf(F, 'wall', rB?.type);
    if (h) { S(WX(u - w / 2), y + H, WZ(c - t), WX(u + w / 2), yc, WZ(c), mA, 'zy', C, { dens: 4 }); S(WX(u - w / 2), y + H, WZ(c), WX(u + w / 2), yc, WZ(c + t), mB, 'Zy', C, { dens: 4 }); }
    else { S(WX(c - t), y + H, WZ(u - w / 2), WX(c), yc, WZ(u + w / 2), mA, 'xy', C, { dens: 4 }); S(WX(c), y + H, WZ(u - w / 2), WX(c + t), yc, WZ(u + w / 2), mB, 'Xy', C, { dens: 4 }); } }
  // порог для откосов лестницы и фасада не нужен; коробка: два стояка и верх на всю толщину стены + наличник с обеих сторон
  if (D.kind !== 'opening') { const fm = D.kind === 'glass' || glassWall ? 't_alu' : D.kind === 'fire' ? 'paintred' : 't_steel', dep = (glassWall ? .1 : .14), fw = .045;
    b.at(WX(h ? u : c), y, WZ(h ? c : u), h ? 0 : Math.PI / 2, () => { for (const s of [-1, 1]) { b.box(fm, s * (w / 2 - fw / 2), H / 2, 0, fw, H, dep, { c: .003 }); for (const z of [-1, 1]) b.box(fm, s * (w / 2 + .02), H / 2, z * (dep / 2 + .004), .07, H + .04, .008, { c: .002 }); } b.box(fm, 0, H - fw / 2, 0, w, fw, dep, { c: .003 }); for (const z of [-1, 1]) b.box(fm, 0, H + .02, z * (dep / 2 + .004), w + .1, .07, .008, { c: .002 }); });
    // полотно: на лестницу открывается внутрь лестничной клетки, из тамбура и коридора — в комнату; петли — где маршрут не поворачивает
    const rA = room(h ? u : c - .4, h ? c - .4 : u), rB = room(h ? u : c + .4, h ? c + .4 : u), area = r => r ? (r.rect[2] - r.rect[0]) * (r.rect[3] - r.rect[1]) * (r.type === 'stair' ? 1e3 : r.type === 'vest' || r.type === 'corridor' ? .25 : 1) : 0;
    const swing = area(rB) >= area(rA) ? 1 : -1, hinge = hingeFor(F, h, u, c, swing, i);
    DOORS.push({ id: `f${k}_${i}`, y, ax: h ? 'x' : 'z', c: h ? WZ(c) : WX(c), at: h ? WX(u) : WZ(u), w: w - .08, h: H - .05, hinge, swing, open: D.open ?? 0, m: D.kind === 'glass' ? 'glass' : D.kind === 'door' ? 'wood' : 'metal', look: DOORLOOK[D.kind] ?? 'office', lock: D.kind === 'locked' }); }
  // табличка над дверью лестницы: зелёный «выход» не горит, свет отключён
  if (D.kind === 'stair') { const s = room(h ? u : c - .4, h ? c - .4 : u)?.type === 'stair' ? 1 : -1; b.at(WX(h ? u : c + s * .08), y + 2.42, WZ(h ? c + s * .08 : u), h ? (s > 0 ? 0 : Math.PI) : (s > 0 ? Math.PI / 2 : -Math.PI / 2), () => T.exit(b)); }
}

// петли со стороны, куда маршрут после двери не поворачивает: открытое полотно не встаёт поперёк пути
function hingeFor(F, h, u, c, swing, i) {
  let lat = 0, n = 0; for (const r of routesOf(F)) for (let k = 1; k < r.length; k++) { const [ax, az] = r[k - 1], [bx, bz] = r[k], L = Math.hypot(bx - ax, bz - az); for (let t = 0; t <= L; t += .1) { const x = ax + (bx - ax) * t / (L || 1), z = az + (bz - az) * t / (L || 1), du = (h ? x : z) - u, dn = ((h ? z : x) - c) * swing; if (dn > .15 && dn < 1.4 && Math.abs(du) < 1.6) { lat += du; n++; } } }
  return n && Math.abs(lat / n) > .05 ? (lat > 0 ? -1 : 1) : (i % 2 ? 1 : -1);
}
/* лаз: решётка снята и прислонена к стене, проём 0.8 x 1.3 */
function vent(K, D, y, yc) {
  const { b, S, C } = K, h = D.seg.h, [px, pz] = D.p, u = h ? px : pz, c = h ? pz : px, w = D.w, top = 1.3;
  h ? S(WX(u - w / 2), y + top, WZ(c - .06), WX(u + w / 2), yc, WZ(c + .06), 't_wallg', 'zZy', C, { dens: 4 }) : S(WX(c - .06), y + top, WZ(u - w / 2), WX(c + .06), yc, WZ(u + w / 2), 't_wallg', 'xXy', C, { dens: 4 });
  b.at(WX(h ? u : c), y, WZ(h ? c : u), h ? 0 : Math.PI / 2, () => { for (const s of [-1, 1]) b.box('galv', s * (w / 2 + .03), top / 2, 0, .06, top, .16, { c: 0 }); b.box('galv', 0, top + .03, 0, w + .12, .06, .16, { c: 0 }); b.push(w / 2 + .45, 0, .14, 0, -.2); b.box('galv', 0, .62, 0, .8, 1.2, .02, { c: 0 }); for (let i = 0; i < 9; i++) b.box('metaldark', 0, .1 + i * .13, .012, .74, .03, .006, { c: 0 }); b.pop(); });
}
// короб вентиляции под потолком вдоль лаза (для вида: по полу ползком под коробом)
function ventDuct(K, v, y) { const { b } = K; for (let i = 1; i < v.length; i++) { const [ax, az] = v[i - 1], [bx, bz] = v[i], L = Math.hypot(bx - ax, bz - az); b.at(WX((ax + bx) / 2), y + 2.55, WZ((az + bz) / 2), Math.atan2(bx - ax, bz - az), () => b.box('galv', 0, 0, 0, .6, .4, L + .6, { c: .01, seg: 1 })); } }

/* стеллаж из стоек и полок с коробками */
function shelfRun(b, R, L, D) {
  const n = Math.max(1, Math.round(L / 1.2)), w = L / n; for (let i = 0; i <= n; i++) for (const s of [-1, 1]) b.box('t_yellow', -L / 2 + i * w, 1.1, s * (D / 2 - .03), .05, 2.2, .05, { c: 0 });
  for (let r = 0; r < 4; r++) { const yy = .15 + r * .62; b.box('t_steel', 0, yy, 0, L, .03, D, { c: 0 }); for (let i = 0; i < n; i++) { const u = -L / 2 + (i + .5) * w; if (R() < .8) b.box('cardboard', u + (R() - .5) * .2, yy + .17, 0, w * .7, .32, D * .8, { c: .004 }); if (R() < .4) b.box('cardboard', u + (R() - .5) * .3, yy + .4, 0, w * .4, .14, D * .6, { c: .003 }); } }
}

/* рабочие места: кубиклы вокруг прямоугольника укрытия */
function cubicles(K, F, c, y, R) {
  const { b } = K, [x0, z0, x1, z1] = c, w = x1 - x0, d = z1 - z0, long = w >= d, L = Math.max(w, d), D = Math.min(w, d), cx = WX((x0 + x1) / 2), cz = WZ((z0 + z1) / 2);
  const M = { level: levelOf(F), room: 'офис' };
  b.at(cx, y, cz, long ? 0 : Math.PI / 2, () => {
    b.group({ kind: 'b_cubicle', ...M }, () => { b.box('t_felt', 0, .62, 0, L, 1.24, .05, { c: .01 }); for (const s of [-1, 1]) { b.box('t_felt', s * (L / 2 - .025), .62, 0, .05, 1.24, D, { c: .01 }); b.box('t_alu', s * (L / 2 - .025), 1.25, 0, .06, .02, D, { c: 0 }); } b.box('t_alu', 0, 1.25, 0, L, .02, .06, { c: 0 }); b.collide(0, .62, 0, L, 1.24, .06, 'fabric'); });
    const n = Math.max(1, Math.floor(L / 1.5)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const u = -L / 2 + (i + .5) * L / n; b.group({ kind: 'b_workplace', ...M }, () => b.at(u, 0, s * D / 4, s > 0 ? Math.PI : 0, () => { b.collide(0, .37, 0, Math.min(1.4, L / n - .1), .74, Math.min(.7, D / 2 - .08), 'furniture', { low: true }); b.push(0, 0, 0); T.desk(b, Math.min(1.4, L / n - .1), Math.min(.7, D / 2 - .08)); b.pop(); b.push((R() - .5) * .3, .745, -.12); T.mon(b, R() < .15 ? 'glow_mon1' : null); b.pop(); if (R() < .5) { b.box('paper', .3, .76, .05, .21, .004, .3, { c: 0, ry: R() }); } })); if (R() < .7) b.group({ kind: 'chair', ...M }, () => b.at(u + (R() - .5) * .3, 0, s * (D / 2 + .35), s > 0 ? R() * 1.4 - .7 : Math.PI + R() * 1.4 - .7, () => T.ochair(b))); }
  });
}

const RT = new Map(); const routesOf = F => { if (!RT.has(F)) RT.set(F, [...Object.values(F.paths ?? {}), ...(F.patrols ?? []).map(p => p.points)].map(p => route(F, p, PLAN.size) ?? p)); return RT.get(F); };
export const STAT = { try: 0, put: 0 };
/* ---------- обстановка комнаты ----------
   Предметы ставятся спиной к стене, не ближе метра к двери и не на пути из конфига. */
function furnish(K, F, r, y, yc) {
  const { b, R } = K, [x0, z0, x1, z1] = r.rect, W = x1 - x0, Dp = z1 - z0, t = r.type, used = [];
  if (t === 'stair' || t === 'roof' || t === 'solid') return;
  const doors = F.doors.filter(d => Math.abs(d.p[0] - x0) < .02 || Math.abs(d.p[0] - x1) < .02 || Math.abs(d.p[1] - z0) < .02 || Math.abs(d.p[1] - z1) < .02).filter(d => d.p[0] >= x0 - .02 && d.p[0] <= x1 + .02 && d.p[1] >= z0 - .02 && d.p[1] <= z1 + .02);
  const blocks = (F.walls ?? []).map(w => w.slice(0, 4)).concat(F.cover ?? [], (F.columns ?? []).map(([x, z]) => [x - .3, z - .3, x + .3, z + .3]));
  const paths = routesOf(F), vents = F.vents ?? [];
  const free = (rc, pathGap = .45) => { if (rc[0] < x0 + .05 || rc[2] > x1 - .05 || rc[1] < z0 + .05 || rc[3] > z1 - .05) return false; if (blocks.some(q => overlap(rc, q, .05)) || used.some(q => overlap(rc, q, .08))) return false;
    if (doors.some(d => { const dx = Math.max(rc[0] - d.p[0], 0, d.p[0] - rc[2]), dz = Math.max(rc[1] - d.p[1], 0, d.p[1] - rc[3]); return Math.hypot(dx, dz) < 1.05; })) return false;
    for (const p of paths) for (let i = 1; i < p.length; i++) if (segRect(p[i - 1], p[i], rc, pathGap)) return false;
    for (const v of vents) for (let i = 1; i < v.length; i++) if (segRect(v[i - 1], v[i], rc, .5)) return false; return true; };
  const lv = levelOf(F), put = fn => b.group({ kind: 'item', level: lv, room: r.name }, fn);
  // поставить вдоль стены: w — ширина вдоль стены, d — глубина; fn рисует в локальных осях (спина к -z)
  const wallPut = (w, d, fn, sides = 'nsew', gap = .08) => { STAT.try++; for (const sd of sides) { const along = sd === 'n' || sd === 's', len = along ? W : Dp; for (let tries = 0; tries < 40; tries++) { const u = (along ? x0 : z0) + w / 2 + .1 + R() * Math.max(0, len - w - .2);
          const rc = sd === 's' ? [u - w / 2, z0 + gap, u + w / 2, z0 + gap + d] : sd === 'n' ? [u - w / 2, z1 - gap - d, u + w / 2, z1 - gap] : sd === 'w' ? [x0 + gap, u - w / 2, x0 + gap + d, u + w / 2] : [x1 - gap - d, u - w / 2, x1 - gap, u + w / 2];
          if (!free(rc)) continue; used.push(rc); STAT.put++; const cx = (rc[0] + rc[2]) / 2, cz = (rc[1] + rc[3]) / 2, ry = { s: 0, n: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }[sd];
          const ox = { s: 0, n: 0, w: -1, e: 1 }[sd] * d / 2, oz = { s: -1, n: 1, w: 0, e: 0 }[sd] * d / 2;
          put(() => b.at(WX(cx + ox * 0), y, WZ(cz), ry, () => { b.push(0, 0, -d / 2); fn(b); b.pop(); })); return true; } } return false; };
  const midPut = (w, d, fn, ry = 0) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; for (const [ox, oz] of [[0, 0], [.4, 0], [-.4, 0], [0, .4], [0, -.4], [.8, 0], [-.8, 0]]) { const ww = ry ? d : w, dd = ry ? w : d, rc = [cx + ox - ww / 2, cz + oz - dd / 2, cx + ox + ww / 2, cz + oz + dd / 2]; if (!free(rc, .35)) continue; used.push(rc); put(() => b.at(WX(cx + ox), y, WZ(cz + oz), ry, fn)); return true; } return false; };
  const ceilGrid = (step = 2.4) => { for (let x = x0 + step / 2; x < x1; x += step) for (let z = z0 + step / 2; z < z1; z += step) if (!(F.lights ?? []).some(l => Math.hypot(l.p[0] - x, l.p[1] - z) < 1)) put(() => b.at(WX(x), yc, WZ(z), 0, () => T.panel(b))); };
  const long = W >= Dp, sides = long ? 'ns' : 'ew', ends = long ? 'ew' : 'ns';
  switch (t) {
    case 'exec': { ceilGrid(2.4); wallPut(2.4, 1.9, b => { b.push(0, 0, 1.0); T.exdesk(b); b.pop(); b.at(0, 0, .25, 0, () => T.armchair(b, 't_leather')); b.at(.8, .77, 1.0, 0, () => P.laptop(b)); }, sides) || wallPut(1.5, 1.4, b => T.workplace(b, R), 'nsew');
      wallPut(1, .32, b => { b.push(0, 0, .16); P.bookshelf(b); b.pop(); }, 'nsew'); wallPut(1, .32, b => { b.push(0, 0, .16); P.bookshelf(b); b.pop(); }, 'nsew'); wallPut(.5, .6, b => { b.push(0, 0, .3); T.cabinet(b); b.pop(); }, 'nsew');
      wallPut(.45, .45, b => { b.push(0, 0, .22); T.plant(b, R); b.pop(); }, 'nsew'); if (W * Dp > 20) { wallPut(2.1, .95, b => { b.push(0, 0, .45); T.sofa(b, 2.1); b.pop(); }, ends); wallPut(.85, .85, b => { b.push(0, 0, .42); T.armchair(b); b.pop(); }, 'nsew'); } break; }
    case 'office': { ceilGrid(2.4); for (let i = 0; i < 3; i++) wallPut(.5, .6, b => { b.push(0, 0, .3); T.cabinet(b); b.pop(); }); wallPut(.6, .55, b => { b.push(0, 0, .3); T.printer(b); b.pop(); }); if (W * Dp > 30) { wallPut(.45, .45, b => { b.push(0, 0, .22); T.plant(b, R); b.pop(); }); wallPut(1.8, .05, b => { b.at(0, 1.5, .03, 0, () => T.whiteboard(b)); }); } else { wallPut(1.5, 1.4, b => T.workplace(b, R)); } break; }
    case 'meeting': { ceilGrid(2.4); const tl = Math.max(1.6, (long ? W : Dp) - 3.0), td = Math.min(1.3, (long ? Dp : W) - 2.6); if (td > .7) midPut(tl, td, b => { b.box('t_walnut', 0, .74, 0, tl, .05, td, { c: .02 }); for (const x of [-tl / 3, tl / 3]) b.box('metaldark', x, .37, 0, .5, .7, .4, { c: .01 }); b.collide(0, .38, 0, tl, .78, td, 'furniture', { low: true, block: true }); const n = Math.max(2, Math.floor(tl / .75)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) if (R() < .85) b.at(-tl / 2 + (i + .5) * tl / n + (R() - .5) * .2, 0, s * (td / 2 + .4), (s > 0 ? Math.PI : 0) + (R() - .5) * .8, () => T.ochair(b)); }, long ? 0 : Math.PI / 2);
      wallPut(1.2, .1, b => b.at(0, 1.4, .05, 0, () => T.tvflat(b, 'glow_mon1')), ends); wallPut(.45, .45, b => { b.push(0, 0, .22); T.plant(b, R); b.pop(); }); break; }
    case 'kitchen': { ceilGrid(2.4); wallPut(3.0, .62, b => { b.push(0, 0, .3); P.counter(b, 3.0); b.at(-.6, 0, 0, 0, () => P.sink(b)); b.at(0, 1.6, -.15, 0, () => P.wallcab(b, 3.0)); for (let i = 0; i < 3; i++) b.box('ceramic', .6 + i * .12, .9, 0, .08, .1, .08, { c: .01 }); b.pop(); }, sides) || wallPut(1.8, .62, b => { b.push(0, 0, .3); P.counter(b, 1.8); b.pop(); });
      wallPut(.62, .66, b => { b.push(0, 0, .33); P.fridge(b); b.pop(); }); wallPut(.4, .4, b => { b.push(0, 0, .2); T.cooler(b); b.pop(); });
      midPut(1.6, 1.8, b => { P.table(b, { w: 1.4, d: .8, m: 'paintwhite' }); for (const [cx, cz, ry] of [[-.4, -.7, 0], [.4, -.7, 0], [-.4, .7, Math.PI], [.4, .7, Math.PI]]) b.at(cx, 0, cz, ry + (R() - .5) * .5, () => P.chair(b)); }); break; }
    case 'wc': { const n = Math.max(1, Math.min(3, Math.floor((long ? W : Dp) / 1.2) - 1)); for (let i = 0; i < n; i++) wallPut(.95, 1.3, b => { b.at(0, 0, .3, 0, () => T.toilet(b)); for (const s of [-1, 1]) b.box('t_wallg', s * .47, 1.0, .65, .03, 1.9, 1.3, { c: 0 }); b.collide(0, 1, .65, .95, 2, 1.3, 'metal', { see: false }); }, sides); wallPut(1.0, .55, b => { b.push(0, 0, .27); T.vanity(b); b.pop(); }); break; }
    case 'service': { if (/Копир/.test(r.name)) { wallPut(.6, .55, b => { b.push(0, 0, .3); T.printer(b); b.pop(); }); wallPut(.6, .55, b => { b.push(0, 0, .3); T.printer(b); b.pop(); }); wallPut(1.2, .6, b => { b.push(0, 0, .3); P.counter(b, 1.2); b.pop(); }); }
      else if (/Архив/.test(r.name)) { for (let i = 0; i < 3; i++) wallPut(1.6, .5, b => { b.push(0, 0, .25); shelfRun(b, R, 1.6, .5); b.pop(); b.collide(0, 1.1, .25, 1.6, 2.2, .5, 'metal'); }); }
      else if (/Щитов/.test(r.name)) { for (let i = 0; i < 4; i++) wallPut(.8, .5, b => { b.box('t_hvac', 0, 1.0, .25, .78, 2.0, .45, { c: .01 }); b.box('t_yellow', 0, 1.7, .48, .2, .14, .004, { c: 0 }); b.box('glow_led3', .3, 1.85, .48, .02, .02, .004, { c: 0 }); b.collide(0, 1, .25, .8, 2, .5, 'metal'); }, 'nsew'); }
      else if (/Гардероб/.test(r.name)) { wallPut(1.6, .6, b => { b.box('t_steel', 0, 1.7, .25, 1.6, .03, .5, { c: 0 }); for (let i = 0; i < 5; i++) b.box(i % 2 ? 't_leather' : 't_felt', -.6 + i * .3, 1.2, .3, .05, .9, .4, { c: .02 }); b.collide(0, 1.2, .3, 1.6, 1.2, .5, 'fabric', { see: true }); }); }
      else { wallPut(1.2, .45, b => { b.push(0, 0, .22); shelfRun(b, R, 1.2, .45); b.pop(); b.collide(0, 1.1, .22, 1.2, 2.2, .45, 'metal'); }); for (let i = 0; i < 3; i++) if (R() < .6) wallPut(.5, .4, b => P.carton(b, 0, 0, .2, .45, .32, .4, R())); put(() => b.at(WX(x0 + .3), yc - .25, WZ((z0 + z1) / 2), 0, () => b.cyl('t_steel', 0, 0, 0, .06, .06, Math.max(.2, Dp - .2), { seg: 8, rx: Math.PI / 2 }))); }
      break; }
    case 'storage': { for (let i = 0; i < 5; i++) wallPut(.7, .7, b => { b.push(0, 0, .35); P.crate(b); b.pop(); if (R() < .5) { b.push(0, .62, .35, R()); P.crate(b, { w: .6, h: .4, d: .45 }); b.pop(); } }); wallPut(1.2, 1.0, b => { b.push(0, 0, .5); P.pallet(b); for (let i = 0; i < 4; i++) P.carton(b, -.3 + (i % 2) * .6, .14 + Math.floor(i / 2) * .33, 0, .5, .32, .4, R() * .3, true); b.pop(); b.collide(0, .4, .5, 1.15, .8, .95, 'wood', { low: true }); }); break; }
    case 'server': { ceilGrid(1.8); for (let i = 0; i < 4; i++) wallPut(.62, 1.0, b => { b.push(0, 0, .5); T.rack(b, R, 'glow_led3b'); b.pop(); }, sides); put(() => b.at(WX((x0 + x1) / 2), yc - .3, WZ((z0 + z1) / 2), long ? Math.PI / 2 : 0, () => T.tray(b, (long ? W : Dp) - .6))); wallPut(1.2, .85, b => { b.box('t_hvac', 0, .95, .42, 1.2, 1.9, .82, { c: .01 }); b.collide(0, .95, .42, 1.2, 1.9, .85, 'metal'); }, ends); break; }
    case 'security': { if (/Пост/.test(r.name)) { wallPut(3.6, .2, b => { T.monwall(b, ['glow_mon1', 'glow_mon2']); b.collide(0, 1.3, .06, 3.6, 2.6, .2, 'metal'); }, 'ns') ; wallPut(.5, .6, b => { b.push(0, 0, .3); T.cabinet(b); b.pop(); }); wallPut(1.8, 1.0, b => { b.push(0, 0, .5); T.maptable(b); b.pop(); }); }
      else { for (let i = 0; i < 3; i++) wallPut(1.9, .5, b => { b.push(0, 0, .24); P.locker(b, { n: 5, open: R() < .5 ? 1 : -1 }); b.pop(); }, sides); midPut(1.6, .36, b => T.bench(b), long ? 0 : Math.PI / 2); } break; }
    case 'machine': { for (let i = 0; i < 2; i++) wallPut(1.0, .8, b => { b.box('t_hvac', 0, .7, .4, 1.0, 1.4, .8, { c: .02 }); b.cyl('t_steel', 0, 1.9, .4, .1, .1, 1.0, { seg: 10 }); b.cyl('plasticred', .3, 1.1, .82, .08, .08, .04, { seg: 12, rx: Math.PI / 2 }); b.collide(0, .7, .4, 1.0, 1.4, .8, 'metal'); }); put(() => b.at(WX(x0 + .25), yc - .3, WZ((z0 + z1) / 2), 0, () => { b.cyl('t_steel', 0, 0, 0, .1, .1, Dp - .3, { seg: 10, rx: Math.PI / 2 }); b.cyl('t_yellow', .3, -.1, 0, .06, .06, Dp - .3, { seg: 8, rx: Math.PI / 2 }); })); break; }
    case 'lobby': { ceilGrid(2.4); wallPut(2.0, .9, b => { b.push(0, 0, .45); T.sofa(b, 2.0, 't_felt'); b.pop(); }); wallPut(.45, .45, b => { b.push(0, 0, .22); T.plant(b, R); b.pop(); }); wallPut(.45, .45, b => { b.push(0, 0, .22); T.plant(b, R); b.pop(); }); wallPut(1.2, .05, b => b.at(0, 1.6, .03, 0, () => T.art(b, 1.2, .8))); break; }
    case 'lounge': { ceilGrid(2.4); wallPut(2.1, .95, b => { b.push(0, 0, .45); T.sofa(b, 2.1); b.pop(); }); wallPut(2.1, .95, b => { b.push(0, 0, .45); T.sofa(b, 2.1); b.pop(); }); midPut(1.2, .65, b => T.ctable(b)); wallPut(.85, .85, b => { b.push(0, 0, .42); T.armchair(b); b.pop(); }); wallPut(.45, .45, b => { b.push(0, 0, .22); T.plant(b, R); b.pop(); }); wallPut(1.2, .05, b => b.at(0, 1.6, .03, 0, () => T.art(b, 1.4, .9))); break; }
    case 'vest': { wallPut(.3, .2, b => b.at(0, .25, .12, 0, () => P.extinguisher(b))); wallPut(.6, .2, b => { b.box('paintred', 0, 1.3, .1, .6, .7, .18, { c: .01 }); b.box('glassg', 0, 1.3, .2, .5, .55, .005, { c: 0 }); }); break; }
    case 'corridor': { ceilGrid(2.4); if (W * Dp > 6 && R() < .7) wallPut(.4, .4, b => { b.push(0, 0, .2); T.cooler(b); b.pop(); }); if (R() < .6) wallPut(.45, .45, b => { b.push(0, 0, .22); T.plant(b, R, .9); b.pop(); }); break; }
  }
}

/* ---------- «картинные» места: что-то уже случилось ---------- */
function landmarks(K, F, y, yc) {
  const { b, R } = K;
  for (const m of F.landmarks ?? []) b.group({ kind: 'mark', label: m.name, level: levelOf(F) }, () => { const [px, pz] = m.p, x = WX(px), z = WZ(pz), nm = m.name;
    if (/лужа/i.test(nm)) { const n = /окн/.test(nm) ? 1 : 0; b.at(x + (px < 1 ? .9 : px > 27 ? -.9 : 0), y, z + (pz < 1 ? .9 : pz > 15 ? -.9 : 0), R() * 3, () => { b.box('t_roof', 0, .003, 0, 1.9, .006, 1.3, { c: .3 }); b.box('t_roof', .6, .004, .4, .9, .006, .8, { c: .3 }); if (n) for (let i = 0; i < 14; i++) b.box('glassg', (R() - .5) * 2.2, .008, (R() - .5) * 1.6, .04 + R() * .1, .006, .03 + R() * .08, { c: 0, ry: R() * 3 }); }); }
    if (/Течь/.test(nm)) b.at(x, yc - .25, z, 0, () => { b.cyl('t_steel', 0, 0, 0, .09, .09, 3, { seg: 10, rz: Math.PI / 2 }); b.box('rust', 0, -.02, 0, .25, .2, .25, { c: .02 }); });
    if (/Пар/.test(nm)) b.at(x, y, z, 0, () => { b.cyl('t_hvac', 0, .9, 0, .55, .55, 1.8, { seg: 18 }); b.cyl('t_steel', 0, 2.1, 0, .12, .12, .6, { seg: 10 }); b.collide(0, .9, 0, 1.1, 1.8, 1.1, 'metal'); });
    if (/шкаф/.test(nm)) b.at(x, y, z, .4, () => { b.push(0, .16, 0, 0, Math.PI / 2 - .08); b.box('wooddark', 0, 0, 0, 1.0, .3, 1.9, { c: .01 }); b.pop(); for (let i = 0; i < 16; i++) b.box(['leather', 'fabricblue', 'fabricred', 'cardboard', 'paper'][i % 5], (R() - .5) * 1.8, .02, (R() - .5) * 2.4, .17, .03 + R() * .02, .24, { c: .002, ry: R() * 3 }); b.collide(0, .2, 0, 1.0, .4, 1.9, 'wood', { low: true }); });
    if (/Опрокинут/.test(nm)) b.at(x, y, z, .3, () => { b.push(0, .4, 0, 0, 0, Math.PI / 2); P.table(b, { w: 1.4, d: .8, m: 'paintwhite' }); b.pop(); for (let i = 0; i < 3; i++) b.at((R() - .5) * 2, 0, (R() - .5) * 2, R() * 3, () => { b.push(0, .21, 0, 0, Math.PI / 2); P.chair(b); b.pop(); }); for (let i = 0; i < 8; i++) b.box('paper', (R() - .5) * 2.4, .003, (R() - .5) * 2, .21, .003, .3, { c: 0, ry: R() * 3 }); });
  });
}

/* ---------- лампы этажа: отдельные источники, горящие делятся на 4 канала по месту ---------- */
function lights(K, F, k, y, yc) {
  const { b } = K, inStair = l => F.rooms.some(r => r.type === 'stair' && l.p[0] >= r.rect[0] && l.p[0] <= r.rect[2] && l.p[1] >= r.rect[1] && l.p[1] <= r.rect[3]);
  const th = THEME[F.theme] ?? THEME.cold;
  // один канал — один цвет: 1 красные аварийные, 2 потолочные панели, 3 лампы, 4 экраны
  const CH = { red: 1, panel: 2, lamp: 3, screen: 4 }, grp = new Map(); for (const l of F.lights) if (l.on && !inStair(l)) grp.set(l, CH[l.kind]);
  F.lights.forEach((l, i) => { if (inStair(l)) return; b.group({ kind: 'light_' + l.kind, level: k }, () => { const x = WX(l.p[0]), z = WZ(l.p[1]), ch = grp.get(l), id = `${l.kind}${i}_`, lamp = (o, yy) => L(ch, `${id}${k}`, o.kind ?? 'panel', x, yy, z, { fl: k, ...o });
    if (l.kind === 'red') { b.at(x, yc, z, 0, () => { b.box('plasticgrey', 0, -.06, 0, .32, .12, .14, { c: .02 }); b.box(l.on ? 'glow_r' + ch : 'plasticred', 0, -.125, 0, .26, .01, .1, { c: 0 }); }); if (l.on) lamp({ power: th.red[1] * 1.25, color: th.red[0], cone: -.7, r: .1, flicker: F.theme === 'tech' && i % 3 === 0 ? 'dying' : 'none' }, yc - .16); }
    else if (l.kind === 'panel') { b.at(x, yc, z, 0, () => { b.box('paintwhite', 0, -.012, 0, .62, .024, .62, { c: 0 }); b.box(l.on ? 'glow_o' + ch : 'paintwhite', 0, -.026, 0, .56, .004, .56, { c: 0 }); }); if (l.on) lamp({ r: .3, power: th.panel[1] * 1.1, color: th.panel[0], cone: -.1, flicker: th.panel[2] }, yc - .05); }
    else if (l.kind === 'lamp') { b.at(x, y, z, 0, () => { b.box('t_walnut', 0, .35, 0, .45, .7, .45, { c: .01 }); b.collide(0, .35, 0, .45, .7, .45, 'wood', { low: true }); b.push(0, .7, 0); T.banker(b, l.on ? 'glow_w' + ch : null); b.pop(); }); if (l.on) lamp({ kind: 'bulb', r: .05, power: th.lamp[1], color: th.lamp[0], cone: -1 }, y + 1.05); }
    else if (l.kind === 'screen') { if (l.on) lamp({ r: .4, power: .9, color: 0x8fb1ff, cone: -1 }, y + 1.3); }
  }); });
}

/* ---------- лестница: площадки, марши, перила, завал и решётка, выход вниз ---------- */
function stairs(K, Sh, name) {
  const { b, S, R } = K, C = 'concrete', nc = { co: { walk: true }, dens: 6 }, n = 10, run = (Sh.zm - Sh.zl) / n, rise = FH / 2 / n;
  for (let s = Sh.kmin; s <= Sh.kmax; s++) {
    const y = s * FH;
    if (s >= 0) S(Sh.x0, y - .22, Sh.z0, Sh.x1, y, Sh.zl, 't_stair', s ? 'YyZ' : 'Y', C, nc);
    if (s === Sh.kmax) break;
    S(Sh.x0, y + FH / 2 - .22, Sh.zm, Sh.x1, y + FH / 2, Sh.z1, 't_stair', 'Yyz', C, nc);
    for (let i = 0; i < n; i++) {
      if (s >= 0) S(Sh.xm + .1, y + (i + 1) * rise - .3, Sh.zl + i * run, Sh.x1, y + (i + 1) * rise, Sh.zl + (i + 1) * run, 't_stair', 'zZYy', C, nc);
      S(Sh.x0, y + FH / 2 + (i + 1) * rise - .3, Sh.zm - (i + 1) * run, Sh.xm - .1, y + FH / 2 + (i + 1) * rise, Sh.zm - i * run, 't_stair', 'zZYy', C, nc);
    }
    // перила вдоль средней стенки: поручень, стойки, нижний пояс
    for (const [x, za, ya, zb, yb] of [[Sh.xm + .14, Sh.zl, y, Sh.zm, y + FH / 2], [Sh.xm - .14, Sh.zm, y + FH / 2, Sh.zl, y + FH]]) { if (s < 0 && x > Sh.xm) continue; b.tube('t_rail', [[x, ya + .95, za], [x, yb + .95, zb]], .024, 8); b.tube('t_rail', [[x, ya + .45, za], [x, yb + .45, zb]], .012, 6); for (let q = 0; q <= 5; q++) { const t = q / 5; b.tube('t_rail', [[x, ya + (yb - ya) * t, za + (zb - za) * t], [x, ya + (yb - ya) * t + .95, za + (zb - za) * t]], .014, 6); } }
    // красный аварийный свет на средней площадке
    const yy = y + FH / 2 + 2.1; b.at(Sh.x0 + .08, yy, Sh.zm + .5, Math.PI / 2, () => { b.box('plasticgrey', 0, 0, 0, .3, .12, .1, { c: .02 }); b.box('glow_r6', 0, 0, .052, .26, .09, .004, { c: 0 }); }); L(6, `st${name}${s}`, 'panel', Sh.x0 + .2, yy, Sh.zm + .5, { r: .1, power: .9, color: 0xff2a14, dir: [1, 0, 0], cone: -.6 });
  }
  // красный свет у двери этажа и номер этажа на стене
  for (let s = Math.max(0, Sh.kmin); s <= Sh.kmax; s++) { const y = s * FH; b.at(Sh.x1 - .08, y + 2.35, (Sh.z0 + Sh.zl) / 2, -Math.PI / 2, () => { b.box('plasticgrey', 0, 0, 0, .3, .12, .1, { c: .02 }); b.box('glow_r6', 0, 0, .052, .26, .09, .004, { c: 0 }); }); L(6, `sd${name}${s}`, 'panel', Sh.x1 - .2, y + 2.35, (Sh.z0 + Sh.zl) / 2, { r: .1, power: .7, color: 0xff2a14, dir: [-1, 0, 0], cone: -.6 });
    const lvl = s >= NF ? 'К' : String(NF - s); b.at(Sh.x0 + .02, y + 1.6, Sh.z0 + 1.0, Math.PI / 2, () => { b.box('t_yellow', 0, 0, 0, .5, .5, .01, { c: 0 }); b.box('black', 0, 0, .006, .22, .32, .002, { c: 0 }); b.box('t_yellow', 0, .02, .008, .06, .22, .002, { c: 0 }); }); void lvl; }
  // средняя стенка между маршами и обшивка шахты в толще перекрытий
  S(Sh.xm - .1, Sh.kmin * FH, Sh.zl, Sh.xm + .1, Sh.kmax * FH + 1.05, Sh.zm, 't_shaft', 'xX', C, { dens: 4 });
  for (let s = Sh.kmin; s < Sh.kmax; s++) { const y = s * FH; S(Sh.x0 - .06, y + CEIL, Sh.z0 - .06, Sh.x0 + .06, y + FH - .3, Sh.z1 + .06, 't_shaft', 'X', C, { dens: 3 }); S(Sh.x1 - .06, y + CEIL, Sh.z0 - .06, Sh.x1 + .06, y + FH - .3, Sh.z1 + .06, 't_shaft', 'x', C, { dens: 3 }); S(Sh.x0, y + CEIL, Sh.z0 - .06, Sh.x1, y + FH - .3, Sh.z0 + .06, 't_shaft', 'Z', C, { dens: 3 }); S(Sh.x0, y + CEIL, Sh.z1 - .06, Sh.x1, y + FH - .3, Sh.z1 + .06, 't_shaft', 'z', C, { dens: 3 }); }
  // верхняя площадка: перила над маршем вниз
  { const y = Sh.kmax * FH; b.tube('t_rail', [[Sh.xm + .1, y + 1.0, Sh.zl], [Sh.x1 - .05, y + 1.0, Sh.zl]], .024, 8); for (let x = Sh.xm + .3; x < Sh.x1; x += .5) b.tube('t_rail', [[x, y, Sh.zl], [x, y + 1.0, Sh.zl]], .014, 6); b.collide((Sh.xm + Sh.x1) / 2, y + .55, Sh.zl, Sh.x1 - Sh.xm, 1.1, .08, 'metal', { see: true }); }
  if (name === 'A') { // нижний этаж: пол под маршами; завал между этажами 1 и 2 (марш вниз с этажа 1 засыпан)
    S(Sh.x0, -.22, Sh.zl, Sh.x1, 0, Sh.z1, 't_stair', 'Y', C, nc);
    const y = 2 * FH; b.at(Sh.x0 + 1, y, Sh.zl + .9, 0, () => { for (let i = 0; i < 16; i++) b.box(i % 3 ? 't_stair' : 't_parapet', (R() - .5) * 1.6, -.2 + R() * 1.0, (R() - .5) * 1.4, .3 + R() * .5, .2 + R() * .3, .3 + R() * .5, { c: .05, ry: R() * 3, rx: (R() - .5) * .6 }); b.push(0, .5, 0, .4, 0, .5); b.box('c_office', 0, 0, 0, 1.8, .03, 1.2, { c: 0 }); b.pop(); b.box('t_steel', .2, .6, .2, .1, .1, 2.2, { c: 0, rx: .5, ry: .3 }); });
    b.collide((Sh.x0 + Sh.xm) / 2, y + .8, Sh.zl + .9, Sh.xm - Sh.x0, 2.4, 1.6, 'concrete');
  } else { // решётка на марше вниз с этажа 2 и выход вниз с этажа 3
    const y = FH; b.at((Sh.x0 + Sh.xm) / 2, y, Sh.zl + .1, 0, () => { b.box('t_steel', 0, 2.2, 0, Sh.xm - Sh.x0, .05, .05, { c: 0 }); for (let x = -.9; x <= .91; x += .12) b.box('t_steel', x, 1.1, 0, .02, 2.2, .02, { c: 0 }); b.box('t_steel', 0, .1, 0, Sh.xm - Sh.x0, .05, .05, { c: 0 }); b.box('t_steel', 0, 1.1, 0, Sh.xm - Sh.x0, .04, .04, { c: 0 }); b.box('metaldark', .3, 1.05, .04, .08, .12, .04, { c: .01 }); });
    b.collide((Sh.x0 + Sh.xm) / 2, y + 1.1, Sh.zl + .1, Sh.xm - Sh.x0, 2.2, .08, 'metal', { see: true });
    S(Sh.x0, -FH - .3, Sh.z0, Sh.x1, -FH, Sh.z1, 't_stair', 'Y', C, { dens: 2 });
    b.at((Sh.x0 + Sh.xm) / 2, -FH / 2, Sh.z1 - .06, Math.PI, () => { b.box('t_steel', 0, 1.05, 0, 1.0, 2.1, .05, { c: .006 }); b.box('t_yellow', 0, 1.6, .03, .4, .16, .004, { c: 0 }); });
    S(Sh.x0, -FH, Sh.z0 - .06, Sh.x1, 0, Sh.z0, 't_shaft', 'Z', C, { dens: 3 }); S(Sh.x0 - .06, -FH, Sh.z0, Sh.x0, 0, Sh.z1, 't_shaft', 'X', C, { dens: 3 }); S(Sh.x1, -FH, Sh.z0, Sh.x1 + .06, 0, Sh.z1, 't_shaft', 'x', C, { dens: 3 }); S(Sh.x0, -FH, Sh.z1, Sh.x1, 0, Sh.z1 + .06, 't_shaft', 'z', C, { dens: 3 });
  }
}

/* ---------- крыша ---------- */
function roof(K) {
  const { b, S, R } = K, C = 'concrete', y = ROOF, yh = ROOF + HEAD, F = PLAN.roof, W = planWalls(F, PLAN.size);
  // верх лестницы Б: потолок и обшивка под крышей
  S(SB.x0, y - .4, SB.z0, SB.x1, y - .3, SB.z1, 't_shaft', 'y', C, { dens: 3 }); { const yy = 2 * FH; S(SB.x0 - .06, yy + CEIL, SB.z0 - .06, SB.x0 + .06, y - .3, SB.z1 + .06, 't_shaft', 'X', C, { dens: 3 }); S(SB.x1 - .06, yy + CEIL, SB.z0 - .06, SB.x1 + .06, y - .3, SB.z1 + .06, 't_shaft', 'x', C, { dens: 3 }); S(SB.x0, yy + CEIL, SB.z0 - .06, SB.x1, y - .3, SB.z0 + .06, 't_shaft', 'Z', C, { dens: 3 }); S(SB.x0, yy + CEIL, SB.z1 - .06, SB.x1, y - .3, SB.z1 + .06, 't_shaft', 'z', C, { dens: 3 }); }
  for (const r of F.rooms) { const [x0, z0, x1, z1] = r.rect.map((v, i) => i % 2 ? WZ(v) : WX(v));
    if (r.type === 'roof') S(x0, y - .3, z0, x1, y, z1, 't_roof', 'Y', C, { dens: 2.6, co: { slab: true, walk: true } });
    if (r.type === 'solid') { S(x0, y - .3, z0, x1, y + 3.0, z1, 't_parapet', 'xXzZY', C, { dens: 2 }); S(x0 - .1, y + 3.0, z0 - .1, x1 + .1, y + 3.15, z1 + .1, 't_steel', 'xXzZYy', C, { dens: 2 }); b.at((x0 + x1) / 2, y, z0 - .03, Math.PI, () => { b.box('t_steel', 0, 1.05, 0, 1.0, 2.1, .05, { c: .006 }); for (const yy of [.6, 1.4]) b.box('metaldark', 0, yy, .03, .9, .2, .01, { c: 0 }); b.box('t_yellow', 0, 1.65, .03, .32, .22, .004, { c: 0 }); }); } }
  // будка лестницы А: стены по плану, проём двери, крыша будки
  const gaps = W.doors.filter(d => d.ok);
  b.group({ level: NF, kind: 'b_head' }, () => { for (const s of W.segs) { if (s.rect) { wallBlock(K, F, s, y, (px, pz) => ({ type: 'roof' })); continue; } const inHead = s.rooms.includes('headA'); if (!inHead) continue;
    const h = s.h, c = h ? s.a[1] : s.a[0], u0 = h ? s.a[0] : s.a[1], u1 = h ? s.b[0] : s.b[1], t = .12;
    h ? S(WX(u0 - .06), y, WZ(c - t / 2), WX(u1 + .06), yh, WZ(c + t / 2), 't_parapet', 'zZxX', C, { dens: 4 }) : S(WX(c - t / 2), y, WZ(u0 - .06), WX(c + t / 2), yh, WZ(u1 + .06), 't_parapet', 'xXzZ', C, { dens: 4 }); }
  for (const d of gaps) { const h = d.seg.h, [px, pz] = d.p; h ? S(WX(px - .5), y + 2.15, WZ(pz - .06), WX(px + .5), yh, WZ(pz + .06), 't_parapet', 'zZy', C, { dens: 4 }) : S(WX(px - .06), y + 2.15, WZ(pz - .5), WX(px + .06), yh, WZ(pz + .5), 't_parapet', 'xXy', C, { dens: 4 });
    b.at(WX(px), y, WZ(pz), h ? 0 : Math.PI / 2, () => { for (const s of [-1, 1]) b.box('t_steel', s * .48, 1.075, 0, .045, 2.15, .14, { c: .003 }); b.box('t_steel', 0, 2.13, 0, 1.0, .045, .14, { c: .003 }); }); }
  const [hx0, hz0, hx1, hz1] = PLAN.stairs.A.rect; S(WX(hx0) - .15, yh, WZ(hz0) - .15, WX(hx1) + .15, yh + .25, WZ(hz1) + .15, 't_parapet', 'yYxzZ', C, { dens: 2 }); });
  // дверь на крышу и свет над ней
  b.group({ level: NF, kind: 'door', door: 'roof', room: 'крыша' }, () => { DOORS.push({ id: 'roof', y: ROOF, ax: 'x', c: DOOR_Z, at: DOOR_X, w: .92, h: 2.1, hinge: hingeFor(F, true, roofDoor[0], roofDoor[1], -1, 0), swing: -1, open: 0, m: 'metal', look: 'stair' });
  b.at(DOOR_X, y + 2.5, DOOR_Z - .08, Math.PI, () => { b.box('metaldark', 0, 0, .06, .28, .2, .14, { c: .02 }); b.box('glow_r5', 0, -.08, .07, .22, .02, .1, { c: 0 }); }); L(5, 'doorred', 'flood', DOOR_X, y + 2.38, DOOR_Z - .22, { r: .1, power: 1.6, color: 0xff3018, dir: [0, -.8, -.6], cone: .1 }); });
  // в будке: лампочка над площадкой
  b.group({ level: NF, kind: 'light_lamp' }, () => { b.at(SA.x0 + 1, yh - .02, SA.z0 + 1, 0, () => { b.cyl('plasticgrey', 0, -.06, 0, .13, .13, .1, { seg: 14 }); b.sphere('glow_r6', 0, -.12, 0, .09, { seg: 12 }); }); L(6, 'headbulb', 'bulb', SA.x0 + 1, yh - .2, SA.z0 + 1, { r: .08, power: .8, color: 0xff3a20, cone: -1 }); });
  // парапет 1.1 м и перила
  b.group({ level: NF, kind: 'b_parapet' }, () => { const PH = 1.1, PT = .35;
  S(X0, y, Z0, X1, y + PH, Z0 + PT, 't_parapet', 'zZY', C, { dens: 2.2 }); S(X0, y, Z1 - PT, X1, y + PH, Z1, 't_parapet', 'zZY', C, { dens: 2.2 });
  S(X0, y, Z0 + PT, X0 + PT, y + PH, Z1 - PT, 't_parapet', 'xXY', C, { dens: 2.2 }); S(X1 - PT, y, Z0 + PT, X1, y + PH, Z1 - PT, 't_parapet', 'xXY', C, { dens: 2.2 });
  S(X0 - .05, y + PH, Z0 - .05, X1 + .05, y + PH + .06, Z0 + PT + .05, 't_alu', 'zZYy', C, { dens: 1 }); S(X0 - .05, y + PH, Z1 - PT - .05, X1 + .05, y + PH + .06, Z1 + .05, 't_alu', 'zZYy', C, { dens: 1 });
  S(X0 - .05, y + PH, Z0 + PT + .05, X0 + PT + .05, y + PH + .06, Z1 - PT - .05, 't_alu', 'xXYy', C, { dens: 1 }); S(X1 - PT - .05, y + PH, Z0 + PT + .05, X1 + .05, y + PH + .06, Z1 - PT - .05, 't_alu', 'xXYy', C, { dens: 1 });
  const rail = (ax, c, a0, a1) => { const p = (u, h) => ax === 'x' ? [u, y + h, c] : [c, y + h, u]; b.tube('t_rail', [p(a0, 1.5), p(a1, 1.5)], .025, 8); b.tube('t_rail', [p(a0, 1.33), p(a1, 1.33)], .012, 6); for (let u = a0; u <= a1 + .01; u += 1.8) b.tube('t_rail', [p(u, PH + .06), p(u, 1.52)], .018, 6); const Ln = a1 - a0; ax === 'x' ? b.collide((a0 + a1) / 2, y + 1.38, c, Ln, .3, .06, 'metal', { see: true }) : b.collide(c, y + 1.38, (a0 + a1) / 2, .06, .3, Ln, 'metal', { see: true }); };
  rail('x', Z0 + PT / 2, X0 + .2, X1 - .2); rail('x', Z1 - PT / 2, X0 + .2, X1 - .2); rail('z', X0 + PT / 2, Z0 + .2, Z1 - .2); rail('z', X1 - PT / 2, Z0 + .2, Z1 - .2); });
  // дорожка из плит к двери (с торцами)
  S(DOOR_X - .7, y, DOOR_Z - 2.4, DOOR_X + .7, y + .04, DOOR_Z, 't_pavers', 'YxXz', null, { dens: 3 });
  // водостоки, грибки вытяжки, антенны, кабельная катушка
  for (const [x, z] of [[202, 2], [226, 2], [214, 2], [226, 9], [210, 9]]) b.group({ kind: 'item', label: 'drain', level: NF }, () => b.at(x, y, z, 0, () => { b.cyl('metaldark', 0, .02, 0, .18, .2, .04, { seg: 14 }); for (let i = 0; i < 6; i++) b.box('black', 0, .045, 0, .34, .01, .02, { ry: i * .52, c: 0 }); }));
  // мелочь на крыше ставится только вне маршрутов
  const rts = routesOf(F), clear = (x, z, r) => !rts.some(rt => rt.some((p, i) => i && segRect(rt[i - 1], p, [x - X0 - r, z - Z0 - r, x - X0 + r, z - Z0 + r], .45)));
  for (const [x, z] of [[210.5, 13.5], [212.5, 13.5], [218.5, 6.4], [207.5, 12.4]]) if (clear(x, z, .35)) b.group({ kind: 'item', level: NF }, () => b.at(x, y, z, 0, () => T.mushroom(b)));
  if (clear(216.5, 14.2, .5)) b.group({ kind: 'item', level: NF }, () => b.at(216.5, y, 14.2, .2, () => T.dish(b))); if (clear(205, 3.0, .6)) b.group({ kind: 'item', level: NF }, () => b.at(205, y, 3.0, -.3, () => T.spool(b)));
  if (clear(209.5, 1.6, 1.3)) b.group({ kind: 'item', level: NF }, () => b.at(209.5, y, 1.6, 0, () => T.duct(b, 2.4))); if (clear(217, 14.6, 1.4)) b.group({ kind: 'item', level: NF }, () => b.at(217, y, 14.6, Math.PI / 2, () => T.duct(b, 2.6)));
  // мачта с красным огнём
  const lm = F.landmarks.find(m => /Мачта/.test(m.name))?.p ?? [26, 15], mx = WX(lm[0]), mz = WZ(lm[1]), mh = 9;
  b.group({ kind: 'item', label: 'mast', level: NF }, () => b.at(mx, y, mz, 0, () => { b.box('t_steel', 0, .1, 0, 1.0, .2, 1.0, { c: .01 }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + .3; b.tube('t_steel', [[Math.cos(a) * .3, .2, Math.sin(a) * .3], [Math.cos(a) * .1, mh, Math.sin(a) * .1]], .03, 5); } for (let q = 1; q < 12; q++) { const h = q * mh / 12, r = .3 - .2 * h / mh; for (let i = 0; i < 3; i++) { const a = i * 2.094 + .3, c = (i + 1) * 2.094 + .3; b.tube('t_steel', [[Math.cos(a) * r, h, Math.sin(a) * r], [Math.cos(c) * r, h + mh / 12, Math.sin(c) * r]], .008, 4); } } b.cyl('t_steel', 0, mh + .8, 0, .025, .025, 1.6, { seg: 6 }); b.sphere('glow_o8', 0, mh + 1.62, 0, .09, { seg: 12 }); b.collide(0, 1.2, 0, .8, 2.4, .8, 'metal', { see: true }); }));
  L(8, 'beacon', 'bulb', mx, y + mh + 1.62, mz, { r: .1, power: 3.5, color: 0xff2410, cone: -1, flicker: 'beacon' });
  for (const [x, z] of [[X0 + .2, Z0 + .2], [X1 - .2, Z0 + .2]]) { b.at(x, y + 1.55, z, 0, () => { b.cyl('t_steel', 0, -.05, 0, .05, .05, .1, { seg: 8 }); b.sphere('glow_o8', 0, .05, 0, .06, { seg: 10 }); }); L(8, `bc${x}`, 'bulb', x, y + 1.62, z, { r: .07, power: .9, color: 0xff2410, cone: -1, flicker: 'beacon' }); }
  // прожектор на стене машинного: тёплое пятно у будки
  { const x = WX(9) + .02, z = WZ(13.6); b.at(x, y + 2.7, z, Math.PI / 2, () => { b.box('metaldark', 0, 0, .06, .28, .2, .14, { c: .02 }); b.box('glow_o7', 0, -.08, .07, .22, .02, .1, { c: 0 }); }); L(7, 'wpmech', 'flood', x + .14, y + 2.58, z, { r: .1, power: 2.6, color: 0xffa457, dir: [.6, -.8, 0], cone: .1 }); }
}
/* ---------- библиотека редактора карты: предметы у начала координат ---------- */
export function buildLibrary(key) {
  const b = new Builder(77), R = () => b.r();
  if (key === 'door') { for (const s of [-1, 1]) b.box('t_steel', s * .48, 1.075, 0, .045, 2.15, .14, { c: .003 }); b.box('t_steel', 0, 2.13, 0, 1.0, .045, .14, { c: .003 }); }
  if (key === 'desk') T0.desk(b);
  if (key === 'chair') T0.ochair(b);
  if (key === 'wardrobe') T0.wardrobe(b);
  if (key === 'shelf') { shelfRun(b, R, 1.2, .45); b.collide(0, 1.1, 0, 1.2, 2.2, .45, 'metal'); }
  if (key === 'boxes') { PROPS.carton(b, -.26, 0, 0, .48, .36, .42, .1); PROPS.carton(b, .26, 0, .04, .44, .32, .4, -.2); PROPS.carton(b, -.05, .36, 0, .4, .28, .36, .4); }
  if (key === 'lamp') { b.box('t_walnut', 0, .35, 0, .45, .7, .45, { c: .01 }); b.collide(0, .35, 0, .45, .7, .45, 'wood', { low: true }); b.push(0, .7, 0); T0.banker(b, 'glow_w1'); b.pop(); }
  if (key === 'column') { b.box('t_parapet', 0, CEIL / 2, 0, .6, CEIL, .6, { c: .01 }); b.box('t_alu', 0, .05, 0, .62, .1, .62, { c: 0 }); b.collide(0, CEIL / 2, 0, .6, CEIL, .6, 'concrete'); }
  if (key === 'plant') T0.plant(b, R);
  if (key === 'screen') { b.box('t_felt', 0, .92, 0, 1.5, 1.76, .05, { c: .01 }); for (const u of [-.75, .75]) { b.box('t_alu', u, .9, 0, .04, 1.8, .08, { c: 0 }); b.box('metaldark', u * .85, .02, 0, .08, .04, .4, { c: 0 }); } b.box('t_alu', 0, 1.81, 0, 1.5, .03, .08, { c: 0 }); b.collide(0, .9, 0, 1.54, 1.8, .08, 'fabric'); }
  return b;
}
export const TOWER = { id: 'tower', dir: 'tower/', assemble: assembleTower, get LAMPS() { return LAMPS; }, MOON, PROBE, get DOORS() { return DOORS; }, area: { ...AREA, ground, noVault }, gain: 1, oneFloor: true, floorH: FH, perFloor: [1, 2, 3, 4], zoneOf, glass: { color: 0x2a3438, opacity: .2 } };
