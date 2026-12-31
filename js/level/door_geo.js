// Геометрия дверного полотна: петли в начале координат, полотно уходит в +X. Общая для игры и запекания.
import { Builder } from './builder.js';
import { DOOR_H, F2 } from './layout.js';
export function doorBasis(d) { // положение петель и базовый угол; phi = угол открытия * sign
  const s = d.at + d.hinge * d.w / 2, y = d.y ?? (d.f ? F2 : 0);
  return d.ax === 'x' ? { x: s, y, z: d.c, ry: d.hinge < 0 ? 0 : Math.PI, sign: d.swing * d.hinge } : { x: d.c, y, z: s, ry: d.hinge < 0 ? -Math.PI / 2 : Math.PI / 2, sign: -d.swing * d.hinge };
}
// двери башни: m — материал полотна, win — окошко, bar — штанга, closer — доводчик, sign — табличка
const TOWER_LOOKS = { hqwood: { m: 'hq_doorWood', closer: true }, hqsteel: { m: 'hq_doorSteel', closer: true, win: true }, office: { m: 't_wallg', closer: true }, service: { m: 't_steel', sign: 't_yellow' }, stair: { m: 't_steel', win: true, bar: true, closer: true, sign: 't_yellow' }, fire: { m: 'paintred', bar: true, closer: true, win: true } };
export function buildDoor(d, seed = 3) {
  const b = new Builder(seed + d.at * 100), w = d.w - (d.look === 'main' ? .008 : .025), h = (d.h ?? DOOR_H) - .02, t = d.look === 'main' ? .055 : .042;
  if (d.look === 'panel' || d.look === 'main') {
    const m = d.look === 'main' ? 'paintgreen' : 'paintwhite', st = .11, core = t * .45;
    b.box(m, w / 2, h / 2, 0, w - .02, h - .02, core, { c: 0, uv: 1 });
    for (const x of [st / 2, w - st / 2]) b.box(m, x, h / 2, 0, st, h, t, { c: .006 });
    for (const [y, q] of [[.1, .2], [h * .42, .14], [h - .06, .12]]) b.box(m, w / 2, y, 0, w - st * 2, q, t, { c: .006 });
    b.box(m, w / 2, h * .7, 0, .09, h * .52, t, { c: .006 }); b.box(m, w / 2, h * .24, 0, .09, h * .3, t, { c: .006 });
    if (d.look === 'main' && d.hinge < 0) for (const z of [-1, 1]) b.box(m, w + .004, h / 2, z * (t / 2 + .005), .05, h - .02, .01, { c: .003 });   // нащельник закрывает стык створок
  } else if (d.look === 'metal') {
    b.box('steelgrey', w / 2, h / 2, 0, w, h, t, { c: .006 }); for (const y of [.35, 1.0, 1.65]) for (const s of [-1, 1]) b.box('steelgrey', w / 2, y, s * t / 2, w * .8, .05, .016, { c: .005 });
    for (const y of [.25, 1.05, 1.8]) b.cyl('metaldark', .01, y, t / 2, .014, .014, .12, { seg: 8 });
  } else if (TOWER_LOOKS[d.look] || d.look === 'glass') { // двери башни: офисная, техническая, лестничная, противопожарная, стеклянная
    const L = TOWER_LOOKS[d.look] ?? {}, m = L.m;
    if (d.look === 'glass') { // алюминиевая рама и тёмное тонированное стекло
      for (const x of [.03, w - .03]) b.box('t_alu', x, h / 2, 0, .06, h, t, { c: .003 }); for (const y of [.05, h - .05]) b.box('t_alu', w / 2, y, 0, w, .1, t, { c: .003 });
      b.box('t_screen', w / 2, h / 2, 0, w - .1, h - .2, .012, { c: 0 }); b.box('paintwhite', w / 2, 1.25, 0, w - .1, .07, .016, { c: 0 });
      for (const s of [-1, 1]) { b.cyl('t_alu', w - .1, 1.05, s * (t / 2 + .04), .012, .012, .7, { seg: 8 }); for (const y of [.75, 1.35]) b.box('t_alu', w - .1, y, s * (t / 2 + .02), .02, .02, .04, { c: 0 }); }
      return { meshes: b.meshes, w, h, t };
    }
    b.box(m, w / 2, h / 2, 0, w, h, t, { c: .004, uv: 1 }); for (const s of [-1, 1]) { b.box(m, w / 2, h / 2, s * (t / 2 + .001), w - .03, h - .03, .002, { c: 0 }); b.box('metaldark', w / 2, .12, s * (t / 2 + .003), w - .06, .2, .002, { c: 0 }); }   // кромка и защитная накладка снизу
    if (L.win) for (const s of [-1, 1]) { b.box('t_steel', w / 2, 1.45, s * (t / 2 + .004), .26, .66, .008, { c: 0 }); b.box('t_screen', w / 2, 1.45, s * (t / 2 + .007), .2, .6, .003, { c: 0 }); }   // узкое окошко с армированным стеклом
    if (L.sign) b.box(L.sign, w / 2, 1.75, t / 2 + .004, .2, .14, .003, { c: 0 });
    for (const y of [.25, 1.05, 1.85]) b.cyl('t_steel', .01, y, t / 2, .012, .012, .1, { seg: 8 });   // петли
    if (L.closer) { b.box('metaldark', .25, h - .08, t / 2 + .03, .28, .06, .05, { c: .005 }); b.box('metaldark', .45, h - .06, t / 2 + .08, .3, .02, .02, { c: 0, ry: -.4 }); }   // доводчик
    for (const s of [-1, 1]) {
      if (L.bar && s > 0) { b.box('t_steel', w * .5, 1.0, s * (t / 2 + .06), w * .78, .05, .04, { c: .006 }); for (const x of [w * .14, w * .86]) b.box('t_steel', x, 1.0, s * (t / 2 + .03), .06, .1, .06, { c: .004 }); }   // штанга «нажми»
      else { b.box('t_steel', w - .07, 1.0, s * (t / 2 + .004), .05, .2, .008, { c: .002 }); b.cyl('t_steel', w - .07, 1.03, s * (t / 2 + .025), .009, .009, .04, { rx: Math.PI / 2, seg: 8 }); b.box('t_steel', w - .13, 1.03, s * (t / 2 + .045), .13, .02, .016, { c: .005 }); }   // нажимная ручка
    }
    return { meshes: b.meshes, w, h, t };
  } else {
    const n = 6; for (let i = 0; i < n; i++) b.box('planks', (i + .5) * w / n, h / 2, 0, w / n - .004, h - b.r(.012), t * .6, { c: .003 });
    for (const y of [.3, h - .3]) b.box('planks', w / 2, y, t * .45, w * .94, .12, .024, { c: .004 }); b.box('planks', w / 2, h / 2, t * .45, h * .62, .1, .022, { c: .004, rz: 1.05 });
  }
  for (const s of [-1, 1]) { // ручка
    b.box('brass', w - .06, 1.0, s * (t / 2 + .003), .04, .17, .006, { c: .002 }); b.cyl('brass', w - .06, 1.03, s * (t / 2 + .025), .008, .008, .045, { rx: Math.PI / 2, seg: 8 });
    d.look === 'metal' ? b.box('metal', w - .11, 1.03, s * (t / 2 + .045), .13, .02, .016, { c: .005 }) : b.sphere('brass', w - .06, 1.03, s * (t / 2 + .055), .026, { seg: 12 });
  }
  return { meshes: b.meshes, w, h, t };
}
