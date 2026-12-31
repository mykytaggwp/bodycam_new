// ИГРОК: перемещение с инерцией, присед, наклоны, камера на груди, ранения.
import * as THREE from 'three';
import { CONFIG, DEG } from './config.js';
import { clamp, damp, dampAngle, lerp, Spring, smooth, wrapAngle } from './util.js';
import { SPAWNS, STAIRS } from './level/layout.js';
const YARD = { x0: -8.98, x1: 26.98, z0: -7.08, z1: 22.12 };   // за забор не выбраться, даже с крыши машины
const P = CONFIG.player, C = CONFIG.camera;
export class Player {
  constructor(game) {
    this.g = game; this.pos = new THREE.Vector3(SPAWNS.player.x, 0, SPAWNS.player.z); this.vel = new THREE.Vector3(); this.yaw = SPAWNS.player.yaw * DEG; this.pitch = 0; this.vy = this.vp = 0; this.sYaw = this.yaw; this.sPitch = 0;
    this.crouch = 0; this.lean = 0; this.leanWant = 0; this.hp = P.health; this.alive = true; this.stepPhase = 0; this.stepDist = 0; this.wound = 0; this.suppress = 0; this.stress = 0; this.yVis = 0; this.crouchToggle = false;
    this.eye = new THREE.Vector3(); this.dir = new THREE.Vector3(0, 0, -1); this.right = new THREE.Vector3(1, 0, 0); this.quat = new THREE.Quaternion();
    this.jolt = new Spring(170, 15); this.joltX = new Spring(120, 13); this.rollS = new Spring(110, 13); this.kickP = new Spring(130, 14); this.kickY = new Spring(130, 14); this.recP = 0; this.recY = 0; this.landY = new Spring(140, 14); this.time = 0; this.speed = 0; this.deathT = 0; this.leg = 0; this.arm = 0; this.bleed = 0; this.bloody = 0; this.slow = 1; const HL = CONFIG.heal; this.nod = [0, 0, 0]; this.kits = HL.kits; this.bandages = HL.bandages;
  }
  get height() { return lerp(P.standHeight, P.crouchHeight, this.crouch); }
  get camH() { return lerp(P.standCam, P.crouchCam, this.crouch); }
  // Точка камеры без наклона, шага и дыхания: они прибавятся сами. Отсюда начинаются все движения по сценарию
  base(o = new THREE.Vector3()) { return o.set(this.pos.x, this.yVis + this.camH, this.pos.z); }
  look(dx, dy, ads, zoom = 1) { const k = P.mouse * lerp(1, P.adsMouseMul, ads) / Math.max(1, zoom / C.adsZoom); this.yaw -= dx * k; this.pitch = clamp(this.pitch - dy * k, -P.pitchLimit * DEG, P.pitchLimit * DEG); }
  update(dt, input, ads, zoom) {
    this.time += dt; this._dazzled(dt); this.shock = Math.max(0, (this.shock ?? 0) - dt * .3); const alive = this.alive, L = this.lock, inp = alive && !L ? input : null;
    // --- взгляд ---
    if (inp) this.look(input.dx, input.dy, ads, zoom); if (L) { this.yaw += wrapAngle(L.yaw - this.yaw) * (1 - Math.exp(-13 * dt)); this.pitch = damp(this.pitch, L.pitch, 11, dt); } const ts = P.turnSmooth; this.sYaw = damp(this.sYaw, this.yaw, ts, dt); this.sPitch = damp(this.sPitch, this.pitch, ts, dt);
    if (this.climb) { this._climbing(dt, alive ? input : null); return; } this.addP = damp(this.addP ?? 0, 0, 10, dt); this.addR = damp(this.addR ?? 0, 0, 10, dt);
    // --- поза ---
    const SL = CONFIG.slide; if (inp && this.fast && !this.sl && !this.air && this.speed > SL.from && this.leg < .3 && this.time - (this.slT ?? -9) > SL.pause && (input.hit('ControlLeft') || input.hit('ControlRight') || input.hit('KeyC'))) { const v = Math.hypot(this.vel.x, this.vel.z) || 1; this.sl = { t: 0, x: this.vel.x / v, z: this.vel.z / v }; this.g.onSlide(); this.rollS.kick(.7); this.kickP.kick(-9); }
    if (inp?.hit('KeyC')) this.crouchToggle = !this.crouchToggle; const wantCrouch = inp ? (input.down('ControlLeft', 'ControlRight') || this.crouchToggle) : false;
    let ct = wantCrouch || this.sl ? 1 : 0; if (L) ct = L.crouch; if (!ct && this.crouch > .05 && this.g.physics.blocked(this.pos.x, this.pos.y, this.pos.z, P.radius * .8, P.standHeight)) ct = 1; this.crouch = damp(this.crouch, ct, this.sl ? 13 : P.crouchSpeed, dt);
    // --- желаемая скорость ---
    let mx = 0, mz = 0; if (inp) { mx = (input.down('KeyD') ? 1 : 0) - (input.down('KeyA') ? 1 : 0); mz = (input.down('KeyS') ? 1 : 0) - (input.down('KeyW') ? 1 : 0); } const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
    this.fast = !!inp && input.down('ShiftLeft', 'ShiftRight') && mz < .1 && this.crouch < .4 && ads < .5 && (mx || mz) !== 0 && this.leg < .3 && this.slow === 1;
    let sp = this.fast ? P.fast : P.walk; sp = lerp(sp, P.crouch, this.crouch) * lerp(1, P.adsMul, ads); if (mz > .1) sp *= P.backMul; if (this.hp < 45) sp *= P.woundedMul; sp *= this.slow * (1 - this.leg * CONFIG.damage.leg.slow * (.72 + .28 * Math.sin(this.stepPhase + .6))); if (Math.abs(this.lean) > .3) sp *= .7;
    const s = Math.sin(this.sYaw), c = Math.cos(this.sYaw), tx = (mx * c + mz * s) * sp, tz = (-mx * s + mz * c) * sp, moving = mx || mz, k = (moving ? P.accel : P.decel) * (this.air ? CONFIG.jump.air : 1);
    this.vel.x = damp(this.vel.x, tx, k * (moving ? .75 : 1), dt); this.vel.z = damp(this.vel.z, tz, k * (moving ? .75 : 1), dt);
    if (this.sl) { const q = this.sl; q.t += dt / SL.time; const v = SL.speed * (1 - q.t * q.t * .82); this.vel.x = q.x * v; this.vel.z = q.z * v; this.addP = damp(this.addP ?? 0, .10, 14, dt); this.addR = damp(this.addR ?? 0, .07, 12, dt); if (q.t >= 1 || L || !alive || this.speed < .7 && q.t > .2) { this.sl = null; this.slT = this.time; } }
    const ox = this.pos.x, oz = this.pos.z; if (L) { const q = 1 - Math.exp(-11 * dt); this.vel.set(0, 0, 0); this.pos.x += (L.x - this.pos.x) * q; this.pos.z += (L.z - this.pos.z) * q; } this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    const Y = this.g.range?.bounds ?? YARD; this.pos.x = clamp(this.pos.x, Y.x0, Y.x1); this.pos.z = clamp(this.pos.z, Y.z0, Y.z1); const ex = this.pos.x, ez = this.pos.z, reach = Math.hypot(this.vel.x, this.vel.z) * dt * 1.2 + .04; this.g.physics.resolve(this.pos, P.radius, this.height - (this.air ? .35 : 0), (col, dep, nx, nz) => this.g.pushDoor(col.door, this.pos, nx, nz, dep, dt));
    if (!L) { const qx = this.pos.x - ex, qz = this.pos.z - ez; if (Math.hypot(qx, qz) > reach) { this.pushX = clamp((this.pushX ?? 0) - qx, -.6, .6); this.pushZ = clamp((this.pushZ ?? 0) - qz, -.6, .6); } }   // дверь или предмет вытолкнули тело: камера догоняет плавно
    const ax = this.pos.x - ox, az = this.pos.z - oz, moved = Math.min(Math.hypot(ax, az), reach); if (dt > 0) { const rx = ax / dt, rz = az / dt; if (Math.hypot(rx, rz) < Math.hypot(this.vel.x, this.vel.z) - .02) { this.vel.x = damp(this.vel.x, rx, 40, dt); this.vel.z = damp(this.vel.z, rz, 40, dt); } }
    this.speed = dt > 0 ? damp(this.speed, moved / dt, 14, dt) : 0; this._ground(dt); this.yVis = this.air ? this.pos.y + (this.yOff = damp(this.yOff ?? 0, 0, 12, dt)) : damp(this.yVis, this.pos.y, 13, dt); if (Math.abs(this.yVis - this.pos.y) > 1) this.yVis = this.pos.y;
    // --- наклоны: плечо не проходит сквозь стену ---
    this.leanWant = inp ? (input.down('KeyE') && !this.noLeanE ? 1 : 0) - (input.down('KeyQ') ? 1 : 0) : 0; if (this.fast) this.leanWant = 0; let lw = this.leanWant, lim = 1; const side = Math.abs(this.lean) > .04 ? Math.sign(this.lean) : lw;
    if (side) { const y = this.pos.y + this.camH - .1, o = P.leanOffset + .2, h = this.g.physics.ray(this.pos.x, y, this.pos.z, c * side, 0, -s * side, o, q => q.slab || q.mat === 'glass'); if (h) lim = clamp((h.t - .2) / P.leanOffset, 0, 1); if (Math.sign(lw) === side) lw *= lim; }
    this.lean = damp(this.lean, lw, P.leanSpeed, dt); if (Math.abs(this.lean) > lim) this.lean = damp(this.lean, side * lim, 26, dt);
    this._steps(moved, dt); this._camera(dt, c, s, ads);
    this.wound = Math.max(0, this.wound - dt / CONFIG.damage.woundRecovery); this.suppress = Math.max(0, this.suppress - dt * CONFIG.suppress.fade); if (alive && this.bleed > 0) { this.hp -= this.bleed * dt; this.bloody = Math.min(1, this.bloody + dt * .01); if (this.hp <= 0) { this.hp = 0; this.alive = false; this.g.onBleedOut(); } }
  }
  // Лестница или окно: телом управляет сценарий, камера и поза следуют за ним
  _climbing(dt, input) {
    const L = this.climb, P0 = CONFIG.player; if (!this.alive) { this.climb = null; this.air = true; this.vy1 = 0; return; } const cr = L.update(dt, input); this.crouch = damp(this.crouch, cr, 9, dt); this.lean = damp(this.lean, 0, 8, dt); this.fast = false; this.vel.set(0, 0, 0); this.speed = damp(this.speed, 0, 10, dt);
    this.pos.set(L.e.x, L.e.y - this.camH, L.e.z); this.yVis = this.pos.y; if (L.done) { this.climb = null; const f = L.floor ?? (L.phase === 'off' ? 0 : L.dir === 'in' ? L.f.floor : 0); this.pos.y = f; this.air = false; this.vy1 = 0; this.crouchToggle = !!L.crouched; this.g.physics.resolve(this.pos, P0.radius, this.height); } const s = Math.sin(this.sYaw), c = Math.cos(this.sYaw); this._camera(dt, c, s, 0);
  }
  // Опора под ногами: пол, ступени, мебель. С края падает по-настоящему
  _ground(dt) {
    const J = CONFIG.jump, W = this.g.physics, p = this.pos, gy = W.support(p.x, p.z, p.y); this.jumpT = Math.max(0, (this.jumpT ?? 0) - dt);
    if (!this.air && gy < p.y - .24 && p.y - gy < 4 && STAIRS.height(p.x, p.z) === null) { this.air = true; this.vy1 = 0; this.yOff = this.yVis - p.y; }
    if (this.air) {
      this.vy1 = (this.vy1 ?? 0) - J.gravity * dt; if (this.vy1 > 0 && W.ray(p.x, p.y + this.height - .45, p.z, 0, 1, 0, .5 + this.vy1 * dt, c => c.mat === 'glass')) this.vy1 = 0; p.y += this.vy1 * dt;
      if (p.y <= gy && this.vy1 <= 0) { const v = -this.vy1, low = p.y; p.y = gy; this.air = false; this.vy1 = 0; this.jumpT = J.pause; this.yVis = low + (this.yOff ?? 0); if (this.alive) this.g.onPlayerLand(v, this.crouch > .5); }
    } else p.y = Math.abs(gy - p.y) > .9 ? gy : damp(p.y, gy, 16, dt);
  }
  jump() {
    const J = CONFIG.jump; if (this.leg > .5 || this.slow < 1 || this.air || this.climb || this.lock || !this.alive || this.jumpT > 0) return false; this.air = true; this.vy1 = J.speed * lerp(1, .72, this.crouch) * (this.hp < 60 ? .85 : 1); this.yOff = this.yVis - this.pos.y; this.jolt.kick(-.35); this.kickP.kick(2.2); this.rollS.kick((Math.random() - .5) * .5); this.g.onPlayerJump(); return true;
  }
  _steps(moved, dt) {
    if (this.air || this.sl) return;
    const len = lerp(this.fast ? 1.02 : .74, .58, this.crouch); this.stepDist += moved; const prev = this.stepPhase; this.stepPhase += moved / len * Math.PI;
    if (Math.floor(prev / Math.PI) !== Math.floor(this.stepPhase / Math.PI) && this.alive) {
      const k = (this.fast ? C.fastMul : 1) * lerp(1, .5, this.crouch); this.jolt.kick(-.16 * k * C.stepJolt); this.side = -(this.side ?? 1); this.joltX.kick(this.side * .05 * k); this.rollS.kick(this.side * .075 * k * C.bobRoll); if (this.leg > .15 && this.side > 0) { this.jolt.kick(-.30 * this.leg); this.rollS.kick(.34 * this.leg); this.kickP.kick(-2.2 * this.leg); } this.g.onPlayerStep(this.fast, this.crouch > .5);
    }
  }
  _camera(dt, c, s, ads) {
    const sp = clamp(this.speed / P.walk, 0, 1.7), am = lerp(1, .55, ads) * (this.fast ? C.fastMul : 1), ph = this.stepPhase, t = this.time;
    const bv = -Math.abs(Math.cos(ph)) * C.bobV * sp * am, bh = Math.sin(ph) * C.bobH * sp * am, br = Math.sin(ph) * C.bobRoll * DEG * sp * am, bp = Math.sin(ph * 2) * C.bobPitch * DEG * sp * am;
    this.stress = clamp(damp(this.stress, this.g.danger ?? 0, .8, dt), 0, 1); const br8 = 1.5 + this.stress * 1.6 + this.wound * 1.8, breath = Math.sin(t * br8) * C.breathAmp * (1 + this.stress + this.wound * 2);
    const j = this.jolt.update(dt), jx = this.joltX.update(dt), jr = this.rollS.update(dt), kp = this.kickP.update(dt), ky = this.kickY.update(dt), ly = this.landY.update(dt);
    const la = this.lean * P.leanAngle * DEG, off = Math.sin(Math.abs(la)) * 0 + P.leanOffset * lerp(1, .82, this.crouch); this.right.set(c, 0, -s);
    const w = Math.max(this.wound, (this.shock ?? 0) * .9), wob = w * w, wx = (Math.sin(t * 1.9) * .6 + Math.sin(t * 3.7 + 1) * .4) * wob * 1.1 * DEG, wy = (Math.sin(t * 1.5 + 2) * .6 + Math.sin(t * 2.9) * .4) * wob * 1.3 * DEG, id = C.idleSway * DEG, ix = (Math.sin(t * .83) + Math.sin(t * 1.37 + 1)) * .5 * id, iy = (Math.sin(t * .61 + 2) + Math.sin(t * 1.13)) * .5 * id;
    this.pushX = damp(this.pushX ?? 0, 0, 13, dt); this.pushZ = damp(this.pushZ ?? 0, 0, 13, dt); let h = this.camH; if (!this.alive) { this.deathT += dt; const d = smooth(0, .85, this.deathT); h = lerp(h, .17, d * d); this.deathRoll = d; }
    this.eye.set(this.pos.x + this.pushX + this.right.x * (this.lean * off + bh + jx * .02), this.yVis + h + (this.up = damp(this.up ?? 0, this.lock?.up ?? 0, 12, dt)) - Math.abs(this.lean) * .07 + bv + j * .055 + breath + ly * .1, this.pos.z + this.pushZ + this.right.z * (this.lean * off + bh + jx * .02));
    const e = this._e ??= new THREE.Euler(0, 0, 0, 'YXZ'); const N = this.nod;   // голова следит за руками
    e.set(this.sPitch + (this.addP ?? 0) + bp + j * .012 + (kp + N[0]) * DEG + wx + ix + this.recP * DEG, this.sYaw + (ky + N[1]) * DEG + wy + iy + this.recY * DEG, -la * .8 + br + jr * .6 + N[2] * DEG + (this.deathRoll ? this.deathRoll * 1.25 : 0) + kp * .0015 + (this.addR ?? 0));
    if (this.deathRoll) e.x = lerp(e.x, .18, this.deathRoll); this.quat.setFromEuler(e); this.dir.set(0, 0, -1).applyQuaternion(this.quat);
  }
  // Взрывная волна: толчок камеры от точки o, k сила 0..1
  shake(k, o) { if (k <= 0) return; const a = Math.atan2(-(o.x - this.pos.x), -(o.z - this.pos.z)) - this.yaw; this.jolt.kick(-2.6 * k); this.joltX.kick((Math.random() - .5) * 5 * k); this.kickP.kick(46 * k * (Math.cos(a) > 0 ? 1 : -.6)); this.kickY.kick(-34 * k * Math.sin(a)); this.rollS.kick((Math.random() < .5 ? -1 : 1) * 2.4 * k); this.shock = Math.max(this.shock ?? 0, k); }
  // Ослепление светошумовой: полная засветка, потом медленно возвращается картинка с пятном
  dazzle(k) { this.dz = { k, t: 0, hold: .35 + 1.25 * k, fall: .5 + 1.5 * k }; }
  _dazzled(dt) { const d = this.dz; if (!d) { this.white = this.after = 0; return; } d.t += dt; const u = Math.max(0, d.t - d.hold); this.white = Math.min(1, d.k * 1.5) * Math.exp(-u / d.fall * 1.25); this.after = Math.min(1, d.k * 1.3) * Math.exp(-u / (d.fall * 2.2)); if (this.after < .01) this.dz = null; }
  // Точки тела для обзора врагов: из-за угла видна только часть
  bodyPoints() {
    const b = this._bp ??= [['head', .3], ['chest', .3], ['shoulderL', .1], ['shoulderR', .1], ['pelvis', .12], ['legs', .08]].map(([n, w]) => ({ n, w, p: new THREE.Vector3() })), L = this.lean * P.leanOffset, y = this.pos.y, H = this.height, r = this.right;
    const set = (i, sx, yy) => b[i].p.set(this.pos.x + r.x * sx, y + yy, this.pos.z + r.z * sx); set(0, L * 1.12, H - .13 - Math.abs(this.lean) * .06); set(1, L * .85, H * .74); set(2, L * .95 - .16, H * .8); set(3, L * .95 + .16, H * .8); set(4, L * .32, H * .52); set(5, 0, H * .25); return b;
  }
  // Зоны попаданий (капсулы)
  hitZones() {
    const b = this.bodyPoints(), z = this._hz ??= [['head', .115], ['torso', .19], ['torso', .14], ['limb', .1], ['limb', .1], ['limb', .055], ['limb', .055]].map(([zone, r]) => ({ zone, r, a: new THREE.Vector3(), b: new THREE.Vector3() })), H = this.height, r = this.right;
    z[0].a.copy(b[0].p).y -= .03; z[0].b.copy(b[0].p).y += .04; z[1].a.copy(b[1].p).y += .1; z[1].b.copy(b[4].p).y += .12; z[2].a.copy(b[2].p); z[2].b.copy(b[3].p);
    for (const [i, s] of [[3, -1], [4, 1]]) { z[i].a.set(this.pos.x + r.x * s * .1, this.pos.y + .08, this.pos.z + r.z * s * .1); z[i].b.set(b[4].p.x + r.x * s * .1, this.pos.y + H * .48, b[4].p.z + r.z * s * .1); } const fx = -Math.sin(this.sYaw), fz = -Math.cos(this.sYaw); for (const [i, s] of [[5, 2], [6, 3]]) { const q = b[s].p, k = s === 2 ? -1 : 1; z[i].a.set(q.x + r.x * k * .06, q.y - .06, q.z + r.z * k * .06); z[i].b.set(q.x + r.x * k * .05 + fx * .26, q.y - .20, q.z + r.z * k * .05 + fz * .26); } return z;
  }
  // where: arm, leg или body. Рана кровит, пока её не перевязать
  injure(where, k = 1) { const D = CONFIG.damage; if (where === 'arm') this.arm = Math.min(1, this.arm + .6 * k); else if (where === 'leg') this.leg = Math.min(1, this.leg + .6 * k); this.bleed = Math.min(D.bleedMax, this.bleed + D.bleed * k); this.bloody = Math.min(1, this.bloody + .5 * k); }
  get pain() { return clamp((100 - this.hp) / 100 * .8 + (this.arm + this.leg) * .15, 0, 1); }
  hurt(dmg, zone, from) {
    if (!this.alive) return; this.hp -= dmg; this.wound = Math.min(1, this.wound + .75); const a = Math.atan2(-(from.x - this.pos.x), -(from.z - this.pos.z)) - this.yaw;
    this.kickP.kick(C.hitKick * (8 + Math.random() * 8) * (Math.cos(a) > 0 ? 1 : -.7)); this.kickY.kick(C.hitKick * Math.sin(a) * -10); this.rollS.kick((Math.random() - .5) * 1.6); this.vel.multiplyScalar(.35); 
    if (this.hp <= 0) { this.hp = 0; this.alive = false; this.vel.multiplyScalar(.3); } return !this.alive;
  }
}
