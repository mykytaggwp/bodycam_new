// ЖИВОЕ ЛИЦО: глаза следят за целью короткими скачками, веки моргают и щурятся от фонаря, рот двигается под собственную речь.
import * as THREE from 'three';
import { clamp, damp, rand } from '../util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1, 0, 0), Y = V(0, 1, 0);
// Мерки век в позе привязки: центр глаза, радиус, углы верхнего и нижнего края
export function lids(gltf) {
  const M = []; gltf.scene.traverse(m => { if (m.isSkinnedMesh) M.push(m); }); const e = M.find(m => /^Eyes/.test(m.material.name)), sk = M[0]?.skeleton; if (!e || !sk) return null; const i = sk.bones.findIndex(b => b.name === 'LeftEye'); if (i < 0) return null; const C = V().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert()), P = e.geometry.attributes.position; let R = 0, n = 0;
  for (let k = 0; k < P.count; k++) if (P.getX(k) > 0 && P.getZ(k) > C.z) { R += Math.hypot(P.getX(k) - C.x, P.getY(k) - C.y, P.getZ(k) - C.z); n++; } R /= n; const A = []; for (const m of M) if (/^Skin$/.test(m.material.name) && m.name !== 'FaceBridge') { const Q = m.geometry.attributes.position; for (let k = 0; k < Q.count; k++) { const x = Q.getX(k) - C.x, y = Q.getY(k) - C.y, z = Q.getZ(k) - C.z, r = Math.hypot(x, y, z) / R; if (Math.abs(x) < .0045 && z > 0 && r > .97 && r < 1.19) A.push(Math.atan2(y, z)); } }
  A.sort((a, b) => a - b); let g = 0, lo = -.40, up = .06; for (let k = 1; k < A.length; k++) if (A[k] > -.35 && A[k - 1] < .1 && A[k] - A[k - 1] > g) { g = A[k] - A[k - 1]; lo = A[k - 1]; up = A[k]; } if (g < .2 || g > .9) { lo = -.40; up = .08; } return { eye: [C.x, C.y, C.z, R], lid: [up, lo, lo + (up - lo) * .35, R * .93] };
}
export class Face {
  constructor(ch) { const b = ch.b; this.ch = ch; this.u = ch.blink; this.e = [b.LeftEye, b.RightEye].map(q => ({ b: q, q0: q.quaternion.clone() })); this.jaw = b.Jaw; this.j0 = b.Jaw.quaternion.clone(); this.y = this.p = this.gy = this.gp = 0; this.nx = 0; this.bt = rand(.5, 4); this.bk = 0; this.a = 0; this.t = rand(9); this.sq = 0; this.wide = 0; }
  // o: look (точка в мире или null), talk 0..1, wide 0..1 (настороже), squint 0..1, pain 0..1, shut 0..1
  update(dt, o) {
    const c = this.ch, H = c.b.Head; this.t += dt; const l = this._l ??= V(); let wy = 0, wp = -.03; if (o.look) { H.worldToLocal(l.copy(o.look)); const e = this.e[0].b.position; l.y -= e.y; l.z -= e.z; wy = clamp(Math.atan2(l.x, Math.max(.05, l.z)), -.62, .62); wp = clamp(Math.atan2(l.y, Math.hypot(l.x, l.z)), -.40, .36); }
    if ((this.nx -= dt) < 0) { const k = o.look ? .035 : .24; this.oy = rand(-k, k); this.op = rand(-k, k) * .45; this.nx = o.look ? rand(.25, 1.1) : rand(.5, 2.4); if (!o.look && Math.random() < .3 && this.bt > .3) this.bt = .02; } this.y = damp(this.y, wy + (this.oy ?? 0), 34, dt); this.p = damp(this.p, wp + (this.op ?? 0), 34, dt);
    const q = this._q ??= new THREE.Quaternion(), r = this._r ??= new THREE.Quaternion(); for (const e of this.e) { q.setFromAxisAngle(Y, this.y).multiply(r.setFromAxisAngle(X, -this.p)); e.b.quaternion.copy(q).multiply(e.q0); e.b.updateMatrixWorld(true); }
    // веки: моргание 0,17 с, верхнее веко чуть следует за взглядом
    if ((this.bt -= dt) < 0) { this.bk = 1; this.bt = Math.random() < .16 ? .24 : rand(1.6, 5.2) * (1 - .45 * (o.wide ?? 0)); } let bl = 0; if (this.bk > 0) { this.bk = Math.max(0, this.bk - dt / .17); const k = 1 - this.bk; bl = k < .35 ? k / .35 : 1 - (k - .35) / .65; } this.sq = damp(this.sq, Math.max((o.squint ?? 0) * .42, (o.pain ?? 0) * .85, o.shut ?? 0), 16, dt); this.wide = damp(this.wide, o.wide ?? 0, 5, dt); this.u.value = clamp(Math.max(bl, this.sq) - (1 - Math.max(bl, this.sq)) * (this.wide * .30 + this.p * .55 + .10), -.6, 1);
    const br = Math.max(0, Math.sin(this.t * (o.wide ? 5.2 : 2.1))) * (o.wide ?? 0) * .035; this.a = damp(this.a, (o.talk ?? 0) * .24 + (o.pain ?? 0) * .20 + br, 26, dt); this.jaw.quaternion.setFromAxisAngle(X, this.a).multiply(this.j0); this.jaw.updateMatrixWorld(true);
  }
  // Лицо обмякло: веки приоткрыты, челюсть отвисла, взгляд пустой
  die() { if (this.dead) return; this.dead = true; this.u.value = Math.random() < .3 ? .92 : rand(.05, .5); const q = new THREE.Quaternion(), r = new THREE.Quaternion(), y = rand(-.2, .2), p = rand(-.05, .22); for (const e of this.e) e.b.quaternion.copy(q.setFromAxisAngle(Y, y).multiply(r.setFromAxisAngle(X, -p))).multiply(e.q0); this.jaw.quaternion.setFromAxisAngle(X, rand(.07, .17)).multiply(this.j0); }
}
