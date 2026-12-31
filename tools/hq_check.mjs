// Проверка проходимости этажа «офис»: от старта до нижней двери лестницы Б, двери пути считаются открытыми
import { assembleHQ, ROOMS, DOORS, SPAWN, X0, ground } from '../js/level/hq_layout.js';
const b = assembleHQ(), S = .1, R = +(process.argv[2] ?? .28), W = 640, D = 460, blocked = new Uint8Array(W * D);
const solid = b.colliders.filter(c => !c.walk && !c.slab);
for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
  const x = X0 + i * S, z = j * S, y = ground(x, z);
  for (const c of solid) { if (c.y + c.hy < y + .3 || c.y - c.hy > y + 1.6) continue; const co = Math.cos(c.a), si = Math.sin(c.a), rx = x - c.x, rz = z - c.z, lx = rx * co - rz * si, lz = rx * si + rz * co; if (Math.hypot(Math.max(0, Math.abs(lx) - c.hx), Math.max(0, Math.abs(lz) - c.hz)) < R) { blocked[j * W + i] = 1; break; } }
}
const inRoom = (x, z) => ROOMS.some(r => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1);
const seen = new Uint8Array(W * D), q = [[Math.round((SPAWN.x - X0) / S), Math.round(SPAWN.z / S)]]; seen[q[0][1] * W + q[0][0]] = 1;
while (q.length) { const [i, j] = q.pop(); for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + c; if (u < 0 || v < 0 || u >= W || v >= D || seen[v * W + u] || blocked[v * W + u] || !inRoom(u * S, v * S)) continue; seen[v * W + u] = 1; q.push([u, v]); } }
for (const d of DOORS) console.log(d.id, seen[Math.round(d.z / S) * W + Math.round((d.x) / S)] ? 'проход' : 'НЕТ ПРОХОДА');
console.log('низ лестницы Б', seen[170 * W + 355] ? 'достижим' : 'НЕ достижим');
// мебель в зоне 1.2x1.2 перед дверью
for (const d of DOORS) { const v = d.ax === 'z'; for (const s of [-1, 1]) { const cx = X0 + d.x + (v ? s * .7 : 0), cz = d.z + (v ? 0 : s * .7); const hit = solid.filter(c => !c.structure && c.y - c.hy < 1.6 && c.y + c.hy > .3 && Math.abs(c.x - cx) < Math.max(c.hx, c.hz) + .6 && Math.abs(c.z - cz) < Math.max(c.hx, c.hz) + .6); if (hit.length) console.log('у двери', d.id, s, hit.map(c => [(c.x - X0).toFixed(1), c.z.toFixed(1), c.hx.toFixed(1), c.hz.toFixed(1)].join('/')).join(' ')); } }
