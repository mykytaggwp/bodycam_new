// НЕБОСКРЁБ: отдельная сцена из меню. Только среда: крыша, три этажа, город, дождь. Без врагов и сюжета.
// Ведёт себя как полигон (игрок не гибнет, нет рации и задания), но снаружи идёт дождь, а внутри здания он глушится.
import * as THREE from 'three';
import { shared } from './materials.js';
import { environment } from './env.js';
import { ROOF, FH, NF, X0, X1, Z0, Z1, SA, SB, SPAWN, BOUNDS, DOOR_X, DOOR_Z, CEIL, HEADBOX, zoneOf, roomAt } from './level/tower_layout.js';
import { City } from './effects/city.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// Погода башни: ночь и ливень всегда. Канал 0 — тёплый отсвет города снизу, 9 — холодное небо
export function towerEnv() {
  const e = environment('night', 'rain'); return { ...e, sun: [.95, .46, .19].map(v => v * .30), sky: [.20, .27, .40].map(v => v * 1.05), zen: [.010, .014, .024], hor: [.034, .036, .046], fog: .0045, fogC: [.030, .033, .044], far: 60, wind: 1.6, exp: [.35, 3.4], tower: 1 };
}
const HOUSE = { a: [X0, Z0, X1, Z1], b: HEADBOX, y: [ROOF - .2, ROOF - .2, ROOF + 3.25] };
export class Tower {
  constructor(game, level, physics, doors) {
    this.g = game; this.level = level; this.physics = physics; this.doors = doors; this.free = true; this.rain = true; this.amb = 'wind'; this.env = towerEnv(); this.nearK = 0;
    level.setEnv(this.env); this.city = new City(game.scene, this.env); this.city.root.visible = false; this.zone = 'roof'; this._vis = ''; level.activeFloor = NF - 1;
    // чёрная подложка под полами и над потолками: в стыках плит не просвечивает город
    const black = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide }), rects = [[X0, Z0, X1, SA.z0], [SA.x1, SA.z0, SB.x0, Z1]];
    const plate = (y, zone) => { for (const [a, c, d, e] of rects) { const m = new THREE.Mesh(new THREE.PlaneGeometry(d - a, e - c), black); m.rotation.x = -Math.PI / 2; m.position.set((a + d) / 2, y, (c + e) / 2); m.userData.noSun = true; level.zone(zone).add(m); } };
    for (let k = 0; k < NF; k++) { plate(k * FH - .03, 'f' + k); plate(k * FH + CEIL + .03, 'f' + k); } plate(ROOF - .03, 'roof');
  }
  get spawn() { return SPAWN; }
  get bounds() { return BOUNDS; }
  reset() { } lights() { } use() { } near() { return null; }
  // Вход и выход: общие для всех сцен настройки погоды, неба и звука
  enter() {
    const g = this.g, H = shared.uHouse.value, Y = shared.uHouseY.value; this._keep = { h: H.map(v => v.clone()), y: Y.clone() }; H[0].set(...HOUSE.a); H[1].set(...HOUSE.b); Y.set(...HOUSE.y, 0);
    g.weather.set(this.env); g.weather.spl.area = { ok: (x, z) => x > X0 + .45 && x < X1 - .45 && z > Z0 + .45 && z < Z1 - .45 && !(x > HEADBOX[0] - .5 && x < HEADBOX[2] + .5 && z > HEADBOX[1] - .5 && z < HEADBOX[3] + .5), top: ROOF + 7, base: ROOF };
    if (g.sky) g.sky.visible = false; g.audio.wx = this.env; g.audio.windK = 1.9; g.audio.noThunder = true; this.city.root.visible = true; this.city.enter(g, this); this.level.updateLamps(0, 0);
  }
  leave() {
    const g = this.g, H = shared.uHouse.value; if (this._keep) { H[0].copy(this._keep.h[0]); H[1].copy(this._keep.h[1]); shared.uHouseY.value.copy(this._keep.y); }
    g.weather.spl.area = null; if (g.env) g.weather.set(g.env); if (g.sky) g.sky.visible = true; g.audio.wx = g.env; g.audio.windK = 1; g.audio.noThunder = false; this.city.root.visible = false; shared.uCubeP.value.x = 0;
  }
  // где игрок: на крыше снаружи, в будке, на лестнице или на этаже
  inside(p) { const z = zoneOf(p.x, p.y, p.z); return z !== 'roof' && z !== 'out'; }
  acoustic(p) { const z = zoneOf(p.x, p.y, p.z); if (z === 'roof' || z === 'out') return 'out'; if (z === 'head') return 'stairs2'; if (z[0] === 's') return 'stairs1'; const r = roomAt(p.x, p.y, p.z), t = r?.type; return t === 'corridor' || t === 'vest' ? 'corr1' : t === 'storage' || t === 'service' || t === 'machine' || t === 'server' ? 'storage' : 'hall2'; }
  surface(x, y, z) { const q = zoneOf(x, y + .1, z); if (q[0] !== 'f') return 'concrete'; const t = roomAt(x, y + .1, z)?.type; return ['exec', 'lobby', 'lounge', 'meeting', 'office', 'corridor', 'security'].includes(t) ? 'carpet' : 'concrete'; }
  update(dt) {
    const g = this.g, P = g.player, e = P.eye, z = zoneOf(e.x, e.y - .3, e.z); this.zone = z; this.city.update(dt, g);
    // видимые части здания: этаж с игроком, лестница рядом, крыша сверху
    const k = Math.max(0, Math.min(NF - 1, Math.floor((e.y - .3) / FH))), on = new Set(['out']); this.level.activeFloor = z === 'roof' || z === 'head' || z === 'mech' ? NF - 1 : k; this.floor = k;
    if (z === 'roof' || z === 'head' || z === 'mech') { on.add('roof'); on.add('head'); on.add('mech'); on.add('s' + (NF - 1)); on.add('s' + (NF - 2)); on.add('f' + (NF - 1)); }
    else if (z[0] === 's') { for (const d of [-1, 0, 1]) { on.add('s' + (k + d)); } on.add('f' + k); on.add('f' + Math.min(NF - 1, k + 1)); if (k >= NF - 2) { on.add('head'); on.add('roof'); } }
    else { on.add('f' + k); on.add('s' + k); on.add('s' + (k - 1)); }
    const key = [...on].join(); if (key !== this._vis) { this._vis = key; for (const [id, grp] of Object.entries(this.level.zones)) grp.visible = on.has(id); for (const d of this.doors) d.obj.visible = on.has(d.d.y >= ROOF - .1 ? 'head' : 's' + Math.round(d.d.y / FH)) || on.has('f' + Math.round(d.d.y / FH)); }
    // улицу слышно у открытой двери на крышу
    const rd = this.doors.find(d => d.id === 'roof'), dk = rd ? Math.min(1, rd.angle / .6) : 0, dd = Math.hypot(e.x - DOOR_X, (e.y - ROOF - 1.2) * 1.6, e.z - DOOR_Z); this.nearK = z === 'roof' ? 0 : dk / (1 + dd * dd / 6);
  }
}
