// Текстуры здания «офис» (уровень hq): рисуются кодом при загрузке, свои для этого здания.
// HQ_TEX: имя -> { avg: средний цвет (для запекания), rough, paint(цвет, высота, rnd, размер) }
const N = 512;
const rgb = (c, k = 1) => `rgb(${c.map(v => Math.max(0, Math.min(255, v * k | 0))).join()})`;
const fill = (x, c, a = 0, b = 0, w = N, h = N) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
const speck = (x, r, c, n, s0, s1, spread = .12) => { for (let i = 0; i < n; i++) fill(x, rgb(c, 1 + (r() - .5) * spread * 2), r() * N, r() * N, s0 + r() * (s1 - s0), s0 + r() * (s1 - s0)); };
// плитки/доски по сетке со швом
function grid(x, h, r, c, nx, ny, gap, o = {}) {
  const w = N / nx, hh = N / ny; fill(x, rgb(c, o.seam ?? .6)); fill(h, '#606060');
  for (let j = 0; j < ny; j++) for (let i = -1; i < nx; i++) {
    const off = o.brick && j % 2 ? w / 2 : 0, px = i * w + off + gap, py = j * hh + gap, k = 1 + (((i + nx) % nx) * 7 + j * 13) % 5 / 5 * (o.vary ?? .1) - (o.vary ?? .1) / 2;
    fill(x, rgb(c, k), px, py, w - gap * 2, hh - gap * 2); fill(h, '#b0b0b0', px, py, w - gap * 2, hh - gap * 2);
  }
}
const weave = (x, h, r, c) => { fill(x, rgb(c)); fill(h, '#808080'); speck(x, r, c, 14000, 2, 4, .16); speck(h, r, [128, 128, 128], 9000, 2, 4, .25); };
const T = (avg, rough, paint) => ({ avg, rough, paint });
export const HQ_TEX = {
  herring: T([128, 92, 60], 120, (x, h, r) => { const c = [128, 92, 60], W = 64, L = 128; fill(x, rgb(c, .6)); fill(h, '#606060');
    for (let col = 0; col < N / L * 2; col++) { const dir = col % 2 ? -1 : 1, x0 = col * 256; void x0; }
    for (let col = 0; col < 4; col++) for (let j = -3; j < N / W * 1.5 + 3; j++) { const px = col * L, py = j * W * .75, d = col % 2 ? -1 : 1; for (const [q, k] of [[x, 1 + (r() - .5) * .22], [h, 1]]) { q.save(); q.beginPath(); q.rect(px, 0, L, N); q.clip(); q.fillStyle = q === x ? rgb(c, k) : '#b0b0b0'; q.beginPath(); const s = d * L * .6; q.moveTo(px + 1, py); q.lineTo(px + L - 1, py + s); q.lineTo(px + L - 1, py + s + W * .75 - 3); q.lineTo(px + 1, py + W * .75 - 3); q.fill(); q.restore(); }
      for (const jj of [-N / (W * .75), N / (W * .75)]) void jj; } }),
  carpetNavy: T([112, 98, 84], 240, (x, h, r) => weave(x, h, r, [112, 98, 84])),
  carpetTile: T([92, 94, 96], 240, (x, h, r) => { weave(x, h, r, [92, 94, 96]); for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { fill(x, (i + j) % 2 ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.04)', i * 256, j * 256, 256, 256); fill(h, '#505050', i * 256, j * 256, 256, 3); fill(h, '#505050', i * 256, j * 256, 3, 256); } }),
  carpetRed: T([96, 42, 40], 240, (x, h, r) => weave(x, h, r, [96, 42, 40])),
  linoBlue: T([108, 122, 128], 90, (x, h, r) => { fill(x, rgb([108, 122, 128])); fill(h, '#808080'); speck(x, r, [108, 122, 128], 5000, 2, 7, .2); }),
  terrazzo: T([158, 150, 138], 80, (x, h, r) => { fill(x, rgb([158, 150, 138])); fill(h, '#808080'); speck(x, r, [158, 150, 138], 2600, 3, 10, .4); for (let i = 0; i < 2; i++) { fill(x, '#6a6459', i * 256, 0, 3, N); fill(x, '#6a6459', 0, i * 256, N, 3); } }),
  concFloor: T([112, 110, 104], 190, (x, h, r) => { fill(x, rgb([112, 110, 104])); fill(h, '#808080'); for (let i = 0; i < 220; i++) { x.fillStyle = `rgba(${r() < .5 ? '60,58,52' : '150,148,140'},.07)`; x.beginPath(); x.arc(r() * N, r() * N, 8 + r() * 50, 0, 7); x.fill(); } speck(x, r, [112, 110, 104], 3000, 1, 3, .3); speck(h, r, [128, 128, 128], 3000, 1, 4, .3); }),
  raised: T([120, 124, 128], 110, (x, h, r) => { grid(x, h, r, [120, 124, 128], 2, 2, 3, { vary: .08 }); for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let a = 40; a < 230; a += 38) for (let b = 40; b < 230; b += 38) { x.fillStyle = '#585c60'; x.beginPath(); x.arc(i * 256 + a, j * 256 + b, 5, 0, 7); x.fill(); h.fillStyle = '#d0d0d0'; h.beginPath(); h.arc(i * 256 + a, j * 256 + b, 6, 0, 7); h.fill(); } }),
  checker: T([150, 140, 128], 100, (x, h, r) => grid(x, h, r, [150, 140, 128], 4, 4, 3, { vary: .18 })),
  plaster: T([186, 172, 150], 220, (x, h, r) => { fill(x, rgb([186, 172, 150])); fill(h, '#808080'); speck(x, r, [186, 172, 150], 2500, 2, 6, .05); speck(h, r, [128, 128, 128], 5000, 2, 5, .12); }),
  woodPanel: T([104, 70, 46], 130, (x, h, r) => { grid(x, h, r, [104, 70, 46], 4, 1, 3, { vary: .25, seam: .45 }); for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(40,24,12,${.08 + r() * .1})`; x.fillRect(r() * N, r() * N, 1 + r() * 2, 40 + r() * 160); } }),
  paintSage: T([138, 148, 134], 190, (x, h, r) => { fill(x, rgb([138, 148, 134])); fill(h, '#808080'); speck(x, r, [138, 148, 134], 1800, 3, 9, .04); speck(h, r, [128, 128, 128], 6000, 2, 4, .1); }),
  slats: T([126, 92, 62], 150, (x, h, r) => { grid(x, h, r, [126, 92, 62], 10, 1, 7, { vary: .2, seam: .28 }); }),
  corrWall: T([156, 160, 158], 150, (x, h, r) => { fill(x, rgb([156, 160, 158])); fill(h, '#808080'); speck(x, r, [156, 160, 158], 1500, 3, 8, .04); fill(x, rgb([70, 92, 104]), 0, N * .62, N, N * .38); fill(x, '#c9c4b4', 0, N * .6, N, N * .02); fill(h, '#c0c0c0', 0, N * .6, N, N * .02); }),
  block: T([142, 140, 128], 210, (x, h, r) => { grid(x, h, r, [142, 140, 128], 3, 6, 3, { brick: true, seam: .72 }); speck(x, r, [142, 140, 128], 900, 2, 4, .12); }),
  metalWall: T([104, 110, 116], 110, (x, h, r) => { grid(x, h, r, [104, 110, 116], 3, 2, 3, { vary: .06, seam: .5 }); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) for (const [a, b] of [[14, 14], [156, 14], [14, 242], [156, 242]]) { x.fillStyle = '#3c4044'; x.beginPath(); x.arc(i * N / 3 + a, j * N / 2 + b, 4, 0, 7); x.fill(); } }),
  brickA: T([142, 78, 58], 210, (x, h, r) => { grid(x, h, r, [142, 78, 58], 4, 10, 4, { brick: true, vary: .26, seam: .55 }); speck(x, r, [142, 78, 58], 1500, 2, 4, .2); }),
  paintBlue: T([104, 122, 144], 190, (x, h, r) => { fill(x, rgb([104, 122, 144])); fill(h, '#808080'); speck(x, r, [104, 122, 144], 1800, 3, 9, .04); speck(h, r, [128, 128, 128], 6000, 2, 4, .1); }),
  boardB: T([118, 118, 114], 220, (x, h, r) => { grid(x, h, r, [118, 118, 114], 1, 6, 2, { vary: .14, seam: .75 }); speck(x, r, [118, 118, 114], 2500, 1, 4, .25); for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) { x.fillStyle = '#4c4a46'; x.beginPath(); x.arc(128 + i * 256, 85 + j * 170, 7, 0, 7); x.fill(); } }),
  stepA: T([134, 128, 118], 170, (x, h, r) => { fill(x, rgb([134, 128, 118])); fill(h, '#808080'); speck(x, r, [134, 128, 118], 7000, 2, 6, .3); speck(h, r, [128, 128, 128], 2000, 2, 6, .2); }),
  stepB: T([82, 86, 90], 120, (x, h, r) => { fill(x, rgb([82, 86, 90])); fill(h, '#707070'); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) for (const [q, c] of [[x, '#72787e'], [h, '#d8d8d8']]) { q.save(); q.translate(i * 64 + 32, j * 64 + 32); q.rotate((i + j) % 2 ? .8 : -.8); q.fillStyle = c; q.fillRect(-20, -5, 40, 10); q.restore(); } }),
  ceilTile: T([190, 188, 180], 230, (x, h, r) => { grid(x, h, r, [190, 188, 180], 2, 2, 4, { vary: .03, seam: .55 }); speck(x, r, [150, 148, 142], 2200, 2, 4, .1); }),
  ceilConc: T([120, 118, 112], 230, (x, h, r) => { fill(x, rgb([120, 118, 112])); fill(h, '#808080'); speck(x, r, [120, 118, 112], 3000, 3, 14, .08); speck(h, r, [128, 128, 128], 3000, 3, 9, .2); }),
  doorWood: T([92, 58, 36], 100, (x, h, r) => { fill(x, rgb([92, 58, 36])); fill(h, '#808080'); for (let i = 0; i < 420; i++) { x.fillStyle = `rgba(${r() < .6 ? '34,18,8' : '150,104,66'},${.08 + r() * .12})`; x.fillRect(r() * N, r() * N, 1 + r() * 3, 30 + r() * 180); } }),
  doorSteel: T([96, 108, 112], 110, (x, h, r) => { fill(x, rgb([96, 108, 112])); fill(h, '#808080'); speck(x, r, [96, 108, 112], 2000, 2, 5, .07); speck(h, r, [128, 128, 128], 4000, 2, 4, .08); }),
};
/* ---------- рисование (только в браузере) ---------- */
// Мелкий рельеф, разводы и неровная шероховатость поверх рисунка. h рельеф, m крупные разводы, f мелкая рябь цвета, rv разброс шероховатости, big: 1024 точки
const DET = { herring: { h: .05, m: .10, f: .10, rv: .16, big: 1 }, carpetTile: { h: .34, m: .10, f: .16, rv: .03, big: 1 }, linoBlue: { h: .05, m: .10, f: .06, rv: .16 }, concFloor: { h: .16, m: .20, f: .10, rv: .24, big: 1 }, checker: { h: .05, m: .10, f: .06, rv: .20, big: 1 }, plaster: { h: .22, m: .08, f: .05, rv: .06 }, woodPanel: { h: .07, m: .08, f: .08, rv: .12 },
  paintSage: { h: .16, m: .07, f: .04, rv: .12 }, paintBlue: { h: .16, m: .07, f: .04, rv: .12 }, corrWall: { h: .10, m: .07, f: .04, rv: .14 }, block: { h: .34, m: .12, f: .10, rv: .08, big: 1 }, brickA: { h: .34, m: .16, f: .14, rv: .10, big: 1 }, boardB: { h: .20, m: .16, f: .08, rv: .14 }, stepA: { h: .14, m: .10, f: .10, rv: .16 }, stepB: { h: .10, m: .12, f: .08, rv: .22 },
  ceilTile: { h: .18, m: .05, f: .05, rv: .04 }, ceilConc: { h: .24, m: .14, f: .08, rv: .08 }, doorWood: { h: .06, m: .08, f: .08, rv: .14 }, doorSteel: { h: .07, m: .06, f: .04, rv: .16 } };
export const HQ_USED = Object.keys(DET);
// Бесшовный шум 512×512, пять октав. Один на все текстуры: каждая берёт его со своим сдвигом
let NOISE = null;
export function noiseTile() {
  if (NOISE) return NOISE; let s = 77; const r = () => (s = s * 1664525 + 1013904223 >>> 0) / 4294967296, F = NOISE = { lo: new Float32Array(N * N), hi: new Float32Array(N * N) };
  const oct = (out, cells, amp) => { const g = Float32Array.from({ length: cells * cells }, r), k = cells / N; for (let y = 0; y < N; y++) { const v = y * k, j = v | 0, fy = v - j, sy = fy * fy * (3 - 2 * fy), j1 = (j + 1) % cells; for (let x = 0; x < N; x++) { const u = x * k, i = u | 0, fx = u - i, sx = fx * fx * (3 - 2 * fx), i1 = (i + 1) % cells, a = g[j * cells + i], b = g[j * cells + i1], c = g[j1 * cells + i], d = g[j1 * cells + i1]; out[y * N + x] += amp * (a + (b - a) * sx + (c + (d - c) * sx - a - (b - a) * sx) * sy); } } };
  for (const [c, a] of [[4, .42], [9, .28], [21, .18], [47, .12]]) oct(F.lo, c, a); for (const [c, a] of [[64, .3], [128, .4], [256, .3]]) oct(F.hi, c, a); return F;
}
const blur = (H, M, R) => { // среднее по квадрату со стороной 2R+1, края сшиты
  const A = new Float32Array(M * M), B = new Float32Array(M * M), n = 2 * R + 1; for (let y = 0; y < M; y++) { let s = 0; for (let x = -R; x <= R; x++) s += H[y * M + (x + M) % M]; for (let x = 0; x < M; x++) { A[y * M + x] = s / n; s += H[y * M + (x + R + 1) % M] - H[y * M + (x - R + M) % M]; } }
  for (let x = 0; x < M; x++) { let s = 0; for (let y = -R; y <= R; y++) s += A[((y + M) % M) * M + x]; for (let y = 0; y < M; y++) { B[y * M + x] = s / n; s += A[((y + R + 1) % M) * M + x] - A[((y - R + M) % M) * M + x]; } } return B; };
// Две карты: цвет и вторая с нормалью (R, G), шероховатостью (B) и затенением щелей (A)
export function paintHQ(name, texture, dataTexture) {
  const d = HQ_TEX[name], D = DET[name] ?? { h: .05, m: .06, f: .05, rv: .08 }, M = D.big ? 1024 : N, q = M / N, mk = () => { const c = document.createElement('canvas'); c.width = c.height = M; const x = c.getContext('2d', { willReadFrequently: true }); x.scale(q, q); return [c, x]; }, [c, cx] = mk(), [, hx] = mk();
  let s = 11; for (const ch of name) s = s * 31 + ch.charCodeAt(0) >>> 0; const r = () => (s = s * 1664525 + 1013904223 >>> 0) / 4294967296; d.paint(cx, hx, r);
  const F = noiseTile(), P = hx.getImageData(0, 0, M, M).data, col = cx.getImageData(0, 0, M, M), C = col.data, H = new Float32Array(M * M), ox = s % N, oy = (s >>> 9) % N, lo = (x, y) => F.lo[((y + oy) % N) * N + (x + ox) % N], hi = (x, y) => F.hi[((y + ox) % N) * N + (x + oy) % N], out = new Uint8Array(M * M * 4);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const i = y * M + x, a = lo(x / q | 0, y / q | 0) - .5, b = hi(x, y) - .5; H[i] = P[i * 4] / 255 + b * D.h; const k = 1 + a * D.m * 2.6 + b * D.f * 1.6; for (let e = 0; e < 3; e++) C[i * 4 + e] = Math.max(0, Math.min(255, C[i * 4 + e] * k)); out[i * 4 + 2] = Math.max(12, Math.min(255, d.rough + 255 * (a * D.rv * 2.4 + b * D.rv * .5))); }
  const near = blur(H, M, 2 * q), far = blur(H, M, 9 * q), g = 165;
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const i = y * M + x, X = (H[y * M + (x + 1) % M] - H[y * M + (x + M - 1) % M]) * g, Y = (H[((y + 1) % M) * M + x] - H[((y + M - 1) % M) * M + x]) * g; out[i * 4] = Math.max(0, Math.min(255, 128 - X)); out[i * 4 + 1] = Math.max(0, Math.min(255, 128 - Y)); out[i * 4 + 3] = 255 * Math.max(.3, Math.min(1, 1 - 1.5 * Math.max(0, near[i] - H[i]) - 1.3 * Math.max(0, far[i] - H[i]))); }
  cx.putImageData(col, 0, 0); return { c: texture(c), n: dataTexture(out, M, M) };
}
// Табличка «служебное»: рисуется вверх ногами, потому что холсты не переворачиваются
// Гладкость полов: зал и склад ловят отблески ламп
HQ_TEX.checker.rough = 84; HQ_TEX.concFloor.rough = 108; HQ_TEX.linoBlue.rough = 100;
export function paintSign(texture) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.translate(0, 256); x.scale(1, -1);
  x.fillStyle = '#c9c2ac'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#2a2a28'; x.lineWidth = 5; x.strokeRect(6, 92, 244, 72); x.fillStyle = '#201f1d'; x.font = 'bold 38px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('СЛУЖЕБНОЕ', 128, 130);
  const n = document.createElement('canvas'); n.width = n.height = 4; const q = n.getContext('2d'); q.fillStyle = 'rgb(128,128,170)'; q.fillRect(0, 0, 4, 4); const nt = texture(n); nt.colorSpace = ''; return { c: texture(c), n: nt };
}
