// ПОЛНЫЕ ЗАПИСИ Mixamo (assets/chars/clips.bin, tools/moves/mixamo_clips.py): на ходу вперёд и назад таз, ноги и спина идут прямо по записи,
// скорость проигрывания привязана к скорости бойца. Руки и автомат по-прежнему ставит handling.js, взгляд и голову body.js.
// Где запись не подходит (стойка на месте, боковой шаг, лестница, колено, сдача, оглушение), остаётся расчётная походка.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, wrapAngle as wrap } from '../util.js';
const Q = () => new THREE.Quaternion(), V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1);
const q1 = Q(), q2 = Q(), q3 = Q(), q4 = Q(), qy = Q(), qx = Q(), v1 = V(), ID = Q();
const LOW = ['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'], BACK = ['Spine', 'Spine1', 'Spine2'], GAIT = ['walk', 'aim', 'run', 'crouch', 'back'];
const ypr = (o, y, p, r) => { o.setFromAxisAngle(UP, y); if (p) o.multiply(qx.setFromAxisAngle(AX, p)); if (r) o.multiply(qx.setFromAxisAngle(AZ, r)); return o; };
export function parseClips(buf) {
  const n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)).trim()), D = new Int16Array(buf, 4 + n), B = H.bones.length, W = B * 4 + 3, out = { dirs: H.dirs, at: Object.fromEntries(H.bones.map((b, i) => [b, i])), c: {} };
  for (const [name, c] of Object.entries(H.clips)) {
    const d = Float32Array.from(D.subarray(c.at, c.at + c.n * W), v => v / 16000), q = { ...c, d, W, B }; out.c[name] = q;
    // средний разворот груди в записи: вычитается, чтобы грудь смотрела туда, куда целится боец
    let s = 0, co = 0; const i = out.at.Spine2; for (let f = 0; f < c.n; f++) { q1.fromArray(d, f * W + i * 4).normalize(); v1.set(0, 0, 1).applyQuaternion(q1); s += v1.x; co += v1.z; } q.yaw = Math.atan2(s, co);
  }
  return out;
}
// поворот кости bone в кадре u (0..1) записи c
function at(o, c, u, bone) {
  const x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), t = x - i; o.fromArray(c.d, i * c.W + bone * 4); q4.fromArray(c.d, (i + 1) * c.W + bone * 4); return o.slerp(q4, t).normalize();
}
const off = (c, u, k) => { const x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), t = x - i, a = i * c.W + c.B * 4 + k; return c.d[a] + (c.d[a + c.W] - c.d[a]) * t; };
export class Mixer {
  constructor(lib) { this.L = lib; this.w = 0; this.phase = 0; this.g = { walk: 1, aim: 0, run: 0, crouch: 0, back: 0 }; this.ly = null; this.turn = 0; this.on = [true, true]; this.hit = null; }
  apply(B, dt, I) {
    const L = this.L, speed = Math.hypot(I.v.x, I.v.z), th = speed > .05 ? wrap(Math.atan2(I.v.x, I.v.z) - I.H) : 0, back = Math.abs(th) > 2.2, fwd = Math.abs(th) < .95;
    const dy = this.ly === null || dt <= 0 ? 0 : (I.y - this.ly) / dt; this.ly = I.y; this.stair = damp(this.stair ?? 0, Math.abs(dy) > .35 ? 1 : 0, 10, dt);
    const want = I.mix && (fwd || back) && speed > .3 && !I.limp ? smooth(.3, .8, speed) * (1 - this.stair) : 0; this.w = clamp(this.w + clamp(want - this.w, -dt * 3.2, dt * 4), 0, 1);
    if (this.w > 0) this.walk(B, dt, I, speed, th, back);
    if (I.hit !== null && I.hit !== undefined) this.flinch(B, I);
  }
  walk(B, dt, I, speed, th, back) {
    const L = this.L, G = this.g, t = { walk: 0, aim: 0, run: 0, crouch: 0, back: 0 };
    if (back) t.back = 1; else if (I.cr > .5) t.crouch = 1; else if (speed < 2.3) { const k = smooth(1.35, 2.3, speed); t.walk = 1 - k; t.aim = k; } else { const k = smooth(2.5, 3.3, speed); t.aim = 1 - k; t.run = k; }
    const e = this.w < .1 ? 1 : 1 - Math.exp(-7 * dt); let sum = 0, stride = 0; for (const n of GAIT) { G[n] += (t[n] - G[n]) * e; sum += G[n]; stride += G[n] * L.c[n].stride; }
    if (speed > .05) this.phase = (this.phase + dt * speed / clamp(stride / sum * B.leg, speed * .5, speed * 2.4)) % 1;
    const w = smooth(0, 1, this.w), turn = this.turn = damp(this.turn, back ? wrap(th - Math.PI) : th, 9, dt), used = GAIT.filter(n => G[n] > .002), u = used.map(n => (this.phase + L.c[n].phase) % 1);
    const mix = (o, bone) => { let acc = 0; used.forEach((n, k) => { acc += G[n]; if (!k) at(o, L.c[n], u[k], L.at[bone]); else { at(q2, L.c[n], u[k], L.at[bone]); o.slerp(q2, G[n] / acc); } }); return o; };
    const low = I.H + turn + I.add.hy; ypr(qy, low, I.add.lp, I.add.lr);
    for (const n of LOW) { mix(q1, n); q1.premultiply(qy).multiply(B.R.q[n]); B.w[n].slerp(q1, w); }
    let cy = 0; used.forEach((n, k) => cy += G[n] / sum * L.c[n].yaw);
    ypr(qy, I.C + I.add.gy - cy, I.add.gp - I.ap * I.A * .55, I.add.gr);
    for (const n of BACK) { mix(q1, n); q1.premultiply(qy).multiply(B.R.q[n]); B.w[n].slerp(q1, w); }
    // таз по записи
    let ox = 0, oy = 0, oz = 0; used.forEach((n, k) => { const g = G[n] / sum, c = L.c[n]; ox += g * off(c, u[k], 0); oy += g * off(c, u[k], 1); oz += g * off(c, u[k], 2); });
    const s = Math.sin(low), co = Math.cos(low), H = B.p.Hips;
    H.x = lerp(H.x, I.x + (co * ox + s * oz) * B.leg + I.add.px, w); H.z = lerp(H.z, I.z + (-s * ox + co * oz) * B.leg + I.add.pz, w); H.y = lerp(H.y, I.y + B.ah + (oy - I.add.dh) * B.leg - I.add.dq, w);
    this.place(B);
    // ступни не уходят под пол; при шаге хотя бы одна стоит на полу
    const floor = I.y + B.ah, mn = Math.min(B.p.LeftFoot.y, B.p.RightFoot.y), d = mn < floor ? floor - mn : -Math.max(0, mn - floor - .02) * (1 - G.run / sum); if (d) { for (const n in B.p) if (n === 'Hips' || /Spine|Neck|Head|Leg|Foot|Toe/.test(n)) B.p[n].y += d * w; }
    this.on[0] = B.p.LeftFoot.y < floor + .05; this.on[1] = B.p.RightFoot.y < floor + .05;
    B.dw.Hips.copy(B.w.Hips).multiply(q3.copy(B.R.q.Hips).invert()); B.dw.Spine2.copy(B.w.Spine2).multiply(q3.copy(B.R.q.Spine2).invert());
  }
  place(B) { for (const n of BACK) B.place(n); B.place('Neck'); B.place('Head'); for (const s of ['Left', 'Right']) for (const n of ['UpLeg', 'Leg', 'Foot', 'ToeBase']) B.place(s + n); }
  // Попадание: поверх позы идёт движение спины и таза из записи реакции
  flinch(B, I) {
    const c = this.L.c[I.hitClip], t = I.hit * 1.35; if (t > 1.5) return; const u = Math.min(1, t / c.dur), k = smooth(0, .07, I.hit) * (1 - smooth(.7, 1.5, t)) * (I.hitK ?? 1); if (k <= 0) return;
    qy.setFromAxisAngle(UP, I.C); const i = this.L.at.Spine2; at(q1, c, u, i); at(q2, c, 0, i); q1.multiply(q2.invert()).premultiply(qy).multiply(q3.copy(qy).invert());
    for (const [n, f] of [['Spine', .33], ['Spine1', .66], ['Spine2', 1], ['Neck', 1], ['Head', 1]]) { q2.copy(ID).slerp(q1, f * k); B.w[n].premultiply(q2); }
    const dip = (off(c, u, 1) - off(c, 0, 1)) * B.leg * k * .6; B.p.Hips.y += Math.min(0, dip) * (1 - this.w);
    for (const n of BACK) B.place(n); B.place('Neck'); B.place('Head');
    q2.copy(ID).slerp(q1, k); B.dw.Spine2.premultiply(q2);
  }
}
