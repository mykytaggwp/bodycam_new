// РАЗГРУЗКА ТЕРРОРИСТОВ: подсумки с магазинами, ремни и рация. Строится один раз на облик по форме одежды: поверхность груди и спины измеряется по вершинам в исходной позе.
import * as THREE from 'three';
import { Builder } from '../level/builder.js';
import { toGroup } from '../weapons/models.js';
import { material } from '../materials.js';
// c: материал, vest: подсумки крепятся на жилет, иначе отдельная разгрузка с ремнями. n: подсумков, radio: рация на плече
const RIGS = { enemy_a: { c: 'rig_olive', vest: 1, n: 3, radio: 1 }, enemy_b: { c: 'rig_tan', n: 3 }, enemy_c: { c: 'rig_black', vest: 1, n: 3 }, enemy_d: { c: 'rig_olive', n: 4 }, enemy_e: { c: 'rig_olive', vest: 1, n: 2, radio: 1 }, enemy_f: { c: 'rig_black', vest: 1, n: 3, radio: 1 }, enemy_i: { c: 'rig_tan', n: 3, radio: 1 }, enemy_h: { c: 'rig_black', band: 1 } };
const S = 1.11, G = .025;   // единиц исходной позы в метре; шаг сетки
function measure(root) {
  const F = new Map(), B = new Map(), T = [], key = (x, y) => Math.round(x / G) + ',' + Math.round(y / G); let skin = null; const v = new THREE.Vector3();
  root.traverse(m => { if (!m.isSkinnedMesh) return; skin ??= m; if (!/Outfit|vest|Tank|tee|pants|Fatigue/i.test(m.material.name)) return; const P = m.geometry.attributes.position, I = m.geometry.attributes.skinIndex, W = m.geometry.attributes.skinWeight, arm = m.skeleton.bones.map(b => /Arm|Hand|UpLeg|Leg/.test(b.name));
    for (let i = 0; i < P.count; i++) { let k = 0, w = -1; for (let q = 0; q < 4; q++) { const x = W.getComponent(i, q); if (x > w) { w = x; k = I.getComponent(i, q); } } if (arm[k]) continue; v.fromBufferAttribute(P, i); if (v.y < .1 || v.y > .82) continue; T.push([v.x, v.y, v.z]); for (const [a, b] of [[0, 0], [G, 0], [-G, 0], [0, G], [0, -G]]) { const q = key(v.x + a, v.y + b); if (!(F.get(q) >= v.z)) F.set(q, v.z); if (!(B.get(q) <= v.z)) B.set(q, v.z); } } });
  const near = (M, x, y, best, d0) => { for (let r = 0; r < 4; r++) { let o = null; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const z = M.get((Math.round(x / G) + a) + ',' + (Math.round(y / G) + b)); if (z !== undefined && (o === null || best(z, o))) o = z; } if (o !== null) return o; } return d0; };
  return { skin, T, front: (x, y) => near(F, x, y, (a, b) => a > b, .02), back: (x, y) => near(B, x, y, (a, b) => a < b, -.25), top: x => T.reduce((m, p) => Math.abs(p[0] - x) < .03 ? Math.max(m, p[1]) : m, .5) };
}
const smoothPath = (P, n = 2) => { for (let k = 0; k < n; k++) P = P.map((p, i) => i && i < P.length - 1 ? p.map((v, j) => (P[i - 1][j] + 2 * v + P[i + 1][j]) / 4) : p); return P; };
function ribbon(b, mat, P, w, side) { // лента вдоль пути: side(p) направление ширины
  const at = u => { const t = u * (P.length - 1), i = Math.min(P.length - 2, t | 0), f = t - i; return P[i].map((v, j) => v + (P[i + 1][j] - v) * f); }; b.sheet(mat, P.length * 2, 1, (u, v) => { const p = at(u), s = side(u); return [p[0] + s[0] * (v - .5) * w, p[1] + s[1] * (v - .5) * w, p[2] + s[2] * (v - .5) * w]; }, .12, true);
}
function band(b, M, mat, y, h) { // пояс вокруг корпуса
  const zc = -.105, N = 28, R = new Array(N).fill(0); for (const [x, yy, z] of M.T) { if (Math.abs(yy - y) > .035) continue; const a = Math.atan2(x, z - zc), i = Math.round((a / (Math.PI * 2) + 1) * N) % N; R[i] = Math.max(R[i], Math.hypot(x, z - zc)); } for (let i = 0; i < N; i++) if (!R[i]) R[i] = Math.max(R[(i + 1) % N], R[(i + N - 1) % N], .12);
  const Q = R.map((r, i) => (R[(i + N - 1) % N] + 2 * r + R[(i + 1) % N]) / 4), P = []; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, r = Math.max(Q[i % N], R[i % N] - .004) + .006; P.push([Math.sin(a) * r, y, zc + Math.cos(a) * r]); } ribbon(b, mat, P, h, () => [0, 1, 0]);
}
const cache = new Map();
function build(asset) {
  const c = RIGS[asset.n]; if (!c) return null; const M = measure(asset.gltf.scene), b = new Builder(31 + asset.n.charCodeAt(6)), m = c.c;
  if (c.band) { const P = []; for (let i = 0; i <= 14; i++) { const t = i / 14, x = .115 - .24 * t, y = .68 - .40 * t; P.push([x, y, M.front(x, y) + .007]); } ribbon(b, m, smoothPath(P), .05, () => [.86, .5, 0]); const Q = []; for (let i = 0; i <= 14; i++) { const t = i / 14, x = .115 - .24 * t, y = .68 - .40 * t; Q.push([x, y, M.back(x, y) - .007]); } ribbon(b, m, smoothPath(Q), .05, () => [.86, .5, 0]); for (let i = 0; i < 9; i++) { const t = .14 + i * .085, x = .115 - .24 * t, y = .68 - .40 * t; b.cyl('g_brass', x, y, M.front(x, y) + .017, .006, .005, .048, { rz: .52, seg: 8 }); } return { b, M }; }
  const w = .078 * S, h = .150 * S, d = .030 * S, y0 = c.vest ? .425 : .400, gap = c.n > 3 ? .083 : .090;
  if (!c.vest) { band(b, M, m, y0 + h * .28, .040); band(b, M, m, y0 - h * .30, .026); for (const s of [-1, 1]) { const P = []; const tx = s * .105, t = M.top(tx); for (let i = 0; i <= 8; i++) { const k = i / 8, x = s * (.070 + .035 * k), y = y0 + h * .35 + (t - .012 - y0 - h * .35) * k; P.push([x, y, M.front(x, y) + .008]); } P.push([tx, t + .008, (M.front(tx, t - .02) + M.back(tx, t - .02)) / 2]); for (let i = 0; i <= 8; i++) { const k = i / 8, x = s * (.105 - .075 * k), y = t - .012 - (t - y0 - .05) * k; P.push([x, y, M.back(x, y) - .008]); } ribbon(b, m, smoothPath(P, 3), .038, () => [1, 0, 0]); } }
  for (let i = 0; i < c.n; i++) { const x = (i - (c.n - 1) / 2) * gap, z = Math.max(M.front(x, y0), M.front(x, y0 + .05), M.front(x, y0 - .05)), tilt = Math.max(-.22, Math.min(.22, Math.atan2(M.front(x, y0 - .07) - M.front(x, y0 + .07), .14))), yaw = Math.max(-.35, Math.min(.35, x * 2.4)); b.push(x, y0, z + d * .42, yaw, tilt * .8, 0);
    b.box(m, 0, -.008, 0, w * .94, h, d, { c: .007, seg: 1 }); b.box(m, 0, h * .30, .004, w, h * .42, d * 1.12, { c: .008, seg: 1 }); b.box('strap', 0, h * .06, d * .60, .014, h * .34, .004, { c: .001 }); b.box('g_steel', 0, h * .02, d * .66, .017, .012, .004, { c: .001 }); b.box('strap', 0, -h * .34, d * .51, w * .94, .010, .003, { c: .001 }); b.pop(); }
  if (c.radio) { const x = .098, y = .600, z = M.front(x, y); b.push(x, y, z + .018, .20, -.10, 0); b.box(m, 0, -.012, 0, .060, .088, .036, { c: .006 }); b.box('black', 0, .035, 0, .050, .055, .028, { c: .005 }); b.cyl('black', -.014, .115, -.002, .0050, .0036, .120, { seg: 8 }); b.box('black', .012, .066, 0, .012, .010, .012, { c: .002 }); b.pop(); b.tube('black', [[x + .01, y + .05, z + .03], [x + .02, y + .02, z + .05], [x - .01, y + .06, z + .05], [x - .03, y + .11, z + .03]], .0030, 6); }
  return { b, M };
}
// Навесить на персонажа: всё жёстко сидит на грудной кости
export function wearRig(ch, asset) {
  if (!cache.has(asset)) cache.set(asset, build(asset)); const r = cache.get(asset); if (!r) return; const bone = ch.b.Spine2, sk = r.M.skin.skeleton, i = sk.bones.findIndex(q => q.name === 'Spine2'); if (!bone || i < 0) return;
  const g = new THREE.Group(); r.g ??= toGroup(r.b, null).children.map(o => [o.material.name, o.geometry]); for (const [n, geo] of r.g) { const m = material(n, 'amb'); for (let k = 0; k < 6; k++) m.userData.amb[k] = ch.amb[k]; m.userData.u.uSunK = ch.amb.sun; const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); } g.matrixAutoUpdate = false; g.matrix.copy(sk.boneInverses[i]); g.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); bone.add(g); return g;
}
