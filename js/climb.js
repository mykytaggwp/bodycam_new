// ЛЕСТНИЦЫ И ОКНА: подъём по перекладинам, заглянуть через подоконник, бесшумно перелезть внутрь или обратно.
// Тело ведёт сценарий, но взгляд свободен. Кисти держатся за настоящие перекладины и подоконник.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { ENTRIES, LADDER, entryFrame } from './level/layout.js';
import { clamp, damp, lerp, smooth, spline, wrapAngle } from './util.js';
const K = CONFIG.climb, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), Y = V(0, 1, 0), X = V(1, 0, 0), GRIP = V(0, -.0315, -.088);
export const FRAMES = ENTRIES.map(entryFrame);
// Можно ли отсюда лезть: рядом с низом лестницы, у открытого окна снаружи или изнутри
export function findClimb(P, auto) {
  if (P.climb || !P.alive) return null; for (const f of FRAMES) {
    const x = P.pos.x - f.x, z = P.pos.z - f.z, s = x * f.nx + z * f.nz, u = x * f.rx + z * f.rz, face = P.dir.x * f.nx + P.dir.z * f.nz, hl = Math.hypot(P.dir.x, P.dir.z) || 1; if (Math.abs(u) > (auto ? .32 : .75)) continue; const c = face / hl;
    if (f.ladder && Math.abs(P.pos.y) < .4 && s < -.9 && s > (auto ? -1.72 : -2.6) && c > (auto ? .85 : .5)) return { f, from: 'ground' };
    if (!f.ladder && !auto && Math.abs(P.pos.y - f.floor) < .4 && s < -.2 && s > -1.35 && c > .5) return { f, from: 'out' };
    if (!auto && Math.abs(P.pos.y - f.floor) < .4 && s > f.t && s < f.t + 1.15 && c < -.5) return { f, from: 'in' };
  } return null;
}
export class Climb {
  constructor(game, P, { f, from }) {
    this.g = game; this.P = P; this.f = f; this.from = from; this.t = 0; this.h = 0; this.w = 0; this.done = false; this.e = P.base(); this.e0 = P.base(); this.yaw = Math.atan2(-f.nx, -f.nz); this.pitch = 0; this.roll = 0; this.r0 = 0; this.top = f.sill + .30 - CONFIG.player.standCam; game.audio.play('cloth', null, 1);
    if (from === 'ground') this.phase = 'mount'; else this._vault(from === 'in' ? 'out' : 'in');
  }
  // Точка в системе окна: s вглубь здания от наружной грани, u вдоль стены
  at(s, u, y, o = V()) { const f = this.f; return o.set(f.x + f.nx * s + f.rx * u, y, f.z + f.nz * s + f.rz * u); }
  ladS(h) { return -LADDER.gap - LADDER.base * (1 - h / this.f.sill); }     // отступ лестницы от стены на высоте h
  _onLadder(h, o) { return this.at(this.ladS(h + CONFIG.player.standCam) - .48, 0, h + CONFIG.player.standCam, o); }
  _s(p) { const f = this.f; return (p.x - f.x) * f.nx + (p.z - f.z) * f.nz; }
  _u(p) { const f = this.f; return (p.x - f.x) * f.rx + (p.z - f.z) * f.rz; }
  _vault(dir) {
    const f = this.f, y = this.e.y - f.sill, s = this._s(this.e), t = f.t, low = CONFIG.player.crouchCam - (f.sill - f.floor); this.phase = 'vault'; this.dir = dir; this.t = 0; this.fast = this.P.g.input_fast; this.u0 = this._u(this.e); this.y0 = this.P.yaw; this.snd = 0; this.T = this.fast ? K.vaultFast : K.vaultSlow;
    this.K = dir === 'in' ? [[0, s, y, 0, 0], [.20, Math.min(-.34, s + .12), .50, -.26, .03], [.44, -.02, .74, -.46, .15], [.66, t + .14, .56, -.34, .10], [.85, t + .50, .18, -.10, .02], [1, t + .62, low, 0, 0]]
      : f.ladder ? [[0, s, y, 0, 0], [.24, t + .24, .54, -.20, -.06], [.50, t - .12, .74, -.32, -.14], [.75, -.26, .56, -.18, -.05], [1, this.ladS(this.top + CONFIG.player.standCam) - .48, .30, 0, 0]]
      : [[0, s, y, 0, 0], [.20, t + .24, .50, -.26, .03], [.44, t - .04, .74, -.46, .15], [.66, -.18, .54, -.34, .10], [.85, -.62, .14, -.08, .02], [1, -.78, CONFIG.player.crouchCam - f.sill, 0, 0]];
  }
  _hear(r) { this.g.noise(this.P.pos, r, 'step'); }
  update(dt, input) {
    const P = this.P, f = this.f, A = this.g.audio, W = input ? (input.down('KeyW') ? 1 : 0) - (input.down('KeyS') ? 1 : 0) : 0; this.t += dt; let crouch = 0, hands = 1; P.g.input_fast = !!input?.down('ShiftLeft', 'ShiftRight'); const fast = P.g.input_fast;
    if (this.phase === 'mount') { const k = smooth(0, K.mount, this.t), p = this._onLadder(0, this._p ??= V()); this.e.copy(this.e0).lerp(p, k); this.e.y += Math.sin(k * Math.PI) * .03; hands = smooth(.25, .9, this.t / K.mount); this.turn = 1 - k; if (this.t >= K.mount) { this.phase = 'ladder'; this.h = 0; A.play('rung', null, .8); } }
    else if (this.phase === 'ladder') {
      const slide = !!input && input.down('ControlLeft', 'KeyC'), v = slide ? -K.slide : W * (fast ? K.fast : K.speed); this.v = damp(this.v ?? 0, v, 10, dt); const ph = this.h / LADDER.step; this.vv = this.v * (slide ? 1 : .55 + .75 * Math.abs(Math.sin(ph * Math.PI))); this.h = clamp(this.h + this.vv * dt, 0, this.top);
      const n = Math.floor(this.h / LADDER.step + .5); if (n !== this.n) { if (this.n !== undefined && !slide) { A.play('rung', null, fast ? 1 : .55, { rate: .9 + Math.random() * .2, lp: fast ? 9000 : 2600 }); this._hear(fast ? K.noiseFast : K.noiseSlow); P.rollS.kick((n & 1 ? 1 : -1) * .13); P.jolt.kick(-.05); } this.n = n; } if (slide && !this.sl) { A.play('ladder', null, 1); this._hear(K.noiseFast); } this.sl = slide;
      this._onLadder(this.h, this.e); this.e.addScaledVector(V(f.rx, 0, f.rz), Math.sin(ph * Math.PI) * .028); const F = input?.hit('KeyF');
      if (this.h >= this.top - .002 && (F || (W > 0 && (this.hold = (this.hold ?? 0) + dt) > K.peek))) this._vault('in'); else if (W <= 0) this.hold = 0; if (this.h <= 0 && (W < 0 || F || slide)) { this.phase = 'off'; this.t = 0; this.e0.copy(this.e); }
    } else if (this.phase === 'off') { const k = smooth(0, .4, this.t); this.e.copy(this.e0).lerp(this.at(-1.66, 0, CONFIG.player.standCam, this._p ??= V()), k); hands = 1 - smooth(0, .5, this.t / .4); if (this.t >= .4) { this.done = true; A.play('step_grass', null, .5, { lp: 2400 }); } }
    else { // перелезает
      const k = Math.min(1, this.t / this.T), o = spline(this.K, k, this._o ??= []); this.at(o[0], this.u0 * (1 - smooth(0, .3, k)), f.sill + o[1], this.e); this.pitch = o[2]; this.roll = o[3]; const ladOut = this.dir === 'out' && f.ladder; crouch = ladOut ? .8 * smooth(.1, .4, k) * (1 - smooth(.7, 1, k)) : smooth(.15, .45, k); hands = ladOut ? 1 : 1 - smooth(.52, .72, k);
      if (!this.snd && k > .06) { this.snd = 1; A.play('vault', null, this.fast ? 1 : .55, { lp: this.fast ? 9000 : 2200 }); } if (this.snd === 1 && k > .42) { this.snd = 2; A.play('window', null, this.fast ? 1 : .4, { lp: this.fast ? 9000 : 2400 }); this._hear(this.fast ? K.noiseFast * 1.4 : K.noiseSlow * 1.2); P.rollS.kick(.12); } if (this.snd === 2 && k > .88) { this.snd = 3; P.jolt.kick(ladOut ? -.12 : -.5); if (!ladOut) { A.play('step_concrete', null, this.fast ? .9 : .28, { lp: this.fast ? 6000 : 900 }); this._hear(this.fast ? K.noiseFast : K.noiseSlow); } }
      if (k >= 1) { this.pitch = this.roll = 0; if (ladOut) { this.phase = 'ladder'; this.h = this.top; this.hold = -.5; this.n = undefined; this.v = 0; } else this.done = true; }
    }
    // куда можно смотреть: на лестнице почти всюду, в проёме вперёд
    const face = this.phase === 'vault' && this.dir === 'out' && !f.ladder ? this.yaw + Math.PI : this.yaw, lim = this.phase === 'vault' ? .75 : K.look, d = wrapAngle(P.yaw - face), c = clamp(d, -lim, lim); if (c !== d) P.yaw += (c - d) * (1 - Math.exp(-(this.phase === 'ladder' ? 30 : 7) * dt)); if (this.phase === 'vault') P.pitch = damp(P.pitch, clamp(P.pitch, -.6, .35), 6, dt);
    this.w = damp(this.w, hands, hands > this.w ? 9 : 14, dt); P.addP = damp(P.addP ?? 0, this.pitch, 14, dt); P.addR = damp(P.addR ?? 0, this.roll, 14, dt); return crouch;
  }
  /* ---------- кисти ---------- */
  _rung(k, side, o) { // какую перекладину держит рука: руки чередуются
    const r = (this.h + 1.66) / LADDER.step, c = (r - k) / 2, b = Math.floor(c), q = c - b, m = q > .60 ? smooth(.60, .97, q) : 0, i = 2 * b + k + 2 * m, y = Math.min(i * LADDER.step, LADDER.top(this.f.sill) - .06), a = Math.sin(m * Math.PI); this.at(this.ladS(y) - .012 - a * .075, side * .125, y, o); return a;
  }
  hands(W, tR, qR, lp, lq, inv) {
    const f = this.f, P = this.P, root = W.root.position, yaw = this._yq ??= Q(); yaw.setFromAxisAngle(Y, this.yaw); this.open = 0;
    for (const [side, k, tp, tq, n] of [[-1, 0, lp, lq, 'l'], [1, 1, tR, qR, 'r']]) {
      const p = this['p' + n] ??= V(), q = this['q' + n] ??= Q(), T = this['T' + n] ??= V(), R = this['R' + n] ??= Q(), g = this['g' + n] ??= V(); let sill = this.phase === 'vault' ? 1 : this.phase === 'ladder' ? smooth(this.top - .10, this.top, this.h) * (this.v > -.05 ? 1 : 0) : 0; const sk = n === 'l' ? 'sillL' : 'sillR'; this[sk] = sill = damp(this[sk] ?? sill, sill, 9, W.dtLast ?? .016);
      const a = this._rung(k, side, T); R.copy(yaw).multiply(q.setFromAxisAngle(X, .62 + a * .35)); g.copy(GRIP).applyQuaternion(R); T.sub(g); this.open = Math.max(this.open, a);
      if (sill > .001) { const out = this.dir === 'out' && this.phase === 'vault' && !f.ladder, s = out ? f.t - .18 : .17, S = this.at(s, side * Math.min(.27, f.w / 2 - .14) * (out ? -1 : 1), f.sill + .040, this._sp ??= V()), sq = (this._sq ??= Q()).setFromAxisAngle(Y, this.yaw + (out ? Math.PI : 0)).multiply(q.setFromAxisAngle(X, .10)).multiply(q.setFromAxisAngle(Y, -side * .28)); S.sub(g.set(0, 0, -.06).applyQuaternion(sq)); T.lerp(S, sill); R.slerp(sq, sill); }
      p.copy(T).sub(root).applyQuaternion(inv); p.z *= W.vm; q.copy(inv).multiply(R); tp.lerp(p, this.w); tq.slerp(q, this.w);
    }
  }
  fingers(A, side) { return this.w < .3 ? null : A.hand[(this[side === 'Left' ? 'sillL' : 'sillR'] ?? 0) > .5 ? 'ledge' : 'rung'][side]; }
  body(A) { const w = this.w; A.sh.Left.set(-.03 * w, .0, -.04 * w); A.sh.Right.set(.03 * w, .0, -.04 * w); A.po.Left.set(.2 * w, -.3 * w, 0); A.po.Right.set(-.35 * w, -.4 * w, 0); }
}
