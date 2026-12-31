// МАШИНЫ И ДЕРЕВЬЯ ДВОРА. Кузов натянут по боковому профилю и поперечным сечениям, стёкла, швы дверей и арки лежат на его поверхности.
// Без three.js: один код для игры и для запекания света.
import { mulberry } from '../util.js';
const PI = Math.PI, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const line = P => z => { if (z <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (z <= P[i][0]) { const [a, b] = [P[i - 1], P[i]]; return a[1] + (b[1] - a[1]) * (z - a[0]) / (b[0] - a[0]); } return P[P.length - 1][1]; };
const soft = (P, d) => { const f = line(P); return z => (f(z - d) + 2 * f(z) + f(z + d)) / 4; };

/* ---------- кузов ---------- */
// top: верхний контур по длине, wide: полуширина, belt: линия под окнами, sill: порог, tumble: завал боковин к крыше
function shape(o) {
  const top = soft(o.top, o.round ?? .05), wide = soft(o.wide, .08), belt = soft(o.belt, .06), e = o.e ?? .40;
  const w = (z, y) => wide(z) * (1 - o.tumble * sm(belt(z) - .02, o.high, y)), yb = z => Math.min(top(z) - .05, belt(z));
  // боковина: x на высоте y
  const side = (z, y) => { const b = yb(z), t = top(z); if (y <= b) { const k = Math.min(1, Math.max(0, (b - y) / (b - o.sill))); return w(z, b) * (1 + (o.bulge ?? .012) * Math.sin(PI * k)) - .055 * sm(.74, 1, k); } const q = Math.min(.9995, (y - b) / Math.max(.01, t - b)); return w(z, y) * Math.pow(1 - Math.pow(q, 2 / e), e / 2); };
  // точка сечения: s 0 середина крыши, .6 линия окон, 1 порог
  const pt = (z, s) => { const b = yb(z), t = top(z); if (s < .6) { const a = s / .6 * PI / 2, y = b + (t - b) * Math.pow(Math.max(0, Math.cos(a)), e); return [w(z, y) * Math.pow(Math.sin(a), e), y]; } const y = b + (o.sill - b) * (s - .6) / .4; return [side(z, y), y]; };
  return { top, side, pt, yb, o };
}
function grid(b, mat, nu, nv, f, S = 1) { // гладкая сетка с нормалями наружу
  const ms = b.mesh(mat), base = ms.count, E = 1e-3, P = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv));
  const at = (i, j) => P[j * (nu + 1) + i]; let flip = 0; const N = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = at(Math.max(0, i - 1), j), c = at(Math.min(nu, i + 1), j), d = at(i, Math.max(0, j - 1)), g = at(i, Math.min(nv, j + 1)), s = c.map((v, k) => v - a[k]), t = g.map((v, k) => v - d[k]); let n = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]]; const l = Math.hypot(...n); n = l > E * E ? n.map(v => v / l) : [0, 0, 0]; const p = at(i, j); flip += n[0] * p[0] + n[1] * (p[1] - .8); N.push(n); }
  const k = flip < 0 ? -1 : 1; P.forEach((p, i) => { let n = N[i]; if (!n[0] && !n[1] && !n[2]) n = [0, 0, Math.sign(p[2]) * k]; b.vert(ms, ...p, n[0] * k, n[1] * k, n[2] * k, p[2] * S, (Math.abs(n[1]) > .7 ? p[0] : p[1]) * S); });
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = base + j * (nu + 1) + i, r = q + 1, s = q + nu + 1, t = s + 1; k > 0 ? ms.i.push(q, r, s, r, t, s) : ms.i.push(q, s, r, r, s, t); }
}
function body(b, mat, H, Z, nv = 30) { // Z: [z, поджатие сечения]: к торцам сечение стягивается и закрывает кузов
  const n = (Z.length - 1) * 2, mid = (H.o.sill + H.o.belt[0][1]) / 2; grid(b, mat, n, nv, (u, v) => { const q = Math.min(Z.length - 1.0001, u * (Z.length - 1)), i = q | 0, f = q - i, z = Z[i][0] + (Z[i + 1][0] - Z[i][0]) * f, k = Z[i][1] + (Z[i + 1][1] - Z[i][1]) * f, s = Math.abs(2 * v - 1), g = v < .5 ? 1 : -1, [x, y] = H.pt(z, s); return [g * x * k, mid + (y - mid) * k, z]; }, .7);
}
// Четырёхугольник на боковине: углы [z, y]
const panel = (b, mat, H, C, off, nu = 8, nv = 5) => { for (const g of [1, -1]) grid(b, mat, nu, nv, (u, v) => { const l = (a, c, t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], p = l(l(C[0], C[1], u), l(C[3], C[2], u), v); return [g * (H.side(p[0], p[1]) + off), p[1], p[0]]; }); };
// Лист на верхней стороне (лобовое, заднее стекло): z0..z1, s0 доля полуширины
const sheetTop = (b, mat, H, z0, z1, s0, s1, off, nz = 0) => grid(b, mat, 14, 6, (u, v) => { const z = z0 + (z1 - z0) * v, s = (2 * u - 1) * (s0 + (s1 - s0) * v), [x, y] = H.pt(z, Math.abs(s)); return [Math.sign(s) * x * (1 + off * .4), y + off, z + nz]; });
// Шов: тёмная полоска по ломаной на боковине
function seam(b, H, pts, w = .0085, sides = [1, -1], mat = 'black') {
  const ms = b.mesh(mat); for (const g of sides) for (let i = 0; i < pts.length - 1; i++) { const [a, c] = [pts[i], pts[i + 1]], dz = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dz, dy), nz = -dy / l * w / 2, ny = dz / l * w / 2, n = Math.max(1, Math.round(l / .16)), base = ms.count; for (let k = 0; k <= n; k++) { const z = a[0] + dz * k / n, y = a[1] + dy * k / n; for (const q of [1, -1]) b.vert(ms, g * (H.side(z, y) + .0022), y + ny * q, z + nz * q, g, 0, 0, k * .1, q * .01); } for (let k = 0; k < n; k++) { const q = base + k * 2; ms.i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2, q, q + 2, q + 1, q + 1, q + 2, q + 3); } }
}
function arch(b, x, y, z, r, sill, lip) { // колёсная ниша: тёмный полукруг и кант
  const ms = b.mesh('void'), a0 = Math.asin(Math.max(-1, (sill - y) / r)), n = 18; for (const g of [1, -1]) { const base = ms.count; b.vert(ms, g * x, Math.max(sill, y), z, g, 0, 0, 0, 0); for (let i = 0; i <= n; i++) { const a = a0 + (PI - 2 * a0) * i / n; b.vert(ms, g * x, y + Math.sin(a) * r, z + Math.cos(a) * r, g, 0, 0, Math.cos(a), Math.sin(a)); } for (let i = 1; i <= n; i++) ms.i.push(base, base + i, base + i + 1, base, base + i + 1, base + i); const p = []; for (let i = 0; i <= n; i++) { const a = a0 + (PI - 2 * a0) * i / n; p.push([g * (x + .002), y + Math.sin(a) * r, z + Math.cos(a) * r]); } b.tube(lip, p, .017, 6); }
}
function wheel(b, g, x, y, z, R, w, rim, flat = 0) { // шина со скруглёнными плечами, штампованный диск с отверстиями
  b.push(g * x, y, z, 0, 0, g * -PI / 2); const h = w / 2; b.lathe('rubber', 0, 0, 0, [[R * .60, -h * .9], [R * .80, -h], [R * .95, -h * .86], [R, -h * .5], [R, h * .5], [R * .95, h * .86], [R * .80, h], [R * .62, h * .92], [R * .60, h * .78]], { seg: 26 }); for (const q of [-.28, 0, .28]) b.lathe('black', 0, q * w, 0, [[R * 1.001, -.006], [R * 1.001, .006]], { seg: 26 });
  b.lathe(rim, 0, 0, 0, [[R * .62, h * .80], [R * .60, h * .72], [R * .53, h * .50], [R * .40, h * .30], [R * .30, h * .52], [R * .20, h * .66], [R * .13, h * .70], [.0008, h * .72]], { seg: 24 }); for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; b.cyl('black', Math.cos(a) * R * .455, h * .43, Math.sin(a) * R * .455, .018, .018, .012, { seg: 8 }); } for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 + .3; b.cyl('metaldark', Math.cos(a) * R * .25, h * .62, Math.sin(a) * R * .25, .011, .011, .022, { seg: 6 }); } b.pop();
}
const plate = (b, y, z, ry) => { b.push(0, y, z, ry); b.box('paper', 0, 0, 0, .52, .112, .008, { c: .002 }); b.box('black', 0, 0, -.006, .54, .13, .008, { c: .003 }); for (const x of [-.17, -.11, -.05, .01, .07, .13]) b.box('black', x, .0, .0045, x > .1 ? .03 : .036, .062, .002, { c: 0, seg: 1 }); b.box('black', .205, .014, .0045, .044, .034, .002, { c: 0, seg: 1 }); b.pop(); };

/* ---------- фургон у ворот ---------- */
export function van(b) {
  const P = 'paintvan', H = shape({ sill: .34, high: 2.1, tumble: .125, e: .36, top: [[-2.3, 2.02], [-2.16, 2.09], [-1.7, 2.14], [.5, 2.12], [.92, 2.03], [1.62, 1.19], [2.30, 1.02], [2.52, .92]], wide: [[-2.3, .955], [-1.9, .975], [1.4, .975], [2.1, .945], [2.5, .875]], belt: [[-2.3, 1.16], [1.0, 1.16], [1.65, 1.08], [2.5, .86]] });
  body(b, P, H, [[-2.262, 0], [-2.258, .90], [-2.244, .955], [-2.21, .988], [-2.15, 1], [-1.9, 1], [-1.5, 1], [-1.1, 1], [-.7, 1], [-.3, 1], [.1, 1], [.45, 1], [.7, 1], [.86, 1], [.96, 1], [1.06, 1], [1.18, 1], [1.30, 1], [1.42, 1], [1.54, 1], [1.62, 1], [1.72, 1], [1.95, 1], [2.2, 1], [2.36, 1], [2.45, .992], [2.50, .965], [2.525, .92], [2.535, 0]], 40);
  // лобовое стекло с уплотнителем и дворниками
  sheetTop(b, 'rubber', H, 1.605, 1.02, .39, .375, .004, .002); sheetTop(b, 'carglass', H, 1.575, 1.05, .365, .35, .010, .005); for (const x of [-.52, .12]) { const y = H.top(1.60); b.tube('black', [[x, y + .022, 1.625], [x + .10, H.top(1.50) + .034, 1.525], [x + .46, H.top(1.36) + .036, 1.385]], .0055, 5); b.box('black', x, y + .012, 1.64, .05, .03, .05, { c: .008 }); }
  // боковые стёкла кабины, форточка, швы дверей
  const win = [[1.34, 1.245], [1.02, 1.80], [.30, 1.86], [.30, 1.245]]; panel(b, 'rubber', H, [win[0], win[1], win[2], win[3]], .003, 10, 6); panel(b, 'carglass', H, [[1.29, 1.27], [1.00, 1.775], [.325, 1.835], [.325, 1.27]], .007, 10, 6); seam(b, H, [[.98, 1.27], [.98, 1.78]], .022, [1, -1], 'rubber');
  seam(b, H, [[.24, 1.92], [.24, .42], [1.05, .42], [1.24, .60], [1.36, .74], [1.44, 1.20], [1.06, 1.88], [.24, 1.93]]); seam(b, H, [[-1.02, 1.90], [-1.02, .44], [.20, .44]], .009, [1]); seam(b, H, [[-2.10, 1.86], [-1.02, 1.90], [.20, 1.93]], .009, [1]); seam(b, H, [[-2.12, 1.10], [.18, 1.10]], .016, [1]); seam(b, H, [[-2.14, .74], [-1.90, .74]], .014); seam(b, H, [[-.94, .74], [1.18, .74]], .014);   // молдинг
  for (const [z, y, g] of [[.34, 1.13, 1], [.34, 1.13, -1], [-.10, 1.13, 1]]) { const x = H.side(z, y); b.box('black', g * (x + .001), y, z, .012, .055, .17, { c: .006 }); b.box('plasticblack', g * (x + .016), y + .006, z, .016, .022, .15, { c: .006 }); }
  for (let i = 0; i < 6; i++) b.box('black', -(H.side(-1.75 + i * .05, 1.62) + .001), 1.62, -1.75 + i * .05, .008, .20, .022, { c: .002, seg: 1 });   // решётка вентиляции
  // зеркала на кронштейнах
  for (const g of [1, -1]) { const x = H.side(1.22, 1.30); b.tube('plasticblack', [[g * x, 1.27, 1.22], [g * (x + .07), 1.30, 1.24], [g * (x + .11), 1.36, 1.24]], .013, 6); b.box('plasticblack', g * (x + .155), 1.45, 1.245, .15, .27, .085, { c: .028 }); b.box('carglass', g * (x + .155), 1.45, 1.200, .118, .225, .004, { c: .002 }); }
  // перед: решётка, фары, бампер, номер
  b.box('black', 0, .735, 2.50, .98, .17, .075, { c: .02 }); for (let i = 0; i < 4; i++) b.box('plasticblack', 0, .675 + i * .040, 2.538, .95, .014, .016, { c: .004 }); b.box('galv', 0, .735, 2.545, .11, .05, .012, { c: .012 });
  for (const g of [1, -1]) { b.push(g * .665, .755, 2.485, g * .16, .06, 0); b.box('black', 0, 0, .012, .335, .205, .07, { c: .03 }); b.box('lens', 0, 0, .028, .305, .175, .06, { c: .035 }); b.cyl('galv', g * -.045, 0, .062, .062, .070, .012, { rx: PI / 2, seg: 18 }); b.box('amber', g * .118, 0, .046, .055, .15, .035, { c: .012 }); b.pop(); }
  b.box('plasticblack', 0, .47, 2.505, 1.78, .22, .16, { c: .055 }); for (const g of [1, -1]) { b.push(g * .86, .47, 2.36, g * .55, 0, 0); b.box('plasticblack', 0, 0, 0, .12, .215, .36, { c: .05 }); b.pop(); b.cyl('lens', g * .56, .46, 2.588, .045, .045, .012, { rx: PI / 2, seg: 14 }); } b.box('black', 0, .455, 2.587, .66, .085, .012, { c: .008 }); plate(b, .47, 2.602, 0);
  // зад: двери, стёкла, фонари, петли, бампер
  const zr = -2.262; b.box('black', 0, 1.18, zr - .001, .010, 1.56, .006, { c: 0, seg: 1 }); for (const y of [.40, 1.95]) b.box('black', 0, y, zr - .001, 1.50, .009, .006, { c: 0, seg: 1 }); for (const g of [1, -1]) { b.box('black', g * .755, 1.18, zr - .001, .009, 1.55, .006, { c: 0, seg: 1 }); b.box('rubber', g * .385, 1.58, zr - .004, .60, .50, .012, { c: .05 }); b.box('carglass', g * .385, 1.58, zr - .010, .555, .455, .010, { c: .045 }); b.box('taillens', g * .830, .98, zr + .012, .105, .40, .05, { c: .015 }); b.box('amber', g * .830, 1.13, zr + .004, .095, .09, .05, { c: .01 }); b.box('lens', g * .830, .86, zr + .004, .095, .075, .05, { c: .01 }); for (const y of [.62, 1.20, 1.80]) b.box('metaldark', g * .765, y, zr - .008, .07, .035, .018, { c: .005 }); } b.box('plasticblack', .085, 1.10, zr - .014, .04, .15, .026, { c: .008 }); plate(b, .74, zr - .012, PI); b.box('plasticblack', 0, .43, zr - .045, 1.80, .17, .13, { c: .04 }); b.box('metaldark', 0, .52, zr - .06, 1.2, .012, .09, { c: .003 });
  // крыша: водосток и рёбра жёсткости
  for (let i = 0; i < 5; i++) { const x = (i - 2) * .27; b.box(P, x, H.top(-.6) - .004, -.72, .05, .012, 2.7, { c: .005 }); }
  for (const z of [1.62, -1.36]) { arch(b, H.side(z, .55) + .004, .36, z, .435, .345, 'plasticblack'); for (const g of [1, -1]) wheel(b, g, .885, .345, z, .345, .205, 'steelgrey'); }
  b.box('black', 0, .30, .05, 1.66, .16, 4.3, { c: .03 }); b.cyl('rust', -.45, .22, -1.9, .035, .035, .8, { rx: PI / 2, seg: 10 }); for (const g of [1, -1]) b.box('rubber', g * .86, .22, -1.80, .20, .26, .012, { c: .003 });   // брызговики
  b.collide(0, 1.1, .15, 1.95, 2.1, 4.9, 'metal');
}

/* ---------- брошенная легковая: осела на спущенных колёсах ---------- */
export function car(b) {
  const P = 'paintcar', H = shape({ sill: .27, high: 1.38, tumble: .17, e: .38, bulge: .02, round: .06, top: [[-2.12, .78], [-2.02, .86], [-1.28, .93], [-.78, 1.33], [-.52, 1.375], [.12, 1.375], [.36, 1.325], [1.02, .90], [1.80, .80], [2.08, .70]], wide: [[-2.1, .735], [-1.7, .80], [1.4, .805], [1.85, .775], [2.08, .71]], belt: [[-2.1, .74], [-1.3, .86], [1.0, .845], [1.8, .74], [2.08, .64]] });
  b.push(0, -.015, 0, 0, .012, .014);
  body(b, P, H, [[-2.132, 0], [-2.126, .90], [-2.108, .955], [-2.07, .988], [-2.0, 1], [-1.8, 1], [-1.55, 1], [-1.36, 1], [-1.24, 1], [-1.12, 1], [-1.0, 1], [-.88, 1], [-.76, 1], [-.64, 1], [-.4, 1], [-.1, 1], [.1, 1], [.22, 1], [.34, 1], [.46, 1], [.58, 1], [.72, 1], [.86, 1], [.98, 1], [1.08, 1], [1.25, 1], [1.5, 1], [1.75, 1], [1.95, 1], [2.02, .985], [2.06, .95], [2.082, .89], [2.09, 0]], 38);
  sheetTop(b, 'rubber', H, 1.00, .37, .37, .35, .004, .003); sheetTop(b, 'carglass', H, .965, .41, .345, .325, .009, .006); sheetTop(b, 'rubber', H, -1.25, -.77, .37, .35, .004, -.003); sheetTop(b, 'carglass', H, -1.215, -.81, .345, .325, .009, -.006);
  panel(b, 'rubber', H, [[.88, .885], [.36, 1.285], [-.27, 1.315], [-.27, .885]], .002, 9, 5); panel(b, 'carglass', H, [[.81, .905], [.34, 1.265], [-.245, 1.292], [-.245, .905]], .005, 9, 5); panel(b, 'rubber', H, [[-.33, .885], [-.33, 1.315], [-.76, 1.285], [-1.02, .895]], .002, 8, 5); panel(b, 'carglass', H, [[-.355, .905], [-.355, 1.292], [-.745, 1.262], [-.965, .915]], .005, 8, 5);
  seam(b, H, [[-.30, 1.33], [-.30, .33]]); seam(b, H, [[-.30, .33], [.80, .33], [.90, .50], [.92, .86]]); seam(b, H, [[-.30, .33], [-.86, .33], [-1.0, .52], [-1.08, .86]]); seam(b, H, [[-1.80, .56], [-1.62, .56]], .020, [1, -1], 'galv'); seam(b, H, [[-.92, .56], [.86, .56]], .020, [1, -1], 'galv');
  for (const z of [-.42, .24]) for (const g of [1, -1]) { const zz = z - .14, x = H.side(zz, .80); b.box('galv', g * (x + .010), .80, zz, .016, .022, .13, { c: .005 }); }
  // капот и багажник: щели на верхней стороне
  for (const [z0, z1, s] of [[1.04, 2.0, .34], [-2.04, -1.30, .34]]) for (const g of [1, -1]) { const p = []; for (let i = 0; i <= 8; i++) { const z = z0 + (z1 - z0) * i / 8, [x, y] = H.pt(z, s); p.push([g * x, y + .001, z]); } b.tube('black', p, .0045, 4); }
  // перед и зад: хром, круглые фары, решётка, бампера
  b.box('black', 0, .575, 2.055, 1.30, .165, .06, { c: .02 }); for (let i = 0; i < 9; i++) b.box('galv', (i - 4) * .085, .575, 2.090, .010, .13, .010, { c: .002, seg: 1 }); for (const g of [1, -1]) for (const [x, r] of [[.455, .062], [.590, .072]]) { b.lathe('galv', g * x, .575, 2.080, [[r + .012, 0], [r + .010, .022], [r, .024]], { rx: PI / 2, seg: 20 }); b.lathe('lens', g * x, .575, 2.078, [[r, .016], [r * .7, .028], [.001, .034]], { rx: PI / 2, seg: 18 }); }
  b.box('galv', 0, .385, 2.115, 1.58, .115, .075, { c: .035 }); b.box('rubber', 0, .385, 2.155, 1.50, .030, .012, { c: .004 }); b.box('galv', 0, .400, -2.165, 1.58, .115, .075, { c: .035 }); for (const g of [1, -1]) { b.box('galv', g * .775, .385, 2.00, .06, .11, .26, { c: .025 }); b.box('galv', g * .775, .400, -2.04, .06, .11, .28, { c: .025 }); b.box('taillens', g * .545, .635, -2.122, .285, .125, .035, { c: .012 }); b.box('amber', g * .660, .635, -2.128, .07, .115, .035, { c: .008 }); } plate(b, .53, -2.142, PI); b.box('plasticblack', 0, .775, -2.075, .12, .03, .02, { c: .006 });
  b.tube('plasticblack', [[.70, .92, .86], [.80, .955, .84]], .009, 5); b.box('plasticblack', .845, .975, .83, .11, .085, .045, { c: .018 });
  b.pop(); for (const z of [1.28, -1.30]) { arch(b, H.side(z, .45) + .003, .285, z, .345, .275, 'black'); for (const g of [1, -1]) wheel(b, g, .715, .262, z, .285, .185, 'rust'); }
  b.box('black', 0, .25, 0, 1.36, .12, 3.7, { c: .02 }); b.collide(0, .7, 0, 1.66, 1.4, 4.2, 'metal');
}

/* ---------- дерево: ствол сужается, у земли корневые наплывы, ветви тоньше к концам ---------- */
export function tree(b, x, z, h, seed) {
  const R = mulberry(seed), r = (a, c) => a + (c - a) * R(), ms = b.mesh('bark');
  const limb = (pts, rad, seg, flare = 0) => { // труба с переменным радиусом
    const base = ms.count, N = pts.length; let len = 0; for (let j = 0; j < N; j++) { const a = pts[Math.max(0, j - 1)], c = pts[Math.min(N - 1, j + 1)]; let t = c.map((v, k) => v - a[k]); const l = Math.hypot(...t) || 1; t = t.map(v => v / l); let s = Math.abs(t[1]) > .9 ? [1, 0, 0] : [-t[2], 0, t[0]]; const d = s[0] * t[0] + s[1] * t[1] + s[2] * t[2]; s = s.map((v, k) => v - d * t[k]); const sl = Math.hypot(...s); s = s.map(v => v / sl); const q = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]]; if (j) len += Math.hypot(...pts[j].map((v, k) => v - pts[j - 1][k])); for (let i = 0; i <= seg; i++) { const w = i / seg * PI * 2, cs = Math.cos(w), sn = Math.sin(w), n = [0, 1, 2].map(k => s[k] * cs + q[k] * sn), kn = 1 + (flare && j < 3 ? flare * [1, .42, .10][j] * (.55 + .45 * Math.cos(w * 4 + seed)) : 0) + .07 * Math.sin(w * 3 + j * 1.3 + seed); b.vert(ms, pts[j][0] + n[0] * rad[j] * kn, pts[j][1] + n[1] * rad[j] * kn, pts[j][2] + n[2] * rad[j] * kn, ...n, i / seg * Math.max(.12, rad[0] * 6.3), len); } }
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < seg; i++) { const q = base + j * (seg + 1) + i, t = q + seg + 1; ms.i.push(q, q + 1, t, q + 1, t + 1, t); } };
  const grow = (p, d, l, r0, k) => { const n = k > 2 ? 7 : k > 0 ? 4 : 2, pts = [p], rad = [r0], end = k > 2 ? .42 : k > 0 ? .34 : .25, dirs = [d]; let q = p, e = d; for (let i = 1; i <= n; i++) { const wob = k > 2 ? .10 : .20; e = [e[0] + r(-wob, wob), e[1] + r(-wob, wob) + (k < 3 ? .05 : .03), e[2] + r(-wob, wob)]; const L = Math.hypot(...e); e = e.map(v => v / L); q = q.map((v, a) => v + e[a] * l / n); pts.push(q); dirs.push(e); rad.push(r0 * (1 - (1 - end) * i / n)); }
    limb(pts, rad, k > 2 ? 9 : k > 1 ? 6 : k > 0 ? 4 : 3, k > 2 ? .75 : 0); if (k <= 0) return; const m = k > 2 ? 7 : k > 1 ? 5 : 4; for (let i = 0; i < m; i++) { const f = k > 2 ? .38 + .62 * (i + r(.2, .8)) / m : .25 + .75 * (i + r(.1, .9)) / m, j = Math.min(n - 1, Math.floor(f * n)), t = f * n - j, a = i * 2.4 + r(-.5, .5), sp = r(.55, 1.05), s = pts[j].map((v, c) => v + (pts[j + 1][c] - v) * t), g = dirs[j + 1]; let o = [g[0] + Math.cos(a) * sp, g[1] * .75 + r(.0, .3), g[2] + Math.sin(a) * sp]; const L = Math.hypot(...o); o = o.map(v => v / L); grow(s, o, l * r(.42, .66) * (1.15 - f * .35), Math.min(rad[j] * .72, r0 * r(.42, .60)), k - 1); } };
  grow([x, -.12, z], [r(-.06, .06), 1, r(-.06, .06)], h * .62, .145 * h / 7.5 * 1.1, 3); b.collide(x, 1.5, z, .3, 3, .3, 'wood');
}
