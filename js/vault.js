// ПРЕПЯТСТВИЯ: перемахнуть через стол, диван, подоконник или забраться наверх. Что впереди, узнаём лучами, поэтому работает с любой мебелью.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { smooth, spline } from './util.js';
const J = CONFIG.jump, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), Y = V(0, 1, 0), X = V(1, 0, 0);
export function findVault(P) {
  if (P.climb || !P.alive || P.air) return null; const W = P.g.physics, y0 = P.pos.y, fx = -Math.sin(P.sYaw), fz = -Math.cos(P.sYaw), R = P.fast ? J.reachFast : J.reach; let hit = null; if (W.noVault?.(P.pos.x, P.pos.z, y0)) return null;
  for (const h of [.36, .46, .58, .71, .84, .98, 1.12, 1.32]) for (const u of [0, -.15, .15]) { const r = W.ray(P.pos.x - fz * u, y0 + h, P.pos.z + fx * u, fx, 0, fz, R); if (r && r.ny === 0 && (!hit || r.t < hit.t)) hit = { t: r.t, nx: r.nx, nz: r.nz, c: r.c }; }
  if (!hit || hit.c.door || hit.c.mat === 'glass') return null; const dot = -(hit.nx * fx + hit.nz * fz); if (dot < .45) return null; const dx = -hit.nx, dz = -hit.nz, a = hit.t * dot, at = s => [P.pos.x + dx * s, P.pos.z + dz * s];
  // профиль препятствия вдоль движения: высота верха над полом
  const top = s => { const [x, z] = at(s); if (W.blocked(x, y0 + 1.12, z, .04, .55)) return 9; const r = W.ray(x, y0 + 1.72, z, 0, -1, 0, 4); if (r?.c.mat === 'glass') return 9; return Math.max(r && r.ny > 0 ? r.y - y0 : -9, W.ground(x, z, y0) - y0); };
  let H = -9, sH = a; for (let s = a + .04; s < a + .34; s += .06) { const t = top(s); if (t > H) { H = t; sH = s; } } if (H < J.low || H > J.high) return null; let b = null; for (let s = sH + .06; s < a + J.depth + .06; s += .06) { const t = top(s); if (t > H + .12) break; if (t < H - .32) { b = s; break; } }
  if (b !== null) { // за ним есть куда встать, и над ним можно пролезть
    const e = b + .36, [x, z] = at(e), t = top(e), y = y0 + t; let ok = t > -J.drop && t < H - .3 && !W.blocked(x, y, z, .24, 1.25); for (let s = a - .1; ok && s <= b + .2; s += .12) { const [u, v] = at(s); if (W.blocked(u, y0 + H - .25, v, .17, 1.05)) ok = false; } if (ok) return { type: 'over', a, b, H, y0, end: e, y, dx, dz };
  }
  for (const m of [.44, .34, .27]) { const s = a + m, [x, z] = at(s), t = top(s); if (Math.abs(t - H) > .14) continue; if (!W.blocked(x, y0 + t, z, .22, 1.25) && !W.blocked(...[at(a)[0], y0 + H - .25, at(a)[1]], .17, 1.05)) return { type: 'onto', a, b: null, H, y0, end: s, y: y0 + t, dx, dz }; }
  return null;
}
export class Vault {
  constructor(game, P, v) {
    this.g = game; this.P = P; this.v = v; this.phase = 'vault'; this.h = this.top = 0; this.t = 0; this.w = 0; this.done = false; this.floor = v.y; this.e = P.base(); this.o = V(P.pos.x, 0, P.pos.z); this.pitch = this.roll = 0; const quiet = P.crouch > .5, H = v.H, over = v.type === 'over', cam = CONFIG.player.standCam, low = CONFIG.player.crouchCam;
    this.quiet = quiet; this.fast = P.fast; this.crouched = quiet; this.yaw = Math.atan2(-v.dx, -v.dz); this.T = (over ? J.over : J.onto) * (.78 + H * .34) * (quiet ? 1.45 : P.fast ? .80 : 1); this.two = H > J.twoHands; this.weapon = !this.two; const s0 = 0, y1 = this.e.y - v.y0, up = Math.max(H + (over ? .70 : .74), over ? 1.12 : 1.05), ye = v.y - v.y0 + (over ? (quiet ? low : cam - .26) : low);
    // [доля, вперёд, высота камеры, наклон, крен]
    this.K = over ? [[0, s0, y1, 0, 0], [.20, Math.max(.02, v.a - .24), Math.min(y1, up) - .07, -.16, .04], [.46, (v.a + v.b) / 2 - .03, up, -.30, .17], [.70, v.b + .10, up - .10, -.24, .11], [.88, v.end - .08, ye - .06, -.10, .02], [1, v.end, ye, 0, 0]]
      : [[0, s0, y1, 0, 0], [.22, Math.max(.02, v.a - .22), Math.min(y1, up) - .08, -.20, -.03], [.52, v.a - .02, up - .06, -.42, -.09], [.78, v.a + .22, H + low + .02, -.26, .05], [1, v.end, H + low, 0, 0]];
    game.audio.play('vault', null, quiet ? .5 : 1, { lp: quiet ? 2400 : 9000 }); game.audio.play('gear', null, quiet ? .5 : 1.2); if (!quiet) game.audio.play('effort', null, H > .8 ? .8 : .45); game.noise(P.pos, quiet ? J.noiseQuiet : J.noise, 'step');
  }
  update(dt) {
    const v = this.v, P = this.P; this.t += dt; const k = Math.min(1, this.t / this.T), o = spline(this.K, k, this._o ??= []); this.e.set(this.o.x + v.dx * o[0], v.y0 + o[1], this.o.z + v.dz * o[0]); this.pitch = o[2]; this.roll = o[3]; this.k = k;
    if (!this.hit && k > .20) { this.hit = 1; this.g.audio.play('palm', null, this.quiet ? .35 : .9); P.jolt.kick(-.18); } if (this.hit === 1 && k > .62 && v.type === 'onto') { this.hit = 2; this.g.onPlayerLand(1.2, this.quiet); } if (k >= 1) { this.pitch = this.roll = 0; this.done = true; if (v.type === 'over') { this.g.onPlayerLand(this.quiet ? 1 : 2.4 + (v.y0 - v.y) * 1.5, this.quiet); P.vel.set(v.dx, 0, v.dz).multiplyScalar(this.fast ? 2.2 : 1); } }
    const out = v.type === 'over' ? [.52, .74] : [.60, .84]; this.w = smooth(.05, .20, k) * (1 - smooth(out[0], out[1], k)); P.addP = this.pitch; P.addR = this.roll; return v.type === 'over' ? Math.max(this.quiet ? 1 : 0, Math.sin(k * Math.PI) * .8) : Math.max(this.quiet ? 1 : 0, smooth(.3, .8, k));
  }
  // Ладони опираются на край. Если препятствие низкое, правая рука не выпускает оружие
  hands(W, tR, qR, lp, lq, inv) {
    if (this.w < .002) return; const v = this.v, root = W.root.position, yaw = (this._y ??= Q()).setFromAxisAngle(Y, this.yaw), g = this._g ??= V(), p = this._p ??= V(), q = this._q ??= Q(), t = this._t ??= Q();
    for (const [side, tp, tq] of this.two ? [[-1, lp, lq], [1, tR, qR]] : [[-1, lp, lq]]) { q.copy(yaw).multiply(t.setFromAxisAngle(X, .08)).multiply(t.setFromAxisAngle(Y, -side * .34)); const s = v.a + .13, u = side * .23; p.set(this.o.x + v.dx * s - v.dz * u, v.y0 + v.H + .034, this.o.z + v.dz * s + v.dx * u).sub(g.set(0, 0, -.075).applyQuaternion(q)).sub(root).applyQuaternion(inv); p.z *= W.vm; q.premultiply(inv); tp.lerp(p, this.w); tq.slerp(q, this.w); }
  }
  fingers(A, side) { return this.w < .3 || (side === 'Right' && !this.two) ? null : A.hand.ledge[side]; }
  body(A) { const w = this.w; A.sh.Left.set(-.02 * w, .02 * w, -.05 * w); A.po.Left.set(-.35 * w, .15 * w, .2 * w); if (this.two) { A.sh.Right.set(.02 * w, .02 * w, -.05 * w); A.po.Right.set(.35 * w, .15 * w, .2 * w); } }
}
