// СМЕРТЬ ПО ЗАПИСИ (Mixamo Dying, assets/chars/death.bin): боец пятится, колени подгибаются, падает вперёд. Всё тело идёт по записи,
// в конце тело передаётся рэгдоллу почти без скорости: он укладывает его по полу и даёт реагировать на пули.
// Где для падения нет места (стена, перепад пола), боец сидит или это взрыв, остаётся обычный рэгдолл.
import * as THREE from 'three';
import { clamp, smooth, rand } from '../util.js';
const Q = () => new THREE.Quaternion(), V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const q1 = Q(), q2 = Q(), qy = Q(), a = V(), b = V();
const SPINE = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head'], LIMB = ['Shoulder', 'Arm', 'ForeArm', 'Hand'], LEGS = ['UpLeg', 'Leg', 'Foot', 'ToeBase'];
const ORDER = [...SPINE, ...['Left', 'Right'].flatMap(s => [...LIMB, ...LEGS].map(n => s + n))];
const swap = n => n.startsWith('Left') ? 'Right' + n.slice(4) : n.startsWith('Right') ? 'Left' + n.slice(5) : n;
// поворот кости i в кадре x; mirror: отражение слева направо
function quat(o, c, x, i) {
  const f = Math.min(c.n - 2, x | 0), t = x - f; o.fromArray(c.d, f * c.W + i * 4); q2.fromArray(c.d, (f + 1) * c.W + i * 4); return o.slerp(q2, t).normalize();
}
const off = (c, x, k) => { const f = Math.min(c.n - 2, x | 0), t = x - f, i = f * c.W + c.B * 4 + k; return c.d[i] + (c.d[i + c.W] - c.d[i]) * t; };
export class Death {
  // null, если падать по записи негде
  static try(e, lib, head) {
    const B = e.ch.body, c = lib.c.die, g = e.g, H = e.yaw + Math.PI, t0 = head ? 1.45 : rand(.3, .55), mirror = Math.random() < .5 ? -1 : 1, s = Math.sin(H), co = Math.cos(H), x0 = off(c, t0 * 30, 0), z0 = off(c, t0 * 30, 2), gy = e.pos.y;
    // путь тела: таз на всех кадрах, плюс голова впереди и стопы сзади в конце
    const pt = (x, z) => ({ x: e.pos.x + (co * x + s * z) * B.leg, z: e.pos.z + (-s * x + co * z) * B.leg });
    let zmin = 0, zmax = 0; for (let f = Math.round(t0 * 30); f < c.n; f += 3) { const z = off(c, f, 2) - z0; zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); }
    const end = off(c, c.n - 1, 2) - z0;
    for (const z of [zmin - .2, end - .9, end + .55, zmax]) {
      const p = pt((off(c, c.n - 1, 0) - x0) * mirror * clamp(z / (end || 1), 0, 1), z), dx = p.x - e.pos.x, dz = p.z - e.pos.z, l = Math.hypot(dx, dz); if (l < .05) continue;
      for (const y of [.25, 1.0]) if (g.physics.ray(e.pos.x, gy + y, e.pos.z, dx / l, 0, dz / l, l + .05, k => k.mat === 'glass' || k.body)) return null;
      if (Math.abs(g.physics.ground(p.x, p.z, gy + .4) - gy) > .18) return null;
    }
    return new Death(e, lib, t0, mirror, H, x0, z0);
  }
  constructor(e, lib, t0, mirror, H, x0, z0) {
    const B = e.ch.body, R = B.R; Object.assign(this, { e, B, c: lib.c.die, at: lib.at, t0, t: 0, rate: rand(1.2, 1.4), mirror, H, x0, z0, x: e.pos.x, z: e.pos.z, y: e.pos.y });
    this.w0 = {}; for (const n of ['Hips', ...ORDER]) this.w0[n] = B.w[n].clone(); this.p0 = B.p.Hips.clone();
    // руки модели в исходной позе могут быть опущены иначе, чем в T-позе записи
    this.fix = {}; for (const [n, d] of Object.entries(lib.dirs)) { const next = n.endsWith('Shoulder') ? n.replace('Shoulder', 'Arm') : n.endsWith('ForeArm') ? n.replace('ForeArm', 'Hand') : n.replace('Arm', 'ForeArm'); a.copy(R.p[next]).sub(R.p[n]).normalize(); this.fix[n] = Q().setFromUnitVectors(a, b.fromArray(d)); }
    this.fix.LeftHand = this.fix.LeftForeArm; this.fix.RightHand = this.fix.RightForeArm;
  }
  // true, пока запись идёт
  update(dt) {
    const { e, B, c, at, mirror } = this, R = B.R.q, G = e.ch.group; this.t += dt;
    const sec = Math.min(c.dur, this.t0 + this.t * this.rate), x = sec * 30, k = smooth(0, .28, this.t);
    qy.setFromAxisAngle(UP, this.H);
    for (const n of ['Hips', ...ORDER]) {
      quat(q1, c, x, at[mirror < 0 ? swap(n) : n]); if (mirror < 0) { q1.y = -q1.y; q1.z = -q1.z; }
      q1.premultiply(qy); if (this.fix[n]) q1.multiply(this.fix[n]); q1.multiply(R[n]); B.w[n].copy(this.w0[n]).slerp(q1, k);
    }
    const ox = (off(c, x, 0) - this.x0) * mirror, oz = off(c, x, 2) - this.z0, s = Math.sin(this.H), co = Math.cos(this.H), H = B.p.Hips;
    H.set(this.x + (co * ox + s * oz) * B.leg, this.y + B.ah + off(c, x, 1) * B.leg, this.z + (-s * ox + co * oz) * B.leg).lerp(this.p0, 1 - k);
    for (const n of ORDER) B.place(n);
    G.position.set(e.pos.x, e.pos.y, e.pos.z); G.rotation.y = this.H; B.write(G, this.H); G.updateMatrixWorld(true);
    return sec < Math.min(c.dur, 2.95);
  }
}
