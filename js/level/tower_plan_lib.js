// Разбор конфига башни: стены по краям комнат, проёмы дверей, проверки и самая длинная линия видимости. Используется схемой и сборкой уровня.
const E = 1e-6, near = (a, b, e = .02) => Math.abs(a - b) < e;
// стены: все края комнат, общие края один раз; тип — фасад, стекло или стена
export function walls(F, size = [28, 16]) {
  const [W, H] = size, raw = [];
  for (const r of F.rooms) { const [x0, z0, x1, z1] = r.rect, g = r.glass ?? []; raw.push({ a: [x0, z0], b: [x1, z0], s: 's', r }, { a: [x0, z1], b: [x1, z1], s: 'n', r }, { a: [x0, z0], b: [x0, z1], s: 'w', r }, { a: [x1, z0], b: [x1, z1], s: 'e', r }); }
  // разбиваем на общей сетке точек вдоль каждой линии
  const lines = new Map(); for (const e of raw) { const h = near(e.a[1], e.b[1]), k = (h ? 'h' : 'v') + (h ? e.a[1] : e.a[0]).toFixed(2); if (!lines.has(k)) lines.set(k, []); lines.get(k).push(e); }
  const out = [];
  for (const [k, list] of lines) {
    const h = k[0] === 'h', c = +k.slice(1), cuts = [...new Set(list.flatMap(e => h ? [e.a[0], e.b[0]] : [e.a[1], e.b[1]]))].sort((a, b) => a - b);
    for (let i = 0; i < cuts.length - 1; i++) {
      const u0 = cuts[i], u1 = cuts[i + 1], m = (u0 + u1) / 2, own = list.filter(e => (h ? e.a[0] : e.a[1]) <= m + E && (h ? e.b[0] : e.b[1]) >= m - E); if (!own.length) continue;
      const ext = h ? near(c, 0) || near(c, H) : near(c, 0) || near(c, W), glass = own.some(e => (e.r.glass ?? []).includes(e.s)), solid = own.some(e => e.r.type === 'solid' || e.r.type === 'roof');
      if (own.every(e => e.r.type === 'roof') && !ext) continue;   // между кусками крыши стен нет
      out.push({ a: h ? [u0, c] : [c, u0], b: h ? [u1, c] : [c, u1], h, type: ext ? (own.some(e => e.r.type === 'stair' || e.r.type === 'solid' || e.r.type === 'roof') ? 'solid' : 'facade') : glass ? 'glass' : 'wall', rooms: own.map(e => e.r.id) });
    }
  }
  for (const w of F.walls ?? []) { const [x0, z0, x1, z1, t] = w; out.push({ rect: [x0, z0, x1, z1], type: t }); }
  // проёмы дверей
  const doors = (F.doors ?? []).map((d, i) => { const w = d.w ?? 1, [x, z] = d.p, seg = out.find(s => !s.rect && (s.h ? near(s.a[1], z) && x >= s.a[0] - E && x <= s.b[0] + E : near(s.a[0], x) && z >= s.a[1] - E && z <= s.b[1] + E)); return { ...d, i, w, h: seg?.h, seg, ok: !!seg }; });
  const segs = []; for (const s of out) { if (s.rect) { segs.push(s); continue; } let parts = [[s.h ? s.a[0] : s.a[1], s.h ? s.b[0] : s.b[1]]]; const c = s.h ? s.a[1] : s.a[0];
    for (const d of doors) { if (!d.seg || d.seg.h !== s.h || !near(s.h ? d.p[1] : d.p[0], c)) continue; const u = s.h ? d.p[0] : d.p[1], g0 = u - d.w / 2, g1 = u + d.w / 2; parts = parts.flatMap(([p0, p1]) => g1 <= p0 || g0 >= p1 ? [[p0, p1]] : [[p0, g0], [g1, p1]].filter(([q0, q1]) => q1 - q0 > .05)); }
    for (const [p0, p1] of parts) segs.push({ ...s, a: s.h ? [p0, c] : [c, p0], b: s.h ? [p1, c] : [c, p1] }); }
  return { segs, doors };
}
// пересекает ли отрезок PQ стену (стекло — по флагу); двери закрыты, проёмы открыты
function cross(p, q, s) { const [ax, az] = s.a, [bx, bz] = s.b, d1x = q[0] - p[0], d1z = q[1] - p[1], d2x = bx - ax, d2z = bz - az, den = d1x * d2z - d1z * d2x; if (Math.abs(den) < E) return false; const t = ((ax - p[0]) * d2z - (az - p[1]) * d2x) / den, u = ((ax - p[0]) * d1z - (az - p[1]) * d1x) / den; return t > E && t < 1 - E && u > -E && u < 1 + E; }
function boxCross(p, q, r) { const [x0, z0, x1, z1] = r; let t0 = 0, t1 = 1; for (const [o, d, lo, hi] of [[p[0], q[0] - p[0], x0, x1], [p[1], q[1] - p[1], z0, z1]]) { if (Math.abs(d) < E) { if (o < lo || o > hi) return false; continue; } let a = (lo - o) / d, b = (hi - o) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return false; } return true; }
export function sightline(F, W, { glass = false, step = .5 } = {}) {
  const block = W.segs.filter(s => s.rect ? s.type !== 'low' : s.type !== 'facade' || true).filter(s => glass || s.type !== 'glass'), pts = [];
  const walk = F.rooms.filter(r => r.type !== 'solid' && r.type !== 'stair' && r.type !== 'roof');
  for (const r of walk) { const [x0, z0, x1, z1] = r.rect; for (let x = x0 + .3; x <= x1 - .3 + E; x += step) for (let z = z0 + .3; z <= z1 - .3 + E; z += step) { if ((F.walls ?? []).some(w => x > w[0] - .2 && x < w[2] + .2 && z > w[1] - .2 && z < w[3] + .2)) continue; pts.push([x, z, r.id]); } }
  const cols = (F.columns ?? []).map(([x, z]) => [x - .3, z - .3, x + .3, z + .3]);
  let best = { d: 0 }; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { const p = pts[i], q = pts[j], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d <= best.d) continue; let ok = true; for (const s of block) { if (s.rect ? boxCross(p, q, s.rect) : cross(p, q, s)) { ok = false; break; } } if (ok) for (const c of cols) if (boxCross(p, q, c)) { ok = false; break; } if (ok) best = { d, p, q }; }
  return best;
}
// проверки конфига: перекрытия, дыры, двери не на стене, дверь соединяет две комнаты
export function check(F, size = [28, 16]) {
  const W = walls(F, size), msg = [], R = F.rooms;
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i].rect, b = R[j].rect, ox = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), oz = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); if (ox > .05 && oz > .05) msg.push(`перекрытие ${R[i].id} и ${R[j].id}`); }
  let holes = 0; for (let x = .25; x < size[0]; x += .5) for (let z = .25; z < size[1]; z += .5) if (!R.some(r => x > r.rect[0] && x < r.rect[2] && z > r.rect[1] && z < r.rect[3])) holes++; if (holes > 8) msg.push(`не занято ${holes * .25} м²`);
  for (const d of W.doors) { if (!d.ok) msg.push(`дверь ${d.p} не на стене`); else if (d.seg.type === 'facade') msg.push(`дверь ${d.p} в фасаде`); }
  return { W, msg, holes: holes * .25 };
}
// все линии длиннее limit, по одной на пару комнат. doors: сколько закрытых дверей линия может пересечь
// (0 — этаж как есть, 1 — игрок открыл одну дверь и смотрит в неё, 99 — все двери распахнуты)
export function longLines(F, W, limit = 10, { glass = true, doors = 1 } = {}) {
  const res = new Map(), block = W.segs.filter(s => glass || s.type !== 'glass'), cols = (F.columns ?? []).map(([x, z]) => [x - .3, z - .3, x + .3, z + .3]), pts = [];
  const shut = W.doors.filter(d => d.ok && d.kind !== 'opening' && !(d.kind === 'glass' && glass) && !((d.open ?? 0) >= .5)).map(d => { const h = d.seg.h, [x, z] = d.p, w = d.w / 2; return { a: h ? [x - w, z] : [x, z - w], b: h ? [x + w, z] : [x, z + w] }; });
  for (const r of F.rooms.filter(r => !['solid', 'stair', 'roof'].includes(r.type))) { const [x0, z0, x1, z1] = r.rect; for (let x = x0 + .3; x <= x1 - .3 + E; x += .5) for (let z = z0 + .3; z <= z1 - .3 + E; z += .5) { if ((F.walls ?? []).some(w => x > w[0] - .2 && x < w[2] + .2 && z > w[1] - .2 && z < w[3] + .2)) continue; pts.push([x, z, r.id]); } }
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { const p = pts[i], q = pts[j], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < limit) continue; const k = [p[2], q[2]].sort().join('-'); if ((res.get(k)?.d ?? 0) >= d) continue; let ok = true; for (const s of block) if (s.rect ? boxCross(p, q, s.rect) : cross(p, q, s)) { ok = false; break; } if (ok) for (const c of cols) if (boxCross(p, q, c)) { ok = false; break; } if (ok) { let n = 0; for (const s of shut) if (cross(p, q, s) && ++n > doors) { ok = false; break; } } if (ok) res.set(k, { d, p, q }); }
  return [...res.values()].sort((a, b) => b.d - a.d);
}

/* ---------- маршруты: сетка 10 см, стены и блоки с зазором под ширину человека ----------
   Точки путей в конфиге — опорные (через какие двери идти); между ними маршрут строится сам и обходит препятствия. */
const NAV = new WeakMap();
export function navGrid(F, size = [28, 16], clear = .3) {
  if (NAV.has(F)) return NAV.get(F);
  const st = .1, nx = Math.round(size[0] / st), nz = Math.round(size[1] / st), g = new Uint8Array(nx * nz), W = walls(F, size);
  const ventSegs = []; for (const v of F.vents ?? []) for (let i = 1; i < v.length; i++) ventSegs.push([v[i - 1], v[i]]);
  const dSeg = (x, z, a, b) => { const vx = b[0] - a[0], vz = b[1] - a[1], L = vx * vx + vz * vz, t = L ? Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / L)) : 0; return Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t); };
  const rects = (F.walls ?? []).map(w => w.slice(0, 4)).concat(F.cover ?? [], (F.columns ?? []).map(([x, z]) => [x - .3, z - .3, x + .3, z + .3]), (F.lights ?? []).filter(l => l.kind === 'lamp').map(l => [l.p[0] - .25, l.p[1] - .25, l.p[0] + .25, l.p[1] + .25]));   // настольные лампы стоят на тумбах
  // лазы режут стены так же, как двери
  const segs = W.segs.filter(s => !s.rect).flatMap(s => { let parts = [[s.h ? s.a[0] : s.a[1], s.h ? s.b[0] : s.b[1]]]; const c = s.h ? s.a[1] : s.a[0];
    for (const [a, b] of ventSegs) { if (s.h && Math.abs(a[1] - b[1]) > .01 && (a[1] - c) * (b[1] - c) < 0) { const u = a[0]; parts = parts.flatMap(([p0, p1]) => u + .5 <= p0 || u - .5 >= p1 ? [[p0, p1]] : [[p0, u - .5], [u + .5, p1]].filter(([q0, q1]) => q1 > q0 + .05)); }
      if (!s.h && Math.abs(a[0] - b[0]) > .01 && (a[0] - c) * (b[0] - c) < 0) { const u = a[1]; parts = parts.flatMap(([p0, p1]) => u + .5 <= p0 || u - .5 >= p1 ? [[p0, p1]] : [[p0, u - .5], [u + .5, p1]].filter(([q0, q1]) => q1 > q0 + .05)); } }
    return parts.map(([p0, p1]) => s.h ? { a: [p0, c], b: [p1, c] } : { a: [c, p0], b: [c, p1] }); });
  const mark = (x0, z0, x1, z1, test) => { for (let i = Math.max(0, Math.floor(x0 / st)); i < Math.min(nx, Math.ceil(x1 / st)); i++) for (let j = Math.max(0, Math.floor(z0 / st)); j < Math.min(nz, Math.ceil(z1 / st)); j++) if (!test || test((i + .5) * st, (j + .5) * st)) g[i + j * nx] = 1; };
  mark(0, 0, size[0], clear); mark(0, size[1] - clear, size[0], size[1]); mark(0, 0, clear, size[1]); mark(size[0] - clear, 0, size[0], size[1]);
  const R = clear + .06; for (const s of segs) mark(Math.min(s.a[0], s.b[0]) - R, Math.min(s.a[1], s.b[1]) - R, Math.max(s.a[0], s.b[0]) + R, Math.max(s.a[1], s.b[1]) + R, (x, z) => dSeg(x, z, s.a, s.b) < R);
  for (const r of rects) mark(r[0] - clear, r[1] - clear, r[2] + clear, r[3] + clear, (x, z) => x > r[0] - clear && x < r[2] + clear && z > r[1] - clear && z < r[3] + clear);
  const res = { st, nx, nz, g }; NAV.set(F, res); return res;
}
const losGrid = (N, a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (N.st * .5)); for (let k = 0; k <= n; k++) { const t = k / Math.max(1, n), i = Math.floor((a[0] + (b[0] - a[0]) * t) / N.st), j = Math.floor((a[1] + (b[1] - a[1]) * t) / N.st); if (i < 0 || j < 0 || i >= N.nx || j >= N.nz || N.g[i + j * N.nx]) return false; } return true; };
function snap(N, p) { const i0 = Math.floor(p[0] / N.st), j0 = Math.floor(p[1] / N.st); for (let r = 0; r < 12; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const i = i0 + di, j = j0 + dj; if (i >= 0 && j >= 0 && i < N.nx && j < N.nz && !N.g[i + j * N.nx]) return [i, j]; } return null; }
function astar(N, a, b) {
  const A = snap(N, a), B = snap(N, b); if (!A || !B) return null; const { nx, nz, g } = N, s0 = A[0] + A[1] * nx, s1 = B[0] + B[1] * nx, cost = new Float32Array(nx * nz).fill(1e9), from = new Int32Array(nx * nz).fill(-1), done = new Uint8Array(nx * nz); cost[s0] = 0;
  const h = c => Math.hypot(c % nx - B[0], (c / nx | 0) - B[1]), hk = [], hv = [];   // двоичная куча
  const push = (k, v) => { hk.push(k); hv.push(v); let i = hk.length - 1; while (i) { const p = (i - 1) >> 1; if (hk[p] <= hk[i]) break; [hk[p], hk[i]] = [hk[i], hk[p]]; [hv[p], hv[i]] = [hv[i], hv[p]]; i = p; } };
  const pop = () => { const v = hv[0], lk = hk.pop(), lv = hv.pop(); if (hk.length) { hk[0] = lk; hv[0] = lv; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hk.length && hk[l] < hk[m]) m = l; if (r < hk.length && hk[r] < hk[m]) m = r; if (m === i) break; [hk[m], hk[i]] = [hk[i], hk[m]]; [hv[m], hv[i]] = [hv[i], hv[m]]; i = m; } } return v; };
  push(h(s0), s0);
  while (hk.length) { const c = pop(); if (done[c]) continue; done[c] = 1; if (c === s1) break; const ci = c % nx, cj = c / nx | 0;
    for (const [di, dj, w] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= nx || j >= nz) continue; const n = i + j * nx; if (g[n] || done[n] || (di && dj && (g[ci + j * nx] || g[i + cj * nx]))) continue; const nc = cost[c] + w; if (nc < cost[n]) { cost[n] = nc; from[n] = c; push(nc + h(n), n); } } }
  if (cost[s1] >= 1e9) return null; const out = []; for (let c = s1; c >= 0; c = from[c]) { out.push([(c % nx + .5) * N.st, ((c / nx | 0) + .5) * N.st]); if (c === s0) break; } return out.reverse();
}
// маршрут через опорные точки; null — если пройти нельзя
export function route(F, pts, size = [28, 16]) {
  const N = navGrid(F, size), out = [];
  for (let i = 1; i < pts.length; i++) { const r = astar(N, pts[i - 1], pts[i]); if (!r) return null;   // каждый участок натягиваем отдельно: опорные точки сохраняются
    const leg = [r[0]]; let k = 0; while (k < r.length - 1) { let j = r.length - 1; while (j > k + 1 && !losGrid(N, r[k], r[j])) j--; leg.push(r[j]); k = j; }
    out.push(...(i > 1 ? leg.slice(1) : leg)); }
  return out.map(([x, z]) => [+x.toFixed(2), +z.toFixed(2)]);
}
