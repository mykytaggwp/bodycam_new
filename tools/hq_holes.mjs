// Дыры в полу и потолке: над и под каждой точкой каждой комнаты должна быть грань
import { assembleHQ, ROOMS, X0 } from '../js/level/hq_layout.js';
const b = assembleHQ(), F = b.quads.filter(q => q.ax === 1).map(q => { const xs = q.p.map(p => p[0]), zs = q.p.map(p => p[2]); return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), y: q.p[0][1], sg: q.sg }; });
let bad = 0;
for (const r of ROOMS) for (const sg of [1, -1]) { const miss = [];
  for (let x = r.x0 + .13; x < r.x1 - .12; x += .07) for (let z = r.z0 + .13; z < r.z1 - .12; z += .07) if (!b.solids.some(s => X0 + x > s.x0 && X0 + x < s.x1 && z > s.z0 && z < s.z1 && s.y1 - s.y0 > 2) && !F.some(f => f.sg === sg && X0 + x >= f.x0 && X0 + x <= f.x1 && z >= f.z0 && z <= f.z1)) miss.push([x, z]);
  if (miss.length) { bad++; const xs = miss.map(m => m[0]), zs = miss.map(m => m[1]); console.log(r.id, sg > 0 ? 'пол' : 'потолок', miss.length, 'x', Math.min(...xs).toFixed(2), Math.max(...xs).toFixed(2), 'z', Math.min(...zs).toFixed(2), Math.max(...zs).toFixed(2)); } }
console.log(bad ? 'есть дыры' : 'дыр нет');
