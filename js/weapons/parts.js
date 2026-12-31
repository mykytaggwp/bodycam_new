// ДЕТАЛИ ОРУЖИЯ. Каждая модель размечена по деталям (b.part('Приклад')), правки из редактора моделей лежат в EDITS и применяются при сборке.
// Правка детали: move [x, y, z] в мм, turn [x, y, z] в градусах, size [x, y, z] в процентах, color '#rrggbb', hide true.
// Всё считается от центра детали: x вправо, y вверх, z к бойцу (ствол смотрит в минус z).
import * as THREE from 'three';
export const EDITS = {};
export const PARTS = { split: false };   // split: редактор получает каждую деталь отдельной группой
export const KEEP = /^(black|g_sight|g_brass|g_copper|g_hull|g_edge)$/;   // прорези, светлые точки и патроны цвет детали не меняют
const V = () => new THREE.Vector3(), RAD = Math.PI / 180;
// Куски сетки каждой детали: имя → [[материал, вершины от, до, индексы от, до], …]
export function pieces(b) {
  const L = b.parts ?? [], out = new Map(); for (let k = 0; k < L.length; k++) { const [n, at] = L[k], next = L[k + 1]?.[1]; for (const [m, M] of Object.entries(b.meshes)) { const [v0, i0] = at[m] ?? [0, 0], [v1, i1] = next ? next[m] ?? [0, 0] : [M.count, M.i.length]; if (i1 > i0) { if (!out.has(n)) out.set(n, []); out.get(n).push([m, v0, v1, i0, i1]); } } } return out;
}
// Центр детали. Одна деталь может лежать в нескольких сборках (прицел и его труба), центр у неё общий
export function centre(n, builders) { const B = new THREE.Box3(), p = V(); for (const b of builders) for (const [m, v0, v1] of pieces(b).get(n) ?? []) { const P = b.meshes[m].p; for (let i = v0; i < v1; i++) B.expandByPoint(p.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); } return B.getCenter(V()); }
export function matrix(e, c) { const q = e.move ?? [0, 0, 0], t = e.turn ?? [0, 0, 0], s = e.size ?? [100, 100, 100]; return new THREE.Matrix4().compose(V().set(c.x + q[0] / 1000, c.y + q[1] / 1000, c.z + q[2] / 1000), new THREE.Quaternion().setFromEuler(new THREE.Euler(t[0] * RAD, t[1] * RAD, t[2] * RAD)), V().set(s[0] / 100, s[1] / 100, s[2] / 100)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)); }
// Применить правки к сборке до создания сеток. Перекрашенная деталь уходит в отдельную сетку «материал@цвет»
export function edit(b) {
  const E = EDITS[b.model]; if (!E || b.edited) return; b.edited = true; const p = V(), link = b.link ?? [b]; for (const q of link) q.centres ??= {};
  const P = pieces(b), drop = {}; for (const [n, L] of P) { const e = E[n]; if (!e) continue; const c = link[0].centres[n] ??= centre(n, link), M = matrix(e, c), N = new THREE.Matrix3().getNormalMatrix(M); for (const [m, v0, v1, i0, i1] of L) { const G = b.meshes[m]; for (let i = v0; i < v1; i++) { p.fromArray(G.p, i * 3).applyMatrix4(M).toArray(G.p, i * 3); p.fromArray(G.n, i * 3).applyMatrix3(N).normalize().toArray(G.n, i * 3); } if (e.hide || e.color && !KEEP.test(m)) (drop[m] ??= []).push([v0, v1, i0, i1, e]); } }
  for (const [m, L] of Object.entries(drop)) { const G = b.meshes[m], cut = new Uint8Array(G.i.length); for (const [v0, v1, i0, i1, e] of L) { cut.fill(1, i0, i1); if (e.hide) continue; const k = m + '@' + e.color, T = b.meshes[k] ??= { p: [], n: [], uv: [], i: [], ...(G.e ? { e: [] } : {}) }, o = T.p.length / 3 - v0; for (const [a, w] of [['p', 3], ['n', 3], ['uv', 2], ['e', 1]]) if (T[a]) for (let i = v0 * w; i < v1 * w; i++) T[a].push(G[a][i]); for (let i = i0; i < i1; i++) T.i.push(G.i[i] + o); } G.i = G.i.filter((_, i) => !cut[i]); if (!G.i.length) delete b.meshes[m]; }
}
