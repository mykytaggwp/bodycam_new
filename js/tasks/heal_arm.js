// ПЕРЕВЯЗКА РУКИ: левое предплечье перед грудью ладонью к себе, работает правая.
import * as THREE from 'three';
import { Frame, POSE, orient, PIN, ROLL, PACK, TUG, sleeveR, snd, cam } from './act.js';
import { Tourniquet, Dressing, wound } from './medkit.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = Math.PI / 180;
// Левое предплечье поднято перед грудью: поза плеча, система предплечья и ключ кисти относительно этой позы
export function forearm(h, A, P = [.050, -.050, -.352], dir0 = [.80, .40, -.45], palm0 = [.42, .36, .83]) {
  const d = h.def; h.lw = V(...P); h.lq0 = orient(V(...dir0), V(...palm0)); const sh = [-.03, -.07, -.072], po = [-.11, .61, -.98]; d.shLeft = [[.05, 0, 0, 0], [.40, ...sh], [99, ...sh]]; d.poLeft = [[.05, 0, 0, 0], [.40, ...po], [99, ...po]]; A.sh.Left.set(...sh); A.po.Left.set(...po); A.solve('Left', h.lw, h.lq0); const b = h.bone(A), u = V(0, 1, 0).applyQuaternion(b.q), F = h.F = new Frame(b.p, u); h.toLimb = b.q.clone().invert().multiply(F.q0);
  const n = V(1, 0, 0).applyQuaternion(h.toLimb), a0 = Math.atan2(n.z, n.x), S = sleeveR(A); h.R = (y, a) => S(y, a + a0); h.L = A.len.Left[1]; h.props.add(F.group);
  return (t, x, y, z, dir = dir0, palm = palm0, f = {}) => d.L.push({ t, cam: [P[0] + x, P[1] + y, P[2] + z], dir, palm, h: [0, 0, 0], ...f });
}
export function arm(h, A, W) {
  const d = h.def, amb = W.amb, w = forearm(h, A), { F, R, L } = h, yw = h.yw = L * .565, ys = L * .24, aw = h.aw = .42;
  h.mark = wound(R, yw, aw, amb); F.group.add(h.mark); if (h.tq) { h.T1 = new Tourniquet(R, ys, amb); h.tg = new THREE.Group(); h.tg.add(h.T1.g); h.grips.plate = h.T1.aw + .75; h.props.add(h.tg); }
  d.L.push({ t: 0, gun: 'L' }, { t: .04, gun: 'L' }); d.fl.push([0, POSE.half], [.14, POSE.open, .12]);
  w(.20, -.050, -.050, .020, [.72, .30, -.62], [.62, .10, .60]); w(.44, -.030, -.006, .012); d.fl.push([.42, POSE.half, .2]); let t = .44; d.cam.push([0, 0, 0, 0], [.45, -5, 3.0, -1.2]); d.R.push({ t: 0, gun: 'R' }, { t: .10, gun: 'R' });
  if (h.tq) t = tq(h, t, w); t = pack(h, t, w); t = wrap(h, t, w, h.tq ? 3 : 4); t = finish(h, t, w); h.T = t;
}
export function tq(h, t0, w) {
  const d = h.def, R = d.R, ys = h.T1.ys, t = x => t0 + (x - .44) * .88, pin = h.H.pin; d.ev.push(snd(.16, 'pouch', .8), snd(t(.40), 'tq', .9));
  // петля едет из подсумка к кончикам пальцев, потом через кисть к локтю
  const u = V(0, 1, 0).applyQuaternion(h.F.q0), al = k => [u.x * k, u.y * k, u.z * k], X = (a, x, y, z) => [a[0] + x, a[1] + y, a[2] + z]; d.tqT.push({ t: 0, o: [.20, -.40, .16], r: [30, -40, -20] }, { t: .26, o: [.20, -.40, .16], r: [30, -40, -20] }, { t: t(.54), o: X(al(.32), .010, -.020, .020), r: [8, -22, -6] }, { t: t(.66), o: al(.25), r: [0, -8, 0] }, { t: t(.90), o: al(0), r: [0, 0, 0], hit: 1.2 }, { t: 99, o: [0, 0, 0], r: [0, 0, 0] });
  // свобода петли, угол воротка, прижатая доля хвоста, подъём воротка, натянутость хвоста
  d.tqS.push([0, 1.34, 0, 0, 0, 0], [t(.98), 1.34, 0, 0, 0, 0], [t(1.08), 1.34, 0, 0, 0, 1], [t(1.14), 1.32, 0, 0, 0, 1], [t(1.24), 1.02, 0, 0, 0, 1], [t(1.30), 1.0, 0, 0, 0, 1], [t(1.46), 1, 0, 1, 0, 1], [t(1.60), 1, 0, 1, .004, 1], [t(1.66), 1, 0, 1, .004, 1], [t(1.86), .985, -270, 1, .004, 1], [t(2.08), .97, -540, 1, .004, 1], [t(2.16), .97, -540, 1, 0, 1], [99, .97, -540, 1, 0, 1]);
  R.push({ pre: h.item === 'kit', t: .28, cam: [.20, -.44, -.22], dir: [-.2, -.75, -.6], palm: [-.8, .1, -.3], stop: true }); const G = { dir: [-.72, .28, -.62], palm: [-.30, -.88, -.10], h: PIN }; R.push({ t: t(.48), pt: 'plate', ...G }, { t: t(.66), pt: 'plate', ...G }, { t: t(.90), pt: 'plate', ...G, stop: true });
  const Y = (a, dir, palm, f) => R.push({ t: t(a), pt: 'tail', dir, palm, h: TUG, ...f }), P0 = [-.86, -.12, .30]; Y(.99, [-.60, .05, -.80], P0, { o: [.045, .010, .03] }); Y(1.07, [-.56, .02, -.83], P0, { stop: true }); Y(1.13, [-.56, -.06, -.83], P0); Y(1.24, [-.50, .24, -.83], P0, { stop: true }); Y(1.29, [-.52, .18, -.83], P0); Y(1.38, [-.62, -.34, -.70], [-.50, -.80, .20]);
  d.fr.push([0, POSE.half], [.26, POSE.reach, .14], [.36, pin, .1], [t(.92), pin], [t(.99), POSE.reach, .07], [t(1.08), POSE.tug, .08], [t(1.33), POSE.tug], [t(1.42), POSE.reach, .08], [t(1.63), pin, .10]);
  const K = (a, k, f) => R.push({ t: t(a), pt: 'rod', dir: [-.62 + .08 * k, -.36, -.68 - .05 * k], palm: [-.30, -.84 + .06 * k, .16], h: PIN, ...f }); K(1.55, 0, { o: [.010, .035, .02] }); K(1.64, 0, { stop: true }); K(1.67, 0); K(1.76, 1); K(1.86, -1); K(1.96, 1); K(2.08, 0); K(2.16, 0, { stop: true });
  d.fr.push([t(2.16), pin], [t(2.26), POSE.open, .10]); w(t(.60), -.030, -.020, .045); w(t(.90), .045, .034, .005); w(t(1.10), .040, .030, 0); w(t(1.15), .038, .022, 0); w(t(1.25), .044, .052, -.004, [.78, .48, -.42], [.44, .30, .84]); w(t(1.45), .042, .030, .004); w(t(1.66), .042, .030, .004); w(t(1.95), .046, .036, .006, [.80, .42, -.42], [.42, .34, .84]); w(t(2.2), .040, .030, 0);
  d.fl.push([t(.52), POSE.slim, .14], [t(.84), POSE.slim], [t(1.05), POSE.half, .2], [t(1.24), POSE.fistL, .1], [t(1.45), POSE.half, .2], [t(1.64), POSE.half], [t(1.95), POSE.fistL, .3], [t(2.28), POSE.half, .25]);
  d.ev.push(snd(t(.90), 'cloth', .9), snd(t(1.18), 'tear', .5, { rate: .8 }), cam(t(1.22), 5, -4, .35, -.16), snd(t(1.40), 'tq', .6), snd(t(1.68), 'windlass'), snd(t(1.90), 'windlass'), cam(t(1.92), 2.5, 0, -.2, -.05), snd(t(2.15), 'click', 1), cam(t(2.15), -2, 1, .12, -.05)); d.cam.push([t(1.10), -6, 3.4, -1.6], [t(1.9), -8, 4, -2.0], [t(2.3), -6, 2.5, -1]); return t(2.20);
}
// Пакет: из подсумка ко рту, рывок, обёртка летит, рулон с подушкой ложится на рану
export function pack(h, t0, w) {
  const d = h.def, R = d.R, t = x => t0 + x * .90, H = h.H; h.tp = { show: t(.14), tear: t(.61), spit: t(.72), shed: t(.80), on: t(1.02) }; R.push(h.item === 'kit' ? { t: t(.15), pt: 'bagPack', dir: [-.50, -.30, -.81], palm: [-.45, -.80, .20], h: PACK, stop: true } : { t: t(.15), cam: [.19, -.40, -.22], dir: [-.2, -.75, -.6], palm: [-.8, .1, -.3], stop: true }); d.fr.push([t(.12), POSE.reach, .1], [t(.20), H.pack, .08], [t(.80), H.pack], [t(.92), H.roll, .10]);
  const M = (a, x, y, z, dir, palm, f) => R.push({ t: t(a), cam: [x, y, z], dir, palm, h: PACK, ...f }); M(.30, .085, -.125, -.285, [-.66, .52, -.54], [-.50, -.30, .40]); M(.47, .022, -.078, -.188, [-.92, .34, .10], [-.24, -.86, -.30], { stop: true }); M(.56, .018, -.074, -.180, [-.93, .32, .12], [-.24, -.86, -.30]); M(.68, .070, -.105, -.310, [-.84, .20, -.50], [-.25, -.94, -.05]); M(.80, .055, -.090, -.330, [-.74, .10, -.66], [-.28, -.90, -.25]);
  d.ev.push(snd(t(.10), 'pouch', .8), snd(t(.30), 'paper', .6), cam(t(.50), -3, 0, 0, -.03), snd(t(.60), 'tear', 1), cam(t(.61), 7, 5, -.5, .10), [t(.61), 'tear'], [t(.72), 'spit'], [t(.80), 'shed']); w(t(.30), .010, .006, .004); w(t(.62), .004, .010, .010); w(t(.90), .020, .014, 0); d.cam.push([t(.45), -2, .5, 0], [t(.60), -3, .5, .4], [t(.80), -5, 1.5, -.6], [t(1.1), -7, 2.8, -1.2]); return t(1.02);
}
// Бинт: рулон обходит руку, за предплечьем кисть отпускает его сверху и ловит снизу
export function wrap(h, t0, w, N) {
  const d = h.def, R = d.R, H = h.H, aw = h.aw, y0 = h.yw - .012 * (N - 1) / 2 - .004, B = h.B = new Dressing(h.R, { yw: h.yw, aw, a0: aw - .30, y0, N, pitch: .0125 }, h.g.weapon.amb); h.F.group.add(B.g); B.g.visible = false; const DG = 180 / Math.PI, a0 = B.a0 * DG, aw1 = aw * DG, end = a0 + N * 360, tau = i => i === 0 ? .47 : .425, G = d.lay; let t = t0;
  const over = [[-20, [-.55, .52, -.65], [-.55, -.35, -.65]], [60, [-.62, .02, -.78], [-.22, -.93, -.12]], [135, [-.50, -.46, -.72], [-.12, -.80, .58]]], K = (t, a, dir, palm, f) => R.push({ t, pt: 'roll', dir, palm, h: ROLL, ...f });
  // подушка прижата к ране
  K(t0, aw1, [-.60, .10, -.78], [-.32, -.82, -.45], { stop: true, hit: 1.2 }); K(t0 + .13, aw1, [-.60, .10, -.78], [-.32, -.82, -.45], { stop: true }); G.push([0, aw1, 0], [t0, aw1, 0], [t0 + .13, aw1, 0]); d.ev.push(snd(t0, 'palm', .5), cam(t0 + .01, 2.5, -1.5, .15, -.06), [t0 + .05, 'blood']); t = t0 + .13; const tin = t;
  for (let i = 0; ; i++) {
    const T = tau(i), b = i * 360, at = f => t + T * f; const put = (f, a, gap) => { if (b + a < end) { G.push([at(f), b + a, gap]); return true; } return false; };
    if (i) { K(at(0), 0, ...over[0].slice(1)); } if (!put(i ? .20 : .16, 60, .024)) { h.tl = at(.20); break; } K(at(.20), 0, ...over[1].slice(1)); put(.37, 128, .020); K(at(.37), 0, ...over[2].slice(1)); d.fr.push([at(.37), i ? H.rollS : H.roll], [at(.46), POSE.reach, .06]);
    R.push({ t: at(.48), cyl: [h.yw + .02, 80, .118], dir: [-.62, -.10, -.76], palm: [-.30, -.88, -.10] }, { t: at(.575), cyl: [h.yw + .030, 10, .140], dir: [-.72, .08, -.68], palm: [-.62, -.30, -.60] }, { t: at(.665), cyl: [h.yw + .015, -52, .128], dir: [-.72, .22, -.65], palm: [-.42, .72, -.30] }); put(.56, 195, .030); put(.72, 238, .022);
    K(at(.76), 0, [-.64, .42, -.64], [-.05, .90, .35]); d.fr.push([at(.62), POSE.reach], [at(.76), H.rollS, .07]); K(at(.87), 0, [-.70, .28, -.66], [-.40, .82, .10]); if (!put(.87, 292, .026)) { h.tl = at(.87); break; }
    w(at(.05), .026, .030, .000, [.80, .40, -.45], [.42, .36, .83]); w(at(.35), .018, .024, -.008, [.80, .42, -.42], [.50, .22, .83]); w(at(.60), .022, .042, -.006, [.80, .42, -.42], [.52, .16, .83]); w(at(.88), .032, .032, .006, [.80, .38, -.46], [.34, .50, .80]); d.ev.push(snd(at(.10), 'wrap'), cam(at(.88), 1.6, -1.2, i % 2 ? .14 : -.10, -.04)); if (!put(1, 340, .030)) { h.tl = at(1); break; } t = at(1);
  }
  const te = h.te = h.tl + .10; G.push([te, end, .004]); K(te, 0, [-.60, .30, -.74], [-.42, -.55, -.70], { stop: true }); h.tin = tin; return te;
}
// Конец бинта прижат, ладонь обжимает повязку, раненая рука проверяет кулак
export function finish(h, t0, w) {
  const d = h.def, R = d.R, t = x => t0 + x * .76, y = h.yw, C = [-.006, -.026, -.075]; R.push({ t: t(.10), cyl: [y, -10, .085], dir: [-.60, .30, -.74], palm: [-.42, -.55, -.70] }, { t: t(.20), cyl: [y, 32, .068], dir: [-.60, .10, -.78], palm: [-.34, -.80, -.48], h: C, hit: 1.3 }, { t: t(.38), cyl: [y, 40, .066], dir: [-.62, .06, -.78], palm: [-.32, -.84, -.42], h: C, stop: true }, { t: t(.52), cam: [.13, -.15, -.29], dir: [-.55, .10, -.80], palm: [-.50, -.70, -.20] }, { t: t(.78), cam: [.24, -.46, -.2], dir: [-.2, -.75, -.6], palm: [-.8, .1, -.3] });
  d.fr.push([t(0), h.H.rollS], [t(.12), POSE.flat, .1], [t(.24), POSE.cup, .1], [t(.38), POSE.cup], [t(.52), POSE.loose, .12]); w(t(.10), .024, .030, 0); w(t(.22), .018, .020, -.006); w(t(.38), .020, .028, 0); w(t(.62), .008, .040, .006, [.76, .50, -.41], [.30, .28, .91]); w(t(.78), .010, .036, .004, [.78, .46, -.42], [.42, .30, .85]); d.fl.push([t(0), POSE.half, .1], [t(.36), POSE.half], [t(.56), POSE.fistL, .18], [t(.68), POSE.fistL], [t(.84), POSE.open, .15]); w(t(1.02), -.10, -.36, .08, [.55, -.10, -.80], [.70, .10, .60]);
  d.ev.push(snd(t(.20), 'palm', .6), cam(t(.21), 2.2, -1.2, .12, -.06), [t(.30), 'fix'], snd(t(.40), 'hexhale', .8, { lp: 2600 }), snd(t(.56), 'cloth', .5), snd(t(.86), 'cloth', .9)); d.cam.push([t(.2), -8, 2.6, -1], [t(.60), -5, 3.0, -1.2], [t(.95), 0, 0, 0]); return t(.88);
}
