// ПЛАН ЗДАНИЯ. Чистые данные: комнаты, стены, проёмы, окна, лампы, точки появления.
// Система координат: X вдоль фасада (0..18), Z в глубину (0 = тыл, 12 = фасад), Y вверх.
export const H = 2.95;            // высота потолка
export const F2 = 3.2;            // уровень пола второго этажа
export const W = 18, D = 12;      // внутренние размеры здания
export const EXT = 0.36;          // толщина наружной стены
export const DOOR_H = 2.06;

// Материалы отделки: см. materials.js
export const ROOMS = [
  // первый этаж
  { id: 'lobby',   name: 'Вестибюль', f: 0, x0: 6.4, x1: 11.8, z0: 7.0, z1: 12, wall: 'w_plaster', low: ['w_paint_green', 1.35], floor: 'f_tiles', ceil: 'c_plaster' },
  { id: 'corr1',   name: 'Коридор 1', f: 0, x0: 0,   x1: 18,   z0: 5.2, z1: 7.0, wall: 'w_plaster', low: ['w_paint_green', 1.35], floor: 'f_lino', ceil: 'c_plaster' },
  { id: 'living',  name: 'Гостиная',  f: 0, x0: 0,   x1: 6.4,  z0: 7.0, z1: 12, wall: 'w_wallpaper', floor: 'f_parquet', ceil: 'c_plaster' },
  { id: 'workshop',name: 'Мастерская',f: 0, x0: 11.8,x1: 18,   z0: 7.0, z1: 12, wall: 'w_brickwhite', floor: 'f_concrete', ceil: 'c_concrete' },
  { id: 'kitchen', name: 'Кухня',     f: 0, x0: 0,   x1: 6.0,  z0: 0,   z1: 5.2, wall: 'w_mold', low: ['w_tiles', 1.5], floor: 'f_tilesb', ceil: 'c_plaster' },
  { id: 'stairs1', name: 'Лестница',  f: 0, x0: 6.0, x1: 9.6,  z0: 0,   z1: 5.2, wall: 'w_concrete', floor: 'f_concrete', ceil: 'c_concrete', noCeil: true },
  { id: 'storage', name: 'Склад',     f: 0, x0: 9.6, x1: 18,   z0: 0,   z1: 5.2, wall: 'w_panels', floor: 'f_concrete', ceil: 'c_concrete' },
  // второй этаж
  { id: 'hall2',   name: 'Холл',      f: 1, x0: 0,   x1: 6.0,  z0: 0,   z1: 5.2, wall: 'w_mold', floor: 'f_parquet', ceil: 'c_plaster' },
  { id: 'corr2',   name: 'Коридор 2', f: 1, x0: 0,   x1: 18,   z0: 5.2, z1: 7.0, wall: 'w_plaster', low: ['w_paint_blue', 1.35], floor: 'f_lino', ceil: 'c_plaster' },
  { id: 'dorm',    name: 'Спальня',   f: 1, x0: 0,   x1: 8.0,  z0: 7.0, z1: 12, wall: 'w_wallpaper', floor: 'f_parquet', ceil: 'c_plaster' },
  { id: 'hq',      name: 'Штаб',      f: 1, x0: 8.0, x1: 18,   z0: 7.0, z1: 12, wall: 'w_plaster', low: ['w_paint_blue', 1.1], floor: 'f_lino', ceil: 'c_office' },
  { id: 'stairs2', name: 'Лестница',  f: 1, x0: 6.0, x1: 9.6,  z0: 0,   z1: 5.2, wall: 'w_concrete', floor: 'f_concrete', ceil: 'c_concrete', noFloor: true },
  { id: 'hostage', name: 'Комната заложников', f: 1, x0: 9.6, x1: 18, z0: 0, z1: 5.2, wall: 'w_mold', floor: 'f_concrete', ceil: 'c_concrete' },
];

// Проём: { at: координата центра вдоль стены, w: ширина, h: верх, y: низ, win: окно }
const win = (at, o = {}) => ({ at, w: 1.2, y: 0.88, h: 2.22, win: 'glass', ...o });
const door = at => ({ at, w: 0.94, y: 0, h: DOOR_H });
const gap = (at, w, h = 2.3) => ({ at, w, y: 0, h });

// Внутренние стены: ось, координата, диапазон, толщина, материал коллайдера
export const WALLS = [
  // первый этаж
  { f: 0, ax: 'x', c: 5.2, a: 0, b: 18, t: 0.2, m: 'brick', open: [door(2.6), gap(8.7, 1.6), door(13.2)] },
  { f: 0, ax: 'x', c: 7.0, a: 0, b: 18, t: 0.2, m: 'brick', open: [door(3.0), gap(9.1, 3.0, 2.45), door(14.6)] },
  { f: 0, ax: 'z', c: 6.4, a: 7.0, b: 12, t: 0.1, m: 'drywall', open: [gap(9.4, 1.0, 2.1)] },
  { f: 0, ax: 'z', c: 11.8, a: 7.0, b: 12, t: 0.2, m: 'brick', open: [door(10.4)] },
  { f: 0, ax: 'z', c: 6.0, a: 0, b: 5.2, t: 0.2, m: 'concrete', open: [] },
  { f: 0, ax: 'z', c: 9.6, a: 0, b: 5.2, t: 0.2, m: 'concrete', open: [] },
  // второй этаж
  { f: 1, ax: 'x', c: 5.2, a: 0, b: 18, t: 0.2, m: 'brick', open: [gap(3.0, 2.6, 2.35), gap(6.95, 1.6), door(15.2)] },
  { f: 1, ax: 'x', c: 7.0, a: 0, b: 18, t: 0.2, m: 'brick', open: [door(2.4), door(10.6), door(16.6)] },
  { f: 1, ax: 'z', c: 8.0, a: 7.0, b: 12, t: 0.1, m: 'drywall', open: [] },
  { f: 1, ax: 'z', c: 6.0, a: 0, b: 5.2, t: 0.2, m: 'concrete', open: [] },
  { f: 1, ax: 'z', c: 9.6, a: 0, b: 5.2, t: 0.2, m: 'concrete', open: [] },
];

// Наружные стены: side, этаж, проёмы
export const OUTER = [
  { side: 'S', f: 0, open: [win(1.7), win(4.6, { win: 'boards' }), win(7.3, { w: 0.7 }), { at: 9.1, w: 1.7, y: 0, h: 2.2 }, win(10.9, { w: 0.7 }), win(13.7, { y: 1.35 }), win(16.3, { y: 1.35 })] },
  { side: 'N', f: 0, open: [win(1.7), win(4.3), win(12.2, { y: 1.6, w: 1.0, win: 'boards' }), win(15.8, { y: 1.6, w: 1.0 })] },
  { side: 'W', f: 0, open: [win(2.6, { win: 'boards' }), win(6.1, { w: 0.9 }), win(9.6)] },
  { side: 'E', f: 0, open: [win(6.1, { w: 0.9, win: 'open' }), win(9.6, { y: 1.35, win: 'boards' })] },
  { side: 'S', f: 1, open: [win(1.7), win(4.2), win(6.6, { win: 'boards' }), win(9.9), win(13.0), win(16.2)] },
  { side: 'N', f: 1, open: [win(1.7), win(4.3), win(7.8, { y: 0.4, h: 1.9 }), win(11.6, { win: 'boards' }), win(14.0, { win: 'boards' }), win(16.4, { win: 'boards' })] },
  { side: 'W', f: 1, open: [win(2.6, { win: 'open' }), win(6.1, { w: 0.9 }), win(9.6, { win: 'boards' })] },
  { side: 'E', f: 1, open: [win(6.1, { w: 0.9 }), win(9.6, { win: 'open' })] },
];

// Тихие входы: открытые окна. ladder: к окну второго этажа приставлена лестница
export const ENTRIES = [{ side: 'W', f: 1, at: 2.6, ladder: true }, { side: 'E', f: 1, at: 9.6, ladder: true }, { side: 'E', f: 0, at: 6.1 }];
export const LADDER = { base: 1.15, gap: 0.05, step: 0.28, w: 0.42, top: sill => sill + 0.42 };   // отставление низа, зазор у подоконника, шаг перекладин, ширина, верх
// Система окна: точка на наружной грани стены, n внутрь здания, r вдоль стены
export function entryFrame(e) {
  const p = OUTER.find(o => o.side === e.side && o.f === e.f).open.find(q => Math.abs(q.at - e.at) < .01), [x, z, nx, nz] = { S: [e.at, D + EXT, 0, -1], N: [e.at, -EXT, 0, 1], W: [-EXT, e.at, 1, 0], E: [W + EXT, e.at, -1, 0] }[e.side], floor = e.f ? F2 : 0; return { ...e, x, z, nx, nz, rx: -nz, rz: nx, floor, sill: floor + p.y, head: floor + p.h, w: p.w, t: EXT };
}

// Двери. ax: 'x' = полотно лежит вдоль X в закрытом виде. hinge: -1/+1 с какого края петли. swing: знак открывания.
export const DOORS = [
  { id: 'main_l', f: 0, ax: 'x', c: 12 + EXT / 2, at: 9.1 - 0.425, w: 0.85, h: 2.2, hinge: -1, swing: -1, open: 0, m: 'wood', look: 'main' },
  { id: 'main_r', f: 0, ax: 'x', c: 12 + EXT / 2, at: 9.1 + 0.425, w: 0.85, h: 2.2, hinge: 1, swing: -1, open: 0, m: 'wood', look: 'main' },
  { id: 'kitchen', f: 0, ax: 'x', c: 5.2, at: 2.6, w: 0.94, hinge: -1, swing: -1, open: 0, m: 'wood', look: 'panel' },
  { id: 'storage', f: 0, ax: 'x', c: 5.2, at: 13.2, w: 0.94, hinge: 1, swing: -1, open: 0, m: 'metal', look: 'metal' },
  { id: 'living', f: 0, ax: 'x', c: 7.0, at: 3.0, w: 0.94, hinge: 1, swing: 1, open: 0, m: 'wood', look: 'panel' },
  { id: 'workshop', f: 0, ax: 'x', c: 7.0, at: 14.6, w: 0.94, hinge: -1, swing: 1, open: 0.32, m: 'wood', look: 'plank' },
  { id: 'work_side', f: 0, ax: 'z', c: 11.8, at: 10.4, w: 0.94, hinge: 1, swing: 1, open: 0, m: 'wood', look: 'plank' },
  { id: 'hostage', f: 1, ax: 'x', c: 5.2, at: 15.2, w: 0.94, hinge: 1, swing: -1, open: 0, m: 'wood', look: 'panel' },
  { id: 'dorm', f: 1, ax: 'x', c: 7.0, at: 2.4, w: 0.94, hinge: -1, swing: 1, open: 0, m: 'wood', look: 'panel' },
  { id: 'hq1', f: 1, ax: 'x', c: 7.0, at: 10.6, w: 0.94, hinge: -1, swing: 1, open: 0, m: 'wood', look: 'panel' },
  { id: 'hq2', f: 1, ax: 'x', c: 7.0, at: 16.6, w: 0.94, hinge: 1, swing: 1, open: 0.5, m: 'wood', look: 'panel' },
];

// Лестница: два марша с площадкой. zone -> высота
export const STAIRS = {
  x0: 6.1, x1: 9.5, mid: 7.8, zLand: 1.3, zEnd: 4.3, steps: 10, rise: 0.16,
  // Высота пола в точке лестничной клетки (первый марш справа вверх к площадке, второй слева до второго этажа)
  height(x, z) {
    if (x < this.x0 - 0.05 || x > this.x1 + 0.05 || z > 5.1) return null;
    const half = this.steps * this.rise;
    if (z <= this.zLand) return half;
    const k = Math.min(1, (z - this.zLand) / (this.zEnd - this.zLand));
    return x > this.mid ? half * (1 - k) : half + half * k;
  },
};

// Источники света. ch = канал запечённого света (0 = луна/небо). Каждый канал в игре мигает и гаснет отдельно.
export const LAMPS = [
  { ch: 1, id: 'tube1', f: 0, kind: 'tube', x: 4.6, y: 2.88, z: 6.1, r: 0.07, len: 1.1, power: 2.1, color: 0xcfe6d8, flicker: 'tube' },
  { ch: 2, id: 'tube2', f: 1, kind: 'tube', x: 12.6, y: F2 + 2.88, z: 6.1, r: 0.07, len: 1.1, power: 1.7, color: 0xd2e2ea, flicker: 'dying' },
  { ch: 3, id: 'halogen', f: 0, kind: 'flood', x: 17.1, y: 1.62, z: 11.2, r: 0.09, dir: [-0.82, -0.22, -0.52], cone: 0.35, power: 15, color: 0xffe2b8, flicker: 'none' },
  { ch: 4, id: 'lantern', f: 0, kind: 'bulb', x: 3.05, y: 1.0, z: 2.45, r: 0.05, power: 1.5, color: 0xffc489, flicker: 'gas' },
  { ch: 5, id: 'tv', f: 0, kind: 'panel', x: 0.72, y: 0.92, z: 10.35, r: 0.22, dir: [1, 0, -0.12], cone: -0.1, power: 1.5, color: 0x9fc4ff, flicker: 'tv' },
  { ch: 6, id: 'desk', f: 1, kind: 'bulb', x: 12.55, y: F2 + 1.13, z: 10.0, r: 0.045, dir: [0, -1, 0], cone: -0.25, power: 2.6, color: 0xffcf94, flicker: 'none' },
  { ch: 7, id: 'bulb', f: 1, kind: 'bulb', x: 13.4, y: F2 + 2.15, z: 2.5, r: 0.045, power: 2.6, color: 0xffcf98, flicker: 'bulb' },
  { ch: 8, id: 'exit', f: 0, kind: 'panel', x: 7.8, y: F2 + 2.35, z: 5.02, r: 0.1, dir: [0, -0.3, -1], cone: -0.3, power: 0.6, color: 0xff4a30, flicker: 'none' },
];
export const MOON = { dir: [-0.5, 0.6, 0.62], power: 1.7, sky: 0.17, color: 0xa9bfe4 };

// Точки появления: f, x, z, куда смотрит (градусы, 0 = -Z), поведение
export const SPAWNS = {
  enemies: [
    { room: 'lobby', f: 0, x: 7.3, z: 7.9, yaw: 180, act: 'guard', w: 0.6 },
    { room: 'corr1', f: 0, x: 1.2, z: 6.1, yaw: 90, act: 'patrol', path: [[1.2, 6.1], [16.5, 6.1]], w: 1.2 },
    { room: 'living', f: 0, x: 2.2, z: 9.6, yaw: 90, act: 'idle', w: 1 },
    { room: 'living', f: 0, x: 5.2, z: 11.0, yaw: 200, act: 'guard', w: 0.8 },
    { room: 'kitchen', f: 0, x: 3.9, z: 3.5, yaw: 0, act: 'talk', w: 1 },
    { room: 'kitchen', f: 0, x: 1.4, z: 1.6, yaw: 150, act: 'idle', w: 0.8 },
    { room: 'workshop', f: 0, x: 15.7, z: 9.3, yaw: 40, act: 'guard', w: 1 },
    { room: 'workshop', f: 0, x: 13.2, z: 11.0, yaw: -30, act: 'patrol', path: [[13.2, 11.0], [16.6, 8.2], [13.0, 8.0]], w: 0.8 },
    { room: 'storage', f: 0, x: 11.2, z: 3.6, yaw: 90, act: 'patrol', path: [[11.2, 3.9], [16.9, 3.9], [16.9, 1.2]], w: 1 },
    { room: 'storage', f: 0, x: 16.6, z: 1.3, yaw: 210, act: 'guard', w: 0.7 },
    { room: 'corr2', f: 1, x: 5.0, z: 6.1, yaw: -90, act: 'patrol', path: [[1.0, 6.1], [17.0, 6.1]], w: 1.2 },
    { room: 'hall2', f: 1, x: 1.6, z: 2.6, yaw: -90, act: 'guard', w: 0.9 },
    { room: 'dorm', f: 1, x: 5.6, z: 9.4, yaw: 60, act: 'idle', w: 0.9 },
    { room: 'dorm', f: 1, x: 1.2, z: 8.3, yaw: -120, act: 'guard', w: 0.6 },
    { room: 'hq', f: 1, x: 11.4, z: 9.0, yaw: 180, act: 'talk', w: 1.1 },
    { room: 'hq', f: 1, x: 16.4, z: 10.6, yaw: 45, act: 'guard', w: 1 },
  ],
  // один охранник при заложниках есть всегда
  hostageGuards: [
    { room: 'hostage', f: 1, x: 11.0, z: 3.9, yaw: -110, act: 'guard' },
    { room: 'hostage', f: 1, x: 16.9, z: 3.2, yaw: 80, act: 'guard' },
    { room: 'hostage', f: 1, x: 13.2, z: 4.2, yaw: 180, act: 'patrol', path: [[11.0, 4.1], [16.9, 4.0]] },
  ],
  hostages: [
    { f: 1, x: 12.2, z: 1.5, yaw: 175 }, { f: 1, x: 14.7, z: 1.5, yaw: 190 }, { f: 1, x: 17.1, z: 0.9, yaw: 150 }, { f: 1, x: 10.4, z: 0.9, yaw: -150 },
  ],
  player: { x: 9.1, z: 17.4, yaw: 0 },
};

export const floorOf = y => y > F2 - 0.7 ? 1 : 0;
export function roomAt(x, y, z) {
  const f = floorOf(y);
  for (const r of ROOMS) if (r.f === f && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r;
  return null;
}
