// УКОЛ: рана в корпус. Правая достаёт шприц, левая снимает колпачок, предплечье подставлено, игла входит под углом, большой палец дожимает поршень, пустой шприц отброшен.
import * as THREE from 'three';
import { POSE, lf, PIN, snd, cam } from './act.js';
import { forearm } from './heal_arm.js';
import { syringe, SYR } from './medkit.js';
import { solve, rig, capsule, box, union } from '../weapons/hands.js';
import { curve } from '../weapons/anim.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), YA = V(0, 1, 0);
// Шприц в осях правой кисти: упор за указательным и средним, цилиндр проходит между ними, игла вперёд
const AX = V(-.02, -.10, -.995).normalize(), O0 = V(-.0185, -.0480, -.0980), MQ = Q().setFromUnitVectors(YA, AX), on = y => O0.clone().addScaledVector(AX, y), arr = v => [v.x, v.y, v.z];
let G = null; function grips(arms) {
  if (G) return G; const R = rig(arms.gl.Right, 'Right'), I = new THREE.Matrix4(), rod = union(capsule(on(.004), on(SYR.L), SYR.r), box(O0.x, O0.y, O0.z, .022, .0085, .0016, 0, .001)), f = (x, c) => ({ tip: V(O0.x + x, O0.y - .020, O0.z - .0105), dir: V(0, -.92, .38), starts: [[0, .6, 1.1, .5], [0, .9, .9, .4], [x > 0 ? -.1 : .1, .4, 1.3, .6]] });
  const mk = k => { const y = -SYR.back * (1 - k) - SYR.end * k, p = on(y - .0095); return solve(R, I, union(rod, capsule(on(y), on(0), .0045)), { thumb: { tip: p, dir: V(.35, -.55, -.35).normalize(), starts: [[.1, .8, .8, .5], [.3, 1.1, .6, .4], [-.1, .6, 1, .8], [.4, .7, .9, .9]] }, index: f(-.0180), middle: f(.0170), ring: [-.03, 1.02, 1.22, .74], pinky: [-.08, 1.10, 1.26, .78] }); };
  return G = { back: mk(0), mid: mk(.5), push: mk(1) };
}
export function shot(h, A, W) {
  const d = h.def, w = forearm(h, A, [.092, -.092, -.358], [.89, .20, -.41], [.38, .26, .89]), g = grips(A), F = h.F, R = d.R, ev = d.ev, S = h.sy = syringe(W.amb), u = S.userData, P = h.ctx.pts; h.props.add(S); h.te = 0; h.tp = { show: .16 };
  // место укола: верх предплечья ближе к локтю. Игла идёт справа сверху
  const y = h.L * .43, a = 1.05, nd = V(-.71, -.63, -.32).normalize(), eye = V(.05, -.50, .86), dir = arr(nd), palm = arr(eye), r = h.R(y, a), tip = arr(on(SYR.tip)), cp = arr(on(SYR.cap));
  const I = { dir: [-.2, -.75, -.6], palm: [-.8, .1, -.3] }, back = (t, k, f = {}) => R.push({ t, cyl: [y, a * 180 / Math.PI, r], dir, palm, h: tip, o: [nd.x * -k, nd.y * -k, nd.z * -k], ...f });
  // левая поднимается навстречу, щипком берёт колпачок, потом подставляет предплечье
  d.L.push({ t: 0, gun: 'L' }, { t: .04, gun: 'L' }); const LP = { dir: [.80, .22, -.56], palm: [.30, -.30, .90] }; w(.22, -.145, -.057, .010, LP.dir, LP.palm, { pre: true }); w(.50, -.125, .018, -.010, LP.dir, LP.palm, { stop: true }); w(.66, -.125, .018, -.010, LP.dir, LP.palm); w(.76, -.147, .022, -.006, [.78, .30, -.55], LP.palm); w(.90, -.135, -.015, .010, [.76, .10, -.62], [.45, -.20, .86]);
  w(1.16, .006, .004, .004); w(1.30, 0, 0, 0); w(1.345, -.004, -.010, -.004, undefined, undefined, { hit: 1.2 }); w(1.60, 0, -.003, 0); w(2.02, 0, 0, 0); w(2.20, -.004, -.022, .004); w(2.42, .006, .010, .004, [.88, .20, -.42], [.38, .20, .90]); w(2.80, -.10, -.36, .08, [.55, -.10, -.80], [.70, .10, .60]);
  d.fl.push([0, POSE.half], [.14, POSE.open, .12], [.46, POSE.reach, .16], [.60, h.H.pinL, .10], [.86, h.H.pinL], [.93, POSE.open, .05], [1.22, POSE.half, .2], [1.36, POSE.fistL, .10], [1.98, POSE.fistL], [2.22, POSE.open, .20], [2.46, POSE.half, .2]);
  // правая: подсумок, колпачок к левой, прицелиться, войти, дожать, вынуть по той же оси, отбросить
  const CP = { dir: [-.86, .30, -.42], palm: [.18, -.42, .88], h: cp, pt: 'lp' }; R.push({ t: 0, gun: 'R' }, { t: .08, gun: 'R' }, h.item === 'kit' ? { t: .18, pt: 'bagSy', dir: [.02, .72, -.69], palm: [-.10, -.68, -.72], h: arr(O0), fix: true, stop: true } : { t: .18, cam: [.20, -.42, -.22], ...I, stop: true });
  R.push({ t: .42, ...CP, o: [.050, -.035, .016] }, { t: .57, ...CP, stop: true }, { t: .68, ...CP }, { t: .78, ...CP, o: [.062, -.020, .030] }); R.push({ t: .94, cam: [.105, .005, -.330], dir: [-.84, -.12, -.52], palm: [.15, -.45, .88] }); back(1.10, .070); back(1.24, .044, { stop: true }); back(1.33, -.013, { hit: 1.1 }); back(1.42, -.015, { stop: true }); back(1.98, -.016, { stop: true }); back(2.12, .062); R.push({ t: 2.30, cam: [.200, .050, -.345], dir: [-.60, -.25, -.76], palm: [.35, -.60, .72] }, { t: 2.40, cam: [.235, -.050, -.350], dir: [-.20, -.10, -.97], palm: [-.10, -.90, .42] }, { t: 2.68, cam: [.24, -.46, -.2], ...I });
  d.fr.push([0, POSE.half], [.10, POSE.reach, .10], [.24, g.back, .12], [1.42, g.back], [1.68, g.mid, .24], [1.92, g.push, .22], [2.24, g.push], [2.36, POSE.open, .07], [2.46, POSE.loose, .14]);
  const plunge = [[0, 0], [.92, 0], [.98, .045], [1.44, .045], [1.90, 1], [9, 1]];
  h._held = (side, t, p, q) => {
    const T = t - (h.shift ?? 0); if (side === 'L') { (P.lp ??= V()).set(...lf(PIN)).applyQuaternion(q).add(p); if (T > h.t0 && !h.flicked) { const c = u.cap; if (!h.capP) { h.capP = c.position.clone().applyQuaternion(S.quaternion).add(S.position).sub(P.lp); h.capQ = S.quaternion.clone(); h.lq1 = q.clone().invert(); h.props.add(c); } const k = h._k ??= Q(); k.copy(q).multiply(h.lq1); c.position.copy(h.capP).applyQuaternion(k).add(P.lp); c.quaternion.copy(k).multiply(h.capQ); } return; }
    if (h.dropped) return; S.visible = T > h.t1; S.position.copy(O0).applyQuaternion(q).add(p); S.quaternion.copy(q).multiply(MQ); u.set(curve(plunge, T, h._pl ??= [0])[0]);
  };
  h.t0 = .70; h.t1 = .16; h.flick = () => { h.flicked = true; h._toss(u.cap, [-.7, .9, -.5], [14, 6, 9]); }; h.drop = () => { h.dropped = true; h._toss(S, [1.5, .5, -.5], [3, 9, 5]); };
  ev.push(snd(.06, 'cloth', .6), snd(.16, 'pouch', .8), snd(.60, 'cloth', .4), snd(.70, 'click', .7, { rate: 1.35 }), cam(.71, 1.6, 2, .14, -.04), [.87, 'flick'], snd(1.06, 'cloth', .6), snd(1.33, 'palm', .28), cam(1.34, 3.4, -1.6, .24, -.10), snd(1.38, 'pain', .30), snd(1.50, 'paper', .22, { rate: .7 }), [1.90, 'fix'], snd(1.92, 'click', .5, { rate: .8 }), snd(2.02, 'hexhale', .8, { lp: 2600 }), cam(2.04, -1.4, .8, -.10, -.03), [2.33, 'drop'], snd(2.40, 'cloth', .9));
  d.cam.push([0, 0, 0, 0], [.45, -4, 2.0, -.8], [.80, -4, 2.4, -1.0], [1.25, -8, 3.0, -1.6], [1.40, -10, 3.4, -2.0], [1.95, -8.5, 3.2, -1.6], [2.35, -4, 1.6, -.6], [2.80, 0, 0, 0]); h.T = 2.84;
}
