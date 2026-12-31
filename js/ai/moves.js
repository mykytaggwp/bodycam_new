// ДВИЖЕНИЯ ИЗ ЗАПИСЕЙ: походки и покой живых людей (данные CMU, tools/moves/build.py). Здесь только таблицы: таз, грудь, голова, руки и перекат стопы по фазе шага.
// Куда встаёт стопа, решает body.js, поэтому опорная нога не скользит при любой скорости и направлении.
export const BODY = 24;   // каналы тела: 0-2 таз (вбок, высота, вперёд, в длинах ноги), 3-5 таз (рыскание, наклон, крен), 6-8 грудь, 9-11 голова, 12-23 направления плеч и предплечий
const MIR = [-1, 1, 1, -1, 1, -1, -1, 1, -1, -1, 1, -1];
// Сгладить и сгустить таблицу кубической кривой: per замкнутая ли она
function dense(a, m, per) {
  const n = a.length, k = per ? n * m : (n - 1) * m, o = new Float32Array(k + 1), at = i => per ? a[(i + n) % n] : a[i < 0 ? 0 : i >= n ? n - 1 : i];
  for (let i = 0; i <= k; i++) { const x = i / m, j = Math.min(per ? n : n - 2, Math.floor(x)), t = x - j, p = at(j - 1), q = at(j), r = at(j + 1), s = at(j + 2); o[i] = q + .5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p))); } return o;
}
export const tab = (a, u) => { const x = u * (a.length - 1), i = x | 0; return i >= a.length - 1 ? a[a.length - 1] : a[i] + (a[i + 1] - a[i]) * (x - i); };
export function parseMoves(buf) {
  const n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)).trim()), D = new Int16Array(buf, 4 + n), get = ([o, s], l) => Array.from(D.subarray(o, o + l), v => v * s), out = { gait: {}, idle: {} };
  for (const g of H.gaits) {
    const q = { n: g.n, T: g.T, v: g.v, dir: g.dir, duty: g.duty, fx: g.fx, fz: g.fz, fy: g.fy, body: g.body.map(c => dense(get(c, H.phases), 4, true)), foot: g.foot.map(f => f.map(c => dense(get(c, H.swing), 4, false))) }; out.gait[g.n] = q;
    // зеркальная копия: шаг в другую сторону, фаза сдвинута на полцикла
    const sh = (a, k) => { const m = a.length - 1, r = new Float32Array(m + 1); for (let i = 0; i <= m; i++) r[i] = a[(i + m / 2) % m] * k; return r; }, B = q.body, arm = i => [12, 13, 14, 15, 16, 17].map(c => sh(B[c + (i ? 0 : 6)], c % 3 === 0 ? -1 : 1));
    out.gait[g.n + '-'] = { ...q, n: g.n + '-', dir: -g.dir, fx: [-g.fx[1], -g.fx[0]], fz: [g.fz[1], g.fz[0]], fy: [-g.fy[1], -g.fy[0]], body: [...MIR.map((k, c) => sh(B[c], k)), ...arm(0), ...arm(1)], foot: [q.foot[1], q.foot[0]].map(f => f.map((t, c) => c === 3 || c === 5 ? t.map(v => -v) : t)) };
  }
  for (const d of H.idles) { const c = d.ch.map(x => dense(get(x, d.len), 4, false)), m = c.map(a => a.reduce((s, v) => s + v, 0) / a.length); for (const k of [7, 10]) for (let i = 0; i < c[k].length; i++) c[k][i] -= m[k]; out.idle[d.n] = { n: d.n, T: (d.len - 1) / d.fps, ch: c, h: m[1] }; } return out;
}
