// МОДЕЛИ ОРУЖИЯ. Процедурные, из примитивов. Локально: ствол смотрит в -Z, вверх +Y, начало координат у верха рукояти.
// Основное оружие собирается из частей: корпус (винтовка, пистолет-пулемёт, дробовик) + прицел, ствол, рукоять, лазер, магазин.
import * as THREE from 'three';
import { Builder } from '../level/builder.js';
import { material, tile, patch } from '../materials.js';
import { configure } from './gear.js';
import { PARTS, edit, pieces, centre } from './parts.js';
import { receiver, grip, STOCK, clamp, WELL, pistolFrame, pistolSlide, kalashnikov } from './frame.js';
const PI = Math.PI, RX = { rx: PI / 2 }, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const gunBuilder = seed => { const b = new Builder(seed); b.edges = true; return b; };   // с пометкой рёбер: на них краска стёрта до металла
const PAINT = { black: null, tan: { g_recv: 0xb59c74, g_poly: 0xffe0ae, g_mag: 0xa88f68 }, olive: { g_recv: 0x747c58, g_poly: 0xc4cc98, g_mag: 0x6d7452 } };
export function toGroup(b, amb, cast = true, paint = null) {
  const g = new THREE.Group(); if (PARTS.split && b.parts) { split(b, g, amb, cast, paint); return g; } edit(b);
  for (const [key, m] of Object.entries(b.meshes)) {
    const [mat, color] = key.split('@');
    const G = new THREE.BufferGeometry(), T = tile(mat); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.p), 3)); G.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(m.n), 3)); G.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m.uv).map(v => v / T), 2)); G.setIndex(m.i); if (m.e) G.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(m.e), 1));
    const M = material(mat, 'amb'); if (paint?.[mat]) { M.color.set(paint[mat]); M.metalness *= .4; } if (color) M.color.set(color); if (amb) for (let i = 0; i < 6; i++) M.userData.amb[i] = amb[i]; if (amb?.sun) M.userData.u.uSunK = amb.sun; const me = new THREE.Mesh(G, M); me.name = mat; me.castShadow = cast; me.receiveShadow = true; g.add(me);
  } return g;
}
// Для редактора: каждая деталь отдельной группой, начало координат в центре детали
function split(b, g, amb, cast, paint) {
  for (const [n, L] of pieces(b)) { const c = centre(n, b.link ?? [b]), q = { meshes: {} }; for (const [m, v0, v1, i0, i1] of L) { const G = b.meshes[m], T = q.meshes[m] ??= { p: [], n: [], uv: [], i: [], ...(G.e ? { e: [] } : {}) }, o = T.p.length / 3 - v0; for (let i = v0; i < v1; i++) T.p.push(G.p[i * 3] - c.x, G.p[i * 3 + 1] - c.y, G.p[i * 3 + 2] - c.z); T.n.push(...G.n.slice(v0 * 3, v1 * 3)); T.uv.push(...G.uv.slice(v0 * 2, v1 * 2)); if (T.e) T.e.push(...G.e.slice(v0, v1)); for (let i = i0; i < i1; i++) T.i.push(G.i[i] + o); } const P = toGroup(q, amb, cast, paint); P.position.copy(c); P.userData = { part: n, home: c }; g.add(P); }
}
function rail(b, z0, z1, y, w = .0105) { b.box('g_recv', 0, y - .0035, (z0 + z1) / 2, w * 1.5, .007, z0 - z1, { c: .001, seg: 1 }); for (let z = z0 - .005; z > z1 + .004; z -= .01) b.box('g_recv', 0, y + .0015, z, w * 2, .005, .0055, { c: .0009, seg: 1 }); }
/* ---------- магазины ---------- */
// Патрон: донце в точке z, пуля вперёд. Гильза с проточкой и скатом, оболочка пули темнее латуни
const AMMO = {
  rifle: [[[.0006, 0], [.0046, 0], [.0047, .0011], [.0039, .0016], [.0039, .0028], [.0047, .0036], [.0045, .0350], [.0032, .0392], [.0032, .0442]], [[.0028, .0436], [.0028, .0490], [.0023, .0535], [.0013, .0566], [.0004, .0578]]],
  r308: [[[.0006, 0], [.0058, 0], [.0059, .0012], [.0049, .0018], [.0049, .0032], [.0059, .0040], [.0057, .0390], [.0043, .0430], [.0043, .0500]], [[.0039, .0494], [.0039, .0560], [.0031, .0625], [.0016, .0680], [.0004, .0694]]],
  p9: [[[.0006, 0], [.0048, 0], [.0049, .0010], [.0042, .0015], [.0042, .0024], [.0049, .0030], [.0048, .0188]], [[.0045, .0184], [.0045, .0215], [.0038, .0258], [.0022, .0288], [.0004, .0294]]],
  shell: [[[.0010, 0], [.0108, 0], [.0110, .0012], [.0102, .0018], [.0102, .0150], [.0100, .0152]], [[.0101, .0150], [.0101, .0540], [.0088, .0570], [.0030, .0560], [.0004, .0558]]],
};
function cart(b, k, x, y, z) { const [a, c] = AMMO[k]; b.lathe('g_brass', x, y, z, a, { rx: -PI / 2, seg: 14, u: .03 }); b.lathe(k === 'shell' ? 'g_hull' : 'g_copper', x, y, z, c, { rx: -PI / 2, seg: 14, u: .03 }); }
// Губки: загнутые края горловины держат верхний патрон
const lips = (b, hw, z0, z1, h = .0050) => { for (const q of [-1, 1]) { b.box('g_mag', q * (hw - .0008), h * .5 - .001, (z0 + z1) / 2, .0014, h, z1 - z0, { c: 0, seg: 1 }); b.box('g_mag', q * (hw - .0025), h - .0010, (z0 + z1) / 2, .0044, .0013, z1 - z0, { c: 0, seg: 1, rz: q * -.35 }); } };
function magAR(b, L = .165) { // изогнутый на 30 или 40 патронов
  const f = [], r = [], N = Math.round(L / .0206), cz = t => -.026 * t * t - .004 * t; for (let i = 0; i <= N; i++) { const t = i / 8, y = -t * .165; f.push([cz(t) - .031, y]); r.push([cz(t) + .031, y]); } b.extrude('g_mag', [...f, ...r.reverse()], -.0112, .0112, { c: .0025, uv: 1 });
  for (let i = 2; i < N; i++) { const t = i / 8, y = -t * .165, z = cz(t); for (const s of [-1, 1]) b.box('g_mag', s * .0114, y, z, .0016, .005, .05, { c: .0006, rx: -.05 - t * .28, seg: 1 }); }
  const e = N / 8; b.box('g_poly', 0, -e * .165 - .004, cz(e) - .0005, .027, .012, .072, { c: .003, rx: -.05 - e * .27 }); cart(b, 'rifle', .0022, .0012, .0262); cart(b, 'rifle', -.0024, -.0064, .0262); lips(b, .0112, .0000, .0290); lips(b, .0112, -.0300, -.0180, .0030);
}
function mag9(b, L = .165) { b.box('g_mag', 0, -L / 2, -.004, .0205, L, .036, { c: .004 }); for (let i = 1; i < L / .02; i++) for (const s of [-1, 1]) b.box('g_mag', s * .0104, -i * .02, -.004, .0012, .0045, .024, { c: .0005, seg: 1 }); b.box('g_poly', 0, -L - .004, -.004, .025, .011, .043, { c: .003 }); cart(b, 'p9', .0020, .0010, .0105); cart(b, 'p9', -.0024, -.0066, .0105); lips(b, .0102, -.0040, .0130); }
function mag12(b, L = .125) { const f = [], r = [], N = 6; for (let i = 0; i <= N; i++) { const t = i / N, y = -t * L, z = -.012 * t * t; f.push([z - .036, y]); r.push([z + .036, y]); } b.extrude('g_mag', [...f, ...r.reverse()], -.0145, .0145, { c: .004, uv: 1 }); for (let i = 1; i < L / .022; i++) for (const s of [-1, 1]) b.box('g_mag', s * .0148, -i * .022, -.003 - .012 * (i * .022 / L) ** 2, .0016, .007, .056, { c: .0007, seg: 1 }); b.box('g_poly', 0, -L - .004, -.012, .034, .013, .082, { c: .004, rx: -.12 }); cart(b, 'shell', 0, .0010, .0300); lips(b, .0145, -.0080, .0340, .0060); }
function magP(b, L = .1) { b.box('g_mag', 0, -L / 2, .006, .018, L, .032, { c: .003 }); b.box('g_poly', 0, -L - .003, .008, .023, L > .11 ? .014 : .009, .046, { c: .003 }); cart(b, 'p9', .0008, .0010, .0185); cart(b, 'p9', -.0014, -.0076, .0185); lips(b, .0090, .0030, .0210); }
function mag308(b, L = .112) { const f = [], q = [], N = 6; for (let i = 0; i <= N; i++) { const t = i / N, y = -t * L, z = -.009 * t * t * (L / .112); f.push([z - .038, y]); q.push([z + .038, y]); } b.extrude('g_mag', [...f, ...q.reverse()], -.0130, .0130, { c: .003, uv: 1 }); for (let i = 1; i < L / .021; i++) for (const s of [-1, 1]) b.box('g_mag', s * .0132, -i * .021, -.002 - .009 * (i * .021 / L) ** 2, .0016, .006, .058, { c: .0006, seg: 1 }); b.box('g_poly', 0, -L - .004, -.010, .031, .013, .086, { c: .004, rx: -.10 }); cart(b, 'r308', .0020, .0012, .0330); cart(b, 'r308', -.0024, -.0080, .0330); lips(b, .0130, .0020, .0350); lips(b, .0130, -.0360, -.0240, .0034); }
const tilted = (b, L) => { b.push(0, 0, 0, 0, -.195, 0); magP(b, L); b.pop(); };   // магазин пистолета наклонён вместе с рукоятью: его собственные оси совпадают с осями оружия
const MAGS = { sniper: b => mag308(b), 'sniper+': b => mag308(b, .168), rifle: b => magAR(b), 'rifle+': b => magAR(b, .206), smg: b => mag9(b), 'smg+': b => mag9(b, .215), shotgun: b => mag12(b), 'shotgun+': b => mag12(b, .17), pistol: b => tilted(b, .1), 'pistol+': b => tilted(b, .128) };
// Видны ли патроны в губках магазина
export const rounds = (m, on) => m.traverse(o => { if (/^g_(brass|copper|hull)$/.test(o.name)) o.visible = on; });
export function buildMagMesh(kind, amb, paint) { const b = gunBuilder(6); b.model = { rifle: 'carbine' }[kind.replace('+', '')] ?? kind.replace('+', ''); b.part('Магазин'); MAGS[kind](b); return toGroup(b, amb, true, paint); }

/* ---------- прицелы: y верх планки, z положение ---------- */
const lens = (b, y, z, r) => b.lathe('black', 0, y, z, [[r + .0001, .0], [r - .0004, .004], [r + .0001, .008]], { rx: -PI / 2, seg: 28 });
const SIGHTS = {
  iron(b, y, z, front) { // диоптр и мушка
    b.box('g_recv', 0, y + .004, z, .019, .008, .026, { c: .002 }); for (const s of [-1, 1]) b.box('g_recv', s * .0085, y + .019, z, .0035, .03, .012, { c: .001 }); b.lathe('g_recv', 0, y + .034, z + .003, [[.0034, 0], [.0085, 0], [.0085, .006], [.0034, .006], [.0034, 0]], { rx: -PI / 2, seg: 20 }); b.cyl('g_steel', .0125, y + .022, z, .0055, .0055, .004, { rz: PI / 2, seg: 12 });
    b.box('g_recv', 0, y + .004, front, .019, .008, .026, { c: .002 }); b.box('g_recv', 0, y + .013, front, .012, .014, .014, { c: .002 }); b.cyl('g_barrel', 0, y + .026, front, .0011, .0014, .016, { seg: 8 }); b.sphere('g_sight', 0, y + .0335, front + .0012, .0009, { seg: 6, rows: 4 }); for (const s of [-1, 1]) { b.box('g_recv', s * .0088, y + .028, front, .0026, .024, .012, { c: .001, rz: s * -.12 }); }
    return { sight: V3(0, y + .034, z + .003), ads: -.19 };
  },
  dot(b, y, z) {
    const oy = y + .0465; b.box('g_optic', 0, y + .0075, z, .022, .019, .042, { c: .002 }); b.extrude('g_optic', [[z + .018, y + .0075], [z + .018, y + .0315], [z - .018, y + .0315], [z - .018, y + .0075]], -.007, .007, { c: .002 });
    b.lathe('g_optic', 0, oy, z + .031, [[.0172, 0], [.0195, 0], [.0202, .003], [.0202, .012], [.019, .015], [.019, .046], [.0202, .049], [.0202, .06], [.0195, .062], [.0172, .062]], { rx: -PI / 2, seg: 28 }); b.lathe('black', 0, oy, z + .031, [[.0172, .062], [.0168, .031], [.0172, 0]], { rx: -PI / 2, seg: 28 }); b.cyl('g_optic', .0225, oy - .001, z, .0075, .0075, .01, { rz: PI / 2, seg: 14 }); b.cyl('g_optic', 0, oy + .021, z - .002, .006, .006, .006, { seg: 12 });
    return { sight: V3(0, oy, z + .03), sightR: .0171, reticle: { type: 0 } };
  },
  holo(b, y, z) { // голографический: корпус с рамкой и прямоугольным окном
    const cy = y + .043; b.box('g_optic', 0, y + .012, z - .004, .036, .024, .092, { c: .003 }); b.box('g_recv', .021, y + .008, z + .01, .008, .012, .03, { c: .002 }); b.cyl('g_steel', .026, y + .008, z + .01, .005, .005, .004, { rz: PI / 2, seg: 10 }); for (const s of [-1, 1]) b.cyl('g_poly', s * .008, y + .016, z + .043, .0042, .0042, .003, { ...RX, seg: 10 });
    const hz = z - .012, P = [[-.026, y + .02], [-.026, cy + .014], [-.02, cy + .0205], [.02, cy + .0205], [.026, cy + .014], [.026, y + .02]]; for (let i = 0; i < P.length - 1; i++) { const [x0, y0] = P[i], [x1, y1] = P[i + 1], a = Math.atan2(y1 - y0, x1 - x0), l = Math.hypot(x1 - x0, y1 - y0); b.box('g_optic', (x0 + x1) / 2, (y0 + y1) / 2, hz, l + .003, .0042, .05, { rz: a, c: .0012 }); } for (const s of [-1, 1]) b.box('black', s * .0235, cy - .002, hz, .001, .034, .046, { c: 0, seg: 1 });
    return { sight: V3(0, cy, z + .02), sightR: .02, reticle: { type: 1, w: .046, h: .036, z: -.03, tint: .10, color: 0xff1a08 } };
  },
  scope(b, y, z) { // призматический прицел с увеличением
    const oy = y + .047; b.box('g_optic', 0, y + .0075, z, .024, .019, .056, { c: .002 }); b.extrude('g_optic', [[z + .024, y + .0075], [z + .02, y + .03], [z - .02, y + .03], [z - .024, y + .0075]], -.009, .009, { c: .003 });
    b.lathe('g_optic', 0, oy, z + .056, [[.0182, 0], [.0222, 0], [.0232, .003], [.0232, .014], [.0212, .018], [.0208, .040], [.0212, .056], [.0240, .064], [.0240, .086], [.0230, .089], [.0212, .089]], { rx: -PI / 2, seg: 32 }); b.lathe('black', 0, oy, z + .056, [[.0212, .089], [.0198, .045], [.0182, 0]], { rx: -PI / 2, seg: 32 }); b.cyl('g_optic', 0, oy + .0275, z + .012, .0085, .0085, .010, { seg: 16 }); b.cyl('g_optic', .0275, oy, z + .012, .0085, .0085, .012, { rz: PI / 2, seg: 16 }); b.lathe('g_optic', 0, oy, z + .024, [[.0206, 0], [.0245, .002], [.0245, .024], [.0206, .026]], { rx: -PI / 2, seg: 8 });
    return { sight: V3(0, oy, z + .054), sightR: .0182, ads: -.13, reticle: { type: 2, z: -.012, tint: .05, color: 0xff2410 } };
  },
};
// Снайперская оптика 5×: труба 30 мм, линзы 50 мм, барабанчики
SIGHTS.long = (b, y, z, front, t) => { // t: передняя часть трубы отдельно: в прицеле её не видно, как и в настоящей оптике
  const oy = y + .053, z0 = z + .105; for (const q of [z + .030, z - .060]) { b.box('g_optic', 0, y + .0085, q, .024, .021, .022, { c: .002 }); t.lathe('g_optic', 0, oy, q + .010, [[.0157, 0], [.0205, 0], [.0205, .020], [.0157, .020]], { rx: -PI / 2, seg: 24 }); b.box('g_optic', 0, y + .024, q, .017, .020, .018, { c: .002 }); for (const s of [-1, 1]) t.cyl('g_steel', s * .0195, oy, q, .0028, .0028, .010, { seg: 8 }); }
  b.lathe('g_optic', 0, oy, z0, [[.0196, .012], [.0196, 0], [.0226, 0], [.0238, .004], [.0238, .016], [.0228, .018], [.0228, .030], [.0200, .030]], { rx: -PI / 2, seg: 34 }); b.lathe('black', 0, oy, z0, [[.0198, .030], [.0196, .002]], { rx: -PI / 2, seg: 34 }); for (let i = 0; i < 20; i++) { const a = i / 20 * PI * 2; b.box('g_optic', Math.cos(a) * .0236, oy + Math.sin(a) * .0236, z0 - .010, .0016, .0026, .011, { rz: a, c: .0004, seg: 1 }); }
  t.lathe('g_optic', 0, oy, z0, [[.0228, .030], [.0228, .040], [.0165, .060], [.0156, .074], [.0156, .205], [.0172, .216], [.0282, .262], [.0290, .268], [.0290, .300], [.0278, .303], [.0262, .303]], { rx: -PI / 2, seg: 34 }); t.lathe('black', 0, oy, z0, [[.0262, .303], [.0150, .212], [.0150, .070], [.0196, .030]], { rx: -PI / 2, seg: 34 });
  t.lathe('g_optic', 0, oy, z0 - .110, [[.0156, 0], [.0205, .002], [.0215, .006], [.0215, .030], [.0205, .034], [.0156, .036]], { rx: -PI / 2, seg: 8 }); t.cyl('g_optic', 0, oy + .026, z0 - .128, .0115, .0115, .018, { seg: 20 }); t.cyl('g_optic', 0, oy + .036, z0 - .128, .0102, .0102, .004, { seg: 20 }); t.cyl('g_optic', .026, oy, z0 - .128, .0115, .0115, .018, { rz: PI / 2, seg: 20 }); t.cyl('g_optic', -.023, oy, z0 - .128, .0095, .0095, .012, { rz: PI / 2, seg: 18 });
  return { sight: V3(0, oy, z0 - .002), sightR: .0196, ads: -.125, reticle: { type: 3, z: -.012, tint: .04, color: 0x101010 } };
};
/* ---------- дульные устройства ---------- */
function muzzle(b, type, B, z, k = 1) { // k: толщина (дробовик крупнее). Возвращает срез ствола
  b.cyl('g_steel', 0, B, z + .004, .0105 * k, .0105 * k, .006, { ...RX, seg: 14 });
  if (type === 'sup') { const L = .172, r = .0193 * (k > 1 ? 1.16 : 1); b.lathe('g_barrel', 0, B, z, [[.0105 * k, 0], [r * .92, .001], [r, .004], [r, .03], [r * .965, .031], [r * .965, .034], [r, .035], [r, L - .006], [r * .93, L], [.0062 * k, L], [.0058 * k, L - .012]], { rx: -PI / 2, seg: 28 }); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; b.box('g_barrel', Math.cos(a) * r, B + Math.sin(a) * r, z - .0165, .0022, .0022, .022, { rz: a, c: .0006, seg: 1 }); } return z - L; }
  if (type === 'comp') { const r = .0125 * k; b.lathe('g_barrel', 0, B, z, [[.0104 * k, 0], [r, .003], [r, .062], [r * .9, .066], [.0048 * k, .066], [.0048 * k, .05]], { rx: -PI / 2, seg: 8 }); for (let i = 0; i < 3; i++) for (const s of [-1, 0, 1]) b.box('black', s * r * .72, B + (s ? r * .7 : r * .96), z - .017 - i * .015, s ? .0016 : .006, s ? .007 : .0014, .0072, { rz: s * -.78, c: 0, seg: 1 }); return z - .067; }
  b.lathe('g_barrel', 0, B, z, [[.0104 * k, 0], [.0115 * k, .003], [.0115 * k, .046], [.0104 * k, .05], [.0045 * k, .05], [.0045 * k, .03]], { rx: -PI / 2, seg: 16 }); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.box('black', s * .0112 * k, B, z - .012 - i * .012, .0014, .012, .0058, { c: 0, seg: 1 }); return z - .054;
}
/* ---------- рукояти под цевьём: кисть лежит на цевьё сразу за упором ---------- */
const GRIPS = {
  vert(b, y, z) { b.box('g_poly', 0, y - .004, z, .021, .008, .04, { c: .002 }); b.lathe('g_poly', 0, y - .006, z, [[.012, 0], [.0135, -.006], [.0125, -.02], [.0138, -.034], [.0128, -.048], [.0142, -.06], [.012, -.066], [.001, -.066]], { seg: 16 }); for (let i = 0; i < 4; i++) b.lathe('g_poly', 0, y - .02 - i * .011, z, [[.0128, 0], [.0146, -.002], [.0146, -.004], [.0128, -.006]], { seg: 16 }); },
  angled(b, y, z) { b.extrude('g_poly', [[z + .055, y], [z + .055, y - .006], [z + .01, y - .02], [z - .012, y - .042], [z - .024, y - .044], [z - .034, y - .034], [z - .036, y]], -.0115, .0115, { c: .003 }); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.box('g_poly', s * .0116, y - .012 - i * .0055, z + .012 - i * .0085, .001, .0028, .03, { c: .0004, rx: -.62 }); },
};
function laserBox(b, y, z) { b.box('g_tan', 0, y + .011, z, .044, .021, .085, { c: .004 }); b.cyl('black', -.011, y + .0125, z - .044, .0055, .0055, .003, { ...RX, seg: 12 }); b.cyl('g_optic', .012, y + .0125, z - .044, .0065, .0065, .003, { ...RX, seg: 12 }); b.box('g_poly', 0, y + .0223, z + .015, .014, .003, .02, { c: .001 }); b.box('g_recv', 0, y + .002, z, .024, .008, .07, { c: .002 }); return V3(-.011, y + .0125, z - .0465); }
function torch(b, B, z) { // фонарь сбоку с кабелем к выносной кнопке
  b.push(.034, B + .004, z); b.lathe('g_optic', 0, 0, .05, [[.001, 0], [.0095, 0], [.0105, .004], [.0105, .058], [.0145, .068], [.0152, .092], [.0135, .094], [.0125, .088], [.001, .086]], { rx: -PI / 2, seg: 18 }); b.lathe('g_steel', 0, 0, -.037, [[.0125, 0], [.004, -.012]], { rx: -PI / 2, seg: 14 }); b.box('g_recv', -.009, 0, .02, .014, .014, .034, { c: .002 }); b.cyl('g_poly', 0, 0, .054, .0088, .0088, .008, { ...RX, seg: 14 }); b.pop(); b.tube('g_poly', [[.034, B + .004, z + .058], [.03, B + .03, z + .075], [.012, .095, z + .09], [.006, .096, z + .13]], .002, 5); return V3(.034, B + .004, z - .05);
}

// Ремень: плоская лента по сглаженной кривой
function strap(b, P) {
  const c = (p, q, r, s, t) => .5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t), pts = []; for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < 6; k++) pts.push([0, 1, 2].map(a => c(P[Math.max(0, i - 1)][a], P[i][a], P[i + 1][a], P[Math.min(P.length - 1, i + 2)][a], k / 6))); pts.push(P[P.length - 1]);
  for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d); b.box('strap', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, .0016, .019, l + .0025, { ry: Math.atan2(-d[0], -d[2]), rx: Math.asin(d[1] / l), c: .0004, seg: 1 }); }
  for (const p of [P[0], P[P.length - 1]]) b.box('g_steel', p[0], p[1], p[2], .004, .024, .006, { c: .001 });
}
// Клейма: гравировка с белой краской на приёмнике шахты магазина и метки переводчика огня
let markTex = null;
function marks(T, amb, w) {
  markTex ??= (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.textBaseline = 'middle'; ['5.56×45', '9×19', '12/76', '7.62×51'].forEach((t, i) => { const y = i * 128; g.globalAlpha = .85; g.font = '600 34px Arial, sans-serif'; g.fillText('КАЛ. ' + t, 14, y + 30); g.font = '500 26px Arial, sans-serif'; g.globalAlpha = .7; g.fillText('№ А-0' + (7315 + i * 1194), 14, y + 70); g.globalAlpha = .45; g.fillRect(14, y + 98, 200, 3); g.globalAlpha = .85; g.fillRect(400, y + 18, 26, 7); for (let k = 0; k < 3; k++) g.fillRect(400, y + 52 + k * 13, 26, 5); g.fillStyle = '#e8321c'; g.beginPath(); g.arc(466, y + 64, 9, 0, 7); g.fill(); g.fillStyle = '#fff'; }); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 700; i++) { g.globalAlpha = .1 + Math.random() * .6; g.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 5, 1); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
  const m = patch(new THREE.MeshStandardMaterial({ map: markTex, transparent: true, depthWrite: false, roughness: .8, color: 0x9a9a96, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'amb'); for (let i = 0; i < 6; i++) m.userData.amb[i] = amb[i];
  const v = 1 - ({ carbine: 0, smg: 1, shotgun: 2, sniper: 3 })[T] * .25, q = (x, y, z, W, H, u0, u1) => { const g = new THREE.PlaneGeometry(W, H), U = g.attributes.uv; for (let i = 0; i < 4; i++) U.setXY(i, u0 + (u1 - u0) * U.getX(i), v - .25 + .25 * U.getY(i)); g.rotateY(-Math.PI / 2); g.translate(x, y, z); const o = new THREE.Mesh(g, m); o.renderOrder = 1; return o; };
  const g = new THREE.Group(); const [z0, z1, hw] = WELL[T]; g.add(q(-hw - .0003, -.022, (z0 + z1) / 2 + .0015, Math.min(.043, z1 - z0 - .012), .025, 0, .5), q(-.0113 * w - .0003, .013, -.004, .03, .022, .75, 1)); return g;
}
/* ---------- основное оружие ---------- */
const BODY = {
  carbine: { hg: -.47, barrel: -.55, k: 1, w: 1, mag: V3(0, -.038, -.118), hand: V3(0, 0, 0), stock: 'fixed' },
  smg: { hg: -.36, barrel: -.392, k: .92, w: .96, mag: V3(0, -.044, -.114), hand: V3(0, 0, .085), stock: 'wire' },
  shotgun: { hg: -.44, barrel: -.575, k: 1.42, w: 1.2, mag: V3(0, -.036, -.118), hand: V3(0, -.004, .02), stock: 'fixed' },
  sniper: { hg: -.50, barrel: -.660, k: 1.2, w: 1.08, mag: V3(0, -.040, -.118), hand: V3(0, 0, -.02), stock: 'match' },
};
export function buildPrimary(L, amb) {
  const T = BODY[L.primary] ? L.primary : 'carbine', S = BODY[T], conf = configure(T, L), paint = PAINT[L.color] ?? null, b = gunBuilder(5), B = .052, w = S.w, own = q => { q.model = T; return q; }; own(b);
  // корпус, рукоять, приклад: frame.js
  const hb = own(gunBuilder(5)), ex = receiver(b, T, w, hb); b.part('Верхняя планка'); rail(b, .012, S.hg, .0885); b.part('Рукоятка'); grip(b); b.part('Приклад'); STOCK[S.stock](b); b.part('Цевьё'); clamp(b, T);
  if (S.stock === 'match') { b.part('Сошки'); for (const q of [-1, 1]) { b.push(q * .012, .020, S.hg + .055, 0, 0, 0); b.cyl('g_barrel', 0, 0, .075, .0050, .0050, .15, { ...RX, seg: 10 }); b.cyl('g_poly', 0, 0, .152, .0068, .0068, .012, { ...RX, seg: 10 }); b.cyl('g_recv', 0, .001, .0, .0072, .0072, .016, { ...RX, seg: 10 }); b.pop(); } b.box('g_recv', 0, .024, S.hg + .050, .034, .010, .028, { c: .002 }); }   // сошки сложены вдоль цевья
  // цевьё
  b.part('Цевьё');
  const len = -.184 - S.hg, mid = -.184 - len / 2; if (T === 'shotgun') { b.lathe('g_poly', 0, B - .003, -.184, [[.022, 0], [.0275, .003], [.0285, .02], [.0275, len - .02], [.0245, len], [.013, len]], { rx: -PI / 2, seg: 18 }); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) b.box('g_poly', s * .0272, B - .006, -.21 - i * .022, .003, .026, .011, { c: .001, seg: 1 }); b.cyl('g_barrel', 0, B - .024, S.hg - .02, .0095, .0095, .07, { ...RX, seg: 14 }); b.cyl('g_barrel', 0, B - .024, S.hg - .057, .0105, .0105, .008, { ...RX, seg: 14 }); }
  else for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + PI / 8, R = .0245; if (Math.abs(Math.sin(a) - 1) < .1) continue; b.push(0, B, mid, 0, 0, a); b.box('g_recv', R, 0, 0, .0032, .0212, len, { c: .0012, seg: 1 }); const n = Math.floor(len / .047); for (let k = 0; k < n; k++) b.box('black', R + .0019, 0, (k - (n - 1) / 2) * .046, .0007, .0068, .032, { c: 0, seg: 1 }); b.pop(); }
  if (T !== 'shotgun') b.cyl('g_barrel', 0, B, mid, .0236, .0236, len - .006, { ...RX, seg: 20 });
  b.cyl('g_recv', 0, B, -.18, .0255, .0265, .012, { ...RX, seg: 16 }); b.cyl('black', 0, B, S.hg + .002, .0225, .0225, .002, { ...RX, seg: 16 }); b.box('g_recv', 0, .0785, mid, .019, .014, len, { c: .002, seg: 1 });
  // ствол и дульное устройство
  b.part('Ствол'); const r = .0092 * S.k; b.cyl('g_barrel', 0, B, (S.hg + S.barrel) / 2, r, r, S.hg - S.barrel + .02, { ...RX, seg: 14 }); b.part('Насадка на ствол'); const mz = muzzle(b, L.muzzle, B, S.barrel, S.k);
  // обвес
  const y = .0925, zs = -.072, sg = SIGHTS[L.sight] ? L.sight : 'dot', tb = own(gunBuilder(6)); b.link = tb.link = [b, tb]; b.part('Прицел'); tb.part('Прицел'); const st = SIGHTS[sg](b, y, sg === 'iron' ? -.012 : zs, S.hg + .02, tb); b.part('Откидные мушка и целик'); if (sg !== 'iron') for (const z of [S.hg + .02, .002]) b.box('g_recv', 0, .0965, z, .018, .008, .03, { c: .002 }); b.part('Передняя рукоять'); GRIPS[L.grip]?.(b, B - .0245 * (T === 'shotgun' ? 1.28 : 1), S.hg + (T === 'smg' ? .045 : .075)); b.part('Фонарь'); const light = L.light === 'off' ? null : torch(b, B, S.hg + (T === 'smg' ? .024 : .07)), laser = L.laser && L.laser !== 'off' ? (b.part('Лазер'), laserBox(b, y, S.hg + (T === 'smg' ? .066 : .075))) : null;
  const sb = own(gunBuilder(5)); sb.part('Ремень'); sb.push(.023, -.045, 0); strap(sb, S.stock === 'wire' ? [[-.0275, .046, .0238], [-.036, .010, .060], [-.052, -.080, .120], [-.075, -.200, .170]] : [[-.0205, .043, S.stock === 'match' ? .196 : .190], [-.028, .000, .200], [-.048, -.090, .215], [-.080, -.210, .230]]); sb.pop();   // одноточечный ремень: от приклада к разгрузке, руки и магазин ему не мешают
  const g = toGroup(b, amb, false, paint); g.add(marks(T, amb, w)); const mk = (T === 'carbine' ? 'rifle' : T) + (L.mag === 'ext' ? '+' : ''), mag = new THREE.Group(); mag.add(buildMagMesh(mk, amb, paint)); mag.traverse(o => { o.castShadow = false; }); mag.position.copy(S.mag); g.add(mag);
  let tube = null; if (Object.keys(tb.meshes).length) { tube = toGroup(tb, amb, false, paint); g.add(tube); } const bolt = new THREE.Group(), bb = own(gunBuilder(7)); bb.part('Затвор'); bb.box('g_steel', ex - .0014, .0555, -.107, .005, .013, T === 'smg' ? .036 : .058, { c: .001 }); bolt.add(toGroup(bb, amb, false)); g.add(bolt); const handle = toGroup(hb, amb, false, paint); g.add(handle); const sling = toGroup(sb, amb, false, paint); sling.position.set(-.023, .045, 0); g.add(sling);
  g.userData = { conf, kind: T, mag, bolt, handle, sling, tube, magKind: mk, magPaint: paint, muzzle: V3(0, B, mz), eject: V3(.02 * w, .062, -.1), light, bore: B, magHome: mag.position.clone(), handL: S.hand, ...st, laser, laserColor: L.laser, sup: L.muzzle === 'sup', extra: -.61 - mz > 0 ? -.61 - mz : 0, rise: ((st.sight.y - B) / (T === 'sniper' ? 34 : 9)), recoilMul: conf.recoilMul, hipMul: conf.hipMul, flash: conf.flash }; return g;
}
/* ---------- пистолет ---------- */
export function buildPistol(amb, L = {}) {
  const own = (q, n) => { q.model = 'pistol'; if (n) q.part(n); return q; }, b = own(gunBuilder(8)), B = .034, conf = configure('pistol', L), paint = PAINT[L.color] ?? null;
  pistolFrame(b); b.part('Фонарь'); b.push(0, -.014, -.115); if (L.plight !== 'off') { b.box('g_optic', 0, 0, 0, .024, .02, .056, { c: .004 }); b.cyl('g_optic', 0, -.002, -.034, .0095, .0105, .022, { ...RX, seg: 14 }); b.cyl('g_steel', 0, -.002, -.0455, .006, .0095, .002, { ...RX, seg: 14 }); } const lz = L.plaser && L.plaser !== 'off'; if (lz) { b.part('Лазер'); b.box('g_optic', 0, -.0145, -.004, .014, .011, .046, { c: .003 }); b.cyl('black', 0, -.0145, -.0275, .0038, .0038, .002, { ...RX, seg: 10 }); } b.pop();
  const g = toGroup(b, amb, false, paint), slide = new THREE.Group(), s = own(gunBuilder(9)), rmr = L.psight === 'dot';
  pistolSlide(s, rmr);
  s.part('Мушка и целик'); const up = L.pmuzzle === 'sup' ? .004 : 0; s.box('g_steel', 0, .0455 + up / 2, -.143, .004, .006 + up, .006, { c: .001 }); for (const q of [-1, 1]) s.box('g_recv', q * .0065, .0462 + up / 2, .024, .006, .0065 + up, .008, { c: .001 }); for (const q of [-1, 1]) s.sphere('g_sight', q * .0065, .0465 + up, .0286, .0013, { seg: 6, rows: 4 }); s.sphere('g_sight', 0, .0462 + up, -.1395, .0014, { seg: 6, rows: 4 }); let st = { sight: V3(0, .0498 + up, .028) };
  if (rmr) { s.part('Прицел'); const cy = .0605; s.box('g_optic', 0, .0455, .0, .026, .006, .042, { c: .002 }); s.box('g_optic', 0, .0505, .012, .024, .007, .016, { c: .002 }); const P = [[-.0135, .0475], [-.0135, cy + .007], [-.009, cy + .0118], [.009, cy + .0118], [.0135, cy + .007], [.0135, .0475]]; for (let i = 0; i < P.length - 1; i++) { const [x0, y0] = P[i], [x1, y1] = P[i + 1]; s.box('g_optic', (x0 + x1) / 2, (y0 + y1) / 2, -.012, Math.hypot(x1 - x0, y1 - y0) + .002, .0028, .012, { rz: Math.atan2(y1 - y0, x1 - x0), c: .0008 }); } st = { sight: V3(0, cy, -.004), sightR: .0115, reticle: { type: 0, w: .0245, h: .0215, z: -.008, tint: .10 } }; }
  slide.add(toGroup(s, amb, false, paint)); g.add(slide);
  const br = own(gunBuilder(10), 'Ствол'); br.cyl('g_steel', 0, B, -.1, .0068, .0068, .114, { ...RX, seg: 14 }); let mz = -.16; if (L.pmuzzle === 'sup') { br.cyl('g_barrel', 0, B, -.163, .0072, .0072, .014, { ...RX, seg: 14 }); mz = muzzle(br, 'sup', B, -.168, .82); } else br.cyl('black', 0, B, -.1575, .0045, .0045, .001, { ...RX, seg: 12 }); g.add(toGroup(br, amb, false));
  const mk = L.pmag === 'ext' ? 'pistol+' : 'pistol', mag = new THREE.Group(); mag.add(buildMagMesh(mk, amb, paint)); mag.traverse(o => { o.castShadow = false; }); mag.position.set(0, .002, -.0085); g.add(mag);
  g.userData = { conf, kind: 'pistol', mag, slide, bolt: slide, magKind: mk, magPaint: paint, muzzle: V3(0, B, mz), eject: V3(.012, .04, -.05), light: L.plight === 'off' ? null : V3(0, -.016, -.16), bore: B, magHome: mag.position.clone(), ...st, laser: lz ? V3(0, -.0285, -.145) : null, laserColor: L.plaser, sup: L.pmuzzle === 'sup', extra: -.16 - mz, rise: (st.sight.y - B) / 9, recoilMul: conf.recoilMul, hipMul: conf.hipMul, flash: conf.flash }; return g;
}
/* ---------- нож: рукоять стоит на месте пистолетной, клинок продолжает её вверх ---------- */
export function buildKnife(amb) {
  const b = gunBuilder(14), g = new THREE.Group(); b.model = 'knife'; b.part('Рукоять'); b.push(0, -.009, 0, 0, 0);   // рукоять вдоль Y, начало координат у среднего пальца
  b.lathe('g_poly', 0, -.058, 0, [[.001, 0], [.0125, .001], [.0135, .006], [.0118, .012], [.0128, .03], [.0136, .055], [.0126, .08], [.0112, .104], [.0118, .110]], { seg: 16 }); for (let i = 0; i < 7; i++) b.lathe('g_poly', 0, -.04 + i * .0125, 0, [[.0122, 0], [.0142, .002], [.0142, .005], [.0122, .007]], { seg: 16 }); b.cyl('g_barrel', 0, -.060, 0, .0125, .0125, .006, { seg: 16 }); b.box('g_barrel', 0, .054, -.002, .013, .006, .054, { c: .002 });
  // клинок: обух, плоскость, спуски и режущая кромка
  b.part('Клинок');
  const y0 = .057, L = .168, T = .0021, st = []; for (let i = 0; i <= 14; i++) { const t = i / 14, y = y0 + L * t, tip = Math.max(0, (t - .66) / .34), sp = .0135 - .0165 * tip * tip, ed = -.0150 + .0120 * Math.pow(tip, 2.2), sh = sp + (ed - sp) * .52; st.push({ y, sp, sh, ed, k: 1 - tip * .55 }); }
  const quad = (mat, a, b1, c, d) => { const u = [b1[0] - a[0], b1[1] - a[1], b1[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, m = b.mesh(mat), id = [a, b1, c, d].map(p => b.vert(m, p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, p[2], p[1])); m.i.push(id[0], id[1], id[2], id[0], id[2], id[3]); };
  for (let i = 0; i < 14; i++) { const p = st[i], q = st[i + 1]; for (const s of [-1, 1]) { const f = (m, a, b2, c, d) => s > 0 ? quad(m, a, b2, c, d) : quad(m, d, c, b2, a), X = T * s; f('g_blade', [X * p.k, p.y, p.sp], [X * p.k, p.y, p.sh], [X * q.k, q.y, q.sh], [X * q.k, q.y, q.sp]); const e = .0011, pe = p.ed + e, qe = q.ed + e, tk = .14; f('g_blade', [X * p.k, p.y, p.sh], [X * tk, p.y, pe], [X * tk, q.y, qe], [X * q.k, q.y, q.sh]); f('g_edge', [X * tk, p.y, pe], [0, p.y, p.ed], [0, q.y, q.ed], [X * tk, q.y, qe]); } quad('g_blade', [-T * p.k, p.y, p.sp], [T * p.k, p.y, p.sp], [T * q.k, q.y, q.sp], [-T * q.k, q.y, q.sp]); }
  b.pop(); g.add(toGroup(b, amb, false)); g.userData = { kind: 'knife', tip: V3(0, .21, 0) }; return g;
}
// Автомат террористов
export function buildAK(amb, folded = false) {
  const b = gunBuilder(12); b.model = 'ak'; const B = kalashnikov(b, folded);
  const g = toGroup(b, amb, true); g.userData = { muzzle: new THREE.Vector3(0, B, -.635), eject: new THREE.Vector3(.02, .04, -.11) }; return g;
}
export function casingGeometry(len = .045, r = .0048) { const b = gunBuilder(1); b.lathe('g_brass', 0, -len / 2, 0, [[.001, 0], [r, 0], [r, .003], [r * .85, .004], [r, .006], [r, len * .72], [r * .62, len * .8], [r * .62, len], [r * .5, len], [r * .5, len * .3]], { seg: 9 }); const m = b.meshes.g_brass, G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.p), 3)); G.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(m.n), 3)); G.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m.uv), 2)); G.setIndex(m.i); return G; }

/* ---------- гранаты: тело вдоль Y, запал сверху, чека слева. userData.pin и userData.lever снимаются отдельно ---------- */
const NADE = {
  frag: { top: .030, paint: { g_recv: 0x56603c, g_mag: 0x6a7046, g_sight: 0xd8b43a }, body(b) { b.lathe('g_recv', 0, -.0335, 0, [[.001, 0], [.012, .0012], [.0215, .0060], [.0282, .0140], [.0318, .0240], [.0325, .0330], [.0312, .0430], [.0265, .0530], [.0185, .0605], [.0130, .0635]], { seg: 28 }); b.lathe('g_sight', 0, .0085, 0, [[.0318, 0], [.0321, .0004], [.0306, .0046], [.0302, .0050]], { seg: 28 }); b.lathe('g_recv', 0, -.0015, 0, [[.0320, 0], [.0331, .0008], [.0331, .0022], [.0320, .0030]], { seg: 28 }); } },
  flash: { top: .058, paint: { g_recv: 0x3c4044, g_mag: 0x8b9096, g_sight: 0xe4e8ea }, body(b) { b.lathe('g_recv', 0, -.060, 0, [[.001, 0], [.0200, 0], [.0222, .002], [.0222, .012], [.0204, .0135], [.0204, .1045], [.0222, .106], [.0222, .116], [.0200, .118], [.0130, .1185]], { seg: 24 }); b.lathe('black', 0, -.045, 0, [[.0158, 0], [.0158, .088]], { seg: 16 }); for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + (r % 2) * .52, y = -.034 + r * .0215; b.push(Math.sin(a) * .0202, y, Math.cos(a) * .0202, a); b.cyl('black', 0, 0, 0, .0052, .0052, .0014, { rx: PI / 2, seg: 14 }); b.pop(); } for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; b.push(Math.sin(a) * .0196, .051, Math.cos(a) * .0196, a); b.box('g_recv', 0, 0, 0, .0225, .011, .006, { c: .001, seg: 1 }); b.pop(); } b.lathe('g_sight', 0, -.0545, 0, [[.0221, 0], [.0225, .0004], [.0225, .0050], [.0221, .0054]], { seg: 24 }); } },
  smoke: { top: .060, paint: { g_recv: 0x7f8b72, g_mag: 0x6a7046, g_sight: 0xf0f0ea }, body(b) { b.lathe('g_recv', 0, -.064, 0, [[.001, .003], [.0250, .003], [.0262, 0], [.0282, .0008], [.0286, .003], [.0278, .005], [.0278, .117], [.0286, .119], [.0282, .1215], [.0262, .1222], [.0248, .119], [.0130, .120]], { seg: 28 }); b.lathe('g_sight', 0, .034, 0, [[.0277, 0], [.0281, .0003], [.0281, .0180], [.0277, .0183]], { seg: 28 }); b.lathe('g_sight', 0, -.030, 0, [[.0277, 0], [.0280, .0003], [.0280, .0050], [.0277, .0053]], { seg: 28 }); for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + .4; b.cyl('black', Math.sin(a) * .018, .0557, Math.cos(a) * .018, .0035, .0035, .001, { seg: 10 }); } } },
};
export function buildNade(kind, amb) {
  const D = NADE[kind], g = new THREE.Group(), t = D.top, b = gunBuilder(21), r = { frag: .0325, flash: .0222, smoke: .0286 }[kind], part = (n, f) => { const q = gunBuilder(22); q.model = kind; q.part(n); f(q); const m = toGroup(q, amb, true, D.paint); g.add(m); return m; }; b.model = kind; b.part('Корпус'); D.body(b); b.part('Запал');
  b.lathe('g_steel', 0, t, 0, [[.0128, 0], [.0128, .004], [.0098, .006], [.0098, .017], [.0080, .020], [.001, .0205]], { seg: 16 }); b.box('g_steel', 0, t + .0185, .003, .0125, .008, .021, { c: .0015 }); g.add(toGroup(b, amb, true, D.paint));
  // рычаг: от запала назад и вниз вдоль корпуса
  const lever = part('Рычаг', q => { const w = .0105, P = [[-.004, t + .0245], [.0105, t + .0245], [r + .004, t + .012], [r + .0062, t - .012], [r + .0050, t - .050]]; for (let i = 0; i < P.length - 1; i++) { const [z0, y0] = P[i], [z1, y1] = P[i + 1], l = Math.hypot(z1 - z0, y1 - y0); q.box('g_mag', 0, (y0 + y1) / 2, (z0 + z1) / 2, w - i * .0006, .0015, l + .0012, { rx: -Math.atan2(y1 - y0, z1 - z0), c: .0004, seg: 1 }); } });
  // чека с кольцом
  const pin = part('Чека', q => { q.cyl('g_steel', -.004, t + .0165, .003, .0011, .0011, .024, { rz: PI / 2, seg: 8 }); const pts = []; for (let i = 0; i <= 22; i++) { const a = i / 22 * 6.283; pts.push([-.0165 - .0108 + Math.cos(a) * .0112, t + .0165 + Math.sin(a) * .0112 * .42, .003 + Math.sin(a) * .0112 * .91]); } q.tube('g_steel', pts, .0010, 6); });
  g.userData = { kind: 'nade_' + kind, nade: kind, pin, lever, ring: V3(-.0275, t + .0165, .003), r }; return g;
}
