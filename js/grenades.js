// ГРАНАТЫ: полёт с отскоками, осколочный взрыв, светошумовая вспышка, дым. Дым состоит из клубов: они растут, расталкиваются, не проходят стены и закрывают обзор врагам.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { clamp, rand, smooth } from './util.js';
import { roomAt, floorOf, F2, H } from './level/layout.js';
import { buildNade } from './weapons/models.js';
const N = CONFIG.grenades, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), RAD = { frag: .032, flash: .024, smoke: .029 }, LEN = { frag: .034, flash: .058, smoke: .062 };
const erf = x => Math.tanh(1.2 * x);
export const BLOBS = 44, BOXES = 10;
export class Grenades {
  constructor(game) { this.g = game; this.list = []; this.blobs = []; this.boxes = []; }
  reset() { for (const n of this.list) { this.g.scene.remove(n.obj); this.g.audio.stop?.(n.hiss); } this.list = []; this.blobs = []; this.boxes = []; }
  /* ---------- бросок и полёт ---------- */
  throw(kind, o, q, v, by) {
    const G = this.g, amb = Array.from({ length: 6 }, () => V()), obj = buildNade(kind, amb), u = obj.userData; u.pin.visible = false; obj.position.copy(o); obj.quaternion.copy(q); G.scene.add(obj); const n = { kind, obj, p: o.clone(), v: v.clone(), w: V(rand(-9, 9), rand(-4, 4), rand(-9, 9)), t: 0, r: RAD[kind], amb, by, rest: 0, hits: 0, lt: 0, seen: 0, burn: 0 }; this.list.push(n);
    // скоба отлетает со звоном
    const lv = u.lever.clone(), a = V(), b = new THREE.Quaternion(); obj.updateMatrixWorld(true); u.lever.getWorldPosition(a); u.lever.getWorldQuaternion(b); u.lever.visible = false; G.particles.drop(lv, a, b, V(rand(-1, 1), rand(1.2, 2.2), rand(-1, 1)).addScaledVector(v, .35), V(rand(-20, 20), rand(-20, 20), rand(-20, 20)), { h: .006, amb, sound: p => G.audio.play('casing', p, .8, { ref: 1 }) }); G.audio.play('spoon', o, .9, { ref: 1.2 }); return n;
  }
  update(dt) {
    const G = this.g; for (let i = this.list.length - 1; i >= 0; i--) {
      const n = this.list[i]; n.t += dt; if (n.rest < 1) this._fly(n, dt); if ((n.lt -= dt) < 0) { n.lt = .12; G.level.ambient(n.p.x, n.p.y + .12, n.p.z, n.amb); this._noticed(n); }
      if (!n.done && n.t >= N[n.kind].fuse) { n.done = true; if (n.kind === 'frag') this._frag(n); else if (n.kind === 'flash') this._bang(n); else { n.hiss = G.audio.play('smokehiss', n.p, 1, { ref: 1.6, send: .4, keep: true }); G.audio.play('smokepop', n.p, 1, { ref: 2, send: .5 }); G.noise(n.p, N.smoke.loudness, 'door'); G.onSmoke?.(n); } }
      if (n.kind === 'frag' && n.done) { this.list.splice(i, 1); G.scene.remove(n.obj); continue; } if (n.kind === 'smoke' && n.done) this._burn(n, dt);
    }
    if (this.list.length > 16) { const i = this.list.findIndex(n => n.done && !n.hiss); if (i >= 0) { this.g.scene.remove(this.list[i].obj); this.list.splice(i, 1); } } this._smoke(dt);
  }
  _fly(n, dt) {
    const W = this.g.physics, p = n.p, v = n.v, r = n.r; v.y -= 9.8 * dt; let left = dt; const k = Math.max(1, Math.ceil(v.length() * dt / .12)); left = dt / k;
    for (let i = 0; i < k; i++) {
      const sp = v.length(), l = sp * left; if (sp > .02) {
        const d = this._d ??= V(); d.copy(v).divideScalar(sp); const h = W.ray(p.x, p.y, p.z, d.x, d.y, d.z, l + r, c => c.glass !== undefined && this.g.broken.has(c.glass));
        if (h) {
          if (h.c.glass !== undefined && sp > 4) { this.g.onImpact(V(h.x, h.y, h.z), V(h.nx, h.ny, h.nz), 'glass', 'glass', h.c, 'nade', d.clone()); v.multiplyScalar(.62); p.addScaledVector(d, Math.min(l, .02)); continue; }
          if (h.c.target && h.c.mat === 'paper') { h.c.target.sw?.kick(-Math.sign(d.z || -1) * .6); v.multiplyScalar(.55); v.x *= -.3; v.z *= -.3; p.addScaledVector(d, -.02); continue; }
          const vn = v.x * h.nx + v.y * h.ny + v.z * h.nz; p.addScaledVector(d, Math.max(0, h.t - r - .001)); if (vn < 0) { const e = N.bounce * (h.ny > .5 ? 1 : .9) * (sp > 6 ? .8 : 1); v.x -= (1 + e) * vn * h.nx; v.y -= (1 + e) * vn * h.ny; v.z -= (1 + e) * vn * h.nz; this._fric(n, h.nx, h.ny, h.nz); this._hit(n, -vn, h.c); } p.x += h.nx * .002; p.y += h.ny * .002; p.z += h.nz * .002; continue;
        }
      }
      p.addScaledVector(v, left); const g = W.support(p.x, p.z, p.y, .01, .02) + r; if (p.y < g) { p.y = g; const vn = v.y; if (vn < 0) { v.y = -vn * N.bounce; if (v.y < .35) v.y = 0; this._fric(n, 0, 1, 0); this._hit(n, -vn, null); } }
    }
    this._bodies(n); const B = this.g.range?.bounds; if (B) { p.x = clamp(p.x, B.x0 - .2, B.x1 + .2); } if (p.y < -1) { p.y = r; v.set(0, 0, 0); }
    const onG = p.y < W.support(p.x, p.z, p.y, .01, .02) + r + .01 && Math.abs(v.y) < .5; if (onG) { const f = Math.exp(-(n.kind === 'frag' ? 1.1 : 1.7) * dt), s = Math.hypot(v.x, v.z), q = Math.max(0, s - .35 * dt) / (s || 1) * f; v.x *= q; v.z *= q; n.w.set(v.z / r, n.w.y * f, -v.x / r); n.rest = s < .05 ? n.rest + dt * 2.5 : 0; if (n.kind !== 'frag') this._lay(n, dt); } else n.rest = 0;
    const w = n.w.length(); if (w > .02) n.obj.quaternion.premultiply((this._q ??= new THREE.Quaternion()).setFromAxisAngle((this._a ??= V()).copy(n.w).divideScalar(w), w * dt)); n.obj.position.copy(p);
  }
  // Цилиндр ложится набок и катится поперёк своей оси
  _lay(n, dt) { const a = (this._ax ??= V()).copy(UP).applyQuaternion(n.obj.quaternion); if (Math.abs(a.y) < .02) return; const t = (this._ay ??= V()).set(a.x, 0, a.z); if (t.lengthSq() < 1e-4) t.set(1, 0, 0); t.normalize(); const q = (this._q2 ??= new THREE.Quaternion()).setFromUnitVectors(a, t), id = this._id ??= new THREE.Quaternion(); id.identity().slerp(q, 1 - Math.exp(-12 * dt)); n.obj.quaternion.premultiply(id); }
  _fric(n, x, y, z) { const v = n.v, d = v.x * x + v.y * y + v.z * z, k = y > .5 ? .80 : .88; v.x = x * d + (v.x - x * d) * k; v.y = y * d + (v.y - y * d) * k; v.z = z * d + (v.z - z * d) * k; n.w.multiplyScalar(.6).add((this._rw ??= V()).set((y * v.z - z * v.y) / n.r * .3, (z * v.x - x * v.z) / n.r * .3, (x * v.y - y * v.x) / n.r * .3)); }
  _hit(n, s, c) { if (s < .5 || n.hits++ > 9) return; const soft = c && (c.mat === 'fabric' || c.mat === 'paper'); this.g.audio.play(soft ? 'palm' : c?.mat === 'wood' || c?.mat === 'furniture' ? 'hit_wood' : 'nadehit', n.p, clamp(s / 5, .12, 1) * (soft ? .8 : c?.mat === 'wood' ? .35 : 1), { ref: 1.7, send: .5 }); if (n.by === 'player') this.g.noise(n.p, 2.5 + Math.min(4, s), 'door'); }
  _bodies(n) { const sp = n.v.length(); if (sp < 1) return; for (const e of [...this.g.enemies, ...this.g.hostages]) { if (!e.alive || e.held) continue; const x = n.p.x - e.pos.x, z = n.p.z - e.pos.z, d = Math.hypot(x, z), y = n.p.y - e.pos.y; if (d > .24 || y < 0 || y > 1.8 || d < 1e-3) continue; const nx = x / d, nz = z / d, vn = n.v.x * nx + n.v.z * nz; if (vn < 0) { n.v.x -= 1.25 * vn * nx; n.v.z -= 1.25 * vn * nz; n.p.x = e.pos.x + nx * .25; n.p.z = e.pos.z + nz * .25; this.g.audio.play('palm', n.p, .7); if (e.active && e.calm) e.notice(n.p, 'sus'); } } }
  // Граната на полу рядом: враг, который её увидел, кричит и бежит прочь
  _noticed(n) { if (n.done || n.t < .25) return; for (const e of this.g.enemies) if (e.active && !e.flee && !e.held && !(e.stunT > 0) && e.pos.distanceTo(n.p) < N.flee && (n.kind !== 'smoke') && this.g.physics.sees(e.eye, n.p)) { const a = Math.abs(Math.atan2(Math.sin(Math.atan2(-(n.p.x - e.pos.x), -(n.p.z - e.pos.z)) - e.look), Math.cos(Math.atan2(-(n.p.x - e.pos.x), -(n.p.z - e.pos.z)) - e.look))); if (a < 1.25 || e.pos.distanceTo(n.p) < 1.8) e.dodge(n.p); } }

  /* ---------- осколочная ---------- */
  // Доля тела, которую не закрывают стены и мебель
  _open(o, pts) { let s = 0, w = 0; for (const [p, k] of pts) { w += k; if (this.g.physics.sees(o, p)) s += k; } return s / w; }
  _frag(n) {
    const G = this.g, C = N.frag, P = G.player, o = V(n.p.x, n.p.y + .14, n.p.z), inn = !!roomAt(o.x, o.y + .2, o.z) || !!G.range, d0 = o.distanceTo(P.eye), los = G.physics.sees(P.eye, o), near = clamp(1.4 - d0 / 14, 0, 1) * (los ? 1 : .6);
    G.audio.play(inn ? 'boom' : 'boom_out', o, 1.6, { ref: 7, send: inn ? 1.3 : .8, keep: true, max: 120 }); G.noise(o, C.loudness, 'gun'); G.sinceShot = Math.min(G.sinceShot, .4); G.lights.blast(o, 1, los || G.sameZone(o, P.eye)); G.particles.explosion(o, inn); G.haze = Math.min(2.2, G.haze + (los ? 1.1 : .35)); if (n.p.y - G.physics.ground(n.p.x, n.p.z, n.p.y) < .25) G.decals.scorch(V(n.p.x, G.physics.ground(n.p.x, n.p.z, n.p.y), n.p.z), rand(.75, .95));
    for (let i = 0; i < (inn ? 6 : 3) && this.blobs.length < BLOBS; i++) { const a = rand(6.283), s = rand(.8, 2.6); this._add(o.x, o.y + .1, o.z, Math.cos(a) * s, rand(.4, 1.6), Math.sin(a) * s, { s: .35, S: rand(.9, 1.25), m: rand(.35, .6), life: rand(6, 11), in: .15, cd: .2 }); }   // пыль висит в воздухе
    // люди
    for (const e of [...G.enemies, ...G.hostages]) {
      if (!e.alive) { const c = e.ch.rp?.chest.p; if (c && c.distanceTo(o) < 3.5) e.ch.shove(c, c.clone().sub(o).setY(.8).normalize().multiplyScalar(5 / Math.max(1, c.distanceTo(o)))); continue; } const z = e.hitZones(), mid = q => q.a.clone().add(q.b).multiplyScalar(.5), T = mid(z[2]), d = T.distanceTo(o); if (d > C.reach) { if (e.active && d < 16 && e.supp !== undefined) e.supp = Math.max(e.supp, .5); continue; }
      const ex = this._open(o, [[mid(z[0]), .2], [T, .35], [mid(z[1]), .25], [mid(z[8]), .1], [mid(z[10]), .1]]); let dm = C.damage * ex * Math.pow(1 - smooth(C.lethal * .45, C.reach, d), 1.5) * rand(.85, 1.15); if (d < 1.5) dm += 120 * (ex > 0 ? 1 : .45); if (e.supp !== undefined) e.supp = 1; if (dm < 9) { e.scare?.(1); continue; } const dir = T.clone().sub(o).normalize(); e.onHit('torso', dm, T.clone().addScaledVector(dir, -.15), dir, { shooter: 'player', blast: clamp(2.2 / Math.max(.8, d), .6, 2.2) });
    } for (const h of G.hostages) h.scare(1);
    if (P.alive) { const pts = P.bodyPoints().map(b => [b.p, b.w]), d = pts[1][0].distanceTo(o), ex = this._open(o, pts); let dm = d < C.reach ? C.damage * .92 * ex * Math.pow(1 - smooth(C.lethal * .45, C.reach, d), 1.5) * rand(.85, 1.1) : 0; if (d < 1.5) dm += 90; if (dm > 7) G.onPlayerBlast(dm, o); P.shake(near, o); G.audio.deafen(clamp(1.35 - d / 9, 0, 1) * (los ? 1 : .55)); P.suppress = Math.max(P.suppress, near); }
    // осколки в стенах, стёкла, лампы, двери
    for (let i = 0; i < C.holes; i++) { const a = rand(6.283), y = rand(-.25, .75), q = V(Math.cos(a), y, Math.sin(a)).normalize(), h = G.physics.ray(o.x, o.y, o.z, q.x, q.y, q.z, 10, c => c.glass !== undefined && G.broken.has(c.glass)); if (!h) continue; const p = V(h.x, h.y, h.z), m = V(h.nx, h.ny, h.nz), c = h.c; if (c.target) { c.target.hit(p, m, q, G); continue; } if (c.glass !== undefined) { G.onImpact(p, m, 'glass', 'glass', c, 'nade', q); continue; } if (c.body) continue; const fx = c.slab ? 'dust' : CONFIG.materials[c.mat]?.fx ?? 'dust'; if (fx === 'spark' || i % 4 === 0) G.particles.impact(fx, p, m, .6); G.decals.hole(fx, p, m, c.door); if (i % 9 === 0) G.audio.play(fx === 'wood' ? 'hit_wood' : 'hit_dust', p, .5, { ref: 1.6, delay: .02 + h.t * .012 }); }
    G.breakGlass(o, 7.5); G.popLamps(o, 4.5); for (const d of G.doors) { const l = d.center.distanceTo(o); if (l < 3.6 && G.physics.sees(o, d.center, c => c.door === d)) G.blastDoor(d, o, 1 - l / 3.8); } G.onBlast?.(o);
  }
  /* ---------- светошумовая ---------- */
  _bang(n) {
    const G = this.g, C = N.flash, P = G.player, o = V(n.p.x, n.p.y + .16, n.p.z), inn = !!roomAt(o.x, o.y + .2, o.z) || !!G.range, los = G.physics.sees(P.eye, o) && this.tau(P.eye, o) < 2.2; G.audio.play('bang', o, 1.6, { ref: 6, send: inn ? 1.2 : .7, keep: true, max: 100 }); G.audio.play('tail', o, inn ? .8 : 1, { ref: 8, send: .6 }); G.noise(o, C.loudness, 'gun'); G.sinceShot = Math.min(G.sinceShot, .4); G.lights.blast(o, 1.7, los || G.sameZone(o, P.eye), 0xf2f6ff); G.particles.bang(o); G.haze = Math.min(2, G.haze + .35);
    const eff = (eye, look, d, see) => { if (!see) return d < 4 ? .22 : 0; const x = o.x - eye.x, y = o.y - eye.y, z = o.z - eye.z, l = Math.hypot(x, y, z) || 1, c = (x * look.x + y * look.y + z * look.z) / l; return clamp(1.3 - d / C.radius, 0, 1) * (c > .45 ? 1 : c > -.2 ? .72 : .36); };
    for (const e of G.enemies) { if (!e.active) continue; const d = e.eye.distanceTo(o); if (d > C.radius * 1.3) continue; const k = eff(e.eye, V(-Math.sin(e.look), 0, -Math.cos(e.look)), d, G.physics.sees(e.eye, o)); if (k > .1) e.stun(k * C.blind * rand(.85, 1.15)); } for (const h of G.hostages) if (h.alive && h.pos.distanceTo(o) < 9) h.scare(1);
    if (P.alive) { const d = P.eye.distanceTo(o), k = d < C.radius * 1.4 ? eff(P.eye, P.dir, d, los) : 0; if (k > .05) P.dazzle(k); P.shake(clamp(.8 - d / 12, 0, .8), o); G.audio.deafen(clamp(1.5 - d / 8, 0, 1) * (los ? 1 : .45)); } G.onBlast?.(o, true);
  }
  /* ---------- дым ---------- */
  // Комната клуба: дым не просвечивает сквозь её стены
  _box(x, y, z) {
    let k, b; if (this.g.range) { k = 'range'; b = [100, 0, 0, 114, 3.6, 58]; } else { const r = roomAt(x, y, z); if (r) { k = r.id.startsWith('stairs') ? 'stairs' : r.id; b = k === 'stairs' ? [r.x0, 0, r.z0, r.x1, F2 + H, r.z1] : [r.x0, r.f ? F2 : 0, r.id === 'lobby' ? 5.2 : r.z0, r.x1, (r.f ? F2 : 0) + H, r.z1]; } else { const s = z > 12 ? 'S' : z < 0 ? 'N' : x < 0 ? 'W' : 'E'; k = 'out' + s; b = { S: [-40, 0, 12.36, 60, 9, 60], N: [-40, 0, -40, 60, 9, -.36], W: [-40, 0, -40, -.36, 9, 60], E: [18.36, 0, -40, 60, 9, 60] }[s]; } } const q = this.boxes.find(e => e.k === k); if (q) return q; const e = { k, b, in: k.startsWith('out') ? .1 : .12 }; this.boxes.push(e); return e;
  }
  _burn(n, dt) {
    const S = N.smoke; n.burn += dt; const on = n.burn < S.burn; if (!on) { if (n.hiss) { this.g.audio.stop(n.hiss, 1.4); n.hiss = null; } return; } const k = n.burn / S.burn; n.next = (n.next ?? 0) - dt; const q = this.g.particles; if (Math.random() < dt * 26) { const a = (this._ax ??= V()).copy(UP).applyQuaternion(n.obj.quaternion); q.spawn({ cell: 0, x: n.p.x + a.x * .06, y: n.p.y + a.y * .06 + .02, z: n.p.z + a.z * .06, vx: a.x * rand(1.2, 2.2) + rand(-.3, .3), vy: a.y * 1.6 + rand(.5, 1.2), vz: a.z * rand(1.2, 2.2) + rand(-.3, .3), size: .04, grow: rand(.5, .9), drag: 2.4, g: -.2, life: rand(.7, 1.2), a: .55, r: .86, gr: .87, b: .88, vr: rand(-.3, .3) }); }
    if (n.next <= 0) { const live = this.blobs.length; n.next = S.burn / S.blobs * (n.burn < 2.5 ? .55 : 1.12); if (live < BLOBS) { const a = rand(6.283), s = rand(.5, 1.3); this._add(n.p.x + rand(-.08, .08), n.p.y + .12, n.p.z + rand(-.08, .08), Math.cos(a) * s, rand(.5, 1.1), Math.sin(a) * s); } }
  }
  _add(x, y, z, vx, vy, vz, o = {}) { const b = { x, y, z, vx, vy, vz, s: .14, S: rand(.85, 1.2), t: 0, w: 1, in: .4, box: this._box(x, y, z), seed: rand(100), life: N.smoke.life * rand(.8, 1.1), cd: 1.2, ...o }; this.blobs.push(b); return b; }
  _smoke(dt) {
    const B = this.blobs; if (!B.length) { if (this.boxes.length) this.boxes = []; this.active = false; return; } this.active = true; const W = this.g.physics;
    for (let i = B.length - 1; i >= 0; i--) { const b = B[i]; b.t += dt; if (b.t > b.life || b.w <= 0) { B.splice(i, 1); continue; } b.s += (b.S - b.s) * (1 - Math.exp(-dt * .42)); if (b.out) b.w = Math.max(0, b.w - dt * 1.1); }
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j]; if (a.box !== b.box) continue; const x = b.x - a.x, y = (b.y - a.y) * 1.3, z = b.z - a.z, d = Math.sqrt(x * x + y * y + z * z) + 1e-3, m = (a.s + b.s) * .86; if (d < m) { const k = (1 - d / m) * 1.5 * dt / d; a.vx -= x * k; a.vy -= y * k * .8; a.vz -= z * k; b.vx += x * k; b.vy += y * k * .8; b.vz += z * k; } }
    for (const b of B) {
      const d = Math.exp(-1.15 * dt), q = b.box.b, out = b.box.k.startsWith('out'); b.vx = b.vx * d + (out ? .10 * dt : 0) + Math.sin(b.t * .5 + b.seed) * .02 * dt; b.vy = b.vy * d + (.045 - b.y * .004) * dt; b.vz = b.vz * d + Math.cos(b.t * .43 + b.seed) * .02 * dt; b.cd -= dt; const x = b.x + b.vx * dt, y = b.y + b.vy * dt, z = b.z + b.vz * dt, m = Math.min(.42, b.s * .5);
      const wall = x < q[0] + m || x > q[3] - m || z < q[2] + m || z > q[5] - m; if (wall && !b.out && b.cd < 0 && !this.g.range) { // у стены: если впереди проём или открытая дверь, часть дыма уходит в соседнюю комнату
        b.cd = rand(.5, 1.1); const l = Math.hypot(b.vx, b.vz) || 1; let ux = 0, uz = 0; if (x < q[0] + m) ux = -1; else if (x > q[3] - m) ux = 1; else if (z < q[2] + m) uz = -1; else uz = 1; const far = m + .55, tx = b.x + ux * far, tz = b.z + uz * far, yy = clamp(b.y, q[1] + .5, q[1] + 1.7); if (W.sees({ x: b.x, y: yy, z: b.z }, { x: tx, y: yy, z: tz })) { const nb = this._box(tx, yy, tz); if (nb !== b.box && B.length < BLOBS) { this._add(b.x + ux * (m + .15), b.y, b.z + uz * (m + .15), ux * .55 + b.vx * .3, 0, uz * .55 + b.vz * .3, { box: nb, s: b.s * .7, S: b.S, seed: b.seed, t: b.t, life: b.life, in: .9, w: 1, ti: 0, cd: 2.5 }); b.S *= .93; b.w *= .8; } }
      }
      b.x = clamp(x, q[0] + Math.min(m, .2), q[3] - Math.min(m, .2)); b.z = clamp(z, q[2] + Math.min(m, .2), q[5] - Math.min(m, .2)); b.y = clamp(y, q[1] + .28, Math.min(q[4] - .35, q[1] + (out ? 2.6 : 9))); if (b.x !== x) b.vx *= -.3; if (b.z !== z) b.vz *= -.3; if (b.y !== y) b.vy *= -.2; b.ti = (b.ti ?? 0) + dt; b.a = this._amp(b);
    }
  }
  _amp(b) { const fade = 1 - smooth(b.life * .55, b.life, b.t); return Math.min(6.5, (b.m ?? 1.75) / (b.s * b.s * b.s)) * Math.min(1, b.ti / b.in) * b.w * fade; }
  // Оптическая толщина дыма между точками: больше 1,6 — человека не видно
  tau(a, c) {
    if (!this.blobs.length) return 0; let dx = c.x - a.x, dy = c.y - a.y, dz = c.z - a.z; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L; const seg = new Map(); let s = 0; for (const b of this.blobs) { let g = seg.get(b.box); if (!g) { const q = b.box.b; let t0 = 0, t1 = L; for (const [o, d, lo, hi] of [[a.x, dx, q[0], q[3]], [a.y, dy, q[1], q[4]], [a.z, dz, q[2], q[5]]]) { if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) t1 = -1; continue; } let u = (lo - o) / d, v = (hi - o) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); } seg.set(b.box, g = [t0, t1]); } if (g[1] <= g[0]) continue; const ox = a.x - b.x, oy = a.y - b.y, oz = a.z - b.z, tc = -(ox * dx + oy * dy + oz * dz), h2 = ox * ox + oy * oy + oz * oz - tc * tc, S = b.s; if (h2 > 9 * S * S) continue; s += b.a * S * 1.2533 * (Math.exp(-h2 / (2 * S * S)) - .01111) * (erf((g[1] - tc) / (1.414 * S)) - erf((g[0] - tc) / (1.414 * S))); } return s;
  }
}
