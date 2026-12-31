// ДВЕРИ: медленно приоткрыть, распахнуть ударом, толкнуть телом. Полотно простреливается и участвует в обзоре.
import * as THREE from 'three';
import { DOORS, DOOR_H } from './layout.js';
import { buildDoor, doorBasis } from './door_geo.js';
import { material, tile } from '../materials.js';
import { clamp } from '../util.js';
export class Door {
  constructor(d, level, physics) {
    this.d = d; this.id = d.id; this.b = doorBasis(d); this.angle = d.open; this.vel = 0; this.target = d.open; this.mode = 'idle'; this.level = level; this.physics = physics; this.max = 1.75;
    const g = buildDoor(d); this.w = g.w; this.h = g.h; this.amb = Array.from({ length: 6 }, () => new THREE.Vector3());
    this.obj = new THREE.Group(); this.obj.position.set(this.b.x, this.b.y + .01, this.b.z); this.holes = new THREE.Group(); this.obj.add(this.holes);
    for (const [mat, m] of Object.entries(g.meshes)) {
      const G = new THREE.BufferGeometry(), T = tile(mat); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.p), 3)); G.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(m.n), 3)); G.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m.uv).map(v => v / T), 2)); G.setIndex(m.i);
      const M = material(mat, 'amb'); M.userData.amb.forEach((v, i) => this.amb[i] && (M.userData.amb[i] = this.amb[i])); const me = new THREE.Mesh(G, M); me.castShadow = me.receiveShadow = true; this.obj.add(me);
    }
    d.paint?.(this.obj);
    this.col = physics.addDynamic({ x: 0, y: this.b.y + this.h / 2, z: 0, hx: this.w / 2, hy: this.h / 2, hz: .03, a: 0, mat: d.m, door: this }); this.center = new THREE.Vector3(); this.normal = new THREE.Vector3(); this.apply();
    this.locked = false; this.hp = 0; this.lockHp = 0; this.leaf = 0; this.broken = false; this.mid = d.ax === 'x' ? { x: d.at, z: d.c } : { x: d.c, z: d.at };   // центр проёма
  }
  get y() { return this.b.y; }
  get closed() { return this.angle < .06; }
  // Полотно идёт на стоящего в проёме: его отводит назад, а не затягивает за дверь
  inWay(p) { const u = this.d.ax === 'x' ? p.x - this.mid.x : p.z - this.mid.z, opening = this.mode === 'kick' || (this.mode === 'slow' && this.target > this.angle); return this.angle < (opening ? 1.3 : .8) && Math.abs(u) < this.w / 2 + .12; }
  back(p, dep) { const x = this.d.ax === 'x', k = dep / Math.max(.3, Math.abs(x ? this.normal.z : this.normal.x)); if (x) p.z += Math.sign(p.z - this.mid.z) * k; else p.x += Math.sign(p.x - this.mid.x) * k;
    const a = x ? 'x' : 'z', s = Math.sign(this.mid[a] - this.b[a]), u = (p[a] - this.b[a]) * s; if (u < .4) p[a] += s * Math.min(.4 - u, dep); }   // от петель к свободному краю
  // Запереть: hp сколько ударов ногой держит
  lock(hp, bolts) { this.locked = true; this.hp = hp; this.lockHp = bolts; }
  reset() { this.angle = this.d.open; this.vel = 0; this.mode = 'idle'; this.holes.clear(); this.locked = this.broken = false; this.leaf = 0; this.rattle = 0; this.fall = null; this.col.off = false; this.obj.rotation.set(0, 0, 0); this.obj.position.set(this.b.x, this.b.y + .01, this.b.z); this.apply(); }
  // Замок у ручки: точка в мире
  lockPoint(o) { const c = Math.cos(this.obj.rotation.y), s = Math.sin(this.obj.rotation.y), w = this.w - .06; return o.set(this.b.x + c * w, this.b.y + 1.02, this.b.z - s * w); }
  // Полотно срывается с петель и падает в сторону dir (+1 или -1 вдоль нормали)
  breakOff(dir, power = 1) { if (this.broken) return; this.broken = true; this.locked = false; this.mode = 'broken'; this.vel = 0; this.col.off = true; const ry = this.obj.rotation.y; this.fall = { a: 0, v: 1.6 + power, dir, ry, x: this.obj.position.x + this.normal.x * dir * .12, z: this.obj.position.z + this.normal.z * dir * .12, t: 0 }; this.angle = this.max; }
  _fall(dt, hooks) { // вращается вокруг нижней кромки
    const f = this.fall; f.t += dt; f.v += Math.sin(Math.max(.08, f.a)) * 10.5 * dt; f.a += f.v * dt; if (f.a >= 1.545) { f.a = 1.545; if (!f.hit) { f.hit = 1; hooks.onFell?.(this); } f.v = f.v > 1.2 ? -f.v * .16 : 0; if (!f.v) this.fall = null; } this.obj.position.set(f.x, this.b.y + .012 + Math.sin(f.a) * .024, f.z); (this._e ??= new THREE.Euler(0, 0, 0, 'YXZ')).set(f.a * f.dir, f.ry, 0); this.obj.quaternion.setFromEuler(this._e); this.obj.updateMatrixWorld(); this.moving = !!this.fall;
  }
  get passable() { return this.angle > 1.05; }
  apply() {
    if (this.broken) return;
    const ry = this.b.ry + this.b.sign * this.angle, c = Math.cos(ry), s = Math.sin(ry); this.obj.rotation.y = ry; this.obj.updateMatrixWorld();
    this.col.x = this.b.x + c * this.w / 2; this.col.z = this.b.z - s * this.w / 2; this.col.a = ry; this.physics.updateDynamic(this.col); this.center.set(this.col.x, this.b.y + 1.1, this.col.z); this.normal.set(s, 0, c);
  }
  // Медленно: 0 -> щель -> настежь -> закрыть
  use(slow = true) {
    if (this.broken) return null;
    if (slow) { this.mode = 'slow'; this.target = this.angle < .12 ? .42 : this.angle < 1.2 ? 1.5 : 0; return this.target > this.angle ? 'open' : 'close'; }
    this.mode = 'kick'; this.target = this.max; this.vel = 9.5; return 'kick';
  }
  push(dir, k) { if (this.broken || this.locked) return; if (this.mode !== 'kick') { this.mode = 'free'; this.vel += dir * k; } }     // толкнуть телом
  update(dt, hooks) {
    if (this.broken) { if (this.fall) this._fall(dt, hooks); return; } const prev = this.angle; if (this.rattle > 0) { this.rattle = Math.max(0, this.rattle - dt * 3.4); this.angle = Math.abs(Math.sin(this.rattle * 19)) * .014 * this.rattle; this.apply(); if (!this.rattle) { this.angle = 0; this.apply(); } return; }
    if (this.mode === 'slow') { const v = clamp((this.target - this.angle) * 3.2, -1.15, 1.15); this.vel += (v - this.vel) * Math.min(1, dt * 7); if (Math.abs(this.target - this.angle) < .015) { this.mode = 'idle'; this.vel = 0; if (this.target === 0) { this.angle = 0; hooks.onShut?.(this); } } }
    else if (this.mode === 'kick') { this.vel -= this.vel * 1.1 * dt; if (this.angle >= this.max) { this.angle = this.max; hooks.onSlam?.(this); this.vel = -1.6; this.mode = 'free'; } }
    else if (this.mode === 'free') { this.vel *= Math.exp(-3.4 * dt); if (Math.abs(this.vel) < .02) { this.vel = 0; this.mode = 'idle'; } }
    if (this.vel) {
      this.angle = clamp(this.angle + this.vel * dt, 0, this.max); this.apply();
      if (hooks.blocked?.(this, this.vel > 0)) { this.angle = prev; this.apply(); if (this.mode === 'kick') hooks.onHitBody?.(this); this.vel *= -.15; if (this.mode === 'kick') this.mode = 'free'; else if (this.mode === 'slow') this.stuck = (this.stuck ?? 0) + dt; if (this.stuck > .6) { this.mode = 'idle'; this.vel = 0; this.stuck = 0; } } else this.stuck = 0;
    }
    if (Math.abs(this.angle - prev) > 1e-4) hooks.onMove?.(this, Math.abs(this.vel)); this.moving = Math.abs(this.vel) > .05;
  }
  // Каждая сторона полотна освещена своей комнатой: пробы берём по полметра с обеих сторон, внутри стены света нет
  refreshLight() {
    const [A, B] = this._ab ??= [0, 1].map(() => Array.from({ length: 6 }, () => new THREE.Vector3())), c = this.center, N = this.normal; this.level.ambient(c.x + N.x * .5, c.y, c.z + N.z * .5, A); this.level.ambient(c.x - N.x * .5, c.y, c.z - N.z * .5, B);
    for (let i = 0; i < 6; i++) { const d = (i < 2 ? N.x : i < 4 ? 0 : N.z) * (i & 1 ? -1 : 1); const t = clamp(.5 - d, 0, 1), a = A[i], b = B[i], m = (x, y) => Math.abs(d) < .3 ? Math.pow(Math.max(Math.min(x, y), 1e-4), .86) * Math.pow(Math.max(x, y, 1e-4), .14) : Math.pow(Math.max(x, 1e-4), 1 - t) * Math.pow(Math.max(y, 1e-4), t); this.amb[i].set(m(a.x, b.x), m(a.y, b.y), m(a.z, b.z)); }   // торцы и фаски берут свет более тёмной стороны: в тёмной комнате они не светятся уличным днём
  }
}
export const createDoors = (level, physics) => DOORS.map(d => { const o = new Door(d, level, physics); level.group.add(o.obj); o.refreshLight(); return o; });
