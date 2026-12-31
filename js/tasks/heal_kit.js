// АПТЕЧКА: сумка поднимается к груди, левая держит край, правая ведёт молнию, откидывает крышку и берёт из резинок то, что нужно дальше.
import { POSE, PIN, lf, snd, cam } from './act.js';
import { medbag, syringe } from './medkit.js';
import { curve, rot } from '../weapons/anim.js';
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// Всё, что уже расписано для бинта, сдвигается на K секунд, а подсумок заменяется сумкой
export function kit(h, W) {
  const d = h.def, K = .86, X = { arm: .115, leg: -.120, body: .125 }[h.part], u = h.bag = medbag(W.amb), U = u.userData; h.props.add(u);
  // что лежит под правой резинкой: перевязочный пакет или шприц
  let item = U.pack; if (h.sy) { item = syringe(W.amb); item.position.set(...SY); u.add(item); U.pack.visible = false; }
  for (const k in d) d[k] = d[k].filter(r => !(Array.isArray(r) ? false : r.pre)).map(r => { if (Array.isArray(r)) return [r[0] === 0 && k !== 'ev' ? 0 : r[0] + K, ...r.slice(1)]; return r.gun ? r : { ...r, t: r.t === 0 ? 0 : r.t + K }; }); for (const k in h.tp) if (typeof h.tp[k] === 'number') h.tp[k] += K; for (const k of ['te', 'T']) h[k] += K; h.shift = K; for (const k of ['fl', 'fr', 'limb', 'cam', 'shLeft', 'poLeft']) if (d[k]) d[k].splice(1, 0, [K * .96, ...d[k][0].slice(1)].filter((v, i) => k[0] !== 'f' || i < 2)); if (d.fl[1]) d.fl.splice(1, 1); if (d.fr[1]) d.fr.splice(1, 1);
  const show = h.tp.show, tqT = K + .30, B = [[0, .070, -.52, -.30, -30], [.36, .030, -.098, -.345, -36], [.95, .030, -.100, -.345, -38], ...(h.sy ? [[show + .05, .030, -.104, -.345, -38], [show + .30, .030, -.42, -.32, -50]] : [[K + .34, .030, -.104, -.345, -38], [K + .62, X, -.262, -.350, -46], [show - .30, X, -.262, -.350, -46], [show - .04, X, -.205, -.350, -46], [show + .12, X, -.205, -.350, -46], [show + .42, X * 1.2, -.42, -.32, -50]]), [99, X * 1.2, -.60, -.32, -50]], Z = [[0, 0], [.44, 0], [.62, 1], [99, 1]], O = [[0, 0], [.69, 0], [.86, 150], [.92, 142], [99, 144]];
  // точки сумки: язычок молнии едет по верхнему краю, край крышки описывает дугу, вещи лежат на своих местах
  const v = V(), q = new THREE.Quaternion(), pt = (n, x, y, z) => { const P = h.ctx.pts[n] ??= V(); P.set(x, y, z).applyQuaternion(u.quaternion).add(u.position); return P; }; h.bagTick = t => {
    const b = curve(B, t, h._kb ??= [0, 0, 0, 0]), z = curve(Z, t, h._kz ??= [0])[0], o = curve(O, t, h._ko ??= [0])[0] * Math.PI / 180, jx = h.ctx.sway; u.position.set(b[0] + jx.x, b[1] + jx.y, b[2] + jx.z); u.quaternion.copy(rot(b[3], 0, 0)); U.lid.rotation.x = o; U.lid.position.z = .0145; const zx = (z - .5) * (U.W - .030); U.tab.position.set(zx, U.H / 2 + .001, .014 + .006 * Math.sin(z * Math.PI)); U.tab.visible = o < .2;
    pt('zip', zx, U.H / 2 + .020, .014); v.set(.052, U.H, .012).applyQuaternion(q.setFromAxisAngle(XA, o)); pt('lid', v.x, v.y - U.H / 2, v.z + .0145); pt('bagTq', -.043, .040, .042); pt('bagPack', .044, .056, .050); if (h.sy) pt('bagSy', ...SY); pt('edge2', -U.W / 2 + .010, -.012, -.022); const open = o > .3; U.tq.visible = open && t < (h.tq ? tqT : 99); item.visible = open && t < show; U.pack2.visible = open; h.tqOn = tqT;
  };
  const { R, L } = d, P = (a, n, dir, palm, f) => R.push({ t: a, pt: n, dir, palm, h: PIN, ...f }); P(.33, 'zip', [-.80, .16, -.58], [-.30, -.84, -.45], { o: [.03, .02, .04] }); P(.43, 'zip', [-.84, .10, -.53], [-.26, -.80, -.54], { stop: true }); P(.62, 'zip', [-.72, .14, -.68], [-.36, -.80, -.48], { stop: true }); P(.69, 'lid', [-.70, .02, -.71], [-.34, -.84, -.42], { stop: true }); P(.80, 'lid', [-.70, -.30, -.65], [-.40, -.82, .30]); P(.88, 'lid', [-.72, -.40, -.56], [-.40, -.80, .40]);
  d.fr.push([.30, POSE.reach, .14], [.43, h.H.pin, .08], [.80, h.H.pin], [.92, POSE.reach, .08]); if (h.tq) { R.push({ t: K + .16, pt: 'bagTq', dir: [-.74, -.02, -.67], palm: [-.30, -.88, -.36], h: PIN, o: [.012, .030, .020] }, { t: K + .285, pt: 'bagTq', dir: [-.74, -.02, -.67], palm: [-.30, -.88, -.36], h: PIN, stop: true }); d.fr.push([K + .29, h.H.pin, .08]); }
  const Le = (t, f) => L.push({ t, pt: 'edge2', dir: [.74, .16, -.65], palm: [.42, .45, .79], h: lf([-.004, -.012, -.074]), ...f }); Le(.36, { stop: true }); Le(.95, { stop: true }); if (h.sy) Le(1.12, { stop: true }); d.fl.push([.26, POSE.reach, .14], [.38, POSE.hug, .10], [h.sy ? 1.10 : .98, POSE.hug], [h.sy ? 1.20 : 1.12, POSE.open, .10]); d.cam.push([.36, -9, 0, 0], [.80, -12, .6, 0]); d.cam.sort((a, b) => a[0] - b[0]);
  d.ev.push(snd(.06, 'kit', 1), snd(.44, 'tear', .45, { rate: .62 }), snd(.72, 'cloth', 1), cam(.84, -2.2, .6, .10, -.06), snd(.85, 'gear', .6));
}
const XA = V(1, 0, 0), SY = [.050, -.042, .038];
