// ДЕЙСТВИЯ ДВУМЯ РУКАМИ: связать сдавшегося, просунуть камеру под дверь, перевязаться. Оружие на это время убирается, кисти ведёт сценарий.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { clamp, damp, lerp, rand, smooth, freeGpu } from './util.js';
import { orient, solve, rig, capsule } from './weapons/hands.js';
import { material } from './materials.js';
import { Task } from './tasks/task.js';
export { Heal } from './tasks/heal.js';
export { Tie } from './tasks/tie.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), T = CONFIG.tactics;
const mats = {}, mat = (n, amb) => { const m = material(n, 'amb'); amb.forEach((v, i) => m.userData.amb[i] = v); return m; };
/* ---------- камера под дверь ---------- */
export class DoorCam extends Task {
  constructor(game, d) {
    super(game); this.kind = 'cam'; const P = this.P, n = d.normal; this.d = d; const s = this.s = Math.sign((P.pos.x - d.mid.x) * n.x + (P.pos.z - d.mid.z) * n.z) || 1, u = clamp(d.d.ax === 'x' ? P.pos.x - d.mid.x : P.pos.z - d.mid.z, -.22, .22), mx = d.mid.x + (d.d.ax === 'x' ? u : 0), mz = d.mid.z + (d.d.ax === 'x' ? 0 : u); this.yaw0 = Math.atan2(n.x * s, n.z * s); P.lock = { x: mx + n.x * s * .52, z: mz + n.z * s * .52, yaw: this.yaw0, pitch: -.72, crouch: 1 };
    this.pos = V(mx - n.x * s * .115, d.y + .055, mz - n.z * s * .115); this.p0 = P.pitch; this.under = V(mx + n.x * s * .10, d.y + .03, mz + n.z * s * .10); this.yaw = 0; this.pitch = .16; this.quat = Q(); this.dir = V(); this.on = false; this.out = 0; this._aim(); game.audio.play('cloth', null, .8); game.audio.play('cable', null, 1, { delay: .25 });
    // кабель живёт в правой кисти (её оси: пальцы -Z, ладонь -Y), зажат между большим и двумя пальцами
    const rod = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, -.066, -.34), V(0, -.050, -.22), V(0, -.044, -.12), V(.002, -.050, -.03), V(.010, -.080, .05), V(.024, -.150, .09), V(.030, -.26, .08)]), 40, .0042, 8), mat('plasticblack', game.weapon.amb)); this.rod = rod; this.props.add(rod); rod.visible = false;
    if (!FEED) { const c = capsule(V(0, -.050, -.22), V(0, -.044, -.05), .0042), T = (x, y, z, ...d) => ({ tip: V(x, y, z), dir: V(...d).normalize() }); FEED = solve(rig(game.weapon.arms.gl.Right, 'Right'), new THREE.Matrix4(), c, { thumb: T(-.0130, -.0445, -.112, .5, -.2, -.8), index: T(.0040, -.0310, -.1440, -.2, -.8, -.5), middle: T(.0125, -.0400, -.1360, -.4, -.8, -.4), ring: [0, .75, 1.0, .6], pinky: [-.05, .85, 1.1, .65] }); }
    this.wall = V(mx + n.x * s * .064, d.y + .74, mz + n.z * s * .064).add(V(-n.z * s, 0, n.x * s).multiplyScalar(.21)); this.nd = V(-n.x * s, 0, -n.z * s);
  }
  _aim() { const e = this._e ??= new THREE.Euler(0, 0, 0, 'YXZ'); this.quat.setFromEuler(e.set(this.pitch, this.yaw0 + this.yaw, Math.sin(this.t * 1.7) * .012)); this.dir.set(0, 0, -1).applyQuaternion(this.quat); }
  update(dt, input) {
    const G = this.g, P = this.P, C = T.doorCam; this.t += dt; if (!P.alive || (this.on && this.d.angle > .25)) { this._close(); this.end(); return; } if (this.out) { P.pitch = damp(P.pitch, clamp(this.p0, -.3, .3), 9, dt); this.out += dt; this.w = 1 - smooth(0, .3, this.out); if (this.out > .34) this.end(); return; }
    this.w = smooth(.10, .55, this.t); if (!this.on && this.t > C.enter) { this.on = true; G.scope = this; G._vk = null; G.audio.play('click', null, .8); }
    if (this.on && input) { this.yaw = clamp(this.yaw - input.dx * .0016, -C.yaw, C.yaw); this.pitch = clamp(this.pitch - input.dy * .0014, -.12, C.pitch); this._aim(); if (input.hit('KeyZ') || input.hit('KeyF') || input.hit('Space') || input.clicked[0] || input.clicked[2] || input.down('KeyW', 'KeyA', 'KeyS', 'KeyD')) { this._close(); this.out = .001; P.lock = null; G.audio.play('cable', null, .7, { rate: 1.3 }); } }
    else if (!this.on && input && this.t > .2 && input.down('KeyS', 'KeyA', 'KeyD')) { this.out = .001; P.lock = null; }
  }
  _close() { if (this.on) { this.on = false; if (this.g.scope === this) this.g.scope = null; this.g._vk = null; } }
  end() { this._close(); super.end(); }
  hands(W, tR, qR, lp, lq) {
    const v = this.v, m = this.toCam(this.under, this._m ??= V()); if (m.length() > .72) m.setLength(.72); this._at(v.a.copy(m).add(V(.02, .05, .07)), V(-.12, -.50, -.86), V(-.30, -.80, .50), v.b, v.qa); tR.lerp(v.b, this.w); qR.slerp(v.qa, this.w); this.rod.visible = this.w > .12; this.rod.position.copy(tR); this.rod.quaternion.copy(qR);
    this.toCam(this.wall, v.b); const up = (this._up ??= V()).set(0, 1, 0).applyQuaternion(v.i), to = (this._to ??= V()).copy(this.nd).applyQuaternion(v.i); v.b.addScaledVector(up, -.09); lp.lerp(v.b, this.w); lq.slerp(orient(up.addScaledVector(v.t.set(1, 0, 0), .30), to), this.w);   // левая ладонь упирается в дверь
  }
  after(W) { const A = W.arms, k = this.w; A.sh.Right.x += .05 * k; A.sh.Right.y += .10 * k; A.sh.Right.z += .16 * k; A.po.Right.x += .35 * k; A.solve('Right', W._tr, W._qr); }   // плечо отведено назад: локоть не складывается до предела
  fingers(A, side) { return this.w > .2 ? side === 'Left' ? A.hand.flat.Left : FEED : null; }
}
let FEED = null;

