// СВЯЗАТЬ СДАВШЕГОСЯ: жест "повернись", левая рука прижимает оба запястья, правая достаёт стяжку, надевает петлю снизу и двумя рывками затягивает.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, lerp, smooth, spline } from '../util.js';
import { material } from '../materials.js';
import { Task } from './task.js';
import { handTrack, POSE, holds, Fingers, PIN } from './act.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), T = CONFIG.tactics, L = 3.3;   // L: длина сценария, время игры растягивает его до T.tie
const mat = (n, amb) => { const m = material(n, 'amb'); amb.forEach((v, i) => m.userData.amb[i] = v); return m; };
const E = { grab: 1.16, show: 1.12, in: 1.60, on: 1.86, pin: 2.02, p1: 2.17, back: 2.31, p2: 2.47, off: 2.68 };   // касания, с
export class Tie extends Task {
  constructor(game, e) {
    super(game); const P = this.P, W = game.weapon; this.e = e; this.kind = 'tie'; this.ev = 0; const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, l = Math.hypot(dx, dz) || 1; this.yaw = Math.atan2(-dx, -dz); this.L = P.lock = { x: P.pos.x, z: P.pos.z, yaw: this.yaw, pitch: -.20, crouch: 1 }; for (const g of [.72, .64, .82]) { const x = e.pos.x - dx / l * g, z = e.pos.z - dz / l * g; if (!game.physics.blocked(x, P.pos.y, z, .2, 1.2)) { this.L.x = x; this.L.z = z; break; } }
    e.tying = { yaw: this.yaw }; game.audio.play('cloth', null, 1);
    // стяжка: плоская петля, замок и хвост, за который тянут
    const m = mat('plasticblack', W.amb), g = this.strap = new THREE.Group(); this.loop = new THREE.Mesh(new THREE.TorusGeometry(.030, .0021, 5, 40), m); this.loop.scale.z = 1.9; this.lock = new THREE.Mesh(new THREE.BoxGeometry(.0100, .0095, .0090), m); this.tail = new THREE.Mesh(new THREE.BoxGeometry(.0056, 1, .0018).translate(0, .5, 0), m); g.add(this.loop, this.lock); this.props.add(g, this.tail); g.visible = this.tail.visible = false;
    const F = { dq: Q() }, H = this.H = holds(W.arms), pin = PIN, over = [.0, -.040, -.070]; this.ctx = { gun: { R: { p: V(), q: Q() }, L: { p: V(), q: Q() } }, pts: { wr: V(), low: V(), tail: V(), tip: V() }, sway: V() };
    this.Lt = handTrack([{ t: .06, gun: 'L' }, { t: .40, cam: [-.090, -.125, -.44], dir: [.18, .80, -.57], palm: [.10, -.58, -.80], stop: true }, { t: .60, cam: [-.055, -.120, -.45], dir: [-.42, .74, -.52], palm: [.48, -.45, -.75] }, { t: .80, cam: [-.100, -.130, -.44], dir: [.36, .74, -.56], palm: [-.12, -.62, -.77] }, { t: 1.00, cam: [-.095, -.150, -.40], dir: [.42, -.05, -.90], palm: [-.30, -.92, -.20] },
      { t: E.grab, pt: 'wr', h: over, o: [-.012, .030, .012], dir: [.56, -.34, -.75], palm: [-.10, -.93, .34], hit: 1.5 }, { t: E.p1, pt: 'wr', h: over, o: [-.014, .030, .012], dir: [.56, -.34, -.75], palm: [-.10, -.93, .34], stop: true }, { t: E.off, pt: 'wr', h: over, o: [-.012, .030, .012], dir: [.56, -.34, -.75], palm: [-.10, -.93, .34], stop: true }, { t: 2.92, cam: [-.13, -.20, -.36], dir: [.20, .10, -.97], palm: [.55, -.80, -.10] }, { t: 3.22, gun: 'L' }], F);
    this.Rt = handTrack([{ t: .06, gun: 'R' }, { t: .52, cam: [.20, -.44, -.16], dir: [-.10, -.90, -.42], palm: [-.90, .10, .20], stop: true }, { t: .86, cam: [.20, -.44, -.16], dir: [-.10, -.90, -.42], palm: [-.90, .10, .20], stop: true }, { t: 1.26, cam: [.105, -.215, -.37], dir: [-.42, .20, -.88], palm: [-.72, -.66, .18] },
      { t: E.in, pt: 'low', h: pin, o: [.052, .000, .012], dir: [-.46, .06, -.88], palm: [-.70, -.62, .30] }, { t: E.on, pt: 'wr', h: pin, o: [.050, .000, .012], dir: [-.46, .06, -.88], palm: [-.70, -.62, .30], stop: true }, { t: E.pin, pt: 'tail', h: pin, dir: [-.50, .16, -.85], palm: [-.66, -.66, .28], stop: true }, { t: E.p1, pt: 'tail', h: pin, o: [.055, .070, .075], dir: [-.42, .42, -.80], palm: [-.66, -.62, .10], hit: 1.9 }, { t: E.back, pt: 'tail', h: pin, o: [.012, .016, .018], dir: [-.50, .16, -.85], palm: [-.66, -.66, .28], stop: true }, { t: E.p2, pt: 'tail', h: pin, o: [.075, .095, .100], dir: [-.38, .50, -.78], palm: [-.66, -.58, .02], hit: 2.0 },
      { t: E.off + .02, cam: [.150, -.140, -.36], dir: [-.25, .10, -.96], palm: [-.60, -.78, .05] }, { t: 3.20, gun: 'R' }], F);
    this.fl = new Fingers([[.12, POSE.open, .1], [.40, POSE.flat, .22], [1.02, POSE.reach, .2], [E.grab + .06, POSE.half, .13], [E.off, POSE.open, .10], [3.1, POSE.half, .25]], null); this.fr = new Fingers([[.20, POSE.open, .12], [.55, POSE.reach, .2], [.80, H.pin, .2], [E.on, H.pin, .1], [E.on + .07, POSE.loose, .07], [E.pin, H.pin, .08], [E.p2 + .02, H.pin, .1], [E.off - .02, POSE.reach, .1], [3.1, POSE.half, .25]], null);
    this.evs = [[.86, 'gear', .9], [E.grab, 'cloth', 1], [E.on - .06, 'click', .35], [E.p1 - .05, 'ziptie', 1], [E.p2 - .05, 'ziptie', .8], [E.off, 'cloth', .7]];
  }
  update(dt, input) {
    const e = this.e, P = this.P, G = this.g; this.dt = dt; this.t += dt; const k = this.t / T.tie, t = this.s = k * L; if (!P.alive || !e.alive || (!e.tying && !this.c)) { e.tying = null; this.end(); return; }
    if (input && this.t > .35 && k < .72 && (input.down('KeyW', 'KeyA', 'KeyS', 'KeyD') || input.hit('Space'))) { e.tying = null; this.end(); return; }
    this.w = smooth(.04, .22, k) * (1 - smooth(.86, .98, k)); const bow = smooth(.8, 1.3, t) * (1 - smooth(2.62, 3.1, t)); this.L.pitch = lerp(-.20, -.50, bow); this.L.up = -.03 * bow;
    while (this.ev < this.evs.length && t >= this.evs[this.ev][0]) { const [, n, v] = this.evs[this.ev++]; G.audio.play(n, null, v); }
    if (!this.a && t > E.grab) { this.a = 1; P.jolt.kick(-.05); e.fl?.p.kick(1.2); } if (!this.b && t > E.p1 - .02) { this.b = 1; P.jolt.kick(-.05); P.kickP.kick(.5); e.fl?.r.kick(1.6); e.fl?.y.kick(.9); } if (!this.c && t > E.p2 - .01) { this.c = 1; P.jolt.kick(-.06); P.kickP.kick(.6); e.fl?.r.kick(1.9); e.bind(); }
    if (k >= 1) { this.end(); G.onTied(e); }
  }
  end() { if (!this.done) { const W = this.g.weapon; if (this.P.alive && W._lp && !W.melee && this.s < 3) W._fadeFrom?.(.26); } super.end(); }
  fingers(A, side) { return (side === 'Left' ? this.fl : this.fr).at(this.s ?? 0); }
  hands(W, tR, qR, lp, lq) { const g = this.ctx.gun; g.R.p.copy(tR); g.R.q.copy(qR); if (!this.got) { this.got = true; g.L.p.copy(lp); g.L.q.copy(lq); } }
  after(W) {
    const A = W.arms, t = this.s ?? 0, c = this.ctx, p = c.pts, e = this.e.ch, v = this.v, lp = W._lp, lq = W._lq, tR = W._tr, qR = W._qr, dt = this.dt ?? 0, a = this.toCam(e.bonePos('LeftHand'), this._a ??= V()), b = this.toCam(e.bonePos('RightHand'), this._b ??= V()), f = (this._f ??= V()).copy(this.toCam(e.bonePos('LeftHandMiddle1'), v.a)).sub(a).add(this.toCam(e.bonePos('RightHandMiddle1'), v.b)).sub(b).normalize();
    p.wr.copy(a).add(b).multiplyScalar(.5); if (p.wr.length() > .66) p.wr.setLength(.66); p.low.copy(p.wr).addScaledVector(f, .19); const q = smooth(.10, .5, t) * (1 - smooth(2.75, 3.2, t)); A.sh.Left.x -= .02 * q; A.sh.Left.y -= .03 * q; A.sh.Left.z -= .07 * q; A.sh.Right.y -= .02 * q; A.sh.Right.z -= .05 * q; A.po.Left.x += .50 * q; A.po.Left.y -= .5 * q; A.po.Right.x -= .55 * q; A.po.Right.y -= .5 * q;
    c.sway.set(Math.sin(t * 1.9) * .0016, Math.sin(t * 2.6) * .002, 0);
    // петля: в щипке правой руки, потом на запястьях; хвост тянется за пальцами и длиннее с каждым рывком
    const on = smooth(E.in - .05, E.on, t), tight = smooth(E.p1 - .07, E.p1, t) * .6 + smooth(E.p2 - .07, E.p2, t) * .4, r = lerp(1.75, 1.18, tight), s = this.strap, ax = (this._ax ??= V()).copy(b).sub(a); ax.addScaledVector(f, -ax.dot(f)); if (ax.lengthSq() < 1e-6) ax.set(1, 0, 0); ax.normalize(); if (ax.x < 0) ax.negate(); const nz = (this._nz ??= V()).crossVectors(ax, f), M = this._m4 ??= new THREE.Matrix4(), qw = (this._qw ??= Q()).setFromRotationMatrix(M.makeBasis(ax, nz, f)), R = .030 * r, base = (this._bs ??= V()).copy(p.wr).addScaledVector(f, -.006); p.tail.copy(base).addScaledVector(ax, R * 1.25 + .012).addScaledVector(nz, -.004);
    this.Lt.at(t, c, lp, lq); A.solve('Left', lp, lq); this.Rt.at(t, c, tR, qR); A.solve('Right', tR, qR); const grip = (this._g ??= V()).set(...PIN).applyQuaternion(qR).add(tR); s.visible = t > .84 && !this.c; this.tail.visible = t > .84 && t < E.off;
    if (s.visible) { const free = (this._fr ??= V()).copy(grip).addScaledVector(ax, -R * 1.25 - .010); s.position.copy(free).lerp(base, on); s.quaternion.copy(qR).multiply((this._hq ??= Q()).setFromAxisAngle(ax.clone().set(0, 1, 0), .4)).slerp(qw, smooth(1.2, E.in, t)); this.loop.scale.set(r * 1.25, r * .82, 1.9); this.lock.position.set(R * 1.25 + .001, 0, 0); }
    { const k = (this._k ??= V()); if (s.visible) k.set(R * 1.25 + .004, 0, 0).applyQuaternion(s.quaternion).add(s.position); else k.copy(base).addScaledVector(ax, .040); const hold = t > E.pin - .02 && t < E.p2 + .10, d = (this._d ??= V()).copy(hold ? grip : p.tip.copy(k).addScaledVector(ax, .05).addScaledVector(nz, -.03)).sub(k), l = hold ? d.length() + .035 : .055 + .07 * tight; if (d.lengthSq() < 1e-7) d.copy(ax); this.tail.position.copy(k); this.tail.quaternion.setFromUnitVectors(v.t.set(0, 1, 0), d.normalize()); this.tail.scale.set(1, l, 1); }
    A.toPose('Left', this.fl.at(t), dt, 60); A.toPose('Right', this.fr.at(t), dt, 60);
  }
}
