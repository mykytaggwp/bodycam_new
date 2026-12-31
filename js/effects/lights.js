// ДИНАМИЧЕСКИЙ СВЕТ: подствольный фонарь с тенью и рисунком линзы, отскок света от стены, вспышки выстрелов.
import * as THREE from 'three';
import { CONFIG, DEG } from '../config.js';
import { clamp, damp } from '../util.js';
import { beam, CONE, TN, EDGE, COSC } from './beam.js';
const F = CONFIG.flashlight;
function cookie() { // рисунок пятна: яркий центр, широкая засветка, кольца и грязь на линзе
  const n = 256, d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + .5) / n * 2 - 1, v = (y + .5) / n * 2 - 1, r = Math.hypot(u, v), a = Math.atan2(v, u); let k = beam(r * EDGE);
    k *= 1 + .05 * Math.sin(r * 46) * Math.exp(-r * 2.5) + .03 * Math.sin(a * 5 + r * 9); k *= r > .98 ? 0 : clamp((.98 - r) * 2.6, 0, 1); const e = clamp(Math.sqrt(k), 0, 1) * 255, i = (y * n + x) * 4; d[i] = e * (1 - r * .02); d[i + 1] = e; d[i + 2] = Math.min(255, e * (1.0 + r * .06)); d[i + 3] = 255;
  } const t = new THREE.DataTexture(d, n, n); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export class Lights {
  constructor(scene, physics) {
    this.physics = physics; const s = this.spot = new THREE.SpotLight(F.color, 0, F.distance, CONE, .7, 2); s.castShadow = true; s.shadow.mapSize.set(F.shadowMap, F.shadowMap); s.shadow.bias = -.0006; s.shadow.normalBias = .018; s.shadow.radius = 2.2; s.shadow.camera.near = .08; s.shadow.camera.far = F.distance; s.map = cookie(); scene.add(s, s.target);
    this.bounce = new THREE.PointLight(0xdfe4e6, 0, 7.5, 1.6); this.flash = new THREE.PointLight(0xffd2a0, 0, 17, 1.7); this.eflash = new THREE.PointLight(0xffc88c, 0, 14, 1.8); scene.add(this.bounce, this.flash, this.eflash);
    this.sun = 1; this.on = true; this.k = 0; this.fill(); this.bp = new THREE.Vector3(); this.bi = 0; this.flashK = this.eflashK = 0; this.dir = new THREE.Vector3();
  }
  update(dt, pos, dir) {
    this._charge(dt); this.k = this.ir ? .11 : damp(this.k, this.on ? this.dim ?? 1 : 0, this.on && this.k > .1 ? 9 : 40, dt); const s = this.spot; s.position.copy(pos); s.target.position.copy(pos).addScaledVector(dir, 5); s.target.updateMatrixWorld(); s.updateMatrixWorld(); s.intensity = F.intensity * this.k * (this.ir ? 1 : this.fl) * (this.near ?? 1) * (this.day ?? 1); this.dir.copy(dir); s.castShadow = true;
    // отскок: мягкий свет от освещённого пятна
    let I = 0; if (this.k > .02) { const h = this.physics.ray(pos.x, pos.y, pos.z, dir.x, dir.y, dir.z, 24, c => c.mat === 'glass'), d = h ? h.t : 24; this.hit = h; this.near = damp(this.near ?? 1, clamp(F.near + d * .21, F.near, 1), 10, dt); if (h) { const o = Math.min(.55, d * .5); this._t = (this._t ??= new THREE.Vector3()).set(h.x + h.nx * o, h.y + h.ny * o, h.z + h.nz * o); I = F.bounce * 5.2 / (1 + d * d * .035) * this.k * clamp(d / 2.2, .5, 1); this.bp.lerp(this._t, 1 - Math.exp(-16 * dt)); if (this.bp.distanceTo(this._t) > 5) this.bp.copy(this._t); } }
    this.bi = damp(this.bi, I, 14, dt); this.bounce.position.copy(this.bp); this.bounce.intensity = this.bi;
    this.flashK *= Math.exp(-dt * 46); this.eflashK *= Math.exp(-dt * 42); if (this.blastK > .004) { this.blastK *= Math.exp(-dt * (this.blastT > .05 ? 15 : 34)); this.blastT = (this.blastT ?? 0) + dt; this.eflash.intensity = 1500 * this.blastK; this.flash.intensity = this.flashK > .02 ? 24 * this.flashK * this.sun : 0; return; } if (this.blastK) { this.blastK = 0; this.eflash.color.set(0xffc88c); this.eflash.distance = 14; } this.flash.intensity = this.flashK > .02 ? 24 * this.flashK * this.sun : 0; this.eflash.intensity = this.eflashK > .02 ? 26 * this.eflashK * this.sun : 0;
  }
  fill() { this.batt = 1; this.spares = F.spares; this.swapT = 0; this.fl = 1; }
  // Замена батареи: пару секунд темно
  swap(g) { if (this.spares <= 0 || this.batt > .9 || this.swapT > 0) return false; if (!g.range) this.spares--; this.swapT = F.swap; this.on = false; return true; }
  _charge(dt) { if (this.swapT > 0) { this.swapT -= dt; if (this.swapT <= 0) { this.batt = 1; this.on = true; this.fl = 1; } } if (this.on && !this.ir) this.batt = Math.max(0, this.batt - dt / F.battery); if (this.batt > F.low) { this.fl = 1; return; } const q = this.batt / F.low; if ((this.ft = (this.ft ?? 0) - dt) < 0) { const dip = Math.random() < .35; this.ft = dip ? .03 + Math.random() * .09 : .1 + Math.random() * (.4 + q); this.fg = (dip ? .25 : 1) * (.10 + .75 * Math.sqrt(q)); } this.fl = damp(this.fl, this.fg ?? 1, 22, dt); }
  get seen() { return this.on && !this.ir; }   // инфракрасную подсветку камеры под дверью враги не видят
  fire(p, k = 1) { this.flash.position.copy(p); this.flashK = k * (.8 + Math.random() * .4); }
  // Взрыв: та же лампа, что у вспышек врага, но на порядки ярче и дальше
  blast(p, k, visible, color = 0xffb878) { if (!visible) return; this.eflash.position.copy(p).y += .35; this.eflash.color.set(color); this.eflash.distance = 34; this.blastK = k; this.blastT = 0; }
  enemyFire(p, visible) { if (this.blastK > .004) return; this.eflash.position.copy(p); this.eflashK = visible ? .8 + Math.random() * .4 : .0; }
  // Освещённость фонарём и вспышками в точке (без тени) для частиц
  at(x, y, z, out) {
    const s = this.spot.position, dx = x - s.x, dy = y - s.y, dz = z - s.z, d2 = dx * dx + dy * dy + dz * dz + .02, d = Math.sqrt(d2), c = (dx * this.dir.x + dy * this.dir.y + dz * this.dir.z) / d; let k = 0; if (c > COSC) k = beam(Math.tan(Math.acos(Math.min(1, c))) / TN) * this.spot.intensity / d2;
    out[0] = k * .81; out[1] = k * .87; out[2] = k; for (const [l, i] of [[this.flash, this.flash.intensity], [this.eflash, this.eflash.intensity], [this.bounce, this.bounce.intensity]]) if (i > 0) { const q = l.position, e = i / ((x - q.x) ** 2 + (y - q.y) ** 2 + (z - q.z) ** 2 + .05); out[0] += e * l.color.r; out[1] += e * l.color.g; out[2] += e * l.color.b; }
    return out;
  }
}
