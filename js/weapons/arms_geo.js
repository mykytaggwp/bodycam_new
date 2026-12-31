// ГЕОМЕТРИЯ РУКАВА: складки от физики ткани, три позы локтя. Деление сетки и общие нормали нужны и одежде врагов.
import * as THREE from 'three';
import { smooth, lerp } from '../util.js';
import { sleeveData } from './glove.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// Деление каждого треугольника на четыре с выравниванием по нормалям (фонг-тесселяция): силуэт становится гладким
export function subdivide(g, k = .62) {
  const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, I = g.index.array, p = Array.from(P.array), n = [], t = T ? [] : null, si = [], sw = [], idx = [], map = new Map();
  for (let i = 0; i < P.count; i++) { p[i * 3] = P.getX(i); p[i * 3 + 1] = P.getY(i); p[i * 3 + 2] = P.getZ(i); const l = Math.hypot(N.getX(i), N.getY(i), N.getZ(i)) || 1; n.push(N.getX(i) / l, N.getY(i) / l, N.getZ(i) / l); if (t) t.push(T.getX(i), T.getY(i)); for (let q = 0; q < 4; q++) { si.push(SI.getComponent(i, q)); sw.push(SW.getComponent(i, q)); } } p.length = P.count * 3;
  const mid = (a, b) => { const key = a < b ? a * 1e6 + b : b * 1e6 + a, h = map.get(key); if (h !== undefined) return h; const id = p.length / 3, m = [0, 1, 2].map(i => (p[a * 3 + i] + p[b * 3 + i]) / 2), o = [0, 0, 0]; for (const v of [a, b]) { let d = 0; for (let i = 0; i < 3; i++) d += (m[i] - p[v * 3 + i]) * n[v * 3 + i]; for (let i = 0; i < 3; i++) o[i] += (m[i] - d * n[v * 3 + i]) / 2; }
    for (let i = 0; i < 3; i++) p.push(lerp(m[i], o[i], k)); const q = [0, 1, 2].map(i => n[a * 3 + i] + n[b * 3 + i]), l = Math.hypot(...q) || 1; n.push(q[0] / l, q[1] / l, q[2] / l); if (t) t.push((t[a * 2] + t[b * 2]) / 2, (t[a * 2 + 1] + t[b * 2 + 1]) / 2);
    const w = new Map(); for (const v of [a, b]) for (let i = 0; i < 4; i++) if (sw[v * 4 + i] > 0) w.set(si[v * 4 + i], (w.get(si[v * 4 + i]) ?? 0) + sw[v * 4 + i] / 2); const s = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), S = s.reduce((x, y) => x + y[1], 0) || 1; for (let i = 0; i < 4; i++) { si.push(s[i]?.[0] ?? 0); sw.push((s[i]?.[1] ?? 0) / S); } map.set(key, id); return id; };
  for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]], x = mid(a, b), y = mid(b, c), z = mid(c, a); idx.push(a, x, z, x, b, y, z, y, c, x, y, z); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); G.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); if (t) G.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(t), 2)); G.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(si), 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(sw), 4)); G.setIndex(idx); return G;
}
// Нормали с учётом совпадающих вершин на швах развёртки
export function weldNormals(g) {
  const P = g.attributes.position, I = g.index.array, key = i => `${Math.round(P.getX(i) * 2e4)},${Math.round(P.getY(i) * 2e4)},${Math.round(P.getZ(i) * 2e4)}`, m = new Map(), id = new Int32Array(P.count), acc = []; for (let i = 0; i < P.count; i++) { const k = key(i); let j = m.get(k); if (j === undefined) { j = acc.length; m.set(k, j); acc.push(V()); } id[i] = j; }
  const a = V(), b = V(), c = V(); for (let i = 0; i < I.length; i += 3) { a.fromBufferAttribute(P, I[i]); b.fromBufferAttribute(P, I[i + 1]).sub(a); c.fromBufferAttribute(P, I[i + 2]).sub(a); b.cross(c); for (let q = 0; q < 3; q++) acc[id[I[i + q]]].add(b); } for (const v of acc) v.normalize(); const N = g.attributes.normal; for (let i = 0; i < P.count; i++) { const v = acc[id[i]]; N.setXYZ(i, v.x, v.y, v.z); } N.needsUpdate = true;
}
/* ---------- рукав ---------- */
// Ткань посчитана заранее при трёх углах локтя (tools/glove/cloth.py). Здесь каждая форма переводится в позу привязки скелета, поэтому кости рукава и IK прежние.
// frame: оси кости по её направлению и нормали плоскости локтя; roll: поправка костей из Arms._learn
export function sleeve(sk, bind, len, roll, frame) {
  const D = sleeveData(), n = D.n, N = n * 2, M4 = () => new THREE.Matrix4(), pos = [0, 1, 2].map(() => new Float32Array(N * 3)), nor = [0, 1, 2].map(() => new Int8Array(N * 3)), ao = new Uint8Array(N * 3), uv = new Float32Array(N * 2), reg = new Float32Array(N * 4), si = new Uint8Array(N * 4), sw = new Float32Array(N * 4), I = new Uint16Array(D.index.length * 2), ax = { A: [], D: [] }, p = V(), q = V(), nm = new THREE.Matrix3(), one = V(1, 1, 1);
  ['Left', 'Right'].forEach((s, h) => {
    const m = h ? 1 : -1, o = h * n, ia = sk.bones.findIndex(b => b.name === s + 'Arm'), iF = sk.bones.findIndex(b => b.name === s + 'ForeArm'), [l1, l2] = len[s], cut = h ? 0 : .018;   // у левой руки рукав короче: за ним часы
    [0, 1, 2].forEach(k => {
      const th = D.ang[k] / 57.29578, u1 = V(Math.sin(th), Math.cos(th), 0), u2 = V(0, 1, 0), z = V(0, 0, 1), mk = (at, u, r, i) => M4().compose(at, frame(u, z.clone()).multiply(r), one).multiply(sk.boneInverses[i]).multiply(bind), A = mk(u1.clone().multiplyScalar(-l1), u1, roll[s][0], ia), F = mk(V(), u2, roll[s][1], iF), B = M4(), Bi = M4(); let last = -1;
      if (!k) { const inv = F.clone().invert(); ax.A[h] = V().applyMatrix4(inv); ax.D[h] = V(0, 1, 0).applyMatrix4(inv).sub(ax.A[h]).normalize(); }
      for (let i = 0; i < n; i++) {
        const t = D.t[i], w = smooth(D.L1 - .035, D.L1 + .035, t); if (t !== last) { last = t; for (let e = 0; e < 16; e++) B.elements[e] = A.elements[e] * (1 - w) + F.elements[e] * w; Bi.copy(B).invert(); nm.setFromMatrix4(B).transpose(); }
        const P = D['p' + k], n0 = D['n' + k], j = i * 3, J = (o + i) * 3, back = t < l1 * .42 ? .30 * (1 - t / (l1 * .42)) : 0, sh = cut * smooth(D.L1 + .11, D.L1 + .17, t);   // рукав уходит за камеру: срез не виден
        // локоть модели и локоть расчёта совпадают по длине костей; z отражается у левой руки, плоскость локтя одна
        p.set(P[j] * D.scale, P[j + 1] * D.scale, P[j + 2] * D.scale * m).addScaledVector(u1, -back); p.y -= sh; p.applyMatrix4(Bi); pos[k][J] = p.x; pos[k][J + 1] = p.y; pos[k][J + 2] = p.z; q.set(n0[j], n0[j + 1], n0[j + 2] * m).applyMatrix3(nm).normalize(); nor[k][J] = q.x * 127; nor[k][J + 1] = q.y * 127; nor[k][J + 2] = q.z * 127; ao[J + k] = D.ao[j + k];
        if (!k) { const e = (o + i) * 4; uv[(o + i) * 2] = D.uv[i * 2]; uv[(o + i) * 2 + 1] = D.uv[i * 2 + 1] - back; reg[e] = D.w[i] / 255; reg[e + 1] = D.kind[i]; reg[e + 2] = t; reg[e + 3] = D.seam[i] / 255; si[e] = ia; si[e + 1] = iF; sw[e] = 1 - w; sw[e + 1] = w; }
      }
    });
    for (let i = 0; i < D.index.length; i += 3) { const g = h * D.index.length + i; I[g] = D.index[i] + o; I[g + 1] = D.index[i + (h ? 1 : 2)] + o; I[g + 2] = D.index[i + (h ? 2 : 1)] + o; }
  });
  for (const k of [1, 2]) for (let i = 0; i < N * 3; i++) pos[k][i] -= pos[0][i];
  const g = new THREE.BufferGeometry(), at = (k, a, c, q) => g.setAttribute(k, new THREE.BufferAttribute(a, c, !!q)); at('position', pos[0], 3); at('normal', nor[0], 3, true); at('uv', uv, 2); at('skinIndex', si, 4); at('skinWeight', sw, 4); at('aReg', reg, 4); at('aP1', pos[1], 3); at('aP2', pos[2], 3); at('aN1', nor[1], 3, true); at('aN2', nor[2], 3, true); at('aAO', ao, 3, true); g.setIndex(new THREE.BufferAttribute(I, 1)); g.userData = ax; return g;
}
