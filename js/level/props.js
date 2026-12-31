// ОБСТАНОВКА: мебель, окна, двери, мусор. Всё собирается из примитивов билдера; коллайдеры ставятся тут же.
import { ROOMS, WALLS, OUTER, LAMPS, F2, W, D, EXT, H, ENTRIES, LADDER, entryFrame } from './layout.js';
import { Builder } from './builder.js';
import { mulberry } from '../util.js';
import { van, car, tree } from './vehicles.js';
// Подробные модели строятся своим генератором случайных чисел, а общий прокручивается ровно на столько же, чтобы остальной мусор и мебель остались на своих местах
const iso = (b, seed, old, f) => { const t = new Builder(1); t.rng = b.rng; old(t); const R = b.rng; b.rng = mulberry(seed); f(); b.rng = R; };
const PI = Math.PI;

/* ---------- окна, радиаторы, наличники ---------- */
function windowUnit(b, w, h, kind, seedOpen) { // локально: центр проёма внизу, X вдоль стены, +Z внутрь комнаты
  const f = .055, m = 'paintwhite';
  b.box(m, -w / 2 + f / 2, h / 2, -.12, f, h, .09); b.box(m, w / 2 - f / 2, h / 2, -.12, f, h, .09);
  b.box(m, 0, f / 2, -.12, w, f, .09); b.box(m, 0, h - f / 2, -.12, w, f, .09);
  b.box(m, 0, h * .5, -.12, .045, h, .06); if (h > 1) b.box(m, 0, h * .7, -.12, w, .04, .05);
  b.box('paintwhite', 0, -.02, .16, w + .16, .035, .22, { c: .01 });
  b.colliders; b.glass.push({ m: b.m.slice(), w: w - .06, h: h - .06, y: h / 2, z: -.12, kind });
  b.collide(0, h / 2, -.12, w, h, .02, 'glass', { see: true, glass: b.glass.length - 1 });
  if (kind === 'boards') {
    const n = Math.floor(h / .21);
    for (let i = 0; i < n; i++) { const y = .1 + i * (h - .16) / (n - 1), t = b.r(-.05, .05), l = w + .3 + b.r(.15); if (b.r() < .12) continue; b.box('planks', b.r(-.04, .04), y, .03 + (i % 2) * .012, l, .15 + b.r(.03), .024, { rz: t, c: .004 }); }
    b.collide(0, h / 2, .03, w + .2, h, .03, 'wood');
  }
}
function openWindow(b, w, h) { // рама без стекла, створки распахнуты внутрь
  const f = .055, m = 'paintwhite', sw = w / 2 - f, sh = h - f * 2; b.box(m, -w / 2 + f / 2, h / 2, -.12, f, h, .09); b.box(m, w / 2 - f / 2, h / 2, -.12, f, h, .09); b.box(m, 0, f / 2, -.12, w, f, .09); b.box(m, 0, h - f / 2, -.12, w, f, .09); b.box('paintwhite', 0, -.02, .16, w + .16, .035, .22, { c: .01 }); b.box('metaldark', 0, -.012, -.27, w + .06, .02, .2, { c: .004, rx: -.08 });
  for (const [s, a] of [[-1, -1.95], [1, 1.75]]) { b.push(s * (w / 2 - f), f, -.075, a); const c = -s * sw / 2; b.box(m, -s * .02, sh / 2, 0, .04, sh, .04, { c: .004 }); b.box(m, -s * (sw - .02), sh / 2, 0, .04, sh, .04, { c: .004 }); b.box(m, c, .02, 0, sw, .04, .04, { c: .004 }); b.box(m, c, sh - .02, 0, sw, .04, .04, { c: .004 }); b.box(m, c, sh * .68, 0, sw, .03, .035, { c: .003 }); b.box('metaldark', -s * (sw - .02), sh * .48, .03, .018, .1, .02, { c: .003 }); if (s > 0) b.glass.push({ m: b.m.slice(), w: sw - .06, h: sh - .06, y: sh / 2, z: 0, x: c, kind: 'glass' }); b.pop(); }
}
// Фасад: отливы под окнами, карниз, водостоки, кондиционеры, антенны на крыше
function facade(b) {
  const top = F2 + H + .45, side = { S: [0, D + EXT, 0], N: [0, -EXT, PI], W: [-EXT, 0, -PI / 2], E: [W + EXT, 0, PI / 2] }, put = (sd, at, y, fn) => { const [, , ry] = side[sd], x = sd === 'W' ? -EXT : sd === 'E' ? W + EXT : at, z = sd === 'S' ? D + EXT : sd === 'N' ? -EXT : at; b.at(x, y, z, ry, fn); };   // локально +Z наружу
  for (const o of OUTER) for (const p of o.open) { if (!p.win) continue; const y = (o.f ? F2 : 0); put(o.side, p.at, y, () => { if (p.win !== 'open') b.box('galv', 0, p.y - .012, .02, p.w + .1, .014, .17, { c: .003, rx: .12 }); if (b.r() < .75) b.box('x_step', 0, p.h + .11, .012, p.w + .34, .2, .06, { c: .008 }); if (b.r() < .5) for (const s of [-1, 1]) if (b.r() < .7) b.box('x_step', s * (p.w / 2 + .1), (p.y + p.h) / 2, .008, .13, p.h - p.y + .08, .04, { c: .006 }); }); }
  for (const [sd, a, c] of [['S', W / 2, W + EXT * 2], ['N', W / 2, W + EXT * 2], ['W', D / 2, D + EXT * 2], ['E', D / 2, D + EXT * 2]]) { put(sd, a, 0, () => { b.box('x_step', 0, top - .02, .06, c + .24, .12, .3, { c: .015 }); b.box('x_step', 0, F2 + .02, .02, c + .06, .14, .07, { c: .01 }); b.box('galv', 0, top + .05, .08, c + .3, .03, .36, { c: .004 }); }); }
  for (const [sd, at, cut] of [['S', -.1, 0], ['S', 18.1, .9], ['N', .2, 0], ['N', 17.6, 0], ['E', 1.2, 0], ['W', 11.4, 1.6]]) put(sd, at, 0, () => { b.tube('galv', [[0, top - .1, .12], [0, top - .4, .1], [0, 3, .1], [0, .35 + cut, .1]], .048, 10); if (!cut) b.tube('galv', [[0, .36, .1], [0, .16, .16], [0, .1, .34]], .05, 10); for (let y = 1 + cut; y < top - .5; y += 1.6) b.box('metaldark', 0, y, .06, .13, .03, .12, { c: .003 }); b.lathe('galv', 0, top - .12, .12, [[.05, 0], [.12, .14], [.12, .17]], { seg: 12 }); });
  for (const [sd, at, y] of [['S', 5.6, 4.35], ['E', 3.2, 4.2], ['N', 9.7, 4.6], ['W', 8.1, 1.7]]) put(sd, at, y, () => { b.box('plasticgrey', 0, 0, .26, .78, .54, .28, { c: .02 }); b.cyl('black', -.12, 0, .402, .2, .2, .012, { rx: PI / 2, seg: 20 }); for (let i = 0; i < 5; i++) b.box('plasticgrey', -.12, -.16 + i * .08, .41, .4, .008, .006, { c: 0 }); for (const s of [-1, 1]) b.box('rust', s * .3, -.3, .2, .03, .03, .42, { c: .003 }); b.tube('black', [[.36, -.1, .2], [.46, -.3, .06], [.46, -1.1, .03], [.44, -1.5, .01]], .012, 6); });
  put('S', 14.6, F2 - .45, () => { b.box('steelgrey', 0, 0, .1, .32, .42, .18, { c: .01 }); b.tube('black', [[0, .2, .1], [0, 1.2, .03], [-2.4, 1.32, .02], [-4.4, 1.28, .02]], .011, 6); }); put('S', 7.9, 2.86, () => { b.tube('metaldark', [[0, 0, 0], [0, .1, .26], [0, .05, .44]], .014, 6); b.lathe('metaldark', 0, -.06, .46, [[.13, 0], [.1, .06], [.03, .1]], { seg: 14 }); });
  // крыша: парапет, трубы, антенны
  for (const [x, z, h] of [[3, 3, 1.1], [3.7, 3, .8], [13.5, 8.6, 1.2], [15.8, 2.6, .9]]) { b.box('x_brick2', x, top - .45 + h / 2, z, .55, h, .55, { c: .01 }); b.box('x_step', x, top - .45 + h + .04, z, .68, .08, .68, { c: .01 }); } b.tube('metaldark', [[7, top - .4, 6], [7, top + 3.2, 6]], .022, 7); for (let i = 0; i < 6; i++) b.tube('metaldark', [[7 - .5 + i * .05, top + 1.7 + i * .24, 6], [7 + .5 - i * .05, top + 1.7 + i * .24, 6]], .007, 5); b.tube('black', [[7, top + 3.1, 6], [1, top + 1, 12.2]], .004, 4);
}
// Двор: дорожка из плит, контейнер, брошенная машина, мешки, плиты, катушка, скамейка
function carRng(b, m = 'paintcar') { // легковая машина на спущенных колёсах, нос в +Z
  b.extrude(m, [[-2.05, .34], [-2.08, .62], [-2.0, .84], [-1.2, .90], [-1.05, .92], [.95, .92], [1.9, .80], [2.04, .62], [2.02, .34]], -.80, .80, { c: .05 }); b.extrude(m, [[-1.35, .9], [-1.05, 1.34], [-.85, 1.40], [.25, 1.40], [.45, 1.36], [1.02, .9]], -.70, .70, { c: .05 }); b.extrude('black', [[-1.12, .95], [-.92, 1.31], [-.32, 1.33], [-.32, .95]], -.712, .712, { c: .004 }); b.extrude('black', [[-.24, .95], [-.24, 1.33], [.2, 1.33], [.36, 1.29], [.78, .95]], -.712, .712, { c: .004 });
  b.push(0, 1.13, .77, 0, .915 - PI / 2 + .02); b.box('black', 0, .0, .0, 1.22, .56, .02, { c: .004 }); b.pop(); b.push(0, 1.13, -1.235, 0, -.6); b.box('black', 0, 0, 0, 1.2, .42, .02, { c: .004 }); b.pop();
  for (const z of [-1.3, 1.28]) for (const s of [-1, 1]) { b.push(s * .70, .27, z, 0, 0, PI / 2); b.cyl('rubber', 0, 0, 0, .285, .285, .17, { seg: 20 }); b.cyl('rust', 0, 0, 0, .17, .17, .182, { seg: 14 }); b.pop(); } for (const s of [-1, 1]) { b.box('ceramic', s * .6, .66, 2.0, .3, .15, .06, { c: .02 }); b.box('plasticred', s * .64, .68, -2.05, .26, .15, .05, { c: .01 }); b.box('metaldark', s * .806, .62, -.1, .012, .03, 3.3, { c: 0 }); } b.box('plasticblack', 0, .42, 2.06, 1.62, .14, .1, { c: .03 }); b.box('plasticblack', 0, .42, -2.1, 1.62, .14, .1, { c: .03 }); b.box('black', 0, .62, 2.03, .8, .12, .03, { c: .005 }); b.collide(0, .7, 0, 1.66, 1.4, 4.2, 'metal');
}
function yardProps(b) {
  for (let z = 14.1; z < 22; z += 1.04) for (const x of [8.55, 9.62]) if (b.r() < .93) b.box('x_step', x + b.r(-.03, .03), -.012 + b.r(.018), z + b.r(-.03, .03), 1.0, .05, .98, { c: .012, ry: b.r(-.03, .03), rx: b.r(-.012, .012), rz: b.r(-.012, .012) });
  iso(b, 601, carRng, () => b.at(-4.9, 0, 17.6, .55, () => car(b))); b.at(21.6, 0, 14.4, PI / 2 + .08, () => { const m = 'paintbin'; b.box(m, 0, .66, 0, 1.7, 1.0, 1.0, { c: .015 }); for (let i = -2; i < 3; i++) b.box(m, i * .36, .66, .51, .05, .94, .04, { c: .004 }); b.box(m, 0, 1.17, 0, 1.78, .05, 1.08, { c: .01 }); b.push(0, 1.2, -.5, 0, -1.0); b.box('plasticblack', -.42, .0, .5, .82, .035, 1.02, { c: .01 }); b.pop(); b.box('black', .42, 1.2, 0, .8, .02, .9, { c: 0 }); for (const x of [-.7, .7]) for (const z of [-.36, .36]) b.cyl('rubber', x, .08, z, .08, .08, .05, { rz: PI / 2, seg: 10 }); b.collide(0, .62, 0, 1.78, 1.24, 1.08, 'metal'); });
  for (const [x, y, z, ry, w] of [[-.4, .3, .5, .4, .5], [.5, .25, .8, 1.1, .4], [.2, .2, -.75, .2, .45]]) b.at(21.6 + z, 0, 14.4 + x, ry, () => b.sphere('plasticblack', 0, y * .8, 0, w * .62, { sy: .75, seg: 10, rows: 6 }));
  b.at(23.4, 0, 4.6, .12, () => { for (let i = 0; i < 4; i++) b.box('x_step', b.r(-.06, .06), .14 + i * .25, b.r(-.06, .06), 3.0, .2, 1.3, { c: .015, ry: b.r(-.04, .04) }); for (const x of [-1, 1]) for (let i = 0; i < 4; i++) b.box('planks', x, .02 + i * .25, 0, .1, .045, 1.3, { c: .003 }); b.collide(0, .52, 0, 3, 1.05, 1.3, 'concrete'); });
  b.at(-6.2, 0, 4.0, .3, () => { b.push(0, .62, 0, 0, 0, PI / 2); for (const s of [-1, 1]) { b.cyl('planks', 0, s * .36, 0, .62, .62, .05, { seg: 22 }); } b.cyl('wood', 0, 0, 0, .3, .3, .7, { seg: 16 }); b.cyl('black', 0, 0, 0, .42, .42, .56, { seg: 18 }); b.pop(); b.collide(0, .62, 0, .8, 1.24, 1.2, 'wood'); });
  const bag = (x, y, z, ry) => b.at(x, y, z, ry, () => b.box('sandbag', 0, .075, 0, .52, .15, .28, { c: .05, rx: b.r(-.04, .04), rz: b.r(-.05, .05) })); b.at(5.4, 0, 16.6, .25, () => { for (let r = 0; r < 5; r++) for (let i = 0; i < 5 - (r > 3 ? 2 : 0); i++) bag((i - 2) * .5 + (r & 1) * .24 + b.r(-.02, .02), r * .142, b.r(-.03, .03) + (r < 2 ? .1 : 0), b.r(-.08, .08)); for (let i = 0; i < 3; i++) bag(1.2 + b.r(-.02, .02), i * .142, .42 + b.r(-.05, .05), PI / 2 + b.r(-.1, .1)); b.collide(0, .36, 0, 2.6, .72, .42, 'dirt', { low: true }); });
  b.at(1.6, 0, 20.4, PI + .08, () => { for (let i = 0; i < 4; i++) b.box('planks', 0, .44, -.15 + i * .1, 1.7, .035, .08, { c: .006 }); for (let i = 0; i < 2; i++) b.box('planks', 0, .66 + i * .14, -.24 - i * .03, 1.7, .1, .03, { c: .006, rx: -.15 }); for (const s of [-.65, .65]) { b.box('x_step', s, .21, 0, .1, .42, .42, { c: .01 }); b.box('metaldark', s, .6, -.22, .04, .5, .04, { c: .003, rx: -.15 }); } b.collide(0, .4, -.05, 1.7, .8, .5, 'wood'); });
  for (const [x, z, r] of [[23.8, 18.8, .3], [24.5, 19.4, 1.1], [23.6, 19.9, 2.0]]) b.at(x, 0, z, r, () => P.barrel(b)); b.at(20.0, 0, 20.6, .5, () => P.pallet(b)); b.at(20.15, .15, 20.55, .9, () => P.pallet(b)); b.at(24.4, 0, 9.0, .2, () => P.tire(b)); b.at(-2.8, 0, 20.9, 1, () => P.tire(b)); rubble(b, 20.5, 0, 1.6, 1.6, 70); rubble(b, -3.4, 0, 10.4, 1.3, 50); papers(b, 20.6, 0, 13.0, 1.2, 8);
  b.at(-3.2, 0, -4.6, .9, () => { b.box('x_step', 0, .3, 0, 1.6, .6, .6, { c: .02 }); b.collide(0, .3, 0, 1.6, .6, .6, 'concrete'); }); b.at(12.5, 0, -4.8, .2, () => { b.cyl('x_step', 0, .5, 0, .5, .5, 1.0, { rz: PI / 2, seg: 22, caps: false }); b.cyl('black', 0, .5, 0, .42, .42, 1.01, { rz: PI / 2, seg: 18 }); b.collide(0, .5, 0, 1, 1, 1, 'concrete'); });
}
// Приставная лестница к открытому окну
function ladders(b) {
  for (const e of ENTRIES) { if (!e.ladder) continue; const f = entryFrame(e), y1 = LADDER.top(f.sill), s = h => -LADDER.gap - LADDER.base * (1 - h / f.sill), a = Math.atan2(LADDER.base, f.sill), L = y1 / Math.cos(a) + .04, ry = Math.atan2(f.nx, f.nz);
    b.at(f.x, 0, f.z, ry, () => { // локально +Z внутрь здания
      b.push(0, y1 / 2, (s(0) + s(y1)) / 2, 0, a); for (const q of [-1, 1]) { b.box('galv', q * LADDER.w / 2, 0, 0, .026, L, .062, { c: .005 }); b.box('rubber', q * LADDER.w / 2, -L / 2 + .03, 0, .036, .07, .074, { c: .006 }); } b.pop();
      for (let h = LADDER.step; h < y1 - .03; h += LADDER.step) b.cyl('galv', 0, h, s(h), .0155, .0155, LADDER.w - .01, { rz: PI / 2, seg: 10 }); b.collide(0, .65, -.98, LADDER.w, 1.3, .5, 'metal', { see: true });
      b.box('planks', .02, .012, s(0) - .02, .8, .03, .26, { c: .004, ry: .06 }); });
  }
}
// Штора: сборки у карниза расходятся книзу в крупные складки, часть колец оборвана, часть полотен перехвачена
function curtain(b, w, h, side) {
  iso(b, 7000 + Math.abs(Math.round(b.m[9] * 131 + b.m[10] * 977 + b.m[11] * 389)) + (side > 0 ? 1 : 0), t => curtainRng(t, w, h, side), () => {
    const TAU = PI * 2, q = b.r(), ww = Math.min(w * .5, w * (.36 + b.r(.18)) + .06), s = [0, 1, 2, 3, 4].map(() => b.r(TAU)), N = Math.max(4, Math.round(ww / .088)), drop = q < .34, tied = q > .72, x0 = side * (w / 2 - ww / 2 + .14), H1 = h + .75, nu = 46, nv = tied ? 22 : 11;
    const f = (u, v) => { const o = side > 0 ? 1 - u : u, d = 1 - v, p = TAU * (N * u + .30 * Math.sin(TAU * u * 1.3 + s[0]) + .20 * Math.sin(TAU * u * 2.6 + s[1])) + d * (.9 * Math.sin(u * 5 + s[2]) + .5 * Math.sin(u * 11 + s[3])), am = (.016 + .021 * Math.pow(d, .7)) * (.72 + .42 * Math.sin(u * 7.3 + s[4]) * Math.sin(u * 3.1 + s[1])), wv = Math.sin(p) + .24 * Math.sin(2 * p + .7);
      let x = (u - .5) * ww * (.93 + .15 * Math.pow(d, 1.4)) - am * .75 * Math.cos(p), y = -.55 + H1 * v + d * (.020 * Math.sin(u * 6 + s[3]) + .008 * Math.sin(p)), z = am * wv + .018 * Math.sin(u * 4.2 + s[2]) * d;
      if (drop) { const k = Math.max(0, (o - .55) / .45), e = Math.pow(k, 1.5) * v * v; y -= e * .46; x += side * -e * -.05; z += e * .05 * Math.sin(p * .5 + 1); }
      if (tied) { const k = Math.exp(-Math.pow((v - .40) / .17, 2)) * .66; x += (side * ww * .30 - x) * k; z += k * .035; }
      return [x, y, z]; };
    b.push(x0, 0, .2, 0); const ms = b.mesh('curtain'), n0 = ms.uv.length; b.sheet('curtain', nu, nv, f, 1); for (let i = n0; i < ms.uv.length; i += 2) { ms.uv[i] *= ww * 1.7; ms.uv[i + 1] *= H1 * nu / nv; } b.pop();
    if (side > 0) { const y = h + .222, l = w / 2 + .24; b.cyl('metaldark', 0, y, .2, .011, .011, l * 2, { rz: PI / 2, seg: 8 }); for (const e of [-1, 1]) { b.sphere('metaldark', e * l, y, .2, .02, { seg: 8, rows: 6 }); b.box('metaldark', e * (l - .08), y, .15, .014, .014, .1, { c: 0 }); } }
  });
}
function curtainRng(b, w, h, side) {
  const s = b.r(9), ww = w * (.32 + b.r(.25));
  b.push(side * (w / 2 - ww / 2 + .12), 0, .2, 0); b.sheet('curtain', 26, 8, (u, v) => [(u - .5) * ww * (1 + .1 * (1 - v)), -.55 + (h + .75) * v, Math.sin(u * 34 + s) * .035 * (1.15 - v * .4) + Math.sin(u * 9 + s) * .03], 3); b.pop();
}
function radiator(b, w = .9) {
  const n = Math.round(w / .075); for (let i = 0; i < n; i++) b.box('paintwhite', (i - (n - 1) / 2) * .075, .36, .1, .056, .52, .09, { c: .018, uv: 2 });
  b.tube('paintwhite', [[-w / 2 - .04, .14, .1], [w / 2 + .12, .14, .1], [w / 2 + .16, .1, .08], [w / 2 + .16, 0, .08]], .014, 7); b.tube('paintwhite', [[-w / 2 - .04, .57, .1], [w / 2 + .16, .57, .1], [w / 2 + .2, .6, .08], [w / 2 + .2, 2.9, .08]], .014, 7);
  b.collide(0, .36, .1, w, .6, .14, 'metal', { low: true });
}
function windows(b) {
  for (const o of OUTER) for (const p of o.open) {
    if (!p.win) continue; const y = (o.f ? F2 : 0) + p.y, h = p.h - p.y;
    const [x, z, ry] = o.side === 'S' ? [p.at, D, PI] : o.side === 'N' ? [p.at, 0, 0] : o.side === 'W' ? [0, p.at, PI / 2] : [W, p.at, -PI / 2];
    b.at(x, y, z, ry, () => {
      if (p.win === 'open') { // распахнутое окно строим отдельно, но случайную последовательность сохраняем: остальная обстановка не меняется
        const t = new Builder(); t.rng = b.rng; t.stack = [b.m]; t.glass = []; windowUnit(t, p.w, h, 'glass'); if (Math.abs(p.at - 6.1) > .1 && b.r() < .8) { curtainRng(t, p.w, h, 1); if (b.r() < .5) curtainRng(t, p.w, h, -1); } const R = b.rng; b.rng = mulberry(77 + p.at * 10); openWindow(b, p.w, h); b.rng = R; if (p.y < 1) { b.push(0, -p.y, 0, 0); radiator(b, Math.min(1, p.w * .8)); b.pop(); } return;
      }
      windowUnit(b, p.w, h, p.win);
      const stair = o.side === 'N' && Math.abs(p.at - 7.8) < .1, corr = Math.abs(p.at - 6.1) < .1 && (o.side === 'W' || o.side === 'E');
      if (!stair && p.win === 'glass' && !corr && p.y < 1 && p.w > 1 && b.r() < .8) { curtain(b, p.w, h, 1); if (b.r() < .5) curtain(b, p.w, h, -1); }
      if (!stair && p.y < 1) { b.push(0, -p.y, 0, 0); radiator(b, Math.min(1, p.w * .8)); b.pop(); }
    });
  }
}
function trims(b) {
  // наличники и пороги дверей, плинтусы
  for (const w of WALLS) for (const p of w.open) {
    const y = w.f ? F2 : 0; if (p.w > 1.8) continue;
    b.at(w.ax === 'x' ? p.at : w.c, y, w.ax === 'x' ? w.c : p.at, w.ax === 'x' ? 0 : PI / 2, () => {
      const isDoor = Math.abs(p.w - .94) < .01, m = isDoor ? 'paintwhite' : 'woodpale';
      if (!isDoor && w.m === 'concrete') return;
      for (const s of [-1, 1]) for (const d of [-1, 1]) b.box(m, s * (p.w / 2 + .035), p.h / 2, d * (w.t / 2 + .008), .085, p.h + .05, .022, { c: .005 });
      for (const d of [-1, 1]) b.box(m, 0, p.h + .035, d * (w.t / 2 + .008), p.w + .155, .085, .022, { c: .005 });
      if (isDoor) { for (const s of [-1, 1]) b.box(m, s * (p.w / 2 - .008), p.h / 2, 0, .022, p.h, w.t + .01, { c: .003 }); b.box(m, 0, p.h - .008, 0, p.w, .022, w.t + .01, { c: .003 }); b.box('wooddark', 0, .007, 0, p.w, .016, w.t + .06, { c: .004 }); }
    });
  }
}

/* ---------- слесарное ---------- */
function vise(b, x, y, z) { // тиски: губки, винт с воротком, основание на болтах
  b.push(x, y, z); b.cyl('metaldark', 0, .012, 0, .082, .086, .024, { seg: 22 }); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .6; b.cyl('metal', Math.cos(a) * .066, .028, Math.sin(a) * .066, .009, .009, .01, { seg: 6 }); } b.cyl('steelgrey', 0, .04, 0, .052, .062, .034, { seg: 20 });
  b.extrude('steelgrey', [[-.10, .055], [-.105, .10], [-.075, .122], [-.072, .168], [-.028, .168], [-.028, .108], [.03, .108], [.03, .055]], -.042, .042, { c: .006 }); b.box('steelgrey', 0, .148, -.05, .14, .042, .042, { c: .007 }); b.box('metal', 0, .154, -.026, .134, .026, .007, { c: .001 }); b.box('steelgrey', -.0, .171, -.088, .05, .012, .05, { c: .004 });
  b.box('metaldark', 0, .082, .075, .05, .036, .15, { c: .004 }); b.extrude('steelgrey', [[.035, .060], [.035, .168], [.074, .168], [.092, .118], [.095, .060]], -.036, .036, { c: .006 }); b.box('steelgrey', 0, .148, .056, .14, .042, .036, { c: .007 }); b.box('metal', 0, .154, .034, .134, .026, .007, { c: .001 });
  b.cyl('metal', 0, .086, .135, .0125, .0125, .09, { rx: PI / 2, seg: 12 }); b.cyl('metaldark', 0, .086, .172, .021, .021, .03, { rx: PI / 2, seg: 14 }); b.push(.028, .070, .172, 0, 0, -.52); b.cyl('metal', 0, 0, 0, .0058, .0058, .2, { rz: PI / 2, seg: 8 }); for (const s of [-1, 1]) b.sphere('metal', s * .1, 0, 0, .0105, { seg: 8, rows: 6 }); b.pop(); b.pop();
}
function hammer(b, x, y, z, ry) { b.push(x, y, z, ry); b.cyl('wood', 0, .017, 0, .0115, .015, .29, { rz: PI / 2, seg: 10 }); b.box('metaldark', -.155, .019, .0, .026, .028, .052, { c: .005 }); b.cyl('metal', -.155, .019, .040, .0165, .0150, .030, { rx: PI / 2, seg: 14 }); b.extrude('metaldark', [[-.026, .008], [-.026, .031], [-.066, .017], [-.066, .012]], -.166, -.144, { c: .002 }); b.pop(); }
function wrench(b, x, y, z, ry) { b.push(x, y, z, ry); b.box('metal', 0, 0, 0, .2, .008, .018, { c: .003 }); for (const s of [-1, 1]) { b.push(s * .112, 0, 0, s > 0 ? .3 : -.24 + PI); for (const e of [-1, 1]) b.box('metal', .012, 0, e * .0145, .032, .009, .010, { c: .003 }); b.cyl('metal', -.008, 0, 0, .019, .019, .009, { seg: 14 }); b.pop(); } b.pop(); }
function toolbox(b, x, y, z) { b.push(x, y, z); b.extrude('paintred', [[-.10, .004], [-.10, .118], [.10, .118], [.10, .004]], -.205, .205, { c: .005 }); b.extrude('paintred', [[-.103, .118], [-.103, .142], [-.058, .182], [.058, .182], [.103, .142], [.103, .118]], -.209, .209, { c: .004 }); b.box('black', 0, .1185, 0, .412, .002, .204, { c: 0 }); for (const s of [-1, 1]) { b.box('metal', s * .13, .122, .1045, .026, .05, .006, { c: .002 }); b.box('metaldark', s * .085, .196, 0, .016, .034, .018, { c: .003 }); } b.cyl('metaldark', 0, .211, 0, .009, .009, .186, { rz: PI / 2, seg: 10 }); b.pop(); }
// Лист с печатью поверх бумаги: k = какой из четырёх рисунков, w = ширина
function page(b, k, w, f) { const ms = b.mesh('page'), n0 = ms.uv.length, u0 = k % 2 * .5, v0 = (k >> 1) * .5; b.sheet('page', 3, 4, f, 1, false); for (let i = n0; i < ms.uv.length; i += 2) { ms.uv[i] = u0 + .002 + ms.uv[i] * .3516; ms.uv[i + 1] = v0 + .002 + ms.uv[i + 1] * .75 * .496; } }

/* ---------- мебель ---------- */
export const P = {
  table(b, o = {}) { const w = o.w ?? 1.2, d = o.d ?? .7, h = o.h ?? .75, m = o.m ?? 'wood'; b.box(m, 0, h - .018, 0, w, .036, d); for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(m, x * (w / 2 - .06), (h - .036) / 2, z * (d / 2 - .06), .055, h - .036, .055); b.box(m, 0, h - .085, d / 2 - .07, w - .14, .09, .02); b.box(m, 0, h - .085, -d / 2 + .07, w - .14, .09, .02); b.collide(0, h - .03, 0, w, .07, d, 'furniture', { low: true, block: true }); },
  chair(b, o = {}) { const m = o.m ?? 'wood', H = .45; b.box(m, 0, H, 0, .42, .03, .42, { c: .01 }); for (const x of [-1, 1]) { b.box(m, x * .18, H / 2, .18, .036, H, .036); b.box(m, x * .18, o.low ? .40 : .47, o.low ? -.187 : -.19, .036, o.low ? .80 : .94, .032, { rx: -.09 }); b.box(m, x * .18, .2, 0, .022, .03, .34); } for (const y of o.low ? [.58, .72] : [.6, .72, .84]) b.box(m, 0, y, -.2 - (y - .5) * .09, .34, .055, .016); b.collide(0, .24, 0, .42, .48, .42, 'furniture', { low: true, see: true }); },
  stool(b) { b.cyl('wood', 0, .43, 0, .17, .17, .04, { seg: 14 }); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .4; b.box('wood', Math.cos(a) * .12, .21, Math.sin(a) * .12, .03, .42, .03); } b.collide(0, .23, 0, .32, .46, .32, 'furniture', { low: true, see: true }); },
  sofa(b, o = {}) { const w = o.w ?? 1.9, m = o.m ?? 'fabricgreen'; b.box(m, 0, .22, 0, w, .26, .82, { c: .04, uv: 1 }); const n = w > 1.2 ? 3 : 1, sw = (w - .36) / n; for (let i = 0; i < n; i++) { b.box(m, (i - (n - 1) / 2) * sw, .42, .05, sw - .02, .17, .66, { c: .055, rz: b.r(-.03, .03) }); b.box(m, (i - (n - 1) / 2) * sw, .68, -.27, sw - .03, .44, .18, { c: .06, rx: -.18 }); } b.box(m, 0, .55, -.38, w, .72, .14, { c: .05 }); for (const s of [-1, 1]) b.box(m, s * (w / 2 - .09), .4, .02, .18, .48, .8, { c: .06 }); for (const x of [-1, 1]) for (const z of [-1, 1]) b.cyl('wooddark', x * (w / 2 - .12), .05, z * .33, .02, .03, .1); b.collide(0, .33, .02, w, .66, .84, 'fabric', { low: true }); b.collide(0, .5, -.36, w, 1, .2, 'fabric', { low: true }); },
  bed(b, o = {}) { // железная койка
    const m = 'paintgrey'; for (const z of [-1, 1]) { const h = z < 0 ? .95 : .72; for (const x of [-1, 1]) b.cyl(m, x * .4, h / 2, z * .95, .018, .018, h, { seg: 8 }); b.cyl(m, 0, h - .01, z * .95, .018, .018, .8, { seg: 8, rz: PI / 2 }); for (let i = -2; i <= 2; i++) b.cyl(m, i * .13, (h + .36) / 2, z * .95, .008, .008, h - .38, { seg: 6 }); }
    for (const x of [-1, 1]) b.box(m, x * .4, .34, 0, .03, .045, 1.9); for (let i = 0; i < 9; i++) b.box(m, 0, .345, -.85 + i * .21, .78, .008, .035, { c: 0 });
    b.box('mattress', 0, .43, 0, .8, .14, 1.86, { c: .045 }); const s = b.r(9), c = o.c ?? 'fabricgrey';
    if (o.blanket !== false) b.sheet(c, 16, 18, (u, v) => { const x = (u - .5) * 1.02, z = -.35 + v * 1.25; return [x + Math.sin(v * 9 + s) * .03, .515 + Math.sin(u * 11 + s + v * 5) * .014 + Math.sin(v * 17 + u * 3 + s) * .011 - Math.max(0, Math.abs(x) - .4) * 2.2, z]; }, 1.6);
    if (o.pillow !== false) b.box('mattress', b.r(-.08, .08), .54, -.68, .52, .11, .34, { c: .05, ry: b.r(-.3, .3) }); b.collide(0, .3, 0, .84, .6, 1.94, 'fabric', { low: true });
  },
  locker(b, o = {}) { const n = o.n ?? 2, w = .38, m = o.m ?? 'steelgrey'; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * w, op = o.open === i; b.box(m, x, .93, -.02, w - .006, 1.86, .46, { c: .004, skip: op ? 's' : '' }); if (op) { b.box('black', x, .93, -.2, w - .03, 1.8, .02, { c: 0 }); b.push(x - w / 2 + .01, .93, .21, -1.9); b.box(m, w / 2, 0, 0, w - .02, 1.82, .018, { c: .003 }); b.pop(); } else b.box(m, x, .93, .215, w - .022, 1.82, .014, { c: .003 }); if (!op) { for (let k = 0; k < 4; k++) b.box('black', x, 1.62 + k * .04, .224, w * .5, .01, .004, { c: 0 }); b.box('metal', x + w * .33, .98, .232, .014, .1, .02, { c: .003 }); } } b.collide(0, .93, 0, w * n, 1.86, .48, 'metal'); },
  shelf(b, o = {}) { // металлический стеллаж
    const w = o.w ?? 1.5, h = o.h ?? 2, d = o.d ?? .5; for (const x of [-1, 1]) for (const z of [-1, 1]) b.box('galv', x * w / 2, h / 2, z * d / 2, .035, h, .035, { c: .002 });
    const n = o.n ?? 4; for (let i = 0; i < n; i++) { const y = .14 + i * (h - .2) / (n - 1); b.box('galv', 0, y, 0, w, .03, d, { c: .002 }); if (o.fill !== false && i < n) { let x = -w / 2 + .1; while (x < w / 2 - .2) { const q = b.r(); if (q < .28) { x += .16; continue; } if (q < .72) { const s = .22 + b.r(.2), hh = Math.min((h - .2) / (n - 1) - .06, .16 + b.r(.24)); P.carton(b, x + s / 2, y + .016, b.r(-.04, .04), s, hh, d * .72, b.r(-.15, .15), true); x += s + .03; } else if (q < .88) { P.can(b, x + .07, y + .016, b.r(-.1, .1)); x += .16; } else { P.jar(b, x + .05, y + .016, b.r(-.1, .1)); x += .12; } } } }
    b.collide(0, h / 2, 0, w + .05, h, d + .04, 'furniture', { see: !!o.see });
  },
  carton(b, x, y, z, w, h, d, ry = 0, noCol) { b.push(x, y, z, ry); b.box('cardboard', 0, h / 2, 0, w, h, d, { c: .004 }); b.box('black', 0, h + .0004, 0, w * .985, .001, .004, { c: 0 }); b.box('tape', 0, h + .0012, 0, w * .994, .0016, .052, { c: 0 }); for (const s of [-1, 1]) b.box('tape', s * (w / 2 + .0008), h - .035, 0, .0016, .07, .052, { c: 0 }); if (b.r() < .5) b.box('paper', b.r(-.1, .1) * w, h * .6, d / 2 + .001, w * .3, h * .25, .002, { c: 0 }); if (!noCol) b.collide(0, h / 2, 0, w, h, d, 'fabric', { low: true, cardboard: true }); b.pop(); },
  can(b, x, y, z) { const c = b.r() < .5 ? 'plasticred' : b.r() < .5 ? 'plasticblue' : 'galv'; const r = .045 + b.r(.04), h = r * (1.8 + b.r()); b.lathe(c, x, y, z, [[r * .985, .004], [r * .985, h * .33], [r * .965, h * .34], [r * .965, h * .66], [r * .985, h * .67], [r * .985, h - .006]], { seg: 16 }); b.lathe('galv', x, y, z, [[.001, .001], [r * .97, .001], [r * 1.02, .002], [r * 1.02, .007], [r * .985, .009]], { seg: 16 }); b.lathe('galv', x, y, z, [[r * .985, h - .008], [r * 1.025, h - .006], [r * 1.025, h + .003], [r * .95, h + .004], [r * .93, h - .004], [r * .80, h - .004], [r * .78, h - .001], [.001, h - .001]], { seg: 16 }); },
  jar(b, x, y, z) { b.lathe(b.r() < .5 ? 'glassg' : 'glassb', x, y, z, [[.001, 0], [.038, 0], [.04, .02], [.04, .12], [.03, .145], [.03, .155], [.001, .156]], { seg: 10 }); },
  bottle(b, x, y, z, lying, ry = 0) { const c = b.r() < .6 ? 'glassg' : 'glassb'; b.push(x, y + (lying ? .036 : 0), z, ry, 0, lying ? PI / 2 : 0); b.lathe(c, 0, 0, 0, [[.001, .002], [.034, .002], [.036, .015], [.036, .16], [.03, .19], [.0135, .225], [.0125, .28], [.015, .282], [.015, .296], [.001, .297]], { seg: 11 }); b.pop(); },
  crate(b, o = {}) { // деревянный ящик
    const w = o.w ?? .8, h = o.h ?? .55, d = o.d ?? .55, m = o.m ?? 'planks', n = Math.max(2, Math.round(h / .16)); b.box('black', 0, h / 2, 0, w - .05, h - .04, d - .05, { c: 0 });
    for (let i = 0; i < n; i++) { const y = (i + .5) * h / n; for (const s of [-1, 1]) { b.box(m, 0, y, s * (d / 2 - .012), w, h / n - .012, .02, { c: .003 }); b.box(m, s * (w / 2 - .012), y, 0, .02, h / n - .012, d - .04, { c: .003 }); } }
    const k = Math.max(2, Math.round(d / .17)); for (let i = 0; i < k; i++) b.box(m, 0, h - .006, (i + .5) * d / k - d / 2, w, .02, d / k - .012, { c: .003 });
    for (const x of [-1, 1]) for (const s of [-1, 1]) b.box(m, x * (w / 2 - .05), h / 2, s * (d / 2 + .008), .07, h, .02, { c: .003 }); b.collide(0, h / 2, 0, w, h, d, 'wood', { low: h < 1.1 });
  },
  barrel(b, o = {}) { const m = o.m ?? 'rust'; b.lathe(m, 0, 0, 0, [[.001, .01], [.275, .01], [.285, 0], [.288, .02], [.28, .04], [.28, .28], [.29, .295], [.28, .31], [.28, .56], [.29, .575], [.28, .59], [.28, .84], [.288, .86], [.285, .88], [.272, .872], [.27, .855], [.001, .855]], { seg: 20, ry: b.r(6) }); b.cyl('metaldark', .16, .862, 0, .035, .035, .02, { seg: 10 }); b.collide(0, .44, 0, .52, .88, .52, 'metal', { low: true }); },
  cabinet(b, o = {}) { const w = o.w ?? .9, h = o.h ?? 1.8, d = o.d ?? .45, m = o.m ?? 'wooddark', n = o.n ?? 2; b.box(m, 0, h / 2, 0, w, h, d, { c: .01 }); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * w / n; b.box(m, x, h / 2 + .03, d / 2 + .006, w / n - .02, h - .14, .018, { c: .006 }); b.box('brass', x + (i % 2 ? -1 : 1) * (w / n / 2 - .05), h * .52, d / 2 + .024, .014, .09, .02, { c: .004 }); } b.box(m, 0, h + .012, .01, w + .04, .03, d + .04, { c: .006 }); b.collide(0, h / 2, 0, w, h, d, 'furniture', { low: h < 1.1 }); },
  bookshelf(b, o = {}) { const w = o.w ?? 1, h = o.h ?? 1.9, d = .3, m = 'wooddark'; for (const s of [-1, 1]) b.box(m, s * (w / 2 - .012), h / 2, 0, .024, h, d); b.box(m, 0, h / 2, -d / 2 + .008, w, h, .014, { c: 0 }); const n = 5; for (let i = 0; i <= n; i++) { const y = .06 + i * (h - .08) / n; b.box(m, 0, y, 0, w - .03, .022, d - .01); if (i < n) { let x = -w / 2 + .05; while (x < w / 2 - .08) { if (b.r() < .1) { x += b.r(.2); continue; } const t = .018 + b.r(.03), hh = .19 + b.r(.09), c = ['leather', 'fabricblue', 'fabricred', 'cardboard', 'fabricgreen', 'paper'][Math.floor(b.r(6))]; b.box(c, x + t / 2, y + .011 + hh / 2, b.r(-.02, .03), t, hh, .17, { c: .002, rz: b.r() < .15 ? b.r(-.2, .2) : 0 }); x += t + .002; } } } b.collide(0, h / 2, 0, w, h, d, 'furniture'); },
  tv(b) { // кинескопный телевизор
    b.box('plasticgrey', 0, .24, -.06, .62, .46, .34, { c: .03 }); b.box('plasticgrey', 0, .24, -.27, .42, .32, .16, { c: .05 }); b.box('black', -.05, .25, .108, .5, .4, .012, { c: .01 }); for (let i = 0; i < 3; i++) b.cyl('plasticblack', .255, .36 - i * .07, .116, .015, .015, .02, { rx: PI / 2, seg: 10 }); b.tube('metal', [[-.05, .47, -.1], [-.25, .8, -.15]], .004, 5); b.tube('metal', [[.0, .47, -.1], [.2, .78, -.12]], .004, 5);
  },
  fridge(b) { b.box('ceramic', 0, .8, 0, .58, 1.6, .56, { c: .035 }); b.box('ceramic', 0, .98, .295, .56, 1.22, .05, { c: .02 }); b.box('ceramic', 0, .2, .295, .56, .3, .04, { c: .02 }); b.box('metal', .22, 1.02, .335, .02, .28, .03, { c: .006 }); b.collide(0, .8, 0, .6, 1.6, .62, 'metal'); },
  stove(b) { b.box('ceramic', 0, .425, 0, .56, .85, .56, { c: .01 }); b.box('metaldark', 0, .858, 0, .55, .02, .55, { c: .004 }); for (const x of [-1, 1]) for (const z of [-1, 1]) { b.cyl('metaldark', x * .13, .875, z * .13, .07, .07, .012); b.box('metaldark', x * .13, .892, z * .13, .2, .01, .012, { c: 0 }); b.box('metaldark', x * .13, .892, z * .13, .012, .01, .2, { c: 0 }); } b.box('black', 0, .38, .284, .42, .32, .012, { c: .01 }); b.box('metal', 0, .6, .305, .42, .018, .018, { c: .004 }); for (let i = 0; i < 5; i++) b.cyl('plasticblack', -.2 + i * .1, .75, .295, .02, .018, .03, { rx: PI / 2, seg: 10 }); b.collide(0, .43, 0, .56, .88, .58, 'metal', { low: true }); },
  counter(b, w = 1.8) { b.box('paintwhite', 0, .42, 0, w, .82, .54, { c: .006 }); b.box('wooddark', 0, .85, .01, w + .03, .035, .6, { c: .008 }); const n = Math.round(w / .45); for (let i = 0; i < n; i++) { const x = (i + .5) * w / n - w / 2; b.box('paintwhite', x, .44, .277, w / n - .02, .68, .018, { c: .006 }); b.box('metal', x + w / n * .32, .68, .296, .012, .09, .018, { c: .003 }); } b.collide(0, .43, 0, w, .87, .58, 'furniture', { low: true }); },
  sink(b) { b.box('galv', 0, .872, 0, .55, .012, .5, { c: .002 }); b.box('black', 0, .876, .03, .4, .008, .32, { c: .003 }); b.tube('galv', [[0, .87, -.18], [0, 1.08, -.18], [0, 1.13, -.13], [0, 1.12, -.02], [0, 1.09, .0]], .012, 8); },
  wallcab(b, w = 1.2) { b.box('paintwhite', 0, 0, 0, w, .6, .3, { c: .006 }); const n = Math.round(w / .4); for (let i = 0; i < n; i++) { const x = (i + .5) * w / n - w / 2; b.box('paintwhite', x, 0, .156, w / n - .02, .56, .016, { c: .006 }); } b.collide(0, 0, 0, w, .6, .32, 'furniture', { walk: true }); },
  workbench(b) { for (let i = 0; i < 4; i++) b.box('planks', (i % 2 ? .006 : -.008), .84 + (i === 2 ? -.003 : 0), -.264 + i * .176, 2.2, .07, .1735, { c: .006 }); for (const x of [-1, 1]) for (const z of [-1, 1]) b.box('planks', x * 1.0, .4, z * .28, .09, .8, .09); b.box('planks', 0, .2, 0, 2, .03, .6); vise(b, -.8, .875, .2); hammer(b, -.36, .875, .2, .5); for (let i = 0; i < 6; i++) P.can(b, -.2 + b.r(1.1), .875, b.r(-.25, .15)); wrench(b, .3, .8795, .2, .5); toolbox(b, .85, .875, -.12); b.collide(0, .82, 0, 2.2, .14, .7, 'wood', { low: true, block: true }); },
  toolboard(b) { b.box('woodpale', 0, 0, 0, 1.6, .9, .02); for (let i = 0; i < 9; i++) { const x = -.68 + i * .17, k = Math.floor(b.r(3)); if (k === 0) { b.box('metal', x, -.02, .02, .022, .3, .01, { c: .003 }); b.box('metal', x, .14, .02, .05, .04, .012, { c: .004 }); } if (k === 1) { b.box('wood', x, -.08, .025, .025, .26, .025, { c: .006 }); b.box('metaldark', x, .08, .025, .1, .035, .035, { c: .006 }); } if (k === 2) { b.box('plasticred', x, -.1, .025, .028, .1, .028, { c: .008 }); b.cyl('metal', x, .06, .025, .005, .005, .22, { seg: 6 }); } } },
  floodlight(b, id) { // строительный прожектор на штативе
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + .4; b.tube('metaldark', [[0, .72, 0], [Math.cos(a) * .42, .02, Math.sin(a) * .42]], .012, 7); } b.cyl('metaldark', 0, .98, 0, .016, .016, 1.1, { seg: 8 });
    b.push(0, 1.62, 0, 0, .23); b.box('paintred', 0, 0, .05, .27, .2, .1, { c: .012 }); b.box('metaldark', 0, 0, .0, .29, .22, .03, { c: .01 }); b.box('glow_halogen', 0, 0, -.02, .21, .13, .012, { c: 0 }); b.box('metaldark', 0, .13, .06, .1, .05, .05, { c: .01 }); for (let i = -2; i <= 2; i++) b.box('metaldark', 0, i * .035, -.034, .25, .004, .004, { c: 0 }); b.pop();
    b.collide(0, .5, 0, .3, 1, .3, 'metal', { see: true, low: true }); b.lamp('halogen', 0, 1.62, 0, .16);
  },
  lantern(b) { b.cyl('paintgreen', 0, .035, 0, .075, .085, .07, { seg: 14 }); b.cyl('glow_lantern', 0, .145, 0, .035, .035, .13, { seg: 12 }); b.cyl('paintgreen', 0, .25, 0, .07, .03, .06, { seg: 14 }); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .5; b.cyl('metal', Math.cos(a) * .066, .145, Math.sin(a) * .066, .004, .004, .16, { seg: 5 }); } b.tube('metal', [[-.07, .24, 0], [-.05, .34, 0], [0, .38, 0], [.05, .34, 0], [.07, .24, 0]], .004, 5); b.lamp('lantern', 0, .145, 0, .09); },
  desklamp(b) { b.cyl('metaldark', 0, .012, 0, .08, .075, .024, { seg: 16 }); b.tube('metaldark', [[0, .02, 0], [-.1, .28, 0], [.06, .47, 0]], .007, 7); b.push(.09, .45, 0, 0, 0, -.35); b.lathe('paintgreen', 0, 0, 0, [[.1, -.07], [.095, -.06], [.05, .02], [.025, .05], [.001, .055]], { seg: 16 }); b.lathe('paintwhite', 0, 0, 0, [[.04, .02], [.09, -.065]], { seg: 16 }); b.sphere('glow_desk', 0, -.03, 0, .028, { seg: 10 }); b.pop(); b.lamp('desk', .09, .42, 0, .1); },
  monitor(b, on) { b.box('plasticblack', 0, .012, 0, .24, .02, .17, { c: .006 }); b.box('plasticblack', 0, .12, -.03, .05, .22, .03); b.box('plasticblack', 0, .3, 0, .54, .33, .035, { c: .008 }); b.box('black', 0, .305, .019, .51, .295, .004, { c: 0 }); },
  laptop(b) { b.box('metaldark', 0, .012, 0, .34, .02, .24, { c: .004 }); b.box('black', 0, .024, -.02, .3, .003, .12, { c: 0 }); b.push(0, .02, -.12, 0, -.35); b.box('metaldark', 0, .115, 0, .34, .23, .012, { c: .004 }); b.box('black', 0, .115, .0075, .32, .205, .002, { c: 0 }); b.pop(); },
  pallet(b) { for (let i = 0; i < 6; i++) b.box('planks', 0, .125, -.42 + i * .168, 1.15, .02, .11, { c: .003 }); for (const x of [-1, 0, 1]) b.box('planks', x * .52, .06, 0, .09, .1, .95, { c: .004 }); },
  tire(b) { b.lathe('rubber', 0, 0, 0, [[.19, .03], [.24, .0], [.3, .01], [.32, .05], [.32, .15], [.3, .19], [.24, .2], [.19, .17], [.18, .1], [.19, .03]], { seg: 20 }); },
  bag(b, c = 'fabricblue') { b.push(0, 0, 0, 0, 0, 0); b.box(c, 0, .14, 0, .62, .27, .3, { c: .09, seg: .1 }); b.tube('black', [[-.16, .24, .1], [-.13, .36, .03], [.13, .36, .03], [.16, .24, .1]], .01, 6); b.pop(); },
  backpack(b, c = 'fabricgreen') { b.box(c, 0, .24, 0, .34, .48, .2, { c: .06, rx: -.12 }); b.box(c, 0, .16, .13, .25, .22, .07, { c: .03, rx: -.12 }); },
  ammoBox(b) { b.box('paintgreen', 0, .11, 0, .36, .22, .17, { c: .008 }); b.box('paintgreen', 0, .225, 0, .37, .02, .18, { c: .004 }); b.box('metal', 0, .26, 0, .12, .012, .02, { c: .003 }); },
  bucket(b) { b.lathe('plasticblue', 0, 0, 0, [[.001, .005], [.11, .005], [.145, .27], [.155, .275], [.148, .28], [.138, .27], [.105, .02], [.001, .018]], { seg: 16 }); },
  extinguisher(b) { b.lathe('plasticred', 0, 0, 0, [[.001, 0], [.07, 0], [.075, .02], [.075, .4], [.05, .46], [.02, .48], [.001, .48]], { seg: 14 }); b.box('metaldark', 0, .51, .02, .03, .05, .1, { c: .006 }); b.tube('black', [[0, .5, .03], [.1, .46, .05], [.1, .2, .05]], .01, 6); },
  tripodCam(b) { for (let i = 0; i < 3; i++) { const a = i * 2.094; b.tube('metaldark', [[0, 1.05, 0], [Math.cos(a) * .4, 0, Math.sin(a) * .4]], .01, 6); } b.cyl('metaldark', 0, 1.12, 0, .014, .014, .2); b.box('plasticblack', 0, 1.27, 0, .09, .1, .2, { c: .012 }); b.cyl('plasticblack', 0, 1.27, .13, .035, .035, .07, { rx: PI / 2 }); b.box('plasticblack', -.08, 1.28, .02, .008, .08, .12, { c: .002 }); b.collide(0, .6, 0, .3, 1.3, .3, 'metal', { see: true, low: true }); },
};
function rubble(b, x, y, z, r, n, m = 'rubble') {
  for (let i = 0; i < n; i++) { const a = b.r(6.28), q = Math.sqrt(b.r()) * r, s = .015 + Math.pow(b.r(), 3) * .1; b.box(b.r() < .25 && m === 'rubble' ? 'brickbit' : m, x + Math.cos(a) * q, y + s * .35, z + Math.sin(a) * q, s * (1 + b.r()), s * (.6 + b.r(.5)), s * (.8 + b.r()), { ry: b.r(6.28), rx: b.r(-.5, .5), rz: b.r(-.5, .5), c: s * .15, seg: 9 }); }
}
function papers(b, x, y, z, r, n) { for (let i = 0; i < n; i++) { const a = b.r(6.28), q = Math.sqrt(b.r()) * r, s = b.r(9), w = .105, h = .1485, k = b.r(.012); b.push(x + Math.cos(a) * q, y + .004 + i * .0006, z + Math.sin(a) * q, b.r(6.28)); const F = (u, v) => [(u - .5) * 2 * w, Math.sin(u * 3 + s) * k + Math.sin(v * 3.4 + s) * k + k * 2, (v - .5) * 2 * h], t = Math.floor(s * 7) % 5; t > 3 ? b.sheet('paper', 3, 4, F, .25, false) : page(b, t, w, F); b.pop(); } }
const put = (b, f, x, z, ry, fn) => b.at(x, f ? F2 : 0, z, ry * PI / 180, () => fn(P));

/* ---------- расстановка по комнатам ---------- */
export function furnish(b) {
  b.glass = []; b.lamps = {}; b.lamp = (id, x, y, z, r) => { const m = b.m; b.lamps[id] = { x: m[0] * x + m[1] * y + m[2] * z + m[9], y: m[3] * x + m[4] * y + m[5] * z + m[10], z: m[6] * x + m[7] * y + m[8] * z + m[11], r }; };
  const papersIn = (f, x, z, r, n) => papers(b, x, f ? F2 : 0, z, r, n), rub = (f, x, z, r, n, m) => rubble(b, x, f ? F2 : 0, z, r, n, m);
  windows(b); trims(b);

  // ВЕСТИБЮЛЬ
  put(b, 0, 10.55, 8.2, -90, () => { b.box('wooddark', 0, .52, 0, 1.9, 1.04, .5, { c: .012 }); b.box('wood', 0, 1.06, .04, 2, .045, .62, { c: .01 }); for (let i = 0; i < 4; i++) b.box('wood', -.7 + i * .47, .52, .262, .4, .8, .02, { c: .008 }); b.collide(0, .53, 0, 1.95, 1.08, .56, 'furniture', { low: true }); });
  put(b, 0, 10.75, 8.0, 20, p => { b.push(0, 1.085, 0); p.monitor(b); b.pop(); });
  put(b, 0, 7.0, 11.1, 90, p => { b.box('wood', 0, .43, 0, 1.5, .04, .38); for (const s of [-1, 1]) b.box('metaldark', s * .6, .21, 0, .04, .42, .34); b.collide(0, .23, 0, 1.5, .46, .4, 'furniture', { low: true }); });
  put(b, 0, 11.45, 11.55, 0, p => p.extinguisher(b)); put(b, 0, 8.0, 9.1, 65, p => p.chair(b, { m: 'wooddark' }));
  put(b, 0, 6.85, 7.45, 0, () => { b.lathe('rust', 0, 0, 0, [[.001, 0], [.13, 0], [.19, .32], [.2, .34], [.17, .33], [.001, .3]], { seg: 14 }); for (let i = 0; i < 7; i++) { const a = i * .9; b.tube('leaf', [[0, .3, 0], [Math.cos(a) * .06, .7, Math.sin(a) * .06], [Math.cos(a) * .25, .9 + b.r(.2), Math.sin(a) * .25]], .005, 4); } b.collide(0, .17, 0, .34, .34, .34, 'brick', { low: true }); });
  papersIn(0, 9.8, 9.2, 1.4, 16); rub(0, 7.6, 10.4, .8, 46); rub(0, 11.2, 9.0, .5, 24);

  // КОРИДОР 1
  put(b, 0, 11.4, 5.52, 0, p => p.cabinet(b, { w: 1, h: 1.0, d: .4, m: 'paintgrey' })); put(b, 0, 17.4, 6.7, 180, p => p.crate(b)); put(b, 0, 17.4, 6.68, 184, p => { b.push(0, .55, 0); p.crate(b, { w: .6, h: .4, d: .45 }); b.pop(); });
  put(b, 0, 5.6, 6.72, 180, p => p.chair(b)); put(b, 0, .55, 6.6, 30, p => p.bag(b, 'fabricgrey')); papersIn(0, 5, 6.1, 1.2, 8); rub(0, 16, 5.7, .5, 26); rub(0, 1.8, 5.6, .4, 18);
  // ГОСТИНАЯ
  put(b, 0, .48, 10.35, 90, p => { b.box('wooddark', 0, .33, 0, 1.3, .04, .45); b.box('wooddark', 0, .1, 0, 1.2, .03, .42); for (const s of [-1, 1]) b.box('wooddark', s * .6, .17, 0, .04, .34, .42); b.collide(0, .2, 0, 1.3, .4, .48, 'furniture', { low: true }); b.push(0, .35, 0); p.tv(b); b.pop(); b.collide(0, .6, -.04, .62, .5, .36, 'glass', { low: true, tv: true }); });
  put(b, 0, 3.15, 10.3, -90, p => p.sofa(b)); put(b, 0, 2.1, 11.45, 170, p => p.sofa(b, { w: .95, m: 'fabricred' }));
  put(b, 0, 1.85, 10.2, 5, p => { p.table(b, { w: 1.0, d: .55, h: .42, m: 'wooddark' }); for (let i = 0; i < 5; i++) p.bottle(b, b.r(-.4, .4), .42, b.r(-.2, .2), i > 3, b.r(6)); p.can(b, .1, .42, .1); });
  put(b, 0, 2.0, 10.3, 0, () => b.sheet('carpet', 18, 14, (u, v) => [(u - .5) * 2.7, .006 + Math.max(0, Math.sin(u * 14 + v * 3)) * .008 * v, (v - .5) * 2], 3, false));
  put(b, 0, 6.1, 11.1, -90, p => p.bookshelf(b)); put(b, 0, 5.6, 7.45, 0, p => p.cabinet(b, { w: 1.0, h: 1.95 })); put(b, 0, 1.0, 7.75, 90, p => { b.box('mattress', 0, .08, 0, .9, .16, 1.9, { c: .05 }); b.sheet('fabricblue', 14, 14, (u, v) => [(u - .5) * 1.0, .175 + Math.sin(u * 9 + v * 7) * .02 + Math.sin(v * 13) * .015, -.2 + v * 1.0], 1.5); });
  for (let i = 0; i < 6; i++) put(b, 0, b.r(1, 5.5), b.r(8, 11.5), 0, p => p.bottle(b, 0, 0, 0, b.r() < .6, b.r(6))); papersIn(0, 4.8, 9, 1.0, 9); rub(0, 6.0, 8.6, .4, 22);
  // МАСТЕРСКАЯ
  put(b, 0, 17.1, 11.2, 58, p => p.floodlight(b)); put(b, 0, 14.9, 11.6, 180, p => p.workbench(b)); put(b, 0, 14.9, 11.96, 180, p => { b.push(0, 1.72, 0); p.toolboard(b); b.pop(); });
  put(b, 0, 17.55, 8.4, -90, p => p.shelf(b, { w: 1.7 })); put(b, 0, 12.45, 8.05, 80, p => p.crate(b, { w: 1, h: .6, d: .6 })); put(b, 0, 12.5, 8.05, 86, p => { b.push(0, .6, .0); p.crate(b, { w: .8, h: .5, d: .5, m: 'paintgreen' }); b.pop(); });
  put(b, 0, 14.2, 9.1, 12, p => { p.pallet(b); b.push(0, .14, 0); p.crate(b, { w: 1.05, h: .8, d: .8 }); b.pop(); b.collide(0, .07, 0, 1.15, .14, .95, 'wood', { low: true }); });
  put(b, 0, 12.4, 11.5, 0, p => p.barrel(b)); put(b, 0, 13.0, 11.55, 0, p => p.barrel(b, { m: 'paintgreen' })); for (let i = 0; i < 3; i++) put(b, 0, 16.9, 9.7, 0, p => { b.push(b.r(-.04, .04), i * .2, b.r(-.04, .04)); p.tire(b); b.pop(); }); b.at(16.9, 0, 9.7, 0, () => b.collide(0, .3, 0, .62, .6, .62, 'fabric', { low: true }));
  put(b, 0, 15.2, 7.5, 0, p => { p.ammoBox(b); b.push(.42, 0, .03, .3); p.ammoBox(b); b.pop(); }); b.tube('black', [[17.05, .02, 11.3], [16.2, .012, 11.0], [15.4, .012, 10.4], [15.9, .012, 9.6], [16.6, .012, 9.0], [17.9, .02, 9.3], [17.96, .4, 9.3]], .008, 6); rub(0, 13.2, 9.9, .8, 34);
  // КУХНЯ
  put(b, 0, 1.0, .33, 0, p => { p.counter(b, 1.6); p.sink(b); }); put(b, 0, 2.2, .33, 0, p => p.stove(b)); put(b, 0, 3.4, .33, 0, p => { p.counter(b, 1.3); p.can(b, .3, .87, 0); p.jar(b, .42, .87, .1); p.bottle(b, -.3, .87, .05); }); put(b, 0, 5.55, .42, -4, p => p.fridge(b));
  put(b, 0, 3.05, 0, 0, () => 0); b.at(.75, 1.75, .17, 0, () => 0); b.at(3.0, 1.78, .17, 0, () => P.wallcab(b, .8));
  put(b, 0, 2.9, 2.5, 12, p => { p.table(b, { w: 1.4, d: .8 }); b.push(.14, .75, -.06); p.lantern(b); b.pop(); for (let i = 0; i < 3; i++) { const x = b.r(-.6, -.1), z = b.r(-.3, .3); b.lathe('ceramic', x, .752, z, [[.001, .004], [.06, .004], [.1, .02], [.105, .021], [.06, .01], [.001, .01]], { seg: 16 }); } p.bottle(b, .45, .75, .22); p.bottle(b, .52, .75, .1); b.box('paper', -.35, .756, .15, .2, .003, .28, { ry: .4, c: 0 }); b.push(-.35, .7580, .15, .4); page(b, 2, .2, (u, v) => [(u - .5) * .2, 0, (v - .5) * .28]); b.pop(); });
  put(b, 0, 2.3, 3.35, 190, p => p.chair(b)); put(b, 0, 4.0, 2.2, -80, p => p.chair(b)); put(b, 0, 1.65, 2.3, 70, p => { b.push(0, .2, 0, 0, 0, PI / 2 - .1); p.chair(b); b.pop(); }); put(b, 0, 5.6, 3.9, -90, p => p.cabinet(b, { w: 1.1, h: 1.9, m: 'paintwhite' })); put(b, 0, .4, 4.6, 40, p => p.bucket(b)); papersIn(0, 3.8, 3.9, .9, 7); rub(0, 1.0, 3.6, .6, 26);
  // СКЛАД
  for (const [x, z, r] of [[10.6, .4, 0], [12.4, .4, 0], [14.2, .4, 0]]) put(b, 0, x, z, r, p => p.shelf(b, { w: 1.6, h: 2.1 })); put(b, 0, 13.0, 2.65, 0, p => p.shelf(b, { w: 2.2, h: 1.9, see: false })); put(b, 0, 15.4, 2.65, 0, p => p.shelf(b, { w: 2.2, h: 1.9 }));
  put(b, 0, 17.4, 2.7, 0, p => p.barrel(b)); put(b, 0, 17.55, 2.05, 0, p => p.barrel(b, { m: 'paintgreen' })); put(b, 0, 10.3, 4.6, 5, p => { P.carton(b, 0, 0, 0, .6, .5, .5); P.carton(b, .05, .5, .02, .45, .36, .4, .3); P.carton(b, .62, 0, .1, .5, .4, .45, -.2); }); put(b, 0, 17.3, 4.6, 0, p => { p.pallet(b); P.carton(b, -.2, .14, 0, .55, .45, .6); P.carton(b, .3, .14, -.05, .4, .55, .5, .1); }); papersIn(0, 11.5, 3.6, 1, 8); rub(0, 14.6, 4.4, .7, 30);
  // ХОЛЛ 2
  put(b, 1, 2.9, 1.2, 180, p => p.sofa(b, { m: 'leather', w: 2 })); put(b, 1, 5.55, 2.9, -90, p => p.cabinet(b, { w: 1.2, h: 1.05, m: 'wooddark' })); put(b, 1, .55, 4.55, 45, p => { p.crate(b, { w: .9, h: .7, d: .6 }); }); put(b, 1, 4.6, 4.4, 12, p => { b.push(0, .23, 0, 0, 0, PI / 2); p.cabinet(b, { w: .46, h: 1.6, n: 1, m: 'wood' }); b.pop(); }); put(b, 1, 1.9, 3.0, 20, p => p.stool(b)); papersIn(1, 3, 3, 1.4, 14); rub(1, 5.2, .8, .7, 60); rub(1, 1.2, 3.6, .5, 30);
  // КОРИДОР 2
  put(b, 1, 8.7, 5.5, 0, p => p.cabinet(b, { w: 1.1, h: .95, d: .38, m: 'paintgrey' })); put(b, 1, 13.3, 6.72, 180, p => p.chair(b)); put(b, 1, 17.5, 5.75, 0, p => { P.carton(b, 0, 0, 0, .5, .45, .5, .2); P.carton(b, .02, .45, 0, .4, .3, .4, -.2); }); rub(1, 10, 6.5, .5, 26); papersIn(1, 7, 6.2, 1.2, 10); rub(1, 4.8, 5.7, .3, 14);
  // СПАЛЬНЯ
  put(b, 1, .75, 10.8, 0, p => p.bed(b, { c: 'fabricblue' })); put(b, 1, 2.9, 10.9, 180, p => p.bed(b, { c: 'fabricgrey' })); put(b, 1, 5.1, 10.9, 184, p => p.bed(b, { blanket: false })); put(b, 1, 7.35, 10.9, 180, p => p.bed(b, { c: 'fabricgreen' })); put(b, 1, 7.65, 8.2, -90, p => p.locker(b, { n: 4, open: 1 })); put(b, 1, 1.85, 11.6, 180, p => p.cabinet(b, { w: .5, h: .55, d: .4, n: 1, m: 'wood' })); put(b, 1, 4.1, 7.35, 0, p => p.cabinet(b, { w: 1.2, h: 1.85, m: 'wood' })); put(b, 1, 4.2, 9.2, 40, p => p.bag(b)); put(b, 1, 6.2, 9.3, -30, p => p.backpack(b)); put(b, 1, .5, 7.5, 0, p => p.stool(b)); papersIn(1, 5, 8.6, 1.2, 8); rub(1, 1.4, 8.6, .4, 18);
  // ШТАБ
  put(b, 1, 12.6, 9.8, 0, p => { p.table(b, { w: 2.3, d: 1.1, m: 'wooddark' }); b.push(-.12, .75, .22, .4); p.desklamp(b); b.pop(); b.push(.6, .75, .15, -.3); p.laptop(b); b.pop(); b.sheet('plan', 10, 8, (u, v) => [-.75 + u * 1.0, .757 + Math.sin(u * 7) * .003 + Math.max(0, u - .9) * .15, -.42 + v * .72], 1, false); p.can(b, .95, .75, -.3); p.bottle(b, 1.0, .75, .35); p.ammoBox; b.push(.75, .75, -.35, .5); p.ammoBox(b); b.pop(); });
  put(b, 1, 11.1, 9.3, 75, p => p.chair(b, { m: 'wooddark' })); put(b, 1, 12.3, 11.0, 185, p => p.chair(b, { m: 'wooddark' })); put(b, 1, 13.9, 8.7, -40, p => p.chair(b, { m: 'wooddark' })); put(b, 1, 17.6, 8.3, -90, p => p.locker(b, { n: 2 })); put(b, 1, 8.35, 9.2, 90, p => p.bookshelf(b, { w: 1.2 })); put(b, 1, 15.6, 11.6, 180, p => { p.table(b, { w: 1.6, d: .6 }); b.push(-.4, .75, 0); p.monitor(b); b.pop(); b.push(.3, .75, .02, .2); p.monitor(b); b.pop(); });
  put(b, 1, 9.0, 11.5, 0, p => { p.crate(b, { w: 1.0, h: .45, d: .5, m: 'paintgreen' }); b.push(.05, .45, 0, .08); p.crate(b, { w: 1.0, h: .4, d: .45, m: 'paintgreen' }); b.pop(); }); put(b, 1, 16.9, 11.4, 20, p => p.bag(b, 'black')); papersIn(1, 13, 8.4, 1.3, 20); rub(1, 9.5, 8.0, .5, 22);
  b.at(8.08, F2 + 1.55, 10.9, PI / 2, () => { b.box('woodpale', 0, 0, 0, 1.4, .95, .02); for (let i = 0; i < 12; i++) { const x = b.r(-.6, .6), y = b.r(-.38, .38), z = .012 + i * .0008, w = .12 + b.r(.1), h = .1 + b.r(.12), rz = b.r(-.2, .2); b.box(i % 4 ? 'paper' : 'cardboard', x, y, z, w, h, .001, { rz, c: 0 }); if (i % 4) { b.push(x, y, z + .0008, 0, 0, rz); page(b, (i * 7 + 1) % 4, w, (u, v) => [(u - .5) * w, (.5 - v) * h, 0]); b.cyl(i % 3 ? 'plasticred' : 'plasticblue', 0, h / 2 - .012, .004, .005, .005, .007, { rx: PI / 2, seg: 8 }); b.pop(); } } });
  // КОМНАТА ЗАЛОЖНИКОВ
  put(b, 1, 13.4, 3.9, 180, p => p.tripodCam(b)); put(b, 1, 10.1, 2.6, 90, p => { b.box('mattress', 0, .07, 0, .85, .14, 1.85, { c: .05 }); }); put(b, 1, 17.6, 4.5, -90, p => p.table(b, { w: 1, d: .6 })); put(b, 1, 17.6, 4.5, -90, p => { p.can(b, .2, .75, 0); p.bottle(b, -.2, .75, .1); }); put(b, 1, 15.9, .5, 0, p => p.bucket(b)); put(b, 1, 9.95, 4.7, 0, p => p.crate(b, { w: .6, h: .5, d: .5 })); papersIn(1, 12, 3, .8, 6); rub(1, 16.4, 3.0, .6, 28);
  b.tube('black', [[13.4, F2 + H, 2.5], [13.4, F2 + 2.3, 2.5]], .006, 6); b.cyl('plasticblack', 13.4, F2 + 2.27, 2.5, .02, .025, .07, { seg: 10 }); b.at(13.4, F2 + 2.2, 2.5, 0, () => { b.sphere('glow_bulb', 0, -.02, 0, .036, { seg: 12 }); b.lamp('bulb', 0, -.02, 0, .09); });
  // лампы дневного света
  for (const id of ['tube1', 'tube2']) { const l = LAMPS.find(q => q.id === id), y = (l.f ? F2 : 0) + H; b.at(l.x, y, l.z, 0, () => { b.box('paintwhite', 0, -.03, 0, 1.25, .06, .16, { c: .01 }); b.cyl('glow_' + id, 0, -.085, 0, .014, .014, 1.12, { rz: PI / 2, seg: 10 }); for (const s of [-1, 1]) b.box('plasticgrey', s * .59, -.08, 0, .03, .05, .04); b.lamp(id, 0, -.085, 0, .12); }); }
  for (const [x, f] of [[9.6, 0], [14.6, 0], [3.2, 1], [8, 1], [16.4, 1]]) b.at(x, (f ? F2 : 0) + H, 6.1, 0, () => { b.push(0, 0, 0, 0, 0, b.r(-.05, .09)); b.box('paintwhite', 0, -.03, 0, 1.25, .06, .16, { c: .01 }); if (b.r() < .6) b.cyl('ceramic', 0, -.085, 0, .014, .014, 1.12, { rz: PI / 2, seg: 8 }); b.pop(); });
  b.at(7.8, F2 + 2.35, 5.06, PI, () => { b.box('plasticgrey', 0, 0, 0, .42, .2, .06, { c: .01 }); b.box('glow_exit', 0, 0, .034, .37, .15, .006, { c: 0 }); b.lamp('exit', 0, 0, .04, .16); });
  // потолочные плафоны и коммуникации
  for (const [x, z, f] of [[3.2, 9.5, 0], [9.1, 9.5, 0], [3, 2.6, 0], [4, 9.5, 1], [13, 9.5, 1], [3, 2.6, 1]]) b.at(x, (f ? F2 : 0) + H, z, 0, () => { b.cyl('ceramic', 0, -.02, 0, .06, .05, .04, { seg: 14 }); b.tube('black', [[0, -.03, 0], [b.r(-.03, .03), -.3, 0], [b.r(-.05, .05), -.45, b.r(-.04, .04)]], .004, 5); });
  for (const [f, z] of [[0, 5.38], [1, 5.38]]) { const y = (f ? F2 : 0) + 2.72; b.tube('rust', [[.1, y, z], [6, y - .01, z], [12, y, z], [17.9, y, z]], .032, 9); b.tube('galv', [[.1, y - .12, z - .03], [9, y - .12, z - .03], [17.9, y - .12, z - .03]], .016, 7); for (let x = 1; x < 18; x += 2.1) b.box('metaldark', x, y - .04, z - .03, .03, .2, .05, { c: .002 }); }
  b.tube('galv', [[9.72, .02, .12], [9.72, 2.9, .12]], .05, 10); b.tube('rust', [[17.85, .02, 5.0], [17.85, 2.9, 5.0]], .04, 9);
  for (const [x, f, z, ry] of [[5.0, 0, 5.32, 0], [15.6, 1, 6.88, PI]]) b.at(x, (f ? F2 : 0) + 1.5, z, ry, () => { b.box('steelgrey', 0, 0, .06, .46, .6, .13, { c: .008 }); b.box('steelgrey', .02, 0, .13, .4, .54, .012, { c: .004 }); b.tube('black', [[.1, .3, .05], [.1, 1.4, .04]], .012, 6); });
  // упавшая потолочная плитка и провода
  for (const [x, z] of [[9.8, 10.8], [14.2, 7.7], [16.0, 9.4]]) b.at(x, F2 + H, z, b.r(6), () => b.tube('black', [[0, 0, 0], [.05, -.3, .02], [-.04, -.55 - b.r(.3), .06], [.06, -.5, .1]], .005, 5));
  // УЛИЦА: крыльцо, забор, фургон, бочка, деревья
  b.box('x_step', 9.1, .02, 13.1, 2.6, .1, 1.4, { c: .015 }); b.box('x_step', 9.1, 2.55, 12.9, 2.6, .1, 1.3, { c: .015 }); b.collide(9.1, 2.55, 12.9, 2.6, .1, 1.3, 'concrete', { walk: true });
  for (const s of [-1, 1]) b.tube('rust', [[9.1 + s * 1.2, .05, 13.4], [9.1 + s * 1.2, 2.5, 13.4]], .03, 8);
  for (let x = -9; x < 27; x += 2.4) { if (Math.abs(x - 9) < 2.2) continue; b.box('x_step', x, 1.1, 22.5, 2.34, 2.3, .12, { c: .02 }); b.box('x_step', x - 1.2, 1.2, 22.5, .16, 2.5, .2, { c: .02 }); } b.collide(-1.2, 1.2, 22.5, 16, 2.4, .2, 'concrete'); b.collide(19.4, 1.2, 22.5, 16, 2.4, .2, 'concrete');
  iso(b, 602, vanRng, () => b.at(14.6, 0, 17.4, -1.35, () => van(b))); rubble(b, 5.5, 0, 13.6, 1.4, 60); rubble(b, 13, 0, 13.4, 1, 40); papers(b, 10.5, 0, 15.5, 1.5, 6); b.at(4.2, 0, 14.2, .3, () => P.barrel(b)); b.at(3.3, 0, 13.6, .7, () => P.pallet(b)); b.at(6.6, 0, 12.9, 0, () => { P.tire(b); });
  for (const [x, z, h] of [[-3, 17, 7], [1.5, 24.5, 8], [20.5, 21, 7.5], [24, 14, 8], [-6, 9, 7], [16, 25, 9], [8, 26, 7]]) iso(b, 603, t => treeRng(t, x, z, h), () => tree(b, x, z, h, 40 + Math.round(x * 7 + z * 13)));
  yard(b); decay(b, rub);
  { const R = b.rng; b.rng = mulberry(9090); ladders(b); facade(b); yardProps(b); b.rng = R; }
}
// Забор по всему периметру и закрытые ворота: за территорию не уйти
function yard(b) {
  const X0 = -9.4, X1 = 27.4, Z0 = -7.5, Z1 = 22.5, panel = (x, z, ry) => b.at(x, 0, z, ry, () => { b.box('x_step', 0, 1.1, 0, 2.34, 2.3, .12, { c: .02 }); b.box('x_step', -1.2, 1.2, 0, .16, 2.5, .2, { c: .02 }); });
  for (let z = Z0 + 1.25; z < Z1; z += 2.42) { panel(X0, z, PI / 2); panel(X1, z, PI / 2); } for (let x = X0 + 1.25; x < X1; x += 2.42) panel(x, Z0, 0);
  b.collide(X0, 1.2, 7.5, .24, 2.4, 30.4, 'concrete'); b.collide(X1, 1.2, 7.5, .24, 2.4, 30.4, 'concrete'); b.collide(9, 1.2, Z0, 37, 2.4, .24, 'concrete');
  for (const s of [-1, 1]) b.at(9 + s * 1.2, 0, Z1, s * .02, () => { b.box('rust', 0, 1.05, 0, 2.3, 1.9, .02, { c: 0 }); for (const y of [.12, 1.05, 1.98]) b.box('metaldark', 0, y, .03, 2.32, .06, .05, { c: .004 }); for (const x of [-1.13, 0, 1.13]) b.box('metaldark', x, 1.05, .03, .06, 2, .05, { c: .004 }); });
  b.tube('metal', [[8.8, 1.1, Z1 + .08], [9, .95, Z1 + .12], [9.2, 1.1, Z1 + .08]], .012, 6); b.collide(9, 1.2, Z1, 5, 2.4, .2, 'metal');
}
// Разруха: плинтусы с дырами, осыпавшаяся вдоль стен штукатурка, свисающие провода, вентиляция
function decay(b, rub) {
  const skirt = (f, ax, c, side, a0, a1, open) => { const y = (f ? F2 : 0) + .05; let cuts = open.filter(o => o.y === 0).map(o => [o.at - o.w / 2 - .09, o.at + o.w / 2 + .09]).sort((p, q) => p[0] - q[0]), a = a0; for (const [p, q] of [...cuts, [a1, a1]]) { const e = Math.min(p, a1); while (e - a > .15) { const l = Math.min(e - a, b.r(1.4, 2.6)), m = a + l / 2; if (b.r() > .17) { const t = c + side * .011; b.at(ax === 'x' ? m : t, y, ax === 'x' ? t : m, ax === 'x' ? 0 : PI / 2, () => b.box('wooddark', 0, 0, 0, l - .008, .1, .02, { c: 0, rz: b.r() < .12 ? b.r(-.03, .03) : 0 })); } a += l; } a = Math.max(a, q); } };
  for (const r of ROOMS) if (['living', 'dorm', 'hq', 'hall2', 'corr1', 'corr2', 'lobby'].includes(r.id)) {
    const inner = (ax, c) => WALLS.find(w => w.f === r.f && w.ax === ax && Math.abs(w.c - c) < .01), outer = s => OUTER.find(w => w.f === r.f && w.side === s)?.open ?? [];
    for (const [ax, c, side, s] of [['x', r.z0, 1, 'N'], ['x', r.z1, -1, 'S'], ['z', r.x0, 1, 'W'], ['z', r.x1, -1, 'E']]) { const w = inner(ax, c); if (!w && !((ax === 'x' ? [0, 12] : [0, 18]).includes(c))) continue; skirt(r.f, ax, c + side * (w ? w.t / 2 : 0), side, (ax === 'x' ? r.x0 : r.z0) + .1, (ax === 'x' ? r.x1 : r.z1) - .1, w ? w.open : outer(s)); }
  }
  const F = [[0, .35, 5.6], [0, 7.2, 6.75], [0, 12.6, 5.5], [0, 17.6, 6.1], [0, 11.5, 10.9], [0, 6.7, 9.0], [0, 5.9, 11.7], [0, .3, 8.9], [0, 12.1, 9.4], [0, 17.7, 7.4], [0, 5.7, 1.8], [0, .3, 3.0], [0, 9.9, 1.6], [0, 17.7, 3.7], [1, .3, 6.7], [1, 6.0, 6.8], [1, 14.2, 5.5], [1, 17.7, 6.6], [1, .3, 9.4], [1, 7.7, 9.6], [1, 8.3, 7.4], [1, 17.7, 9.6], [1, 11.0, 11.7], [1, .3, 1.0], [1, 5.7, 4.6], [1, 9.9, 1.4], [1, 17.7, 2.2], [1, 13.0, 4.9]];
  for (const [f, x, z] of F) { rub(f, x, z, b.r(.25, .5), 14 + Math.floor(b.r(16))); rub(f, x, z, .5, 10, 'dirt'); }
  for (const [x, f, z] of [[2.2, 0, 6.3], [11.0, 0, 5.8], [15.8, 0, 6.4], [6.0, 1, 5.9], [10.6, 1, 6.3], [2.0, 1, 3.6], [15.3, 0, 8.7], [10.2, 0, 11.0], [6.5, 1, 9.4]]) { const y = (f ? F2 : 0) + H, n = 1 + Math.floor(b.r(3)); for (let i = 0; i < n; i++) { const l = b.r(.25, .8), dx = b.r(-.2, .2), dz = b.r(-.2, .2); b.tube('black', [[x + i * .04, y, z], [x + dx * .4, y - l * .5, z + dz * .4], [x + dx, y - l, z + dz], [x + dx * 1.3, y - l * .86, z + dz * 1.2]], .004, 5); } }
  // короб вентиляции в мастерской и на складе
  for (const [x0, x1, z] of [[12.1, 17.9, 7.45], [9.8, 17.9, 4.85]]) { const m = (x0 + x1) / 2; b.box('galv', m, H - .2, z, x1 - x0, .26, .34, { c: .006 }); for (let x = x0 + 1; x < x1; x += 1.45) { b.box('galv', x, H - .2, z, .03, .3, .38, { c: .004 }); b.box('metaldark', x + .1, H - .04, z, .025, .08, .4, { c: 0 }); } b.box('black', m + .7, H - .2, z + (z > 6 ? .175 : -.175), .5, .16, .012, { c: 0 }); }
}
function vanRng(b) {
  const m = 'paintvan'; b.box(m, 0, 1.25, -.5, 1.9, 1.7, 3.4, { c: .09 }); b.box(m, 0, .85, 1.85, 1.86, .9, 1.4, { c: .1 }); b.push(0, 1.62, 1.35, 0, -.62); b.box('black', 0, 0, .1, 1.66, .08, .85, { c: .03 }); b.pop(); b.box(m, 0, 1.75, 1.15, 1.8, .6, .5, { c: .1 });
  for (const x of [-1, 1]) { b.box('black', x * .945, 1.62, 1.2, .02, .42, .6, { c: .01 }); for (const z of [-1.5, 1.7]) { b.push(x * .86, .36, z, 0, 0, PI / 2); b.cyl('rubber', 0, 0, 0, .35, .35, .24, { seg: 20 }); b.cyl('metaldark', 0, 0, 0, .19, .19, .25, { seg: 14 }); b.pop(); } b.box('ceramic', x * .7, .85, 2.55, .3, .16, .04, { c: .02 }); b.box('plasticred', x * .82, .95, -2.2, .1, .3, .03, { c: .01 }); b.box('plasticblack', x * 1.02, 1.5, 1.7, .1, .22, .08, { c: .02 }); }
  b.box('plasticblack', 0, .5, 2.55, 1.84, .2, .12, { c: .03 }); b.box('plasticblack', 0, .5, -2.22, 1.84, .16, .1, { c: .03 }); b.box('black', 0, .22, 0, 1.6, .2, 4.2, { c: .02 }); b.collide(0, 1.1, .15, 1.95, 2.1, 4.9, 'metal');
}
function treeRng(b, x, z, h) {
  const go = (p, d, l, r, k) => { const pts = [p]; let q = p, e = d; const n = 3; for (let i = 0; i < n; i++) { e = e.map(v => v + b.r(-.18, .18)); const L = Math.hypot(...e); e = e.map(v => v / L); q = [q[0] + e[0] * l / n, q[1] + e[1] * l / n, q[2] + e[2] * l / n]; pts.push(q); } b.tube('bark', pts, r, k > 1 ? 7 : 4); if (k <= 0) return; const m = k > 2 ? 4 : 3; for (let i = 0; i < m; i++) { const a = b.r(6.28), t = .5 + b.r(.5); const s = pts[Math.min(n, 1 + Math.floor(b.r(n)))]; go(s, [e[0] + Math.cos(a) * t, e[1] * .8 + .15, e[2] + Math.sin(a) * t], l * .62, r * .5, k - 1); } };
  go([x, -.1, z], [0, 1, 0], h * .5, .13, 3); b.collide(x, 1.5, z, .3, 3, .3, 'wood');
}
export { P as PROPS };
