import { HQ_TEX } from './hq_textures.js';
// ТАБЛИЦА МАТЕРИАЛОВ (данные). t: набор текстур, s: размер плитки в метрах, c: оттенок (sRGB), r: множитель шероховатости,
// m: металличность, grime: сила грязи, wet: лужи/влага. a: альбедо для запекания света (считается из текстуры и оттенка).
const S = (t, s, c = 0xffffff, o = {}) => ({ t, s, c, r: 1, m: 0, grime: 0.6, ...o });
export const MATS = {
  // стены
  w_plaster: S('plaster', 2.4, 0xe6e4da, { grime: .8 }), w_paint_green: S('painted', 1.7, 0x5d7a68, { n: .7, r: 1.2, grime: 1 }), w_paint_blue: S('painted', 1.7, 0x5c7284, { r: 1.05, grime: 1 }),
  w_wallpaper: S('wallpaper', 1.1, 0xd6c9b0, { n: .7, grime: 1 }), w_brickwhite: S('brickw', 1.5, 0xc9c6bd, { grime: 1 }), w_mold: S('mold', 2.1, 0xc4c2b4, { n: .6, grime: .8 }),
  w_tiles: S('tilesw', 1.05, 0xe2e4de, { grime: .8, r: .8 }), w_concrete: S('concrete', 2.6, 0xc6c4bd, { n: .45, r: 1.35, grime: .9 }), w_panels: S('panels', 2.4, 0xc9c7c0, { grime: .9 }),
  // полы и потолки
  f_tiles: S('tilesd', 1.9, 0xd8d6cf, { wet: .55, r: .85 }), f_lino: S('lino', 1.5, 0xb9ad9c, { wet: .5, grime: 1 }), f_parquet: S('parquet', 1.7, 0xc4b096, { grime: 1, r: 1.35 }),
  f_concrete: S('concrete', 2.8, 0xa4a29b, { n: .6, wet: .45, grime: 1, r: 1.2 }), f_tilesb: S('tilesb', 1.6, 0xc0b8ac, { wet: .35 }),
  c_plaster: S('plaster', 2.6, 0xd6d4cc, { grime: .5 }), c_concrete: S('concrete', 2.6, 0xaaa9a4, { n: .5, r: 1.3, grime: .8 }), c_office: S('ceil', 2.4, 0xc8c6bc, { grime: .7 }),
  // улица
  x_brick: S('brick', 1.6, 0xd9cfc6, { grime: .8 }), x_base: S('concrete', 2.4, 0x8f8e88, { grime: 1 }), x_ground: S('asphalt', 3.2, 0xb0b0ac, { wet: .6, grime: .6 }),
  // предметы
  wood: S('wood', .9, 0xb09070, { grime: .5 }), wooddark: S('wood', .9, 0x6b5240, { grime: .5, r: .85 }), woodpale: S('planks', 1.2, 0xc9bda9, { grime: .6 }), planks: S('planks', 1.3, 0xa08c74, { grime: .8 }),
  paintwhite: S('painted', .9, 0xc9c5b6, { grime: .8 }), paintgrey: S('painted', .9, 0x6f7472, { grime: .8 }), paintgreen: S('painted', .9, 0x4c5f50, { grime: .8 }), paintred: S('painted', .9, 0x7c3529, { grime: .8 }),
  metal: S('metal', .6, 0xa9acae, { m: .85, grime: .5 }), metaldark: S('metalb', .6, 0x4a4d50, { m: .75, r: 1.25, grime: .5 }), steelgrey: S('metalp', .8, 0x7e8583, { m: .35, r: 2.4, grime: .8 }),
  rust: S('concdark', .8, 0x7a4b32, { m: .25, grime: 1 }), galv: S('metalp', .7, 0x9fa5a6, { m: .8, r: 2, grime: .5 }), dplate: S('dplate', .6, 0x8b9090, { m: .8 }),
  fabricred: S('fabric', .35, 0x5c2f2a, { grime: .7 }), fabricblue: S('fabric', .35, 0x3b4654, { grime: .7 }), fabricgrey: S('fabric', .35, 0x77736a, { grime: .7 }), fabricgreen: S('fabric', .35, 0x4a5140, { grime: .7 }), fabricbeige: S('fabric', .35, 0x9c8f78, { grime: .9 }),
  mattress: S('fabric', .25, 0xb5aa93, { grime: 1.2 }), leather: S('leather', .5, 0x4e3a2e, { grime: .6, r: .8 }), carpet: S('carpet', .7, 0x7a4c42, { grime: 1 }), curtain: S('fabric', .3, 0x807a68, { grime: 1 }),
  cardboard: S('fabric', 1.2, 0x94754f, { grime: .35, flat: 1 }), paper: S('painted', .8, 0xcfcbbd, { grime: .5 }), plasticblack: S('rubber', .4, 0x9a9a9c, { grime: .3 }), plasticgrey: S('metalp', .7, 0x8f918c, { r: 7, grime: .6 }), plasticred: S('metalp', .7, 0x7d2a22, { r: 7, grime: .6 }), plasticblue: S('metalp', .7, 0x2f4b68, { r: 7, grime: .6 }),
  ceramic: S('metalp', .7, 0xc9cac4, { r: 3.4, grime: .8 }), rubber: S('rubber', .4, 0x8c8c8c, { grime: .7 }), rubble: S('concrete', 1.1, 0xb8b5ab, { grime: .7 }), brickbit: S('brick', 1.4, 0xd9cfc6, { grime: .5 }),
  glassg: S('metalp', .5, 0x33492f, { r: 1, grime: .2 }), glassb: S('metalp', .5, 0x4b321d, { r: 1, grime: .2 }), leaf: S('fabric', .5, 0x3d3a25, { grime: .4 }), dirt: S('ground', 1.4, 0xb5aa9a, { grime: .2 }), black: S('rubber', .4, 0x3a3a3c, { grime: .2 }), brass: S('metalp', .4, 0xa98545, { m: .9, r: 3 }),
  x_step: S('concrete', 2.2, 0x9a988f, { grime: 1 }), paintvan: S('painted', 1.4, 0x3c4348, { grime: .8, r: .7 }), bark: S('concdark', .8, 0x6d6257, { grime: .3 }),
  void: S('rubber', .4, 0x070707, { r: 2.5, grime: 0 }), teeth: S('painted', .3, 0xd9cba8, { r: .8, grime: .2, flat: 1, dim: .60 }), gums: S('painted', .3, 0x93302c, { r: .8, grime: .2, flat: 1, dim: .34 }), maw: S('rubber', .3, 0x3a1210, { r: 1, grime: 0, dim: .05 }), goglass: S('metalp', .4, 0x0b0d0c, { r: .5, grime: .25 }), goframe: S('rubber', .2, 0x4a4b4c, { r: 1, grime: .5 }), tape: S('metalp', .5, 0x8f7042, { r: 1.6, grime: .35 }), plan: S('@plan', 1, 0xffffff, { grime: .25 }), page: S('@page', 1, 0xf2efe6, { grime: .35 }), carglass: S('metalp', .8, 0x07090a, { r: .42, grime: .14 }), lens: S('metalp', .3, 0xd3d8d6, { r: .9, grime: .35 }), amber: S('metalp', .3, 0x9a5a18, { r: 1.2, grime: .4 }), taillens: S('metalp', .3, 0x611511, { r: 1, grime: .4 }),
  tpr: S('rubber', .06, 0x3a3c40, { r: .85, grime: .4, n: .6 }), glovefab: S('fabric', .05, 0x4a4d50, { grime: .5 }), glovetan: S('leather', .08, 0x8a7356, { grime: .6 }),
  // оружие и гильзы
  g_recv: S('metalb', .22, 0x2b2d31, { m: .45, r: 1.05, grime: .3 }), g_poly: S('rubber', .16, 0x5a5b60, { r: .82, grime: .3 }), g_barrel: S('metalb', .2, 0x3a3c40, { m: .8, r: .85, grime: .25 }), g_polyr: S('rubber', .10, 0x36373a, { r: 1.05, grime: .4 }), g_steel: S('metal', .2, 0x8a8d90, { m: .95, r: .8, grime: .25 }), g_tan: S('metalp', .2, 0x6b6250, { r: 1, grime: .3 }), g_optic: S('metalb', .2, 0x34373a, { m: .3, r: 1.1, grime: .15 }),
  strap: S('fabric', .05, 0x24261f, { grime: .5 }),
  rig_olive: S('fabric', .09, 0x3c4030, { grime: .6, n: 1.4 }), rig_tan: S('fabric', .09, 0x5b4f3b, { grime: .7, n: 1.4 }), rig_black: S('fabric', .09, 0x2a2c2d, { grime: .5, n: 1.4 }),
  g_blade: S('metalb', .3, 0x3c3f43, { m: .75, r: .8, grime: .2 }), g_edge: S('metalp', .3, 0xd8dce0, { m: .9, r: .9, grime: 0 }),
  paintcar: S('painted', 1.6, 0x4a221c, { grime: .95, r: .6 }), paintbin: S('painted', 1.2, 0x3f5a45, { grime: 1, r: .9 }), sandbag: S('fabric', .35, 0x9a8a68, { grime: .9 }), x_brick2: S('brick', 1.6, 0xb9a89c, { grime: 1 }),
  g_sight: S('painted', .2, 0xdfe8d8, { r: 1, grime: 0 }),
  g_wood: S('wood', .35, 0x8a4f2c, { r: .7, grime: .5 }), g_ak: S('metalb', .25, 0x5d6064, { m: .7, r: 1.1, grime: .6 }), g_brass: S('metalp', .3, 0xc99a4a, { m: 1, r: 4, grime: .15 }), g_copper: S('metalp', .3, 0xc07a4c, { m: 1, r: 4.2, grime: .1 }), g_hull: S('painted', .2, 0x9c241b, { r: .8, grime: .2, flat: 1 }), g_mag: S('metalb', .22, 0x2a2b2e, { m: .25, r: 1.2, grime: .4 }),
  // небоскрёб
  t_carpet: S('carpet', .9, 0x8a95a3, { grime: .45 }), t_carpet2: S('carpet', .9, 0x9a8f86, { grime: .45 }), t_wall: S('plaster', 2.4, 0xeceae4, { grime: .3 }), t_wallg: S('painted', 1.7, 0x9aa1a6, { grime: .4 }), t_raised: S('panels', .6, 0xc7cbcc, { grime: .3, r: .9 }),
  t_stair: S('concrete', 2.2, 0xa9a8a3, { grime: .9, r: 1.1 }), t_shaft: S('painted', 1.8, 0xb9bbb5, { grime: .9 }), t_roof: S('concrete', 3.4, 0x6f7273, { wet: .92, grime: 1, r: 1.05, n: .7 }), t_pavers: S('paving', 1.3, 0x8c8f8f, { wet: .7, grime: .9 }),
  t_parapet: S('concrete', 2.2, 0x8a8c8b, { grime: 1, wet: .3 }), t_spandrel: S('metalb', 1.6, 0x2b3035, { m: .45, r: .8, grime: .3 }), t_alu: S('metalp', .8, 0xa2a8ad, { m: .7, r: 1.2, grime: .3 }), t_hvac: S('metalp', .9, 0xb4b9b9, { m: .45, r: 1.7, grime: .9 }),
  t_rack: S('metalb', .6, 0x1c1e21, { m: .5, r: 1, grime: .2 }), t_desk: S('wood', 1.1, 0xd8d0c0, { grime: .25, r: .9 }), t_chair: S('fabric', .3, 0x3b414c, { grime: .4 }), t_screen: S('metalp', .4, 0x07080a, { r: .3, grime: .08 }), t_felt: S('fabric', .4, 0x5c6670, { grime: .3 }),
  t_steel: S('metalp', .8, 0x5d6467, { m: .5, r: 1.6, grime: .7 }), t_yellow: S('painted', .9, 0xb8932c, { grime: 1 }), t_plant: S('fabric', .4, 0x334a2c, { grime: .2 }), t_pot: S('concdark', .6, 0x3a3b3c, { grime: .4 }),
  t_walnut: S('wood', 1.2, 0x5b3f2c, { grime: .2, r: .8 }), t_wallh: S('plaster', 2.4, 0xcbbfa8, { grime: .3 }), t_leather: S('fabric', .45, 0x241e1b, { grime: .2, r: .55 }), t_linen: S('fabric', .5, 0xe4e0d8, { grime: .2 }), t_carpet3: S('carpet', .9, 0x5b4a44, { grime: .4 }), t_marble: S('tilesd', 1.6, 0xd2cfca, { grime: .2, r: .5 }),
  // башня v3: перила, красные аварийные лампы по каналам, тёплые лампы
  t_rail: S('painted', .5, 0x3c4146, { m: .3, r: 1.2, grime: .8 }),
  glow_r1: S('metalp', 1, 0xff3a24, { glow: 1, k: 9 }),
  glow_r2: S('metalp', 1, 0xff3a24, { glow: 2, k: 9 }),
  glow_r3: S('metalp', 1, 0xff3a24, { glow: 3, k: 9 }),
  glow_r4: S('metalp', 1, 0xff3a24, { glow: 4, k: 9 }),
  glow_r5: S('metalp', 1, 0xff3a24, { glow: 5, k: 9 }),
  glow_r6: S('metalp', 1, 0xff3a24, { glow: 6, k: 9 }),
  glow_w1: S('metalp', 1, 0xffffff, { glow: 1, k: 18 }), glow_w4: S('metalp', 1, 0xffffff, { glow: 4, k: 18 }),
  glow_e1: S('metalp', 1, 0xffffff, { glow: 1, k: 10 }), glow_w2: S('metalp', 1, 0xffffff, { glow: 2, k: 18 }), glow_scr2: S('metalp', 1, 0x6f93cf, { glow: 2, k: .05 }), glow_scr2b: S('metalp', 1, 0x8aa6a2, { glow: 2, k: .04 }), glow_w3: S('metalp', 1, 0xffffff, { glow: 3, k: 7 }), glow_scr3: S('metalp', 1, 0x7fa0d8, { glow: 3, k: .06 }),
  glow_scr4: S('metalp', 1, 0x7fa0d8, { glow: 4, k: .06 }), glow_e4: S('metalp', 1, 0xffffff, { glow: 4, k: 10 }), glow_vend4: S('metalp', 1, 0xffffff, { glow: 4, k: .9 }),
  glow_o1: S('metalp', 1, 0xffffff, { glow: 1, k: 7 }), glow_o2: S('metalp', 1, 0xffffff, { glow: 2, k: 14 }), glow_o3: S('metalp', 1, 0xffffff, { glow: 3, k: 4 }), glow_o4: S('metalp', 1, 0xffffff, { glow: 4, k: 22 }),
  glow_o5: S('metalp', 1, 0xffffff, { glow: 5, k: 30 }), glow_o6: S('metalp', 1, 0xffffff, { glow: 6, k: 14 }), glow_exit6: S('metalp', 1, 0x44ff88, { glow: 6, k: 4 }), glow_o7: S('metalp', 1, 0xffffff, { glow: 7, k: 30 }), glow_o8: S('metalp', 1, 0xffffff, { glow: 8, k: 60 }), glow_led3: S('metalp', 1, 0x55ff99, { glow: 3, k: 6 }), glow_mon1: S('metalp', 1, 0x5f86c4, { glow: 3, k: .035 }), glow_mon2: S('metalp', 1, 0x7f9a9a, { glow: 3, k: .028 }), glow_led3b: S('metalp', 1, 0x66aaff, { glow: 3, k: 6 }),
  // светящиеся поверхности: ch = канал лампы
  glow_tube1: S('metalp', 1, 0xffffff, { glow: 1, k: 9 }), glow_tube3: S('metalp', 1, 0xffffff, { glow: 3, k: 9 }), glow_tube2: S('metalp', 1, 0xffffff, { glow: 2, k: 8 }), glow_halogen: S('metalp', 1, 0xffffff, { glow: 3, k: 60 }), glow_lantern: S('metalp', 1, 0xffffff, { glow: 4, k: 16 }),
  glow_desk: S('metalp', 1, 0xffffff, { glow: 6, k: 26 }), glow_bulb: S('metalp', 1, 0xffffff, { glow: 7, k: 30 }), glow_exit: S('metalp', 1, 0xffffff, { glow: 8, k: 3 }),
};
// здание «офис» (уровень hq): свои рисованные текстуры
const HQS = { herring: 1.4, carpetNavy: 1.2, carpetTile: 1.0, carpetRed: 1.2, linoBlue: 1.6, terrazzo: 1.8, concFloor: 3.0, raised: 1.2, checker: 1.2, plaster: 2.2, woodPanel: 2.0, paintSage: 2.2, slats: 1.0, corrWall: 3.0, block: 1.2, metalWall: 1.8, brickA: 1.0, paintBlue: 2.2, boardB: 1.6, stepA: 1.2, stepB: .6, ceilTile: 1.2, ceilConc: 2.6, doorWood: 1.6, doorSteel: 1.2 };
for (const [k, s] of Object.entries(HQS)) MATS['hq_' + k] = S('@hq_' + k, s, 0xffffff, { grime: .45, ...(/step|door|Wall|wood/.test(k) ? { m: k === 'stepB' || k === 'metalWall' ? .25 : 0 } : {}) });
MATS.hq_decal = S('@hq_decal', 1, 0xffffff, { grime: 0, decal: true });
MATS.hq_sign = S('@hq_sign', 1, 0xffffff, { grime: .2 });
MATS.hq_lens1 = S('metalp', 1, 0xff2a14, { glow: 1, k: .7 });
for (const n of [2, 3]) MATS['hq_sky' + n] = S('metalp', 1, 0x2a4a8a, { glow: n, k: .5 });
// средние цвета текстур (из tools/prepare_textures.py)
const AVG = { '@plan': [205, 198, 178], '@page': [196, 190, 172], plaster: [146, 142, 132], painted: [205, 205, 205], mold: [169, 168, 160], wallpaper: [129, 128, 98], concrete: [147, 147, 147], panels: [120, 120, 120], concdark: [104, 101, 97], brick: [107, 81, 73], brickw: [175, 172, 169], tilesd: [117, 117, 115], tilesb: [110, 100, 91], tilesw: [138, 161, 167], parquet: [102, 83, 55], lino: [111, 94, 74], ceil: [207, 207, 207], wood: [127, 108, 83], planks: [132, 124, 115], metal: [146, 149, 152], metalp: [183, 186, 187], metalb: [127, 136, 143], dplate: [120, 127, 127], fabric: [228, 228, 228], leather: [125, 125, 131], carpet: [120, 117, 100], rubber: [42, 43, 46], asphalt: [75, 77, 77], ground: [72, 63, 46], paving: [117, 117, 117] };
for (const [k, d] of Object.entries(HQ_TEX)) AVG['@hq_' + k] = d.avg; AVG['@hq_sign'] = [190, 184, 165]; AVG['@hq_decal'] = [90, 85, 78];
const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
export function albedo(name) {
  const m = MATS[name]; if (!m) throw new Error('нет материала ' + name);
  const c = [m.c >> 16 & 255, m.c >> 8 & 255, m.c & 255], g = 1 - .22 * m.grime;
  return AVG[m.t].reduce((s, v, i) => s + lin(v) * lin(c[i]) * [.3, .55, .15][i], 0) * g;
}
