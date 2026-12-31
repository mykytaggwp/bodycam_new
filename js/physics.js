// ФИЗИКА: коллайдеры-коробки (с поворотом вокруг Y), столкновения капсулы, лучи пуль и обзора.
import { STAIRS, F2, H, floorOf } from './level/layout.js';
import { clamp } from './util.js';
const CELL = 1.5, AREA = { x0: -14, z0: -12, nx: 32, nz: 30 };   // сетка здания; у полигона своя
export class Physics {
  constructor(colliders, area) {
    this.flat = !!area; this.floorAt = area?.ground; this.noVault = area?.noVault; const A = area ?? AREA; this.OX = A.x0; this.OZ = A.z0; this.NX = A.nx; this.NZ = A.nz; const { NX, NZ } = this; this.list = []; this.cells = Array.from({ length: NX * NZ }, () => []); this.dynamic = []; this.stamp = 0;
    for (const c of colliders) this.add(c);
  }
  _init(c) { c.cos = Math.cos(c.a); c.sin = Math.sin(c.a); const ex = Math.abs(c.cos) * c.hx + Math.abs(c.sin) * c.hz, ez = Math.abs(c.sin) * c.hx + Math.abs(c.cos) * c.hz; c.ex = ex; c.ez = ez; c.q = 0; return c; }
  add(c) {
    const { OX, OZ, NX, NZ } = this;
    this._init(c); this.list.push(c);
    const x0 = clamp(Math.floor((c.x - c.ex - OX) / CELL), 0, NX - 1), x1 = clamp(Math.floor((c.x + c.ex - OX) / CELL), 0, NX - 1), z0 = clamp(Math.floor((c.z - c.ez - OZ) / CELL), 0, NZ - 1), z1 = clamp(Math.floor((c.z + c.ez - OZ) / CELL), 0, NZ - 1);
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.cells[z * NX + x].push(c); return c;
  }
  addDynamic(c) { this._init(c); this.dynamic.push(c); return c; }   // двери
  updateDynamic(c) { this._init(c); }

  // Пересечение луча с коллайдером: [вход, выход, ось]
  _slab(c, ox, oy, oz, dx, dy, dz, max) {
    const rx = ox - c.x, rz = oz - c.z, lx = rx * c.cos - rz * c.sin, lz = rx * c.sin + rz * c.cos, ax = dx * c.cos - dz * c.sin, az = dx * c.sin + dz * c.cos, ly = oy - c.y;
    let t0 = -1e9, t1 = max, n = -1;
    for (let k = 0; k < 3; k++) {
      const o = k === 0 ? lx : k === 1 ? ly : lz, d = k === 0 ? ax : k === 1 ? dy : az, h = k === 0 ? c.hx : k === 1 ? c.hy : c.hz;
      if (Math.abs(d) < 1e-9) { if (o < -h || o > h) return null; continue; }
      let a = (-h - o) / d, b = (h - o) / d; if (a > b) { const q = a; a = b; b = q; } if (a > t0) { t0 = a; n = k; } if (b < t1) t1 = b; if (t0 > t1) return null;
    }
    if (t1 < 0) return null; const R = this._r ??= { t0: 0, t1: 0, nx: 0, ny: 0, nz: 0 }; R.t0 = t0; R.t1 = t1;
    const s = n === 0 ? -Math.sign(ax) : n === 1 ? -Math.sign(dy) : -Math.sign(az); // нормаль обратно в мир
    if (n === 0) { R.nx = c.cos * s; R.ny = 0; R.nz = -c.sin * s; } else if (n === 1) { R.nx = R.nz = 0; R.ny = s; } else { R.nx = c.sin * s; R.ny = 0; R.nz = c.cos * s; }
    return R;
  }
  _cells(ox, oz, dx, dz, max, fn) { // обход сетки вдоль луча
    const { OX, OZ, NX, NZ } = this;
    let x = Math.floor((ox - OX) / CELL), z = Math.floor((oz - OZ) / CELL); const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ix = Math.abs(dx) < 1e-9 ? 1e9 : 1 / Math.abs(dx), iz = Math.abs(dz) < 1e-9 ? 1e9 : 1 / Math.abs(dz);
    let tx = ((sx > 0 ? OX + (x + 1) * CELL - ox : ox - OX - x * CELL)) * ix, tz = ((sz > 0 ? OZ + (z + 1) * CELL - oz : oz - OZ - z * CELL)) * iz, t = 0;
    for (let i = 0; i < 80; i++) { if (x >= 0 && z >= 0 && x < NX && z < NZ) { if (fn(this.cells[z * NX + x], t)) return; } if (tx < tz) { t = tx; tx += CELL * ix; x += sx; } else { t = tz; tz += CELL * iz; z += sz; } if (t > max) return; }
  }
  // Ближайшее попадание. skip(c) -> true пропустить
  ray(ox, oy, oz, dx, dy, dz, max = 60, skip) {
    const st = ++this.stamp; let best = max, hit = null;
    const test = c => { if (c.q === st) return; c.q = st; if (c.off || (skip && skip(c))) return; const r = this._slab(c, ox, oy, oz, dx, dy, dz, best); if (r && r.t0 > 1e-5 && r.t0 < best) { best = r.t0; hit = hit || {}; hit.c = c; hit.t = r.t0; hit.exit = r.t1; hit.nx = r.nx; hit.ny = r.ny; hit.nz = r.nz; } };
    for (const c of this.dynamic) test(c);
    this._cells(ox, oz, dx, dz, max, (l, t) => { if (t > best + CELL * 1.5) return true; for (const c of l) test(c); });
    if (hit) { hit.x = ox + dx * hit.t; hit.y = oy + dy * hit.t; hit.z = oz + dz * hit.t; } return hit;
  }
  // Прямая видимость между точками (стёкла и прозрачные стойки не мешают)
  sees(a, b, skipFn) {
    let dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; const l = Math.hypot(dx, dy, dz); if (l < .01) return true; dx /= l; dy /= l; dz /= l; const st = ++this.stamp; let blocked = false;
    const test = c => { if (c.q === st) return false; c.q = st; if (c.off || c.see || c.mat === 'glass' || (skipFn && skipFn(c))) return false; const r = this._slab(c, a.x, a.y, a.z, dx, dy, dz, l - .02); return r && r.t1 > .02 && r.t0 < l - .02; };
    for (const c of this.dynamic) if (test(c)) return false;
    this._cells(a.x, a.z, dx, dz, l, li => { for (const c of li) if (test(c)) { blocked = true; return true; } }); return !blocked;
  }
  // Сколько стен между точками (для звука)
  walls(a, b) {
    let dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; const st = ++this.stamp; let n = 0, last = -1;
    const test = c => { if (c.q === st) return; c.q = st; if (c.off || c.mat === 'glass' || !(c.structure || c.door)) return; const r = this._slab(c, a.x, a.y, a.z, dx, dy, dz, l); if (r && r.t1 - r.t0 > .02 && Math.abs(r.t0 - last) > .05) { n += c.slab ? 2 : c.door ? .6 : 1; last = r.t0; } };
    for (const c of this.dynamic) test(c); this._cells(a.x, a.z, dx, dz, l, li => { for (const c of li) test(c); }); return n;
  }
  // Высота пола под точкой с учётом лестницы
  ground(x, z, y) {
    if (this.floorAt) return this.floorAt(x, z, y);
    if (this.flat) return 0;
    const s = STAIRS.height(x, z); if (s !== null) { if (z > STAIRS.zEnd && y < F2 - .8 && x < STAIRS.mid) return 0; return s; }
    return (x > 0 && x < 18 && z > 0 && z < 12 && floorOf(y) === 1) ? F2 : 0;
  }
  // На чём стоят ноги: пол или верх предмета не выше step над текущей высотой
  support(x, z, y, r = .15, step = .32) {
    const { OX, OZ, NX, NZ } = this;
    let g = this.ground(x, z, y); const st = ++this.stamp, x0 = Math.floor((x - r - OX) / CELL), x1 = Math.floor((x + r - OX) / CELL), z0 = Math.floor((z - r - OZ) / CELL), z1 = Math.floor((z + r - OZ) / CELL);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) if (i >= 0 && j >= 0 && i < NX && j < NZ) for (const c of this.cells[j * NX + i]) { if (c.q === st) continue; c.q = st; if (c.off || c.walk || c.slab || c.door || c.mat === 'glass') continue; const t = c.y + c.hy; if (t <= g || t > y + step) continue; const rx = x - c.x, rz = z - c.z, lx = Math.abs(rx * c.cos - rz * c.sin) - c.hx, lz = Math.abs(rx * c.sin + rz * c.cos) - c.hz; if (lx < r && lz < r) g = t; } return g;
  }
  // Выталкивание круга из коллайдеров. pos: {x,y,z} ноги; h рост; onDoor(c, глубина, нормаль)
  resolve(pos, r, h, onDoor) {
    const { OX, OZ, NX, NZ } = this;
    let touched = false;
    for (let it = 0; it < 3; it++) {
      let moved = false; const st = ++this.stamp;
      const test = c => {
        if (c.q === st) return; c.q = st; if (c.off || c.walk) return; if (c.y + c.hy < pos.y + .3 || c.y - c.hy > pos.y + h) return;
        const rx = pos.x - c.x, rz = pos.z - c.z, lx = rx * c.cos - rz * c.sin, lz = rx * c.sin + rz * c.cos, px = clamp(lx, -c.hx, c.hx), pz = clamp(lz, -c.hz, c.hz); let dx = lx - px, dz = lz - pz, d = dx * dx + dz * dz; if (d >= r * r) return;
        let nx, nz, dep; if (d > 1e-10) { d = Math.sqrt(d); nx = dx / d; nz = dz / d; dep = r - d; } else { const qx = c.hx - Math.abs(lx), qz = c.hz - Math.abs(lz); if (qx < qz) { nx = Math.sign(lx) || 1; nz = 0; dep = qx + r; } else { nx = 0; nz = Math.sign(lz) || 1; dep = qz + r; } }
        const wx = nx * c.cos + nz * c.sin, wz = -nx * c.sin + nz * c.cos; if (c.door && onDoor) { const k = onDoor(c, dep, wx, wz); dep *= k; }
        pos.x += wx * dep; pos.z += wz * dep; moved = touched = true;
      };
      for (const c of this.dynamic) test(c);
      const x0 = Math.floor((pos.x - r - OX) / CELL), x1 = Math.floor((pos.x + r - OX) / CELL), z0 = Math.floor((pos.z - r - OZ) / CELL), z1 = Math.floor((pos.z + r - OZ) / CELL);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (x >= 0 && z >= 0 && x < NX && z < NZ) for (const c of this.cells[z * NX + x]) test(c);
      if (!moved) break;
    }
    return touched;
  }
  blocked(x, y, z, r, h) { const p = { x, y, z }; return this.resolve(p, r, h) && Math.hypot(p.x - x, p.z - z) > .01; }
}
// Луч против капсулы: возвращает t или -1
export function rayCapsule(o, d, a, b, r) {
  const bax = b.x - a.x, bay = b.y - a.y, baz = b.z - a.z, oax = o.x - a.x, oay = o.y - a.y, oaz = o.z - a.z, baba = bax * bax + bay * bay + baz * baz, bard = bax * d.x + bay * d.y + baz * d.z, baoa = bax * oax + bay * oay + baz * oaz, rdoa = d.x * oax + d.y * oay + d.z * oaz, oaoa = oax * oax + oay * oay + oaz * oaz;
  const A = baba - bard * bard; let B = baba * rdoa - baoa * bard, C = baba * oaoa - baoa * baoa - r * r * baba, h = B * B - A * C;
  if (h >= 0) { const t = (-B - Math.sqrt(h)) / A, y = baoa + t * bard; if (y > 0 && y < baba) return t; const ox = y <= 0 ? oax : o.x - b.x, oy = y <= 0 ? oay : o.y - b.y, oz = y <= 0 ? oaz : o.z - b.z; B = d.x * ox + d.y * oy + d.z * oz; C = ox * ox + oy * oy + oz * oz - r * r; h = B * B - C; if (h > 0) return -B - Math.sqrt(h); }
  return -1;
}
