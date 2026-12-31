// НАВИГАЦИЯ: сетка проходимости двух этажей + лестница, A*, сглаживание пути, поиск укрытий.
import { STAIRS, F2, W, D } from '../level/layout.js';
import { rand } from '../util.js';
const C = .25, NX = Math.round(W / C), NZ = Math.round(D / C), N = NX * NZ;
export class Nav {
  constructor(physics, doors) {
    this.ph = physics; this.doors = doors; this.ok = new Uint8Array(N * 2); this.y = new Float32Array(N * 2); this.pen = new Float32Array(N * 2); this.door = new Int8Array(N * 2).fill(-1); this.link = new Int32Array(N * 2).fill(-1);
    for (const d of doors) d.col.off = true;
    for (let f = 0; f < 2; f++) for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = (i + .5) * C, z = (j + .5) * C, k = f * N + j * NX + i, s = STAIRS.height(x, z); let y = f ? F2 : 0; if (s !== null) { if (f) continue; y = (z > STAIRS.zEnd && x > STAIRS.mid) ? 0 : s; } if (f && s === null && x > 6 && x < 9.6 && z < 5.1) continue; this.y[k] = y; this.ok[k] = physics.blocked(x, y, z, .24, 1.7) ? 0 : 1; }
    for (const d of doors) d.col.off = false;
    for (let k = 0; k < N * 2; k++) if (this.ok[k]) { let p = 0; const i = k % NX, j = (k % N) / NX | 0, f = k / N | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= NX || z >= NZ || !this.ok[f * N + z * NX + x]) p++; } this.pen[k] = p * .09; }
    doors.forEach((d, n) => { if (d.id.startsWith('main')) return; const f = d.d.f, r = d.d.ax === 'x' ? [.45, .3] : [.3, .45]; for (let k = f * N; k < f * N + N; k++) { const x = (k % NX + .5) * C, z = (((k % N) / NX | 0) + .5) * C; if (Math.abs(x - d.mid.x) < r[0] && Math.abs(z - d.mid.z) < r[1]) this.door[k] = n; } });
    // Куда распахивается дверь: стоять и прятаться там нельзя, полотно прижмёт к мебели
    this.sw = new Uint8Array(N * 2); for (const d of doors) { const a0 = d.angle; d.angle = Math.PI / 2; d.apply(); const X = d.d.ax === 'x', s = Math.sign(X ? d.center.z - d.mid.z : d.center.x - d.mid.x) || 1; d.angle = a0; d.apply(); for (let k = d.d.f * N; k < d.d.f * N + N; k++) { if (!this.ok[k]) continue; const x = (k % NX + .5) * C, z = (((k % N) / NX | 0) + .5) * C; if (Math.hypot(x - d.b.x, z - d.b.z) < d.w + .24 && (X ? z - d.mid.z : x - d.mid.x) * s > -.1) this.sw[k] = 1; } }
    // стык верхней площадки лестницы с коридором второго этажа
    for (let i = 0; i < NX; i++) { const x = (i + .5) * C; if (x < 6.15 || x > 7.75) continue; let a = -1, b = -1; for (let j = 0; j < NZ; j++) { const z = (j + .5) * C, k = j * NX + i; if (z < 5.1 && z > STAIRS.zEnd && this.ok[k]) a = k; if (b < 0 && z > 5.1 && this.ok[N + k]) b = N + k; } if (a >= 0 && b >= 0) { this.link[a] = b; this.link[b] = a; } }
    this.g = new Float32Array(N * 2); this.from = new Int32Array(N * 2); this.st = new Uint32Array(N * 2); this.cl = new Uint32Array(N * 2); this.run = 0;
  }
  layer(x, y, z) { return STAIRS.height(x, z) !== null ? 0 : y > F2 - .8 ? 1 : 0; }
  idx(x, y, z) { const i = Math.floor(x / C), j = Math.floor(z / C); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : this.layer(x, y, z) * N + j * NX + i; }
  pos(k) { return { x: (k % NX + .5) * C, y: this.y[k], z: (((k % N) / NX | 0) + .5) * C }; }
  stand(x, y, z) { return this.walk(x, y, z) && !this.sw[this.idx(x, y, z)]; }   // можно стоять: проходимо и дверь не заденет
  walk(x, y, z) { const k = this.idx(x, y, z); return k >= 0 && this.ok[k] === 1 && Math.abs(this.y[k] - y) < 1.2; }
  near(x, y, z, r = 7) { const k = this.idx(Math.min(W - .1, Math.max(.1, x)), y, Math.min(D - .1, Math.max(.1, z))); if (k < 0) return -1; if (this.ok[k]) return k; const f = k / N | 0, i = k % NX, j = (k % N) / NX | 0; let b = -1, bd = 1e9; for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) { const X = i + p, Z = j + q; if (X < 0 || Z < 0 || X >= NX || Z >= NZ) continue; const n = f * N + Z * NX + X, d = p * p + q * q; if (this.ok[n] && d < bd && Math.abs(this.y[n] - y) < 1.3) { bd = d; b = n; } } return b; }
  // A*. Возвращает массив точек или null
  path(a, b, o = {}) {
    const s = this.near(a.x, a.y, a.z), e = this.near(b.x, b.y, b.z); if (s < 0 || e < 0) return null; const R = ++this.run, G = this.g, E = this.pos(e), H = k => { const p = this.pos(k); return Math.hypot(p.x - E.x, p.z - E.z) + Math.abs(p.y - E.y) * 1.6; }, heap = [], hp = [], push = (k, f) => { let i = heap.length; heap.push(k); hp.push(f); while (i > 0) { const p = i - 1 >> 1; if (hp[p] <= f) break; heap[i] = heap[p]; hp[i] = hp[p]; i = p; } heap[i] = k; hp[i] = f; }, pop = () => { const r = heap[0], k = heap.pop(), f = hp.pop(), n = heap.length; if (n) { let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hp[c + 1] < hp[c]) c++; if (hp[c] >= f) break; heap[i] = heap[c]; hp[i] = hp[c]; i = c; } heap[i] = k; hp[i] = f; } return r; };
    G[s] = 0; this.st[s] = R; this.from[s] = -1; push(s, H(s)); let n = 0, found = false; const lim = o.limit ?? 9000;
    while (heap.length && n++ < lim) { const k = pop(); if (this.cl[k] === R) continue; this.cl[k] = R; if (k === e) { found = true; break; } const f = k / N | 0, i = k % NX, j = (k % N) / NX | 0, go = (m, d) => { if (!this.ok[m] || this.cl[m] === R || Math.abs(this.y[m] - this.y[k]) > .5) return; const dr = this.door[m]; let c = d + this.pen[m] * d + (dr >= 0 && this.doors[dr].angle < .9 ? (o.doorCost ?? .5) : 0); if (o.avoid) { const p = this.pos(m), q = Math.hypot(p.x - o.avoid.x, p.z - o.avoid.z); if (q < 6 && Math.abs(p.y - o.avoid.y) < 1.5) c += (6 - q) * .35; } const g = G[k] + c; if (this.st[m] !== R || g < G[m]) { G[m] = g; this.st[m] = R; this.from[m] = k; push(m, g + H(m)); } };
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const X = i + a, Z = j + b; if (X < 0 || Z < 0 || X >= NX || Z >= NZ) continue; if (a && b && (!this.ok[f * N + j * NX + X] || !this.ok[f * N + Z * NX + i])) continue; go(f * N + Z * NX + X, (a && b ? 1.414 : 1) * C); } if (this.link[k] >= 0) go(this.link[k], C); }
    if (!found) return null; const P = []; for (let k = e; k >= 0; k = this.from[k]) { const p = this.pos(k); p.door = this.door[k]; P.push(p); } P.reverse(); let len = 0; for (let i = 1; i < P.length; i++) len += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z); if (o.raw) { P.len = len; return P; }
    // спрямление
    const out = [P[0]]; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 34); while (j > i + 1 && !this.line(P[i], P[j])) j--; out.push(P[j]); i = j; } out.len = len; return out;
  }
  line(a, b) { if (Math.abs(a.y - b.y) > .02) { if (STAIRS.height(a.x, a.z) === null || STAIRS.height(b.x, b.z) === null) return false; if ((a.x > STAIRS.mid) !== (b.x > STAIRS.mid)) return false; } const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l / .11); for (let i = 1; i < n; i++) { const t = i / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; const k = this.idx(x, a.y + (b.y - a.y) * t, z); if (k < 0 || !this.ok[k] || this.pen[k] > .5) return false; } return true; }
  random(c, r0, r1) { for (let i = 0; i < 24; i++) { const a = rand(6.28), d = rand(r0, r1), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (this.walk(x, c.y, z)) return { x, y: c.y, z }; } return null; }
  /* Укрытие: место, скрытое от угрозы, с точкой выглядывания рядом или низкое укрытие. */
  cover(me, threat, taken, R = 7.5) {
    const E = { x: threat.x, y: threat.y + 1.45, z: threat.z }, H = {}, P = {}; let best = null, bs = 1e9;
    for (let i = 0; i < 70; i++) {
      const a = rand(6.28), d = Math.sqrt(Math.random()) * R, x = me.x + Math.cos(a) * d, z = me.z + Math.sin(a) * d; if (!this.stand(x, me.y, z)) continue; const dt = Math.hypot(x - threat.x, z - threat.z); if (dt < 2.6) continue; if (taken.some(t => Math.hypot(t.x - x, t.z - z) < 1.1)) continue;
      H.x = x; H.z = z; H.y = me.y + .75; if (this.ph.sees(E, H)) continue; H.y = me.y + 1.55; const high = this.ph.sees(E, H); let peek = null; if (!high) { for (let q = 0; q < 8 && !peek; q++) { const b = q / 8 * 6.283, X = x + Math.cos(b) * .75, Z = z + Math.sin(b) * .75; if (!this.walk(X, me.y, Z)) continue; P.x = X; P.z = Z; P.y = me.y + 1.5; if (this.ph.sees(E, P)) peek = { x: X, y: me.y, z: Z }; } if (!peek) continue; }
      const back = Math.hypot(me.x - threat.x, me.z - threat.z) - dt, s = d * 1.0 + Math.max(0, back) * 1.1 + (high ? .8 : 0) + (this.pen[this.idx(x, me.y, z)] ? 0 : .5) + rand(.8); if (s < bs) { bs = s; best = { x, y: me.y, z, crouch: high, peek }; }
    } return best;
  }
}
