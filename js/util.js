// Мелкие математические помощники
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const wrapAngle = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
export const dampAngle = (a, b, k, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-k * dt));
export function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// Детерминированный генератор: сборка уровня обязана быть одинаковой в игре и при запекании света
export function mulberry(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
// Пружина с демпфером (полунеявный Эйлер)
export class Spring {
  constructor(k = 120, d = 14) { this.k = k; this.d = d; this.x = 0; this.v = 0; this.t = 0; }
  update(dt) { const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { this.v += ((this.t - this.x) * this.k - this.v * this.d) * h; this.x += this.v * h; } return this.x; }
  kick(v) { this.v += v; }
  reset() { this.x = this.v = this.t = 0; }
}
// Плавная кривая по ключам [[k, a, b, ...], ...]: эрмитов сплайн без перелётов, на концах скорость нулевая
export function spline(K, k, out = []) {
  const n = K[0].length - 1; if (k <= K[0][0]) { for (let i = 0; i < n; i++) out[i] = K[0][i + 1]; return out; } const L = K.length - 1; if (k >= K[L][0]) { for (let i = 0; i < n; i++) out[i] = K[L][i + 1]; return out; }
  let j = 0; while (k > K[j + 1][0]) j++; const A = K[j], B = K[j + 1], h = B[0] - A[0], t = (k - A[0]) / h, t2 = t * t, t3 = t2 * t, tan = (q, i) => { if (q <= 0 || q >= L) return 0; const a = (K[q][i] - K[q - 1][i]) / (K[q][0] - K[q - 1][0]), b = (K[q + 1][i] - K[q][i]) / (K[q + 1][0] - K[q][0]); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  for (let i = 1; i <= n; i++) out[i - 1] = (2 * t3 - 3 * t2 + 1) * A[i] + (t3 - 2 * t2 + t) * h * tan(j, i) + (3 * t2 - 2 * t3) * B[i] + (t3 - t2) * h * tan(j + 1, i); return out;
}
// Освободить видеопамять: скелеты персонажей и геометрия, которую создаёт каждая новая попытка. Общие модели не трогаем (geo = false)
export function freeGpu(root, geo = true) { root?.traverse(o => { if (o.isSkinnedMesh) o.skeleton.dispose(); if (geo) o.geometry?.dispose(); }); }
