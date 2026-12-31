// СЦЕНА «Офис»: только помещения. Без врагов и сюжета. Двери на пути открываются по E за 0,8 с.
import * as THREE from 'three';
import { environment } from './env.js';
import { SPAWN, BOUNDS, roomAt, WIN, ROOMS, X0, QTE_SPOT, HQ, WINS, redLamps } from './level/hq_layout.js';
import { hqDecals } from './level/hq_decals.js';
import { hqShared, zoneFx } from './effects/hq_light.js';
import { buildDust } from './effects/hq_dust.js';
import { quality } from './quality.js';
import { buildCity } from './effects/hq_city.js';
const EXPOSURE = 1.6, FILL_GAIN = .35, V = () => new THREE.Vector3();
const BEAM_GAIN = [4.2, 3.1], WIN_GAIN = .6, VOL_RED = .010, VOL_WIN = .010, DUST = [.5, 1.4, 1.4];   // сила лучей ламп и окон, яркость пылинок
// Уровень отдаёт шейдерам лампы и окна своей комнаты; для лучей в воздухе берутся ближайшие к камере
const zones = new Map(), boxOf = (r, y0 = 0) => [[X0 + r.x0 + .1, y0, r.z0 + .1], [X0 + r.x1 - .1, r.h, r.z1 - .1]]; let near = null;
HQ.after = hqDecals; HQ.fx = z => { if (!zones.has(z)) zones.set(z, zoneFx('hq' + z, redLamps().filter(l => l.zone === z), WINS.filter(w => w.zone === z))); return zones.get(z); };
HQ.volume = (u, cam, fwd, fx) => {
  u.hvN.value = u.hvM.value = 0; if (!fx.vol) return; near ??= { lamps: redLamps(), wins: WINS.map(w => ({ ...w, room: ROOMS.find(r => r.id === w.zone) })) }; u.hvS.value = fx.vol;
  const seen = (q, R) => { const x = q.x - cam.x, y = q.y - cam.y, z = q.z - cam.z, d = Math.hypot(x, y, z); return { q, d, ok: d < R && (d < 4.5 || (x * fwd.x + y * fwd.y + z * fwd.z) / d > -.1) }; }, pick = (a, R, n) => a.map(q => seen(q, R)).filter(o => o.ok).sort((a, b) => a.d - b.d).slice(0, n).map(o => o.q);
  const L = pick(near.lamps, 17, 4), W = pick(near.wins, 16, 3); u.hvN.value = L.length; u.hvM.value = W.length; u.hvR.value.copy(hqShared.uHqR.value).multiplyScalar(VOL_RED); for (let i = 0; i < 2; i++) u.hvB.value[i].copy(hqShared.uHqB.value[i]).multiplyScalar(VOL_WIN);
  L.forEach((l, i) => { const [a, b] = boxOf(l.room, l.zone === 'B' ? -1.4 : 0); u.hvL.value[i].set(l.x, l.y, l.z, l.power); u.hvD.value[i].set(l.dir[0] * .5, -1, l.dir[2] * .5, l.range).normalize(); const n = Math.hypot(l.dir[0] * .5, 1, l.dir[2] * .5); u.hvD.value[i].set(l.dir[0] * .5 / n, -1 / n, l.dir[2] * .5 / n, l.range); u.hv0.value[i].set(...a); u.hv1.value[i].set(...b); });
  W.forEach((w, i) => { const z = HQ.fx(w.zone).u, k = WINS.filter(q => q.zone === w.zone).findIndex(q => q.x === w.x && q.z === w.z), [a, b] = boxOf(w.room); u.hvW.value[i].copy(z.uHqW.value[k]); u.hvQ.value[i].copy(z.uHqQ.value[k]); u.hvZ.value[i].copy(z.uHqZ.value[k]); u.hw0.value[i].set(...a); u.hw1.value[i].set(...b); });
};
// группы света: канал карты освещения и множитель яркости
export const GROUPS = { red: 1, winR2: 2, winR4: 3, fill: 4 };
export function hqEnv() { const e = environment('night', 'clear'); // экспозиция постоянная: иначе камера сама «вытянет» темноту; свечение ламп вдвое слабее обычного
  return { ...e, sun: [0, 0, 0], sky: [0, 0, 0], exp: [EXPOSURE, EXPOSURE], bloomK: .25, caEdge: 1 }; }
export class HQScene {
  constructor(game, level, physics, doors) { this.g = game; this.level = level; this.doors = doors; this.free = true; this.rain = false; this.env = hqEnv(); this.nearK = 0; this.lKey = true; this.dark = true;   // dark: без общей подсветки пола
    const wins = WIN.map(([id, side, a, c]) => { const r = ROOMS.find(q => q.id === id); return side === 'w' ? { x: X0 + r.x0, z: (a + c) / 2, nx: 1, nz: 0, w: c - a } : { x: X0 + (a + c) / 2, z: r.z1, nx: 0, nz: -1, w: c - a }; });
    this.city = buildCity(new THREE.Vector3(X0 + 14, 0, 20), wins); level.group.add(this.city.root);
    const spot = new THREE.Object3D(); spot.name = 'qte_spot'; spot.position.set(...QTE_SPOT); level.group.add(spot); this.debug = false; this.base = [...level.scale]; this.dust = buildDust(WINS, redLamps(), [V(), V(), V()]); level.group.add(this.dust); near = null; this.k = { red: 1, winR2: 1, winR4: 1, fill: 1 }; try { Object.assign(this.k, JSON.parse(localStorage.getItem('hqlight') ?? '{}')); } catch { } this.apply(); level.setEnv(this.env); }
  apply() { const S = this.level.scale; for (const [n, ch] of Object.entries(GROUPS)) S[ch] = this.base[ch] * this.k[n] * (n === 'fill' ? FILL_GAIN : 1); S[2] *= WIN_GAIN; S[3] *= WIN_GAIN; S[6] = this.base[6] * this.k.winR2 * BEAM_GAIN[0]; S[7] = this.base[7] * this.k.winR4 * BEAM_GAIN[1]; S[5] = this.debug ? this.base[5] : 0; this.level.updateLamps(0, 0);
    const H = hqShared, q = quality.fx, C = ch => { const l = this.level.lampState.find(l => l.ch === ch); return new THREE.Vector3(l.base.r, l.base.g, l.base.b); }; H.uHqK.value.set(q.relief, q.gloss * 2.4, q.gobo, 0); H.uHqS.value.set(this.base[1], this.base[6], this.base[7]); H.uHqR.value.copy(C(1)).multiplyScalar(this.k.red); H.uHqB.value[0].copy(C(6)).multiplyScalar(this.k.winR2 * BEAM_GAIN[0]); H.uHqB.value[1].copy(C(7)).multiplyScalar(this.k.winR4 * BEAM_GAIN[1]);
    const D = this.dust.material.uniforms.col.value; D[0].copy(H.uHqR.value).multiplyScalar(DUST[0]); D[1].copy(H.uHqB.value[0]).multiplyScalar(DUST[1]); D[2].copy(H.uHqB.value[1]).multiplyScalar(DUST[2]); this.dust.visible = q.dust > 0; this.dust.geometry.setDrawRange(0, Math.round(this.dust.userData.n * q.dust)); for (const m of this.level.decals ?? []) m.visible = !!q.decals; }
  setLight(name, v) { this.k[name] = v; try { localStorage.setItem('hqlight', JSON.stringify(this.k)); } catch { } this.apply(); }
  get spawn() { return SPAWN; }
  get bounds() { return BOUNDS; }
  reset() { this.opening = []; } lights() { } use() { } near() { return null; }
  enter() { const g = this.g; g.weather.set(this.env); g.weather.spl.area = { ok: () => false }; if (g.sky) g.sky.visible = false; g.audio.wx = this.env; g.audio.windK = 0; this.level.updateLamps(0, 0); }
  leave() { const g = this.g; g.weather.spl.area = null; if (g.env) g.weather.set(g.env); if (g.sky) g.sky.visible = true; g.audio.wx = g.env; g.audio.windK = 1; g.player.noLeanE = false; }
  inside() { return true; }
  acoustic(p) { const id = roomAt(p.x, p.z)?.id; return id === 'A' || id === 'B' ? 'stairs1' : id === 'R4' || id === 'R5' ? 'hall2' : 'corr1'; }
  surface(x, y, z) { const m = roomAt(x, z)?.floor ?? ''; return /herring|carpet/.test(m) ? 'wood' : 'concrete'; }
  // Рисуются только комнаты, которые можно увидеть: своя и те, куда ведут открытые двери. Город нужен лишь там, где видны окна
  cull() {
    const g = this.g, P = g.player, Z = this.level.zones, zn = this.level.def.zoneOf(P.eye.x, P.eye.y, P.eye.z), all = !Z[zn] || g.scope?.on, on = new Set([zn]); if (!all) for (let k = 0, n = 0; k < 6 && n !== on.size; k++) { n = on.size; for (const d of this.doors) { if (d.closed && d.mode === 'idle') continue; const [a, b] = d.d.rooms.map(r => r.replace('R3b', 'R3')); if (on.has(a)) on.add(b); else if (on.has(b)) on.add(a); } }
    for (const k in Z) Z[k].visible = all || on.has(k); this.city.root.visible = all || on.has('R2') || on.has('R4'); }
  update(dt) {
    this.cull();
    this.city.update(dt); this.dust.material.uniforms.time.value += dt; this.dust.material.uniforms.H.value = this.g.post?.h ?? 720; const g = this.g, P = g.player, input = g.state === 'play' ? g.inp : null; const d = g._aimDoor?.(), can = !!d && d.closed;
    if (input) { if (input.hit('KeyL')) { this.debug = !this.debug; this.apply(); } if (input.hit('KeyE') && can && d.mode === 'idle') { d.mode = 'hq'; d.t = 0; this.opening.push(d); g.audio.play('click', d.center, .8); P.noLeanE = true; } else if (!input.down('KeyE')) P.noLeanE = !!can; }
    for (const q of this.opening) if (q.mode === 'hq') { q.t = Math.min(1, q.t + dt / .8); q.angle = 1.57 * q.t * q.t * (3 - 2 * q.t); q.apply(); if (q.t >= 1) q.mode = 'idle'; }
  }
}

// Девять точек для замера скорости: [имя, x, y, z, поворот, наклон]
const DEG = Math.PI / 180;
export const benchViews = () => [['лестница A', .8, 1.36, 2.5, -90, -14], ['R1', 5.8, 0, 4.8, -72, -10], ['R2', 10.6, 0, 7.8, 120, -6], ['окна R2', 4, 0, 11.3, 90, -12], ['R3', 15.9, 0, 12, -98, -10], ['R3, угол', 20.5, 0, 14, 180, -10], ['R4', 20.5, 0, 22.8, 150, -14], ['R5', 29, 0, 27.2, -90, -8], ['лестница B', 35.5, 0, 20.5, 0, -24]].map(([n, x, y, z, a, b]) => [n, X0 + x, y, z, a * DEG, b * DEG]);
