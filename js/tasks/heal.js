// ЛЕЧЕНИЕ. Рука и нога: турникет, пакет, бинт. Корпус: укол в левую руку. Сценарий каждой части тела в своём файле, здесь общее исполнение.
// Время в секундах. Ведёт предмет, кисть приклеена к нему; витки, хвост ленты и рулон считаются от одной кривой, поэтому не расходятся.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, damp, smooth, spline } from '../util.js';
import { rot, curve, Track } from '../weapons/anim.js';
import { Task } from './task.js';
import { handTrack, Fingers, holds, PIN, ROLL, PACK } from './act.js';
import { packet } from './medkit.js';
import { arm } from './heal_arm.js';
import { shot } from './heal_shot.js';
import { kit } from './heal_kit.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), D = Math.PI / 180, B4 = (x, y, z) => Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(...x), V(...y), V(...z)));
const YA = V(0, 1, 0), PQ = { R: B4([0, 0, -1], [-1, 0, 0], [0, 1, 0]), L: B4([0, 0, 1], [1, 0, 0], [0, 1, 0]) }, RQ = Q().setFromUnitVectors(YA, V(-1, 0, 0)), OUT = .24;
export class Heal extends Task {
  constructor(game, item) {
    super(game); const P = this.P, W = game.weapon, A = W.arms, H = CONFIG.heal; this.kind = 'heal'; this.world = false; this.item = item; this.part = P.arm >= P.leg && P.arm > .05 ? 'arm' : P.leg > .05 ? 'leg' : 'body'; this.tq = this.part === 'arm' && (item === 'kit' || P.bleed > .3); P.slow = H.walk;
    this.ctx = { gun: { L: { p: V(), q: Q() }, R: { p: V(), q: Q() } }, sway: V(), pts: { tail: V(), rod: V(), roll: V(), strip: V(), core: V() } }; this.H = holds(A); this.e = 0; this.out = 0; this.grips = {}; this.pull = V(.4, .9, -.06);
    this.def = { L: [], R: [], fl: [], fr: [], ev: [], cam: [], tqT: [], tqS: [], lay: [] }; (this.part === 'arm' ? arm : shot)(this, A, W); if (item === 'kit') kit(this, W); this._build(A); this.props.visible = false;
    game.audio.play('cloth', null, .9); game.noise(P.pos, 2.4, 'step'); if (!game.said.heal && Math.random() < .7) { game.said.heal = 1; game.audio.play('v_me_heal', null, .8, { exact: true, delay: .1 }); }
  }
  _build(A) {
    const d = this.def, F = this.F, s = (a, b) => a.t - b.t, f = r => new Fingers(r.sort((a, b) => a[0] - b[0]), null); this.L0 = handTrack(d.L.sort(s), F); this.R0 = handTrack(d.R.sort(s), F); this.fl = f(d.fl); this.fr = f(d.fr); d.ev.sort((a, b) => a[0] - b[0]);
    if (d.tqT.length) { const C = V(0, this.T1.ys, 0).applyQuaternion(F.q0); this.tqT = new Track(d.tqT.map(k => { const r = rot(...k.r), o = V(...k.o).add(C).sub(C.clone().applyQuaternion(r)); return { t: k.t, stop: k.stop, hit: k.hit, at: (c, p, q) => { p.copy(o).applyQuaternion(F.dq).add(F.O); q.copy(F.dq).multiply(r).multiply(F.q0); } }; })); }
    if (this.B) { this.pk = packet(this.g.weapon.amb); this.pk.visible = false; this.props.add(this.pk, this.B.hpad, this.B.roll); this.B.hpad.visible = this.B.roll.visible = false; }
  }
  end() { if (!this.done) { const P = this.P; P.slow = 1; P.kickP.t = P.kickY.t = 0; this.pk?.userData.strip.removeFromParent(); const W = this.g.weapon; if (P.alive && !P.climb && W._lp && !W.melee) W._fadeFrom(.26); } super.end(); }
  update(dt, input) {
    const P = this.P, G = this.g, d = this.def; this.dt = dt; if (!P.alive || P.climb) { this.end(); return; }
    // прервал: руки с тем, что держат, уходят вниз, время сценария стоит
    if (this.out) { this.out += dt; P.addP = damp(P.addP ?? 0, 0, 9, dt); P.kickY.t = 0; if (this.out > OUT) this.end(); return; }
    this.t += dt; if (input && this.t > .3 && this.t < this.T - .25 && (input.clicked[0] || input.clicked[2] || input.hit('KeyH') || input.hit('Space') || input.hit('Digit1') || input.hit('Digit2') || input.hit('Digit3') || input.hit('Digit4'))) { G.audio.play('cloth', null, 1); this.out = .001; return; }
    while (this.e < d.ev.length && this.t >= d.ev[this.e][0]) { const [, n, ...a] = d.ev[this.e++]; this._event(n, a); }
    const c = curve(d.cam, this.t, this._c ??= [0, 0, 0]); P.addP = c[0] * D; P.kickY.t = c[1]; P.addR = c[2] * D; if (this.t >= this.T) this.end();
  }
  _event(n, a) {
    const P = this.P, G = this.g, u = this.pk?.userData; if (n === 'snd') G.audio.play(a[0], null, a[1] ?? 1, a[2]); else if (n === 'cam') { P.kickP.kick(a[0]); P.kickY.kick(a[1]); P.rollS.kick(a[2]); P.jolt.kick(a[3]); } else if (n === 'fix') { this.fix = true; G.onHealed(this.item, this.part); } else if (n === 'blood') P.bloody = Math.min(1, Math.max(P.bloody, .30) + .06);
    else if (n === 'tear') { this.props.updateWorldMatrix(true, true); (a[0] === 'R' ? G.weapon.arms.hands.Right.obj : this.props).attach(u.strip); } else if (n === 'spit') this._toss(u.strip, a[0] ?? [-.9, .5, -1.1], [9, 6, 12]); else if (n === 'shed') this._toss(u.body, a[0] ?? [.55, -.10, -.35], [4, -5, 7]); else this[n]?.(...a);
  }
  // Обёртка улетает и падает по-настоящему
  _toss(m, v, w) { const R = this.g.weapon.root, p = V(), q = Q(), o = m.clone(); m.updateWorldMatrix(true, true); m.matrixWorld.decompose(p, q, V()); m.visible = false; o.visible = true; o.position.copy(p); this.g.particles.drop(o, p, q, V(...v).applyQuaternion(R.quaternion).add(this.P.vel), V(...w), { h: .012 }); }
  fingers(A, side) { return (side === 'Left' ? this.fl : this.fr).at(this.t); }
  hands(W, tR, qR, lp, lq) { const g = this.ctx.gun; g.R.p.copy(tR); g.R.q.copy(qR); if (!this.got) { this.got = true; g.L.p.copy(lp); g.L.q.copy(lq); } }
  // Своя поза кистей ставится после оружия: сначала раненая часть тела, потом предметы на ней, потом кисти, которые их держат
  after(W) {
    const A = W.arms, t = this.t, c = this.ctx, F = this.F, P = this.P, d = this.def, lp = W._lp, lq = W._lq, tR = W._tr, qR = W._qr, dt = this.dt ?? 0, sp = clamp(P.speed / 2.2, 0, 1.5), ph = P.stepPhase, k = this.out ? smooth(0, OUT, this.out) : 0, v = this._v ??= [0, 0, 0]; this.props.visible = true;
    c.sway.set(Math.sin(ph) * .010 * sp + Math.sin(t * 1.7) * .0015, -Math.abs(Math.cos(ph)) * .012 * sp + Math.sin(t * 2.3) * .0022, Math.sin(ph * 2) * .004 * sp); for (const s of ['Left', 'Right']) for (const n of ['sh', 'po']) if (d[n + s]) { curve(d[n + s], t, v); A[n][s].x += v[0]; A[n][s].y += v[1]; A[n][s].z += v[2]; }
    (this.lamp ??= V()).set(...{ arm: [.02, -.10, -.33], leg: [.01, -.10, -.34], body: [.01, -.10, -.34] }[this.part]); this.lampK = smooth(.05, .40, t) * (1 - k) * (1 - smooth(this.T - .30, this.T, t));
    this.bagTick?.(t); const left = () => { this.L0.at(t, c, lp, lq); lp.x -= .06 * k; lp.y -= .34 * k; lp.z += .08 * k; A.solve('Left', lp, lq); };
    if (this.toLimb) { left(); const b = this.bone(A); F.to(b.p, b.q.multiply(this.toLimb)); } else { const m = curve(d.limb, t, this._m ??= [0, 0, 0, 0, 0, 0]), q = rot(m[3], m[4], m[5]).multiply(F.q0), o = this._lo ??= V(); o.set(m[0], m[1] - .30 * k, m[2]).add(F.O0).add(c.sway); F.to(o, q); }
    this._props(t); if (!this.toLimb) left(); this._held('L', t, lp, lq); this.R0.at(t, c, tR, qR); tR.x += .08 * k; tR.y -= .36 * k; tR.z += .06 * k; A.solve('Right', tR, qR); this._held('R', t, tR, qR); this.extra?.(t, W); A.toPose('Left', this.fl.at(t), dt, 60); A.toPose('Right', this.fr.at(t), dt, 60);
  }
  // Предплечье в осях камеры
  bone(A) { const a = A.bones.LeftArm, f = A.bones.LeftForeArm, q = a.quaternion.clone().multiply(f.quaternion), p = f.position.clone().applyQuaternion(a.quaternion).add(a.position); return { p, q }; }
  _props(t) {
    const d = this.def, c = this.ctx, F = this.F, T = this.T1, B = this.B; if (T) {
      const s = spline(d.tqS, t, this._s ??= []), g = this.tg, to = this._to ??= V(), M = o => o.applyQuaternion(g.quaternion).add(g.position); this.tqT.at(t, c, g.position, g.quaternion); to.copy(this.pull).applyQuaternion(F.i0).normalize(); to.k = s[4]; T.set(0, s[0], s[1] * D, to, s[2], s[3]); g.visible = t > (this.tqOn ?? 0);
      M(T.tip(c.pts.rod, this.rodEnd ?? 1)); M(c.pts.tail.copy(T.end)); const r = T.r0 * s[0] + .004; for (const n in this.grips) { const a = this.grips[n]; M((c.pts[n] ??= V()).set(Math.cos(a) * r, T.ys + .012, Math.sin(a) * r)); }
    }
    if (B) { const L = spline(d.lay, t, this._ls ??= []); B.lay(L[0] * D, L[1], t < this.te); F.out(c.pts.roll.copy(B.c)); B.g.visible = t >= this.tp.on; B.u.value = smooth(this.tp.on, this.tp.on + 1.3, t) * .75; } this.tick?.(t);
  }
  // Что в кисти: пакет (tp.by: какая рука держит), потом рулон с подушкой в правой. После касания раны рулон ведёт бинт
  _held(side, t, p, q) {
    const B = this.B, k = this.tp, pk = this.pk, c = this.ctx.pts; if (!B) return; const by = k.by ?? 'R', u = pk.userData, h = this._hp ??= V();
    if (side === by) { pk.visible = t > k.show && t < k.shed; pk.position.set(PACK[0] * (by === 'L' ? -1 : 1), PACK[1], PACK[2]).applyQuaternion(q).add(p); pk.quaternion.copy(q).multiply(PQ[by]); c.strip.set(0, u.H / 2 - .006, 0).applyQuaternion(pk.quaternion).add(pk.position); c.core.set(0, .022 * smooth(k.tear, k.tear + .14, t), 0).applyQuaternion(pk.quaternion).add(pk.position); }
    if (side !== 'R') return; const r = B.roll, on = t >= k.on; r.visible = t > k.tear && t < this.te; B.hpad.visible = t > k.shed && !on; if (!r.visible) return; const take = k.take ?? k.shed, m = smooth(take - .05, take + .08, t), qh = (this._qh ??= Q()).copy(q).multiply(RQ); h.set(...ROLL).applyQuaternion(q).add(p);
    if (on) { r.position.copy(c.roll); r.quaternion.copy(qh).slerp((this._qr ??= Q()).copy(this.F.q).multiply((this._qs ??= Q()).setFromAxisAngle(YA, B.rollA)), smooth(k.on, k.on + .1, t)); r.scale.set(B.rollR, 1, B.rollR); } else { r.position.copy(c.core).lerp(h, m); r.quaternion.copy(pk.quaternion).slerp(qh, m); r.scale.set(B.r1, 1, B.r1); if (B.hpad.visible) { B.hpad.quaternion.copy(q); B.hpad.position.set(0, -.024, 0).applyQuaternion(q).add(r.position); } }
  }
}
