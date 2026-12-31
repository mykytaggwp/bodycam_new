// ОДЕЖДА ПЕРСОНАЖЕЙ: из гладкой модели делает ткань. Штаны и рукава свободнее, у колен, щиколоток, локтей и на поясе лежат складки.
// Считается один раз при загрузке в позе привязки скелета, в игре не стоит ничего.
import * as THREE from 'three';
import { clamp, smooth, lerp, mulberry } from '../util.js';
import { subdivide, weldNormals } from '../weapons/arms_geo.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const CLOTH = /Outfit|pants|tee|jeans/i, LOOSE = /jeans|Oversized/i;
const wave = u => Math.exp(-u * u) - .62 * Math.exp(-((u - 1.5) ** 2)) - .3 * Math.exp(-((u + 1.6) ** 2));   // гребень складки и впадины по бокам
const seedOf = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

export function drape(asset) {
  const root = asset.gltf.scene, cloth = []; let skin = null, boots = null; root.traverse(m => { if (!m.isSkinnedMesh) return; skin ??= m; if (/Boot shafts/i.test(m.material.name)) boots = m; if (CLOTH.test(m.material.name)) cloth.push(m); }); if (!skin || !cloth.length) return;
  const B = {}; skin.skeleton.bones.forEach((b, i) => { B[b.name] = V().setFromMatrixPosition(new THREE.Matrix4().copy(skin.skeleton.boneInverses[i]).invert()); }); if (!B.LeftUpLeg || !B.LeftFoot || !B.LeftHand) return;
  const U = (B.LeftUpLeg.distanceTo(B.LeftLeg) + B.LeftLeg.distanceTo(B.LeftFoot)) / .86, R = mulberry(seedOf(asset.n ?? asset.voice ?? 'x')), r = (a, b) => a + (b - a) * R();   // U: единиц модели в метре
  // цепочки: нога и рука. e1 смотрит вперёд, от него считается угол вокруг оси
  const chain = (a, b, c) => { const A = B[a], K = B[b], F = B[c], u1 = K.clone().sub(A), u2 = F.clone().sub(K), l1 = u1.length(), l2 = u2.length(); return { A, K, u1: u1.normalize(), u2: u2.normalize(), l1, l2, folds: [] }; };
  const at = (C, p, out) => { const a2 = out.q.copy(p).sub(C.K).dot(C.u2); if (a2 > 0) { out.t = C.l1 + a2; out.q.addScaledVector(C.u2, -a2); out.u = C.u2; } else { const a1 = out.q.copy(p).sub(C.A).dot(C.u1); out.t = a1; out.q.addScaledVector(C.u1, -a1); out.u = C.u1; } const f = out.e1.set(0, 0, 1).addScaledVector(out.u, -out.u.z).normalize(), s = out.e2.crossVectors(out.u, f); out.ph = Math.atan2(out.q.dot(s), out.q.dot(f)); return out; };
  const tmp = { q: V(), e1: V(), e2: V(), t: 0, ph: 0, u: null }, p = V(), n = V();
  const C = { lLeg: chain('LeftUpLeg', 'LeftLeg', 'LeftFoot'), rLeg: chain('RightUpLeg', 'RightLeg', 'RightFoot'), lArm: chain('LeftArm', 'LeftForeArm', 'LeftHand'), rArm: chain('RightArm', 'RightForeArm', 'RightHand') };
  // верх голенища: штаны заправлены и напускаются над ним. Остальные носят штаны поверх ботинок
  const tuck = boots && cloth.some(m => /Fatigue|Cargo/i.test(m.material.name)); for (const k of ['lLeg', 'rLeg']) { const c = C[k]; c.top = c.l1 + c.l2; if (tuck) { const P = boots.geometry.attributes.position; let m = 1e9; for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); if ((p.x > 0) !== (c.A.x > 0)) continue; m = Math.min(m, at(c, p, tmp).t); } if (m < 1e9) { c.boot = true; c.top = m; } } }
  const add = (c, t, w, A, sl, a, aw) => c.folds.push({ t, w: w * U, A: A * U, sl: sl * U, a, aw });
  for (const k of ['lLeg', 'rLeg']) {
    const c = C[k], K = c.l1, E = c.top, inn = c.A.x > 0 ? -Math.PI / 2 : Math.PI / 2;
    for (let i = 0; i < 8; i++) add(c, K + r(-.075, .075) * U, r(.006, .011), r(.0045, .0095), r(-.03, .03), Math.PI + r(-.7, .7), r(.7, 1.3));   // под коленом
    for (let i = 0; i < 5; i++) add(c, K + (R() < .5 ? r(-.12, -.035) : r(.04, .13)) * U, r(.007, .012), r(.002, .0045), r(-.05, .05), r(-1, 1), r(.45, .9));
    for (let i = 0; i < 11; i++) add(c, E + r(-.19, c.boot ? -.012 : .05) * U, r(.0060, .011), r(.0045, .0105), r(-.05, .05), r(0, 6.28), r(.7, 1.9));   // гармошка над ботинком
    for (let i = 0; i < 9; i++) add(c, r(.10, K / U - .12) * U, r(.007, .014), r(.0022, .0052), (R() < .5 ? -1 : 1) * r(.04, .12), r(0, 6.28), r(.35, .85));
    for (let i = 0; i < 5; i++) add(c, r(.035, .13) * U, r(.007, .011), r(.0025, .005), r(.02, .07) * (c.A.x > 0 ? 1 : -1), inn + r(-.8, .8), r(.5, .9));
  }
  for (const k of ['lArm', 'rArm']) {
    const c = C[k], K = c.l1, E = c.l1 + c.l2;
    for (let i = 0; i < 9; i++) add(c, K + r(-.065, .065) * U, r(.005, .009), r(.0035, .0072), r(-.035, .035), r(-1.1, 1.1), r(.6, 1.2));
    for (let i = 0; i < 8; i++) add(c, E - r(.025, .13) * U, r(.005, .009), r(.0018, .0045), r(-.04, .04), r(0, 6.28), r(.6, 1.6));
    for (let i = 0; i < 8; i++) add(c, r(.03, K / U - .06) * U, r(.006, .012), r(.0015, .0040), (R() < .5 ? -1 : 1) * r(.03, .10), r(0, 6.28), r(.4, .9));
  }
  // корпус: складки у пояса и от подмышек. t: высота, угол вокруг позвоночника
  const T = { folds: [], z: (B.Hips.z + B.Spine2.z) / 2, y0: B.Hips.y, y1: B.Neck.y }, H = T.y1 - T.y0; for (let i = 0; i < 13; i++) add(T, T.y0 + r(.0, .24) * U, r(.007, .013), r(.0035, .0080), r(-.05, .05), r(0, 6.28), r(.35, .85)); for (let i = 0; i < 8; i++) { const s = R() < .5 ? -1 : 1; add(T, T.y0 + H * r(.5, .85), r(.008, .014), r(.0018, .0040), s * r(.06, .16), s * r(.7, 2.4), r(.3, .6)); }
  const sum = (F, t, ph) => { let d = 0; for (const f of F) { let da = ph - f.a; da = Math.atan2(Math.sin(da), Math.cos(da)); const u = (t - f.t - f.sl * Math.sin(da)) / f.w; if (u > 4 || u < -4) continue; d += f.A * Math.exp(-((da / f.aw) ** 2)) * wave(u); } return d; };
  for (const m of cloth) {
    let g = m.geometry; const name = m.material.name, k = LOOSE.test(name) ? .75 : 1; g.computeBoundingBox(); const I = g.index; if (!I) continue;
    // шаг сетки: редкую делим, иначе складкам не на чем лечь
    { const P = g.attributes.position, a = V(), b = V(); let s = 0, c = 0; for (let i = 0; i < I.count; i += 3 * 7) { a.fromBufferAttribute(P, I.getX(i)); b.fromBufferAttribute(P, I.getX(i + 1)); s += a.distanceTo(b); c++; } const e = s / c / U; const uv = g.attributes.uv; if (e > .0235 && uv) g = subdivide(g, .5); if (e > .045 && uv) g = subdivide(g, .5); if (g === m.geometry) { g = g.clone(); } }
    const P = g.attributes.position, N = g.attributes.normal, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, bones = m.skeleton.bones, kind = bones.map(b => /^(Left|Right)(UpLeg|Leg|Foot|Toe)/.test(b.name) ? (b.name[0] === 'L' ? 1 : 2) : /^(Left|Right)(Arm|ForeArm|Hand)/.test(b.name) ? (b.name[0] === 'L' ? 3 : 4) : 0), N0 = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { n.fromBufferAttribute(N, i).normalize(); N0.set([n.x, n.y, n.z], i * 3); } if (N.array.constructor !== Float32Array) g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N0), 3)); const pos = new Float32Array(P.count * 3);
    weldNormals(g); const W = g.attributes.normal, names = [null, 'lLeg', 'rLeg', 'lArm', 'rArm'];
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); n.fromBufferAttribute(W, i); const w = [0, 0, 0, 0, 0]; for (let q = 0; q < 4; q++) w[kind[SI.getComponent(i, q)]] += SW.getComponent(i, q); let b = 0; for (let q = 1; q < 5; q++) if (w[q] > w[b]) b = q; let d = 0;
      if (b === 0) { const t = p.y, ph = Math.atan2(p.x, p.z - T.z), f = smooth(T.y0 - .06 * U, T.y0 + .02 * U, t) * smooth(T.y1 + .01 * U, T.y1 - .09 * U, t) * smooth(.5, .8, w[0]) * (asset.vest ? .12 : 1); d = (sum(T.folds, t, ph) + .0035 * U) * f; }
      else { const c = C[names[b]], leg = b < 3, o = at(c, p, tmp), f = smooth(.55, .9, w[b]) * (leg ? smooth(.02 * U, .10 * U, o.t) : smooth(.0, .05 * U, o.t)), E = leg ? c.top : c.l1 + c.l2, end = leg ? (c.boot ? smooth(E + .004 * U, E - .022 * U, o.t) : 1) : smooth(E - .004 * U, E - .035 * U, o.t);
        const blouse = leg && c.boot ? .013 * U * Math.exp(-(((o.t - (E - .045 * U)) / (.035 * U)) ** 2)) * (.8 + .35 * Math.sin(o.ph * 3 + c.A.x * 40)) : 0, base = leg ? lerp(.0035, .0115, smooth(c.l1 * .25, c.l1 + c.l2 * .45, o.t)) * U : .0045 * U; d = ((sum(c.folds, o.t, o.ph) + base) * f + blouse) * end; }
      d *= k; pos[i * 3] = p.x + n.x * d; pos[i * 3 + 1] = p.y + n.y * d; pos[i * 3 + 2] = p.z + n.z * d;
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); weldNormals(g); for (let i = 0; i < W.count; i++) { n.set(W.getX(i) + N0[i * 3] * .28, W.getY(i) + N0[i * 3 + 1] * .28, W.getZ(i) + N0[i * 3 + 2] * .28).normalize(); W.setXYZ(i, n.x, n.y, n.z); } g.boundingBox = null; g.boundingSphere = null; m.geometry = g;
  }
}
