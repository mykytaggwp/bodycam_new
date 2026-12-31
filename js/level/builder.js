// ГЕНЕРАТОР ГЕОМЕТРИИ УРОВНЯ. Не зависит от three.js: одинаково работает в игре и в утилите запекания света (Node).
import { ROOMS, WALLS, OUTER, STAIRS, H, F2, W, D, EXT, roomAt } from './layout.js';
import { mulberry } from '../util.js';

/* ---------- сетка пропсов: вершины с запечённым светом ---------- */
class VMesh {
  constructor(e) { this.p = []; this.n = []; this.uv = []; this.i = []; if (e) this.e = []; }   // e: насколько вершина лежит на ребре (потёртости оружия)
  get count() { return this.p.length / 3; }
}
const ident = () => [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
function mul(a, b) { // a * b, 3x3 по строкам + перенос
  const r = new Array(12);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
    r[9 + i] = a[i * 3] * b[9] + a[i * 3 + 1] * b[10] + a[i * 3 + 2] * b[11] + a[9 + i];
  }
  return r;
}
export function xf(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
  const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz);
  return mul(mul([cy, 0, sy, 0, 1, 0, -sy, 0, cy, x, y, z], [1, 0, 0, 0, cx, -sx, 0, sx, cx, 0, 0, 0]), [cz, -sz, 0, sz, cz, 0, 0, 0, 1, 0, 0, 0]);
}

const nrm2 = (a, b) => { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
function earcut(P) { // простая триангуляция отрезанием ушей (P против часовой стрелки)
  const idx = P.map((_, i) => i), out = [], cr = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]); let g = 0;
  while (idx.length > 3 && g++ < 500) { let ok = false; for (let i = 0; i < idx.length; i++) { const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length]; if (cr(a, b, c) <= 1e-12) continue; if (idx.some(q => q !== a && q !== b && q !== c && cr(a, b, q) >= 0 && cr(b, c, q) >= 0 && cr(c, a, q) >= 0)) continue; out.push([a, b, c]); idx.splice(i, 1); ok = true; break; } if (!ok) break; }
  if (idx.length === 3) out.push([...idx]); return out;
}
export class Builder {
  constructor(seed = 7) {
    this.rng = mulberry(seed);
    this.solids = []; this.quads = []; this.colliders = []; this.meshes = {}; this.decals = [];
    this.stack = [ident()]; this.objects = []; this.cur = 0;
  }
  // Объекты для редактора карты: каждый треугольник, солид и коллайдер помнит, чей он (0 — ничей). На геометрию и свет не влияет
  _flush() { for (const m of Object.values(this.meshes)) { m.o ??= []; for (let k = m.o.length; k < m.i.length / 3; k++) m.o.push(this.cur); } }
  group(meta, fn) { this._flush(); const prev = this.cur, pm = this.meta; this.meta = { id: this.objects.length + 1, ...meta }; this.objects.push(this.meta); this.cur = this.meta.id; fn(this.meta); this._flush(); this.cur = prev; this.meta = pm; }
  part(n) { (this.parts ??= []).push([n, Object.fromEntries(Object.entries(this.meshes).map(([k, m]) => [k, [m.count, m.i.length]]))]); return this; }   // дальше идёт деталь n (js/weapons/parts.js)
  r(a = 1, b) { return b === undefined ? this.rng() * a : a + this.rng() * (b - a); }

  /* --- стек преобразований --- */
  get m() { return this.stack[this.stack.length - 1]; }
  push(x, y, z, ry, rx, rz) { this.stack.push(mul(this.m, xf(x, y, z, ry, rx, rz))); return this; }
  pop() { this.stack.pop(); return this; }
  at(x, y, z, ry, fn) { this.push(x, y, z, ry); fn(this); this.pop(); }
  mesh(mat) { return this.meshes[mat] ??= new VMesh(this.edges); }
  vert(ms, x, y, z, nx, ny, nz, u, v) {
    const m = this.m;
    ms.p.push(m[0] * x + m[1] * y + m[2] * z + m[9], m[3] * x + m[4] * y + m[5] * z + m[10], m[6] * x + m[7] * y + m[8] * z + m[11]);
    ms.n.push(m[0] * nx + m[1] * ny + m[2] * nz, m[3] * nx + m[4] * ny + m[5] * nz, m[6] * nx + m[7] * ny + m[8] * nz);
    ms.uv.push(u, v); ms.e?.push(this._e ?? 0);
    return ms.count - 1;
  }

  /* --- примитивы --- */
  // Коробка с фаской: рёбра ловят свет фонаря
  box(mat, cx, cy, cz, w, h, d, o = {}) {
    const ms = this.mesh(mat), c = Math.min(o.c ?? 0.008, w / 3, h / 3, d / 3), hs = [w / 2, h / 2, d / 2];
    const rot = o.rx || o.ry || o.rz; if (rot) { this.push(cx, cy, cz, o.ry || 0, o.rx || 0, o.rz || 0); cx = cy = cz = 0; }
    const S = o.uv ?? 1, ou = o.ou ?? this.r(3), ov = o.ov ?? this.r(3), maxSeg = this.seg ?? o.seg ?? 0.55, skip = o.skip || '';
    const ctr = [cx, cy, cz], cor = {};
    const faces = [[0, 1, 'e'], [0, -1, 'w'], [1, 1, 't'], [1, -1, 'b'], [2, 1, 's'], [2, -1, 'n']];
    for (const [ax, sg, nm] of faces) {
      if (skip.includes(nm)) continue;
      const a = ax === 0 ? 2 : 0, b = ax === 1 ? 2 : 1;            // a: горизонталь, b: вертикаль лица
      const la = hs[a] - c, lb = hs[b] - c;
      const na = Math.max(1, Math.ceil(la * 2 / maxSeg)), nb = Math.max(1, Math.ceil(lb * 2 / maxSeg));
      const base = ms.count, N = [0, 0, 0]; N[ax] = sg;
      for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
        const P = [...ctr]; P[ax] += sg * hs[ax]; P[a] += -la + 2 * la * i / na; P[b] += -lb + 2 * lb * j / nb;
        const uu = (P[a] - ctr[a]) * S + ou, vv = (P[b] - ctr[b]) * S + ov;
        this.vert(ms, P[0], P[1], P[2], N[0], N[1], N[2], o.swap ? vv : uu, o.swap ? uu : vv);
      }
      // ориентация: нормаль = a x b * знак
      const flip = (ax === 0 ? -1 : ax === 1 ? -1 : 1) * sg < 0;
      for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) {
        const q = base + j * (na + 1) + i, r = q + 1, s = q + na + 1, t = s + 1;
        flip ? ms.i.push(q, s, r, r, s, t) : ms.i.push(q, r, s, r, t, s);
      }
      cor[nm] = { base, na, nb };
    }
    if (c > (this.edges ? .0009 : .002) && !skip) { this._e = 1; this._chamfer(ms, ctr, hs, c, S, ou, ov); this._e = 0; }
    if (rot) this.pop();
  }
  _chamfer(ms, ctr, hs, c, S, ou, ov) {
    const s2 = Math.SQRT1_2;
    for (let ax = 0; ax < 3; ax++) { // рёбра вдоль оси ax
      const a = (ax + 1) % 3, b = (ax + 2) % 3;
      for (const sa of [1, -1]) for (const sb of [1, -1]) {
        const ids = [];
        for (const e of [-1, 1]) for (const k of [0, 1]) {
          const P = [...ctr]; P[ax] += e * (hs[ax] - c); P[a] += sa * (hs[a] - (k ? c : 0)); P[b] += sb * (hs[b] - (k ? 0 : c));
          const N = [0, 0, 0]; N[a] = sa * (k ? .38 : .92); N[b] = sb * (k ? .92 : .38);
          ids.push(this.vert(ms, ...P, ...N, (P[ax] - ctr[ax]) * S + ou, k * c * S + ov));
        }
        const [A, B, C, E] = ids; (sa * sb > 0) ? ms.i.push(A, B, C, B, E, C) : ms.i.push(A, C, B, B, C, E);
      }
    }
    for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
      const n = [sx * .577, sy * .577, sz * .577], P = k => [0, 1, 2].map(i => ctr[i] + [sx, sy, sz][i] * (hs[i] - (i === k ? 0 : c)));
      const A = this.vert(ms, ...P(0), ...n, ou, ov), B = this.vert(ms, ...P(1), ...n, ou, ov), C = this.vert(ms, ...P(2), ...n, ou, ov);
      sx * sy * sz > 0 ? ms.i.push(A, B, C) : ms.i.push(A, C, B);
    }
  }
  // Цилиндр / конус вдоль Y
  cyl(mat, cx, cy, cz, r0, r1, h, o = {}) {
    const ms = this.mesh(mat), n = o.seg ?? 12, S = o.uv ?? 1, rows = Math.max(1, Math.ceil(h / 0.6));
    this.push(cx, cy, cz, o.ry || 0, o.rx || 0, o.rz || 0);
    const base = ms.count, sl = (r0 - r1) / h, L = Math.hypot(1, sl), R = Math.max(r0, r1), ou = this.r(2);
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) {
      const a = i / n * Math.PI * 2, r = r0 + (r1 - r0) * j / rows, y = -h / 2 + h * j / rows, c = Math.cos(a), s = Math.sin(a);
      this.vert(ms, c * r, y, s * r, c / L, sl / L, s / L, a * R * S + ou, y * S);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const q = base + j * (n + 1) + i, t = q + n + 1; ms.i.push(q, t, q + 1, q + 1, t, t + 1); }
    if (o.caps !== false) for (const [y, r, sg] of [[h / 2, r1, 1], [-h / 2, r0, -1]]) {
      if (r < 0.001) continue; const c0 = this.vert(ms, 0, y, 0, 0, sg, 0, ou, 0);
      for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; this.vert(ms, Math.cos(a) * r, y, Math.sin(a) * r, 0, sg, 0, Math.cos(a) * r * S + ou, Math.sin(a) * r * S); }
      for (let i = 0; i < n; i++) sg > 0 ? ms.i.push(c0, c0 + i + 2, c0 + i + 1) : ms.i.push(c0, c0 + i + 1, c0 + i + 2);
    }
    this.pop();
  }
  // Тело вращения по профилю [[r,y],...]
  lathe(mat, cx, cy, cz, prof, o = {}) {
    const ms = this.mesh(mat), n = o.seg ?? 12; this.push(cx, cy, cz, o.ry || 0, o.rx || 0, o.rz || 0);
    const base = ms.count, k = prof.length;
    for (let j = 0; j < k; j++) {
      const a = prof[Math.max(0, j - 1)], b = prof[Math.min(k - 1, j + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2; this.vert(ms, Math.cos(t) * prof[j][0], prof[j][1], Math.sin(t) * prof[j][0], Math.cos(t) * dy / l, -dx / l, Math.sin(t) * dy / l, i / n * (o.u ?? 1), prof[j][1]); }
    }
    for (let j = 0; j < k - 1; j++) for (let i = 0; i < n; i++) { const q = base + j * (n + 1) + i, t = q + n + 1; ms.i.push(q, t, q + 1, q + 1, t, t + 1); }
    this.pop();
  }
  sphere(mat, cx, cy, cz, r, o = {}) {
    const p = [], n = o.rows ?? 7; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n; p.push([Math.max(1e-4, Math.cos(a) * r), Math.sin(a) * r * (o.sy ?? 1)]); }
    this.lathe(mat, cx, cy, cz, p, { seg: o.seg ?? 12 });
  }
  // Труба по точкам: трубы отопления, провода
  tube(mat, pts, r, seg = 6) {
    const ms = this.mesh(mat), base = ms.count, N = pts.length; let len = 0, up = [0, 1, 0];
    for (let j = 0; j < N; j++) {
      const a = pts[Math.max(0, j - 1)], b = pts[Math.min(N - 1, j + 1)]; let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...t) || 1; t = t.map(v => v / l);
      let s = [up[1] * t[2] - up[2] * t[1], up[2] * t[0] - up[0] * t[2], up[0] * t[1] - up[1] * t[0]]; let sl = Math.hypot(...s);
      if (sl < .2) { s = [t[1], -t[0], 0]; sl = Math.hypot(...s); if (sl < .2) { s = [1, 0, 0]; sl = 1; } } s = s.map(v => v / sl);
      const q = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]];
      if (j) len += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1], pts[j][2] - pts[j - 1][2]);
      for (let i = 0; i <= seg; i++) { const w = i / seg * Math.PI * 2, c = Math.cos(w), d = Math.sin(w), n = [0, 1, 2].map(k => s[k] * c + q[k] * d); this.vert(ms, pts[j][0] + n[0] * r, pts[j][1] + n[1] * r, pts[j][2] + n[2] * r, ...n, i / seg * r * 6.3, len); }
    }
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < seg; i++) { const q = base + j * (seg + 1) + i, t = q + seg + 1; ms.i.push(q, q + 1, t, q + 1, t + 1, t); }
  }
  // Сетка-ткань: одеяла, шторы, брезент. f(u,v) -> [x,y,z]
  sheet(mat, nu, nv, f, S = 1, two = true) {
    const ms = this.mesh(mat);
    for (const sd of two ? [1, -1] : [-1]) {
      const base = ms.count;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, e = .01, p = f(u, v), a = f(Math.min(1, u + e), v), b = f(Math.max(0, u - e), v), c = f(u, Math.min(1, v + e)), d = f(u, Math.max(0, v - e));
        const s = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], t = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
        let n = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]]; const l = (Math.hypot(...n) || 1) * sd; n = n.map(x => x / l);
        this.vert(ms, p[0] + n[0] * .002, p[1] + n[1] * .002, p[2] + n[2] * .002, ...n, u * S, v * S * nv / nu);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = base + j * (nu + 1) + i, r = q + 1, s = q + nu + 1, t = s + 1; sd > 0 ? ms.i.push(q, r, s, r, t, s) : ms.i.push(q, s, r, r, s, t); }
    }
  }

  // Плоский профиль в плоскости (Z,Y), выдавленный по X; c = фаска. pts: [[z,y],...] против часовой стрелки, если смотреть с +X
  extrude(mat, pts, x0, x1, o = {}) {
    const ms = this.mesh(mat), n = pts.length, S = o.uv ?? 1, c = o.c ?? .0015; let area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; } if (area < 0) pts = [...pts].reverse();
    const E = pts.map((p, i) => { const q = pts[(i + 1) % n], dz = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dz, dy) || 1; return [dy / l, -dz / l]; });   // внешние нормали (z,y)
    const inn = pts.map((p, i) => { const a = E[(i + n - 1) % n], b = E[i], k = 1 + a[0] * b[0] + a[1] * b[1]; const m = k < .15 ? 1 : 1 / k; return [p[0] - (a[0] + b[0]) * c * m, p[1] - (a[1] + b[1]) * c * m]; });
    const tri = earcut(inn);
    for (const [x, sg] of [[x1, 1], [x0, -1]]) { const base = ms.count; for (const p of inn) this.vert(ms, x, p[1], p[0], sg, 0, 0, p[0] * S, p[1] * S); for (const t of tri) sg < 0 ? ms.i.push(base + t[0], base + t[1], base + t[2]) : ms.i.push(base + t[0], base + t[2], base + t[1]); }
    for (let i = 0; i < n; i++) { if (i) this._e = 0;
      const j = (i + 1) % n, e = E[i], smooth = o.smooth, ea = smooth ? nrm2(E[(i + n - 1) % n], e) : e, eb = smooth ? nrm2(e, E[j]) : e, rows = [[x0, inn, -.7], [x0 + c, pts, -.2], [x1 - c, pts, .2], [x1, inn, .7]], base = ms.count;
      for (const [x, arr, nx] of rows) { this._e = Math.abs(nx) > .5 ? 1 : .5; const k = Math.sqrt(1 - nx * nx); this.vert(ms, x, arr[i][1], arr[i][0], nx, ea[1] * k, ea[0] * k, i * .02 * S, x * S); this.vert(ms, x, arr[j][1], arr[j][0], nx, eb[1] * k, eb[0] * k, i * .02 * S + Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]) * S, x * S); }
      for (let r = 0; r < 3; r++) { const a = base + r * 2; ms.i.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    } this._e = 0;
  }
  /* --- коллайдеры --- */
  // Повёрнутая вокруг Y коробка в текущей системе координат. o: mat, see (не закрывает обзор), walk (не мешает ходьбе), low
  collide(cx, cy, cz, w, h, d, mat, o = {}) {
    const m = this.m, x = m[0] * cx + m[1] * cy + m[2] * cz + m[9], y = m[3] * cx + m[4] * cy + m[5] * cz + m[10], z = m[6] * cx + m[7] * cy + m[8] * cz + m[11];
    this.colliders.push({ x, y, z, hx: w / 2, hy: h / 2, hz: d / 2, a: Math.atan2(m[2], m[0]) + (o.ry || 0), mat, ...o, obj: this.cur });
  }

  /* ---------- конструкции здания ---------- */
  solid(x0, y0, z0, x1, y1, z1, col, o = {}) {
    const s = { x0, y0, z0, x1, y1, z1, faces: 'xXzZ', ...o, obj: this.cur }; this.solids.push(s);
    if (col) this.colliders.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2, a: 0, mat: col, structure: true, ...(o.co || {}), obj: this.cur });
    return s;
  }
  // Стена с проёмами. ax='x' стена вдоль X (координата c по Z)
  wall(ax, c0, c1, a, b, y0, y1, open, col, o = {}) {
    const S = (u0, v0, u1, v1, faces) => ax === 'x' ? this.solid(u0, v0, c0, u1, v1, c1, col, { ...o, faces }) : this.solid(c0, v0, u0, c1, v1, u1, col, { ...o, faces });
    let u = a; const base = o.fy ?? y0;
    for (const p of [...open].sort((p, q) => p.at - q.at)) {
      const l = p.at - p.w / 2, r = p.at + p.w / 2;
      if (l > u) S(u, y0, l, y1, 'xXzZ');
      S(l, base + p.h, r, y1, 'xXzZy');
      if (p.y > 0) S(l, y0, r, base + p.y, 'xXzZY');
      u = r;
    }
    if (u < b) S(u, y0, b, y1, 'xXzZ');
  }
  structure() {
    const top = F2 + H + 0.45, y2 = [0, F2];
    for (const w of WALLS) this.wall(w.ax, w.c - w.t / 2, w.c + w.t / 2, w.a, w.b, y2[w.f], w.f ? F2 + H + .02 : F2, w.open, w.m, { fy: y2[w.f] });
    for (const o of OUTER) {
      const y0 = o.f ? F2 : -0.2, y1 = o.f ? top : F2, fy = y2[o.f];
      if (o.side === 'S') this.wall('x', D, D + EXT, -EXT, W + EXT, y0, y1, o.open, 'brick', { fy, outer: true });
      if (o.side === 'N') this.wall('x', -EXT, 0, -EXT, W + EXT, y0, y1, o.open, 'brick', { fy, outer: true });
      if (o.side === 'W') this.wall('z', -EXT, 0, 0, D, y0, y1, o.open, 'brick', { fy, outer: true });
      if (o.side === 'E') this.wall('z', W, W + EXT, 0, D, y0, y1, o.open, 'brick', { fy, outer: true });
    }
    // лестница
    const st = STAIRS, dz = (st.zEnd - st.zLand) / st.steps, half = st.steps * st.rise, C = 'concrete', nc = { co: { walk: true } };
    this.solid(st.x0, 0, 0, st.x1, half, st.zLand, C, { faces: 'xXzZY', mat: 'f_concrete', ...nc });
    for (let i = 0; i < st.steps; i++) {
      const z1 = st.zEnd - i * dz;
      this.solid(st.mid + .06, 0, z1 - dz, st.x1, (i + 1) * st.rise, z1, C, { faces: 'zZY', mat: 'f_concrete', ...nc });
      const z0 = st.zLand + i * dz;
      this.solid(st.x0, half - .25 + i * st.rise * (i > 0 ? 1 : 1), z0, st.mid - .06, half + (i + 1) * st.rise, z0 + dz, C, { faces: 'zZY', mat: 'f_concrete', ...nc });
    }
    this.solid(st.x0, 0, st.zEnd, st.mid - .06, F2, 5.2, C, { faces: 'xXzZY', mat: 'f_concrete', ...nc });
    this.solid(st.x0, 0, st.zLand, st.mid - .06, half - .25, st.zEnd, null, { faces: '' });
    this.solid(st.mid - .06, 0, st.zLand, st.mid + .06, F2 + 0.98, 5.1, C, { faces: 'xXzZY', mat: 'w_concrete' });
    // плиты: коллайдеры для пуль и осмотра
    const slab = (x0, y0, z0, x1, y1, z1) => this.colliders.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2, a: 0, mat: C, slab: true, walk: true, structure: true });
    slab(-30, -.5, -30, 48, 0, 45); slab(0, H, 5.2, W, F2, D); slab(0, H, 0, 6, F2, 5.2); slab(9.6, H, 0, W, F2, 5.2); slab(-EXT, F2 + H, -EXT, W + EXT, F2 + H + .3, D + EXT);
  }

  // Превращает солиды в видимые грани: вычитает закрытые участки, режет по отделке комнат
  faces(opt = {}) {
    const EPS = 1e-3, AX = { x: [0, -1], X: [0, 1], y: [1, -1], Y: [1, 1], z: [2, -1], Z: [2, 1] }, lo = s => [s.x0, s.y0, s.z0], hi = s => [s.x1, s.y1, s.z1];
    const cut = (rects, ax, c, sg, a, b, skip) => {
      for (const t of this.solids) {
        if (t === skip) continue; const L = lo(t), U = hi(t), p = c + sg * EPS; if (L[ax] >= p || U[ax] <= p) continue;
        const next = [];
        for (const r of rects) {
          const a0 = Math.max(r[0], L[a]), a1 = Math.min(r[2], U[a]), b0 = Math.max(r[1], L[b]), b1 = Math.min(r[3], U[b]);
          if (a1 - a0 < EPS || b1 - b0 < EPS) { next.push(r); continue; }
          if (r[0] < a0 - EPS) next.push([r[0], r[1], a0, r[3]]); if (r[2] > a1 + EPS) next.push([a1, r[1], r[2], r[3]]);
          if (r[1] < b0 - EPS) next.push([a0, r[1], a1, b0]); if (r[3] > b1 + EPS) next.push([a0, b1, a1, r[3]]);
        }
        rects = next;
      }
      return rects;
    };
    let owner = 0; const emit = (ax, sg, c, a, b, r, mat, dens) => { const P = (u, v) => { const p = [0, 0, 0]; p[ax] = c; p[a] = u; p[b] = v; return p; }; this.quads.push({ ax, sg, p: [P(r[0], r[1]), P(r[2], r[1]), P(r[2], r[3]), P(r[0], r[3])], w: r[2] - r[0], h: r[3] - r[1], mat, dens, obj: owner }); };
    for (const s of this.solids) for (const f of s.faces) { owner = s.obj;
      const [ax, sg] = AX[f], a = ax === 0 ? 2 : 0, b = ax === 1 ? 2 : 1, L = lo(s), U = hi(s), c = sg > 0 ? U[ax] : L[ax];
      for (const r of cut([[L[a], L[b], U[a], U[b]]], ax, c, sg, a, b, s)) {
        const q = [0, 0, 0]; q[ax] = c + sg * .06; q[a] = (r[0] + r[2]) / 2; q[b] = (r[1] + r[3]) / 2;
        const room = roomAt(q[0], (s.y0 >= F2 - .01 ? F2 : 0) + 1, q[2]), inside = room && q[0] > 0 && q[0] < W && q[2] > 0 && q[2] < D;
        if (s.mat) { emit(ax, sg, c, a, b, r, s.mat, s.dens ?? 20); continue; }
        if (!inside) { emit(ax, sg, c, a, b, r, q[1] < .55 ? 'x_base' : 'x_brick', 7); continue; }
        if (ax === 1) { emit(ax, sg, c, a, b, r, 'w_concrete', 20); continue; }
        const fy = room.f ? F2 : 0;
        if (room.low && r[1] < fy + room.low[1] - EPS && r[3] > fy + room.low[1] + EPS) {
          const m = fy + room.low[1]; emit(ax, sg, c, a, b, [r[0], r[1], r[2], m], room.low[0], 22); emit(ax, sg, c, a, b, [r[0], m, r[2], r[3]], room.wall, 22);
        } else emit(ax, sg, c, a, b, r, room.low && r[3] <= fy + room.low[1] + EPS ? room.low[0] : room.wall, 22);
      }
    }
    if (opt.bare) return;
    for (const r of ROOMS) {
      const y = r.f ? F2 : 0, R = [r.x0, r.z0, r.x1, r.z1];
      if (!r.noFloor) for (const q of cut([R], 1, y, 1, 0, 2, null)) emit(1, 1, y, 0, 2, q, r.floor, 26);
      if (!r.noCeil) for (const q of cut([R], 1, y + H, -1, 0, 2, null)) emit(1, -1, y + H, 0, 2, q, r.ceil, 13);
    }
    // улица
    emit(1, 1, -.02, 0, 2, [-10, D + EXT, 28, 26], 'x_ground', 5); emit(1, 1, -.02, 0, 2, [-10, -8, -EXT, D + EXT], 'x_ground', 1.5); emit(1, 1, -.02, 0, 2, [W + EXT, -8, 28, D + EXT], 'x_ground', 1.5); emit(1, 1, -.02, 0, 2, [-EXT, -8, W + EXT, -EXT], 'x_ground', 1.5);
    emit(1, 1, F2 + H + .3, 0, 2, [-EXT, -EXT, W + EXT, D + EXT], 'x_base', .5);
  }

  // Упаковка граней в атлас карты освещённости (полочный алгоритм)
  pack(size = 2048) {
    const PAD = 1, list = this.quads.map(q => ({ q, w: Math.max(2, Math.round(q.w * q.dens)) + 2 * PAD, h: Math.max(2, Math.round(q.h * q.dens)) + 2 * PAD }));
    for (const c of list) { c.w = Math.min(c.w, size); if (c.h > c.w && c.h <= size) { [c.w, c.h] = [c.h, c.w]; c.rot = true; } }
    list.sort((a, b) => b.h - a.h || b.w - a.w);
    let x = 0, y = 0, row = 0;
    for (const c of list) { if (x + c.w > size) { x = 0; y += row; row = 0; } c.q.lm = [x, y, c.w, c.h, c.rot ? 1 : 0]; x += c.w; row = Math.max(row, c.h); }
    this.lmW = size; this.lmH = y + row;
    for (const q of this.quads) { // uv1: углы грани -> края внутренней области
      const [X, Y, w, h, rot] = q.lm, u0 = (X + PAD) / this.lmW, u1 = (X + w - PAD) / this.lmW, v0 = (Y + PAD) / this.lmH, v1 = (Y + h - PAD) / this.lmH;
      q.uv1 = rot ? [[u0, v0], [u0, v1], [u1, v1], [u1, v0]] : [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    }
  }
}
