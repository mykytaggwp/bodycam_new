// ТЕЛО: поза бойца собирается заново каждый кадр. Шаг ставится по земле (опорная стопа стоит на месте, следующая точка предсказана по скорости),
// таз, грудь и голова берут живую фазу из записей (moves.js), автомат лежит у плеча, на ремне или в руках, а кисти приходят к нему.
// Оси тела: курс h, вперёд (sin h, cos h), влево (cos h, -sin h). Наклон вперёд и крен к правому боку положительные.
import { Mixer } from './mixclips.js';
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, rand, Spring, wrapAngle as wrap } from '../util.js';
import { tab, BODY } from './moves.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), PI = Math.PI, UP = V(0, 1, 0), AX = V(1, 0, 0), AZ = V(0, 0, 1);
const SPINE = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'], SIDE = ['Left', 'Right'], ALL = [...SPINE, ...SIDE.flatMap(s => ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'].map(n => s + n))];
const PAR = { Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck' }; for (const s of SIDE) Object.assign(PAR, { [s + 'Shoulder']: 'Spine2', [s + 'Arm']: s + 'Shoulder', [s + 'ForeArm']: s + 'Arm', [s + 'Hand']: s + 'ForeArm', [s + 'UpLeg']: 'Hips', [s + 'Leg']: s + 'UpLeg', [s + 'Foot']: s + 'Leg', [s + 'ToeBase']: s + 'Foot' });
const a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V(), a6 = V(), q1 = Q(), q2 = Q(), q3 = Q(), m1 = new THREE.Matrix4(), ea = Q(), eb = Q();
const ypr = (o, y, p, r) => { o.setFromAxisAngle(UP, y); if (p) o.multiply(ea.setFromAxisAngle(AX, p)); if (r) o.multiply(ea.setFromAxisAngle(AZ, r)); return o; };
const basis = (o, y, z) => { a5.copy(z).addScaledVector(y, -z.dot(y)); if (a5.lengthSq() < 1e-8) a5.set(0, 0, 1).addScaledVector(y, -y.z); a5.normalize(); a6.crossVectors(y, a5); return o.setFromRotationMatrix(m1.makeBasis(a6, y, a5)); };   // кость вдоль y, сустав сгибается в сторону z
// Исходная поза скелета: одна на модель
function restOf(gltf) {
  if (gltf.rest) return gltf.rest; const R = gltf.rest = { q: {}, l: {}, k: {}, p: {} }; gltf.scene.updateMatrixWorld(true); const B = {}; gltf.scene.traverse(b => { if (b.isBone) B[b.name] = b; });
  for (const n of ALL) { const b = B[n]; R.q[n] = b.getWorldQuaternion(Q()); R.p[n] = b.getWorldPosition(V()); R.l[n] = b.position.clone(); R.loc ??= {}; R.loc[n] = b.quaternion.clone(); }
  const inv = (n, y, z) => R.k[n] = basis(Q(), y, z).invert().multiply(R.q[n]), P = R.p; for (const s of SIDE) {
    const hip = P[s + 'UpLeg'], kn = P[s + 'Leg'], an = P[s + 'Foot'], f = V(0, 0, 1); inv(s + 'UpLeg', kn.clone().sub(hip).normalize(), f); inv(s + 'Leg', an.clone().sub(kn).normalize(), f);
    const sh = P[s + 'Arm'], el = P[s + 'ForeArm'], ha = P[s + 'Hand'], n = ha.clone().sub(sh).normalize(), pole = el.clone().sub(sh); pole.addScaledVector(n, -pole.dot(n)).normalize(); inv(s + 'Arm', el.clone().sub(sh).normalize(), pole); inv(s + 'ForeArm', ha.clone().sub(el).normalize(), pole);
  } return R;
}
/* Стойки: стопы (вбок, вперёд, носок наружу) в длинах ноги, h высота таза, p наклон груди, b разворот корпуса боком к цели */
const STANCE = { ready: { x: [.17, -.17], z: [.17, -.16], y: [.10, -.50], h: .915, p: .15, b: -.30 }, low: { x: [.16, -.16], z: [.10, -.10], y: [.18, -.42], h: .945, p: .10, b: -.14 }, kneel: { x: [.17, -.13], z: [.40, -.45], y: [.08, -.22], h: .395, p: .20, b: -.22 }, hide: { x: [.17, -.13], z: [.38, -.45], y: [.10, -.25], h: .36, p: .46, b: -.10 }, knees: { x: [.12, -.12], z: [-.58, -.58], y: [.10, -.10], h: .455, p: .04, b: 0 } };
/* Автомат относительно груди в исходной позе: o точка рукояти, f куда смотрит ствол, r завал вбок */
const GUN = { carry: { o: [-.120, 1.165, .225], f: [.74, -.38, .55], r: -.10 }, low: { o: [-.140, 1.365, .262], f: [.26, -.60, .76], r: .06 }, run: { o: [-.120, 1.355, .285], f: [.62, .52, .58], r: -.20 }, hang: { o: [-.325, .915, .090], f: [.10, -.93, .36], r: -.35 }, reload: { o: [-.100, 1.420, .325], f: [.24, .32, .92], r: 0 }, pain: { o: [-.115, 1.240, .225], f: [.50, -.60, .62], r: -.12 } };
const BUTT = V(0, -.022, .258);
export class Body {
  constructor(ch, lib) {
    this.ch = ch; this.M = lib.moves; this.mix = lib.mix && new Mixer(lib.mix); const R = this.R = restOf(ch.gltf), s = this.s = ch.scale, P = R.p; this.p = {}; this.w = {}; this.l = {}; for (const n of ALL) { this.p[n] = V(); this.w[n] = Q(); this.l[n] = R.l[n].clone().multiplyScalar(s); }
    const d = (a, b) => P[a].distanceTo(P[b]) * s; this.L1 = d('LeftUpLeg', 'LeftLeg'); this.L2 = d('LeftLeg', 'LeftFoot'); this.leg = this.L1 + this.L2; this.A1 = d('LeftArm', 'LeftForeArm'); this.A2 = d('LeftForeArm', 'LeftHand'); this.ah = P.LeftFoot.y * s; this.ball = (P.LeftToeBase.z - P.LeftFoot.z + .012) * s; this.heel = .052 * s; this.tj = P.LeftToeBase.y * s; this.hdrop = (P.Hips.y - P.LeftUpLeg.y) * s; this.c0 = P.Spine2.clone(); this.grow = P.Neck.y / 1.653;
    // свой характер: походка, сутулость, ширина стойки, темп, локти, привычки
    const pick = a => a[Math.floor(Math.random() * a.length)]; this.me = { walk: pick(['normal', 'relaxed', 'cool', 'plain', 'steady', 'straight', 'macho']), idle: pick(['wait', 'wait2', 'wait3', 'shift', 'pause']), pace: rand(.93, 1.09), hunch: rand(-.03, .11), wide: rand(.9, 1.25), rate: rand(.8, 1.1), elbow: rand(-.25, .35), carry: Math.random(), guard: rand(-.27, -.235), cant: rand(-.06, .10), head: rand(-.05, .05), busy: rand(.7, 1.5) };
    this.ft = [0, 1].map(i => ({ i, g: i ? -1 : 1, P: V(), yaw: 0, on: true, u: 0, T: .4, A: V(), A0: V(), y0: 0, p0: 0, pit: 0, toe: 0, gy: 0, get lock() { return this.on; }, get step() { return this.on ? -1 : this.u; }, off: V() })); this.mw = 0; this.phase = Math.random(); this.gw = new Map(); this.it = Math.random() * 60; this.fresh = true; this.bm = null; this.hs = new Spring(125, 19); this.lean = { x: 0, z: 0 }; this.pv = V(); this.B = new Float32Array(BODY); this.I = new Float32Array(30); this.t = Math.random() * 50;
    this.st = { x: [.1, -.1], z: [0, 0], y: [.2, -.2], h: .97, p: 0, b: 0 }; this.sw = { ready: 0, low: 0, kneel: 0, hide: 0, knees: 0 }; this.gp = { carry: 1, low: 0, run: 0, hang: 0, reload: 0, pain: 0 }; this.gq = Q(); this.go = V(); this.gf = V(0, 0, 1); this.lag = { y: new Spring(120, 13), p: new Spring(130, 13), h: new Spring(150, 14) }; this.hy = this.hp = this.hr = 0; this.ex = 0; this.dw = { Hips: Q(), Spine2: Q(), Head: Q() };
  }
  // стопа на земле P с тангажом p: перекат через пятку или носок, точка касания не двигается
  ankle(o, P, yaw, p) { const c = Math.cos(p), n = Math.sin(p), z = p >= 0 ? this.ball + this.ah * n - this.ball * c : -this.heel + this.ah * n + this.heel * c, y = p >= 0 ? this.ah * c + this.ball * n + this.tj * (1 - c) - .012 * n : this.ah * c - this.heel * n; return o.set(P.x + Math.sin(yaw) * z, P.y + y, P.z + Math.cos(yaw) * z); }
  weigh(k, w, r) { const c = this.gw.get(k) ?? 0; this._gt.set(k, (this._gt.get(k) ?? 0) + w); }
  /* ---------- походка: веса записей по скорости и направлению ---------- */
  gaits(dt, V0, th, I) {
    const T = this._gt ??= new Map(); T.clear(); const a = Math.abs(th), wf = 1 - smooth(.65, 1.30, a), wb = smooth(1.85, 2.55, a), ws = Math.max(0, 1 - wf - wb), S = this.M.gait, cr = I.cr;
    if (wf > 0) { const st = I.limp ? 'limp' : I.hurt ? 'gut' : I.calm ? this.me.walk : 'straight', v0 = S[st].v, sn = clamp(cr * .9 + (I.sneak ?? 0), 0, 1), N = [[st, v0], ['quick', 1.99], ['rushed', 2.79], ['run', 3.96]]; let i = 0; while (i < 3 && V0 > N[i][1]) i++; if (i === 0 || V0 >= 3.96) this.weigh(N[i][0], wf * (1 - sn)); else { const k = (V0 - N[i - 1][1]) / Math.max(.05, N[i][1] - N[i - 1][1]); this.weigh(N[i - 1][0], wf * (1 - k) * (1 - sn)); this.weigh(N[i][0], wf * k * (1 - sn)); } if (sn) this.weigh('sneak', wf * sn); }
    if (ws > 0) { const m = th > 0 ? '' : '-', k = smooth(.95, 1.7, a) * .7; this.weigh('side' + m, ws * (1 - k)); this.weigh('side2' + m, ws * k); } if (wb > 0) { const k = clamp((V0 - .9) / .7, 0, 1); this.weigh('back', wb * k); this.weigh('back2', wb * (1 - k)); }
    const G = this.gw, e = this.mw < .05 ? 1 : 1 - Math.exp(-9 * dt); let sum = 0; for (const [k, w] of T) if (!G.has(k)) G.set(k, 0); for (const [k, w] of G) { const n = w + ((T.get(k) ?? 0) - w) * e; if (n < .004 && !T.has(k)) G.delete(k); else { G.set(k, n); sum += n; } }
    let P = 0, d = 0, st = 0; const g = this.gait ??= { fx: [0, 0], fz: [0, 0], fy: [0, 0] }; g.fx[0] = g.fx[1] = g.fz[0] = g.fz[1] = g.fy[0] = g.fy[1] = 0; for (const [k, w] of G) { const q = S[k], n = w / sum, r = Math.max(.35, V0) / q.v; P += n * q.T * Math.pow(1 / r, q.v > 2.5 ? .38 : .50); d += n * clamp(q.duty + clamp((1 - r) * .10, -.06, .09), .4, .8); st += n * q.v * q.T; for (let i = 0; i < 2; i++) { g.fx[i] += n * q.fx[i]; g.fz[i] += n * q.fz[i]; g.fy[i] += n * q.fy[i]; } }
    const m = V0 * this.leg; g.sum = sum; g.T = clamp(P / this.me.pace, .46, 1.9); g.duty = Math.min(d, 1 - 1.4 * m / (6.5 + m)); g.amp = clamp(V0 * g.T / st, .22, 1.15); return g;
  }
  foot(i, c, u) { let r = 0; const g = this.gait; for (const [k, w] of this.gw) r += w * tab(this.M.gait[k].foot[i][c], u); return r / g.sum; }
  /* ---------- ноги ---------- */
  legs(dt, I) {
    const v = I.v, tv = I.tv, sp = Math.hypot(v.x, v.z), ts = Math.hypot(tv.x, tv.z), leg = this.leg, H = I.H, sH = Math.sin(H), cH = Math.cos(H), F = this.ft, ground = I.ground, kn = this.sw.kneel + this.sw.hide + this.sw.knees;
    this.go1 = this.go1 ? sp > .13 || ts > .15 : sp > .24 || ts > .35 && sp > .06; const mv = this.go1, fx = sH, fz = cH, lx = cH, lz = -sH; this.mw = clamp(this.mw + (mv ? dt / .20 : -dt / .28), 0, 1); const pvx = lerp(v.x, tv.x, .45), pvz = lerp(v.z, tv.z, .45), V0 = Math.max(sp, ts * .6) / leg, th = sp > .05 ? Math.atan2(v.x * lx + v.z * lz, v.x * fx + v.z * fz) : 0;
    const g = this.gaits(dt, V0, this.th = mv ? th : this.th ?? 0, I), sh = this.st, wide = this.me.wide;
    const hv = clamp(I.hv ?? 0, -5, 5), plant = (o, i, t, H1) => { const x = Math.sign(g.fx[i] || F[i].g) === F[i].g ? g.fx[i] : 0, X = F[i].g * Math.max(.055 * wide + this.sw.low * .02 + this.sw.ready * .035 + I.cr * .05, x * F[i].g) * leg, Z = g.fz[i] * leg, s = Math.sin(H1), c = Math.cos(H1); return o.set(I.x + pvx * t + c * X + s * Z, 0, I.z + pvz * t - s * X + c * Z); };
    if (this.fresh) for (const f of F) { const i = f.i; f.P.set(I.x + (lx * sh.x[i] + fx * sh.z[i]) * leg, I.y, I.z + (lz * sh.x[i] + fz * sh.z[i]) * leg); f.yaw = H + sh.y[i]; f.on = true; f.pit = 0; this.ankle(f.A, f.P, f.yaw, 0); }
    if (mv && !this.was) { this.leap = this.mw0 > 0;   // тронулся: первой идёт нога, которая дальше от цели, или та, что уже в воздухе
      const k = F.find(f => !f.on); if (k) this.phase = ((k.i ? .5 : 0) + g.duty + k.u * (1 - g.duty)) % 1; else { const m = Math.hypot(tv.x, tv.z) || 1, dx = ts > .1 ? tv.x / m : v.x / (sp || 1), dz = ts > .1 ? tv.z / m : v.z / (sp || 1), sc = f => (f.P.x - I.x) * dx + (f.P.z - I.z) * dz - f.g * (dx * lx + dz * lz) * .09, i = sc(F[0]) < sc(F[1]) ? 0 : 1; this.phase = ((i ? .5 : 0) + g.duty - .02) % 1; }
    }
    if (mv) this.phase = (this.phase + dt / g.T) % 1;
    for (const f of F) {
      const i = f.i, o = F[1 - i], p = (this.phase - (i ? .5 : 0) + 1) % 1; let tp = 0;
      if (mv) {
        const sw = p >= g.duty, u = sw ? (p - g.duty) / (1 - g.duty) : 0, far = f.on ? Math.hypot(f.P.x - I.x, f.P.z - I.z) : 0;
        if (f.on && (sw && !f.late || far > leg * .74 && o.on || far > leg * .90)) { if (!sw) { this.phase = ((i ? .5 : 0) + g.duty) % 1; this.leap = true; } f.on = false; f.u = 0; f.A0.copy(f.A); f.y0 = f.yaw; f.p0 = f.pit; f.gy = f.P.y; } if (!sw) f.late = false;
        if (!f.on) {
          const rt = dt / ((1 - g.duty) * g.T); f.u = sw ? clamp(u, f.u + rt * .6, f.u + rt * 1.8) : f.u + rt * 2.4;   // нога не перепрыгивает через фазу: догоняет или ждёт её
          if (f.u >= 1) { f.on = true; f.late = sw; f.P.copy(f.L); f.yaw = f.Ly; } else { this.swing(f, dt, plant(a1, i, (1 - f.u) * (1 - g.duty) * g.T + g.duty * .42 * g.T, H + hv * Math.min(.22, (1 - f.u) * .4)), H + hv * .12 + clamp(g.fy[i], -.35, .35) + f.g * .05, g.amp, ground, I, (1 - g.duty) * g.T); continue; }
        }
        tp = this.foot(i, 0, sw ? 0 : clamp(p / g.duty, 0, 1)) * g.amp;
      } else {
        const tx = I.x + (lx * sh.x[i] + fx * sh.z[i]) * leg, tz = I.z + (lz * sh.x[i] + fz * sh.z[i]) * leg, ty = H + sh.y[i]; if (f.on) { const d = Math.hypot(tx - f.P.x, tz - f.P.z), dy = Math.abs(wrap(ty - f.yaw)), free = o.on && this.t - (this.lt ?? -9) > .05; if (free && (d > (I.calm ? .085 : .065) * (kn > .3 ? 1.2 : 1) + (this.mwait ?? 0) || dy > (kn > .3 ? .6 : .36))) { const od = Math.hypot(I.x + (lx * sh.x[1 - i] + fx * sh.z[1 - i]) * leg - o.P.x, I.z + (lz * sh.x[1 - i] + fz * sh.z[1 - i]) * leg - o.P.z) + Math.abs(wrap(H + sh.y[1 - i] - o.yaw)) * .3; if (d + dy * .3 >= od - .02 || od < .05) { f.on = false; f.u = 0; f.A0.copy(f.A); f.y0 = f.yaw; f.p0 = f.pit; f.gy = f.P.y; f.T = (I.calm ? .44 : .29) + .16 * Math.min(.5, d); } } }
        if (!f.on) { f.u = Math.min(1, f.u + dt / Math.max(.18, f.T)); a1.set(tx, 0, tz); const l = Math.hypot(tx - f.A0.x, tz - f.A0.z); this.swing(f, dt, a1, ty + hv * .10, clamp(l / leg * .75 + .16, .2, .8), ground, I, f.T); if (f.u >= 1) { f.on = true; f.P.copy(f.L); f.yaw = f.Ly; this.lt = this.t; } else continue; }
        tp = 0;
      }
      { const k = wrap(f.yaw - H); if (Math.abs(k) > 1.05) f.yaw = H + Math.sign(k) * 1.05; }   // стопа доворачивается на носке, а не остаётся носком назад
      if (i === 1 && this.sw.kneel + this.sw.hide > .02) tp = lerp(tp, 1.22, this.sw.kneel + this.sw.hide); if (this.sw.knees > .02) tp = lerp(tp, 1.45, this.sw.knees);
      f.pit += (tp - f.pit) * (1 - Math.exp(-(mv ? 34 : 9) * dt)); this.ankle(f.A, f.P, f.yaw, f.pit);
    } this.was = mv; if (!mv) for (const f of F) if (f.on) f.T = .4;
  }
  // Перенос стопы: ход, высота, вынос вбок и тангаж из записи; куда опустится, пересчитывается каждый кадр
  swing(f, dt, L, yaw, amp, ground, I, T) {
    const u = f.u, i = f.i, K = c => this.foot(i, c, u); f.T = T; amp = f.am = u < .03 || f.am === undefined ? amp : damp(f.am, amp, 11, dt); L.y = ground(L.x, L.z, I.y); f.L ??= V(); if (u < .03 || f.L0 === undefined) { f.L.copy(L); f.L0 = 1; } else { const k = 1 - Math.exp(-lerp(30, 9, u) * dt); let ex = (L.x - f.L.x) * k, ez = (L.z - f.L.z) * k; const el = Math.hypot(ex, ez), m = (3.2 + Math.hypot(I.v.x, I.v.z)) * dt; if (el > m) { ex *= m / el; ez *= m / el; } f.L.x += ex; f.L.z += ez; f.L.y = L.y; } const s = K(1), pe = this.foot(i, 0, 0) * amp, B = this.ankle(a2, f.L, yaw, pe), dx = B.x - f.A0.x, dz = B.z - f.A0.z, l = Math.hypot(dx, dz) || 1, hx = K(3) * amp * this.leg * smooth(.05, .3, l), dy = f.L.y - f.gy, up = dy > 0 ? smooth(0, .55, u) : smooth(.35, 1, u);
    f.Ly = yaw; f.yaw = f.y0 + wrap(yaw - f.y0) * smooth(.05, .9, u); const base = lerp(f.A0.y - f.gy, B.y - f.L.y, u) + f.gy + dy * up; f.A.set(f.A0.x + dx * s + dz / l * hx, base + Math.max(0, K(2)) * this.leg * lerp(amp, 1, .15) + Math.abs(dy) * .25 * Math.sin(PI * u), f.A0.z + dz * s - dx / l * hx);
    const p = f.pit = lerp(lerp(f.p0, 0, smooth(0, .75, u)), pe, smooth(.6, 1, u)) + (K(4) * amp - lerp(this.foot(i, 4, 0) * amp * (1 - u), pe, u)) * .8 * smooth(0, .12, u) * (1 - smooth(.9, 1, u));
    const c = this.ah * Math.cos(p), n = Math.sin(p), low = Math.max(c - this.heel * n, c + this.ball * n, c + this.ball * n + .10 * this.s * Math.sin(p - f.toe)), fl = f.gy + dy * smooth(0, 1, u) + (.016 + .02 * amp) * Math.sin(PI * u) ** .7; f.A.y = Math.max(f.A.y, fl + low);   // подошва не задевает пол
  }
  /* ---------- две кости ---------- */
  limb(A, B, C, a, T, pole, la, lb) {   // от сустава a к точке T, сгиб в сторону pole; возвращает, сколько не достали
    const n = a1.copy(T).sub(a); let d = n.length(); n.divideScalar(d || 1); const m = (la + lb) * .9985, over = d - m; d = clamp(d, Math.abs(la - lb) + .02, m); const p = a2.copy(pole).addScaledVector(n, -pole.dot(n)).normalize(), ca = clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1), sa = Math.sqrt(1 - ca * ca), K = this.R.k, u = a3.copy(n).multiplyScalar(ca).addScaledVector(p, sa), e = this.p[B].copy(a).addScaledVector(u, la), w = a4.copy(a).addScaledVector(n, d); this.p[C].copy(w); w.sub(e).normalize(); this.w[A].copy(basis(q1, u, p)).multiply(K[A]); this.w[B].copy(basis(q1, w, p)).multiply(K[B]); return over;
  }
  place(n) { const q = PAR[n]; return this.p[n].copy(this.l[n]).applyQuaternion(this.w[q]).add(this.p[q]); }
  /* ---------- кадр ----------
     I: x y z место; H курс таза, hv его скорость; C курс груди; v, tv скорость и желаемая; cr присед; calm; A вес прицеливания, ay ap куда целится; hy hp голова относительно груди; ground(x, z, y);
     add: добавки к позе {gy gp gr грудь, dh таз, hd голова наклон...} */
  solve(dt, I) {
    this.t += dt; const W = this.w, P = this.p, R = this.R.q, s = this.s, leg = this.leg, me = this.me, B = this.B, D = this.I, X = I.add, H = I.H;
    // покой: запись живого человека, у каждого своя, со своего места и в своём темпе
    { const J = this.M.idle[I.calm ? me.idle : 'idle']; this.it += dt * me.rate; const L = J.T - 1.2, t = this.it % L, k = t < 1.2 ? smooth(0, 1.2, t) : 1; for (let c = 0; c < 30; c++) { let v = tab(J.ch[c], t / J.T); if (k < 1) v = lerp(tab(J.ch[c], (t + L) / J.T), v, k); D[c] = v; } if (this.idn !== J) { this.idn = J; this.io = Float32Array.from(this.ip ?? D, (v, c) => v - D[c]); this.ik = 1; } if (this.ik > 0) { this.ik = Math.max(0, this.ik - dt / .7); const e = this.ik * this.ik * (3 - 2 * this.ik); for (let c = 0; c < 30; c++) D[c] += this.io[c] * e; } (this.ip ??= new Float32Array(30)).set(D); }
    const w = this.sw, dK = (k, t, r) => w[k] += clamp(t - w[k], -dt * r, dt * r); const E = k => w[k] * w[k] * (3 - 2 * w[k]); for (const k in w) dK(k, I.st === k ? 1 : 0, k === 'low' || k === 'ready' ? 3.4 : I.calm ? 2.4 : 3.8); let ws = 0; const S = this.st; for (const k in w) ws += w[k]; const calm = Math.max(0, 1 - ws), q = Math.max(1, ws), life = calm + .35 * Math.min(1, ws);
    for (let i = 0; i < 2; i++) { const g = i ? -1 : 1, c = 24 + i * 3; S.x[i] = Math.max(.085, D[c] * g * .9) * g * me.wide * calm; S.z[i] = D[c + 1] * calm; S.y[i] = clamp(D[c + 2], -.7, .7) * calm; } S.h = D[1] * calm; S.p = me.hunch * calm; S.b = 0; for (const k in w) if (w[k] > 0) { const n = w[k] / q, d = STANCE[k]; for (let i = 0; i < 2; i++) { S.x[i] += d.x[i] * n * lerp(1, me.wide, .5); S.z[i] += d.z[i] * n; S.y[i] += d.y[i] * n; } S.h += d.h * n; S.p += (d.p + me.hunch * .5) * n; S.b += d.b * n; }
    this.legs(dt, I); const mw = this.mw * this.mw * (3 - 2 * this.mw), F = this.ft, g = this.gait; if (mw > 0) { const O = this.Bo ??= new Float32Array(BODY), P0 = this.Bp ??= new Float32Array(BODY); B.fill(0); for (const [k, v] of this.gw) { const G = this.M.gait[k].body, n = v / g.sum; for (let c = 0; c < BODY; c++) B[c] += n * tab(G[c], this.phase); } if (this.leap) { this.leap = false; this.bo = 1; for (let c = 0; c < BODY; c++) O[c] = P0[c] - B[c]; } if (this.mw0 <= 0) this.bo = 0; if (this.bo > 0) { this.bo = Math.max(0, this.bo - dt / .22); const e = this.bo * this.bo * (3 - 2 * this.bo); for (let c = 0; c < BODY; c++) B[c] += O[c] * e; } P0.set(B); } this.mw0 = mw;
    // таз: в движении качается вместе с шагом, стоя переносит вес с ноги на ногу и держится над опорой
    const amp = g.amp, kn = Math.min(1, w.kneel + w.hide + w.knees), crw = Math.max(I.cr, 0) * (1 - kn * .8); let bx = 0, bz = 0; if (mw < 1) { let cx = 0, cz = 0, n = 0; for (const f of F) { const k = f.on ? 1 : .55 + .45 * Math.abs(2 * f.u - 1); cx += (f.on ? f.P.x : f.A.x) * k; cz += (f.on ? f.P.z : f.A.z) * k; n += k; } bx = lerp(cx / n - I.x, 0, .25); bz = lerp(cz / n - I.z, 0, .25); if (kn > 0) { bx = lerp(bx, 0, kn * .5); bz = lerp(bz, 0, kn * .7); } }
    const sH = Math.sin(H), cH = Math.cos(H), hm = lerp(.978, B[1], clamp(amp, 0, 1)) - .055 * w.ready - .030 * w.low, sx = lerp(D[0] * life * .9 * (1 - kn), B[0] * 1.35, mw) * leg + X.px, sz = lerp(D[2] * life * .6 * (1 - kn), B[2] * amp + clamp(this.lean.z * .010, -.05, .06), mw) * leg + X.pz;
    this.hs.t = lerp(S.h, lerp(hm, I.cr > 0 ? .72 : hm, crw), mw) - X.dh; if (this.fresh) this.hs.x = this.hs.t; if (mw <= 0) this.bm = null; else this.bm = this.bm === null ? B[1] : damp(this.bm, B[1], 3, dt); const bob = mw > 0 ? mw * (B[1] - this.bm) * (1 - crw * .4) : 0; this.hs.t -= bob; const h = this.hs.update(dt) + bob, hip = P.Hips; hip.set(I.x + bx * (1 - mw) + cH * sx + sH * sz, I.y + h * leg + this.ah + this.hdrop - X.dq, I.z + bz * (1 - mw) - sH * sx + cH * sz);
    // наклон в ускорение: тело опережает ноги при старте и отваливается назад при остановке
    { const k = dt > 0 ? 1 / dt : 0, ax = clamp((I.v.x - this.pv.x) * k, -14, 14), az = clamp((I.v.z - this.pv.z) * k, -14, 14); this.pv.copy(I.v); this.lean.z = damp(this.lean.z, ax * sH + az * cH, 9, dt); this.lean.x = damp(this.lean.x, ax * cH - az * sH, 9, dt); } const run = smooth(2.6, 4, Math.hypot(I.v.x, I.v.z) / leg), lz = this.lean.z, lx = this.lean.x;
    const ly = lerp(D[3] * life, B[3] * lerp(1, 1.35, clamp(amp, 0, 1)), mw), lp = lerp(D[4] * life + S.p * .28, B[4] + .02 + run * .05 + crw * .20, mw) + clamp(lz * .010, -.07, .09), lr = lerp(D[5] * life, B[5] * .85, mw) - clamp(lx * .010, -.06, .06); this.ex = damp(this.ex, Math.max(run, I.hurt ? .7 : 0, I.calm ? 0 : .3), .5, dt); const br = this.br = Math.sin(this.bf = (this.bf ?? 0) + dt * (1.45 + this.ex * 2.1)) * (.5 + this.ex);
    ypr(this.dw.Hips, H + ly + S.b * .55 * (1 - mw) + X.hy, lp + X.lp, lr + X.lr); W.Hips.copy(this.dw.Hips).multiply(R.Hips);
    // грудь: шаг закручивает её навстречу тазу, прицеливание доворачивает и наклоняет
    const A = I.A, tight = 1 - .55 * Math.max(A, w.ready), cy = I.C + lerp(D[6] * life * .8, B[6] * .8 * tight, mw) + (S.b + (mw > 0 ? -.10 * mw * Math.max(A, w.ready) : 0)) * lerp(1, .8, mw) + X.gy, cp = lerp(D[7] * life + S.p, B[7] * .8 + S.p + .03 + run * .05 + crw * .26, mw) + clamp(lz * .016, -.10, .14) - I.ap * A * .62 + br * .011 + X.gp, cr = lerp(D[8] * life, B[8] * .7 * tight, mw) - clamp(lx * .018, -.10, .10) + X.gr;
    ypr(this.dw.Spine2, cy, cp, cr); for (const [n, k] of [['Spine', .30], ['Spine1', .66], ['Spine2', 1]]) { W[n].slerpQuaternions(this.dw.Hips, this.dw.Spine2, k).multiply(R[n]); this.place(n); }
    // голова: взгляд ведёт, шея и подбородок догоняют; у прицела щека ложится на приклад
    { const hy = I.C + clamp(I.hy + lerp(D[9] * calm * .45, 0, mw), -1.25, 1.25), hw = hy + wrap(I.ay - hy) * A, hp = lerp(-I.hp + D[10] * calm * .5 + S.p * .15, -I.ap * .9 + .10, A) + me.head * (1 - A) + X.hp, hr = lerp((D[11] * calm * .5 + lerp(0, B[11] * .5, mw)), .22, A) + X.hr; this.hy = this.fresh ? hw : this.hy + wrap(hw - this.hy) * (1 - Math.exp(-(I.hk ?? 9) * dt)); this.hp = damp(this.hp, hp, this.fresh ? 999 : 10, dt); this.hr = damp(this.hr, hr, 9, dt); ypr(this.dw.Head, this.hy + X.hy2, this.hp, this.hr); ypr(q2, cy + wrap(this.hy - cy) * .5, lerp(cp, this.hp, .35) + .10 + .42 * A + X.np, lerp(cr, this.hr, .5) + .10 * A); W.Neck.copy(q2).multiply(R.Neck); W.Head.copy(this.dw.Head).multiply(R.Head); this.place('Neck'); this.place('Head'); }
    // ноги: если стопа далеко, таз опускается, пока она не достанет
    let low = 0; for (const f of F) { const n = SIDE[f.i] + 'UpLeg', p = this.place(n), dx = f.A.x - p.x, dz = f.A.z - p.z, r = Math.sqrt(Math.max(.002, (leg * .996) ** 2 - dx * dx - dz * dz)); low = Math.min(low, f.A.y + r - p.y); } this.drop = this.fresh ? low : damp(this.drop, Math.max(this.mw > .5 ? -.17 : -.30, low), low < this.drop ? 26 : 10, dt); if (this.drop < -.0005) for (const n of SPINE) P[n].y += this.drop;
    for (const f of F) { const n = SIDE[f.i], a = this.place(n + 'UpLeg'), fy = f.yaw, fp = H + clamp(wrap(f.yaw - H), -1.05, 1.05), k = f.i ? w.kneel + w.hide + w.knees : w.knees, hy = H + ly * .5, c = q3.set(0, 0, 0, 1), pl = this._pl ??= V(); pl.set(Math.sin(hy) + Math.sin(fp) * .8 + cH * f.g * (.10 + .18 * kn), -.35 * k, Math.cos(hy) + Math.cos(fp) * .8 - sH * f.g * (.10 + .18 * kn)); this.limb(n + 'UpLeg', n + 'Leg', n + 'Foot', a, f.A, pl, this.L1, this.L2); ypr(c, fy, f.pit, 0); W[n + 'Foot'].copy(c).multiply(R[n + 'Foot']); this.place(n + 'ToeBase'); f.toe = f.on ? Math.max(0, f.pit) : damp(f.toe, Math.max(0, f.pit) * .3, 16, dt); W[n + 'ToeBase'].copy(ypr(c, fy, f.pit - f.toe, 0)).multiply(R[n + 'ToeBase']); }
    this.mix?.apply(this, dt, I);
    this.lagY = cy; this.cp = cp; this.cr = cr; this.fresh = false;
  }
  // Точка груди из исходной позы в мир
  chest(o, x, y, z) { return o.set(x, y * this.grow - this.c0.y, z - this.c0.z).multiplyScalar(this.s).applyQuaternion(this.dw.Spine2).add(this.p.Spine2); }
  // Плечевой пояс: ключицы поднимаются и подаются вперёд к далёкой цели. up поджатые плечи
  clav(side, T, up = 0, fw = 0) {
    const n = SIDE[side], g = side ? -1 : 1, d = q2.copy(this.dw.Spine2); if (up || fw) d.multiply(q3.setFromAxisAngle(AZ, g * up)).multiply(q3.setFromAxisAngle(UP, -g * fw)); this.w[n + 'Shoulder'].copy(d).multiply(this.R.q[n + 'Shoulder']); this.place(n + 'Shoulder'); let p = this.place(n + 'Arm'); if (!T) return p; const need = clamp((T.distanceTo(p) / (this.A1 + this.A2) - .82) / .16, 0, 1); if (need > .01) { const c = this.p[n + 'Shoulder'], a = a1.copy(p).sub(c).normalize(), b = a2.copy(T).sub(c).normalize(), an = Math.acos(clamp(a.dot(b), -1, 1)); if (an > .01) { q3.setFromAxisAngle(a3.crossVectors(a, b).normalize(), Math.min(an, .42) * need); this.w[n + 'Shoulder'].premultiply(q3); p = this.place(n + 'Arm'); } } return p;
  }
  // Рука: запястье в T, кисть по qh (мировой поворот) или по предплечью; часть скручивания уходит в предплечье
  arm(side, T, qh, pole, up, fw) {
    const n = SIDE[side], a = this.clav(side, T, up, fw); this.limb(n + 'Arm', n + 'ForeArm', n + 'Hand', a, T, pole, this.A1, this.A2); const f = this.w[n + 'ForeArm'], h = this.w[n + 'Hand']; if (!qh) { h.copy(f).multiply(this.R.loc[n + 'Hand']); return; } h.copy(qh); q1.copy(f).invert().multiply(qh).multiply(q2.copy(this.R.loc[n + 'Hand']).invert()); let t = 2 * Math.atan2(q1.y, q1.w); t = wrap(t); f.multiply(q2.setFromAxisAngle(UP, clamp(t, -1.7, 1.7) * .55));
  }
  // Записать позу в кости
  write(G, H) {
    const b = this.ch.b, W = this.w, i = q1.setFromAxisAngle(UP, -H), h = b.Hips; h.quaternion.copy(i).multiply(W.Hips); h.position.copy(this.p.Hips).sub(G.position).applyQuaternion(i).divideScalar(this.ch.root.scale.x); for (const n of ALL) if (n !== 'Hips') b[n].quaternion.copy(q2.copy(W[PAR[n]]).invert()).multiply(W[n]);
  }
}
export { STANCE, GUN, BUTT, SIDE };
