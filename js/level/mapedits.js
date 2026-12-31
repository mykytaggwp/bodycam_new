// ПРАВКИ КАРТЫ БАШНИ (редактор): формат level_tower.json, разбор уровня на объекты и применение правок в игре.
// Геометрия и запечённый свет остаются прежними: изменённый объект вынимается из общих мешей и рисуется отдельно со своим светом.
import * as THREE from 'three';
import { TOWER, buildLibrary, X0, FH, NF } from './tower_layout.js';
import { PLAN } from './tower_plan.js';
import { doorBasis, buildDoor } from './door_geo.js';
import { MATS } from './materials_def.js';
import { material, tile, TEX } from '../materials.js';

export const STORE = 'bodycam.level_tower';
export const emptyEdits = () => ({ v: 1, changed: {}, deleted: [], added: [], textures: {} });
export function loadEdits() { try { const e = JSON.parse(localStorage.getItem(STORE)); if (e?.v === 1) return { ...emptyEdits(), ...e }; } catch { } return emptyEdits(); }
export const isDirty = e => e.deleted.length || e.added.length || Object.keys(e.changed).length;

/* ---------- разбор уровня на объекты ---------- */
const KIND = { floor: 'Пол', ceil: 'Потолок', wall: 'Стена', facade: 'Фасад', gwall: 'Стеклянная_перегородка', b_shelf: 'Стеллаж', b_screen: 'Перегородка', b_crates: 'Ящики', b_vent: 'Вентиляция', b_antenna: 'Антенна', b_equip: 'Оборудование', b_rack: 'Стойка', b_part: 'Перегородка', b_cubicle: 'Перегородка_офисная', b_workplace: 'Стол', b_head: 'Будка_лестницы', b_parapet: 'Парапет', door: 'Дверь', opening: 'Проём', vent: 'Лаз', duct: 'Короб_вентиляции', column: 'Колонна', chair: 'Стул', light_red: 'Лампа_аварийная', light_panel: 'Панель_света', light_lamp: 'Лампа', light_screen: 'Экран', stair: 'Лестница', mark: 'Деталь', item: 'Предмет' };
const ITEM = { desk: 'Стол', workplace: 'Стол', table: 'Стол', exdesk: 'Стол_директора', maptable: 'Стол_карт', ctable: 'Столик', bookshelf: 'Шкаф_книжный', cabinet: 'Тумба', plant: 'Растение', sofa: 'Диван', armchair: 'Кресло', panel: 'Светильник', printer: 'Принтер', counter: 'Кухонная_тумба', fridge: 'Холодильник', cooler: 'Кулер', rack: 'Серверная_стойка', monwall: 'Мониторы', locker: 'Шкафчики', bench: 'Скамья', crate: 'Ящик', pallet: 'Поддон', carton: 'Коробка', extinguisher: 'Огнетушитель', toilet: 'Унитаз', vanity: 'Умывальник', art: 'Картина', tvflat: 'Телевизор', tray: 'Кабельный_лоток', mushroom: 'Грибок_вытяжки', dish: 'Тарелка_антенны', spool: 'Катушка', duct: 'Короб_вентиляции', mast: 'Мачта', drain: 'Водосток' };
export const LIBRARY = [['door', 'Дверь'], ['desk', 'Стол'], ['chair', 'Стул'], ['wardrobe', 'Шкаф'], ['shelf', 'Стеллаж'], ['boxes', 'Коробки'], ['lamp', 'Лампа'], ['column', 'Колонна'], ['plant', 'Растение в горшке'], ['screen', 'Перегородка']];
export const libName = key => LIBRARY.find(l => l[0] === key)[1].replace(/ .*/, '');
export const floorText = k => k === undefined ? '' : k >= NF ? 'крыша' : 'этаж ' + PLAN.floors.find(F => NF - F.id === k).id;
export const relY = (p, k) => p[1] - (k ?? 0) * FH;
export const planXZ = p => [p[0] - X0, p[2]];

export function indexLevel(b) {
  const list = new Map(), get = id => { let r = list.get(id); if (!r) { const m = b.objects[id - 1]; r = { id, meta: m, tris: {}, quads: [], colliders: [], glass: [], solids: [], box: new THREE.Box3() }; list.set(id, r); } return r; }, v = new THREE.Vector3();
  const off = {}; let n = 0; for (const [mat, m] of Object.entries(b.meshes)) { off[mat] = n; n += m.p.length / 3; }
  for (const [mat, m] of Object.entries(b.meshes)) for (let t = 0; t < m.i.length / 3; t++) { const id = m.o?.[t]; if (!id) continue; const r = get(id); (r.tris[mat] ??= []).push(t); for (let k = 0; k < 3; k++) { const j = m.i[t * 3 + k] * 3; r.box.expandByPoint(v.set(m.p[j], m.p[j + 1], m.p[j + 2])); } }
  for (const q of b.quads) if (q.obj) { const r = get(q.obj); r.quads.push(q); for (const p of q.p) r.box.expandByPoint(v.fromArray(p)); }
  for (const c of b.colliders) if (c.obj) get(c.obj).colliders.push(c);
  b.glass.forEach((g, i) => { if (g.obj) { const r = get(g.obj); r.glass.push(i); const c = glassMatrix(g), s = new THREE.Vector3(); for (const x of [-.5, .5]) for (const y of [-.5, .5]) r.box.expandByPoint(s.set(x * g.w, y * g.h, 0).applyMatrix4(c)); } });
  for (const s of b.solids) if (s.obj && list.has(s.obj)) list.get(s.obj).solids.push(s);
  const count = {};
  for (const r of [...list.values()].sort((a, c) => a.id - c.id)) {
    const m = r.meta; if (r.box.isEmpty()) { list.delete(r.id); continue; }
    r.pivot = [round((r.box.min.x + r.box.max.x) / 2), round(r.box.min.y), round((r.box.min.z + r.box.max.z) / 2)]; r.off = off;
    r.level = m.level ?? Math.max(0, Math.min(NF, Math.floor((r.box.min.y + .5) / FH))); r.room = m.room;
    const kind = m.kind === 'item' ? ITEM[m.label] ?? KIND.item : m.kind === 'mark' ? m.label.replace(/\s+/g, '_') : m.kind === 'stair' ? m.label.replace(/\s+/g, '_') : KIND[m.kind] ?? KIND.item;
    const room = m.room ? '_' + m.room.toLowerCase().replace(/[^0-9a-zа-яё]+/gi, '_').replace(/^_|_$/g, '') : ''; const key = kind + room + '|' + r.level; count[key] = (count[key] ?? 0) + 1;
    r.name = `${kind}${room}_${count[key]}`;
  }
  return list;
}
const round = v => Math.round(v * 1000) / 1000;
export function glassMatrix(g) { const M = g.m; return new THREE.Matrix4().set(M[0], M[1], M[2], M[9], M[3], M[4], M[5], M[10], M[6], M[7], M[8], M[11], 0, 0, 0, 1).multiply(new THREE.Matrix4().makeTranslation(g.x ?? 0, g.y, g.z)); }

/* ---------- состояние объекта ---------- */
export const defState = pivot => ({ p: [...pivot], r: 0, s: [1, 1, 1], m: null });
export const moved = (st, pivot) => st.r !== 0 || st.s.some(v => v !== 1) || st.p.some((v, i) => Math.abs(v - pivot[i]) > 1e-4);
export const stateMatrix = st => new THREE.Matrix4().compose(new THREE.Vector3(...st.p), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), st.r * Math.PI / 180), new THREE.Vector3(...st.s));
// перенос из исходного положения в новое
const worldMatrix = (st, pivot) => stateMatrix(st).multiply(new THREE.Matrix4().makeTranslation(-pivot[0], -pivot[1], -pivot[2]));

/* ---------- материалы ---------- */
export const TEXSETS = () => Object.keys(TEX).filter(k => TEX[k]?.c && !['glove', 'flash'].includes(k) && k[0] !== '@');
const custom = new Map();
export function customTexture(url) { let t = custom.get(url); if (!t) { const img = new Image(); t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; img.onload = () => t.needsUpdate = true; img.src = url; custom.set(url, t); } return t; }
export const painted = m => !!m && (m.mat || m.tex || (m.tile ?? 1) !== 1 || m.tint || m.rough !== undefined);
export function makeMaterial(base, mode, paint, textures) {
  if (!painted(paint) || base.startsWith('glow')) return material(base, mode);
  const name = paint.mat && MATS[paint.mat] ? paint.mat : base, m = material(name, mode, true);
  if (paint.tex?.startsWith('set:')) { const t = TEX[paint.tex.slice(4)]; if (t?.c) { m.map = t.c; m.normalMap = t.n; m.color.set(0xffffff); } }
  else if (paint.tex && textures[paint.tex]) { m.map = customTexture(textures[paint.tex]); m.color.set(0xffffff); m.normalScale.set(0, 0); }
  if (paint.tint) m.color.multiply(new THREE.Color(paint.tint));
  if (paint.rough !== undefined) m.roughness = paint.rough;
  return m;
}

/* ---------- меши одного объекта ---------- */
function mesh(mat, attrs, idx) { const g = new THREE.BufferGeometry(); for (const [k, [a, n, norm]] of Object.entries(attrs)) g.setAttribute(k, new THREE.BufferAttribute(a, n, !!norm)); g.setIndex(idx); g.computeBoundingSphere(); g.computeBoundingBox(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m; }
// объект уровня: с запечённым светом, координаты относительно pivot
export function levelMeshes(level, b, rec, paint, textures) {
  const out = [], [ox, oy, oz] = rec.pivot, k = paint?.tile ?? 1;
  for (const [mat, tris] of Object.entries(rec.tris)) {
    const m = b.meshes[mat], T = tile(paint?.mat && !mat.startsWith('glow') ? paint.mat : mat), map = new Map(), src = [], idx = [];
    for (const t of tris) for (let c = 0; c < 3; c++) { const v = m.i[t * 3 + c]; let j = map.get(v); if (j === undefined) { j = src.length; map.set(v, j); src.push(v); } idx.push(j); }
    const n = src.length, p = new Float32Array(n * 3), nr = new Float32Array(n * 3), uv = new Float32Array(n * 2), vl = [new Uint8Array(n * 3), new Uint8Array(n * 3), new Uint8Array(n * 3)], sun = new Uint8Array(n);
    src.forEach((v, j) => { p.set([m.p[v * 3] - ox, m.p[v * 3 + 1] - oy, m.p[v * 3 + 2] - oz], j * 3); nr.set([m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]], j * 3); uv.set([m.uv[v * 2] / T * k, m.uv[v * 2 + 1] / T * k], j * 2); const o = (rec.off[mat] + v) * 10; for (let q = 0; q < 3; q++) for (let d = 0; d < 3; d++) vl[q][j * 3 + d] = level.vl[o + q * 3 + d]; sun[j] = level.vl[o + 9]; });
    const me = mesh(makeMaterial(mat, 'vl', paint, textures), { position: [p, 3], normal: [nr, 3], uv: [uv, 2], vl0: [vl[0], 3, 1], vl1: [vl[1], 3, 1], vl2: [vl[2], 3, 1], vl3: [sun, 1, 1] }, idx);
    if (mat.startsWith('glow')) me.castShadow = false; out.push(me);
  }
  const sets = {}; for (const q of rec.quads) (sets[q.mat] ??= []).push(q);
  for (const [mat, quads] of Object.entries(sets)) {
    const T = tile(paint?.mat ?? mat), p = [], nr = [], uv = [], lm = [], idx = [];
    for (const q of quads) { const base = p.length / 3; q.p.forEach((v, i) => { p.push(v[0] - ox, v[1] - oy, v[2] - oz); const n = [0, 0, 0]; n[q.ax] = q.sg; nr.push(...n); const u = q.ax === 0 ? [v[2], v[1]] : q.ax === 1 ? [v[0], v[2]] : [v[0], v[1]]; uv.push(u[0] / T * k, u[1] / T * k); lm.push(...q.uv1[i]); }); (q.ax === 2 ? 1 : -1) * q.sg < 0 ? idx.push(base, base + 2, base + 1, base, base + 3, base + 2) : idx.push(base, base + 1, base + 2, base, base + 2, base + 3); }
    out.push(mesh(makeMaterial(mat, 'lm', paint, textures), { position: [new Float32Array(p), 3], normal: [new Float32Array(nr), 3], uv: [new Float32Array(uv), 2], lmuv: [new Float32Array(lm), 2] }, idx));
  }
  return out;
}
// меши из отдельного билдера (библиотека, дверное полотно, заплатки): свет берётся из проб на месте
export function freeMeshes(meshes, paint, textures) {
  const k = paint?.tile ?? 1;
  return Object.entries(meshes).map(([mat, m]) => { const T = tile(paint?.mat && !mat.startsWith('glow') ? paint.mat : mat); const own = makeMaterial(mat, 'amb', paint, textures); const me = mesh(own, { position: [new Float32Array(m.p), 3], normal: [new Float32Array(m.n), 3], uv: [new Float32Array(m.uv.map(v => v / T * k)), 2] }, m.i); if (mat.startsWith('glow')) me.castShadow = false; me.userData.amb = true; return me; });
}
export function lightFree(level, obj, at, k) { const act = level.activeFloor; level.activeFloor = Math.min(NF - 1, k); level.updateLamps(0, 0); obj.traverse(o => { if (o.isMesh && o.userData.amb) level.ambient(at.x, at.y + 1, at.z, o.material.userData.amb); }); level.activeFloor = act; level.updateLamps(0, 0); }

/* ---------- двери ---------- */
export const LIB_DOOR = { id: 'lib', y: 0, ax: 'x', c: 0, at: 0, w: .92, h: 2.1, hinge: -1, swing: 1, open: 0, m: 'wood', look: 'office' };
export function leafGroup(d, pivot, paint, textures) {
  const g = new THREE.Group(), B = doorBasis(d); g.position.set(B.x - pivot[0], B.y + .01 - pivot[1], B.z - pivot[2]); g.rotation.y = B.ry + B.sign * d.open;
  g.add(...freeMeshes(buildDoor(d).meshes, paint, textures)); return g;
}
// новые параметры двери после переноса: поворот кратен 90° (игра умеет двери только вдоль осей)
export function movedDoor(d, M, st, id) {
  const B = doorBasis(d), v = (x, z) => new THREE.Vector3(x, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), st.r * Math.PI / 180);
  const C = new THREE.Vector3(d.ax === 'x' ? d.at : d.c, B.y, d.ax === 'x' ? d.c : d.at).applyMatrix4(M), H = new THREE.Vector3(B.x, B.y, B.z).applyMatrix4(M), e = v(Math.cos(B.ry), -Math.sin(B.ry)), f = v(Math.cos(B.ry + B.sign * .5), -Math.sin(B.ry + B.sign * .5));
  const ax = Math.abs(e.x) >= Math.abs(e.z) ? 'x' : 'z', along = ax === 'x' ? 'x' : 'z', across = ax === 'x' ? 'z' : 'x';
  const out = { ...d, id, ax, y: C.y, at: C[along], c: C[across], w: d.w * st.s[0], h: (d.h ?? 2.1) * st.s[1], hinge: H[along] < C[along] ? -1 : 1, swing: 1 };
  const n = doorBasis(out), o = n.ry + n.sign * .5, dir = { x: Math.cos(o), z: -Math.sin(o) }; if (Math.sign(dir[across]) !== Math.sign(f[across])) out.swing = -1;
  return out;
}

/* ---------- заплатки: под убранной стеной в полу и потолке остались бы щели ---------- */
export function patches(b, rec) {
  if (!['wall', 'gwall', 'facade', 'b_part'].includes(rec.meta.kind)) return [];
  const out = [];
  for (const s of rec.solids) { if (s.y1 - s.y0 < 1.5) continue;
    for (const [y, side] of [[s.y0 + .002, 'y1'], [s.y1 - .002, 'y0']]) { const want = side === 'y1' ? s.y0 : s.y1, hit = b.solids.find(q => Math.abs(q[side] - want) < .02 && q !== s && q.x0 <= (s.x0 + s.x1) / 2 + .1 && q.x1 >= (s.x0 + s.x1) / 2 - .1 && q.z0 <= (s.z0 + s.z1) / 2 + .1 && q.z1 >= (s.z0 + s.z1) / 2 - .1 && ['floor', 'ceil'].includes(b.objects[q.obj - 1]?.kind));
      if (hit) out.push({ mat: hit.mat, x: (s.x0 + s.x1) / 2, y, z: (s.z0 + s.z1) / 2, w: s.x1 - s.x0, d: s.z1 - s.z0 }); } }
  return out;
}

/* ---------- игра: уровень с правками ---------- */
export function editedTower(edits = loadEdits()) {
  if (!isDirty(edits)) return TOWER;
  let base, list, doors; const extra = [], tex = edits.textures, del = new Set(edits.deleted.map(Number));
  const def = { ...TOWER,
    assemble() {
      const b = base = TOWER.assemble(); list = indexLevel(b); doors = TOWER.DOORS.map(d => ({ ...d }));
      const hide = new Set([...del, ...Object.keys(edits.changed).map(Number).filter(id => list.has(id))]);
      const meshes = Object.fromEntries(Object.entries(b.meshes).map(([mat, m]) => { const i = []; for (let t = 0; t < m.i.length / 3; t++) if (!hide.has(m.o?.[t])) i.push(m.i[t * 3], m.i[t * 3 + 1], m.i[t * 3 + 2]); return [mat, { ...m, i }]; }));
      const glass = b.glass.map(g => hide.has(g.obj) ? { ...g, w: 0, h: 0 } : g), colliders = b.colliders.filter(c => !hide.has(c.obj));
      // вставить объект rec в новое место: коллайдеры, стёкла, дверь
      const put = (rec, st, doorId) => {
        const M = worldMatrix(st, rec.pivot), v = new THREE.Vector3(), gi = {};
        for (const i of rec.glass) { const g = b.glass[i], e = M.clone().multiply(glassMatrix(g)).elements, c = new THREE.Vector3().setFromMatrixPosition(M.clone().multiply(glassMatrix(g))); gi[i] = glass.length; glass.push({ ...g, m: [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10], e[12], e[13], e[14]], x: 0, y: 0, z: 0, zone: def.zoneOf(c.x, c.y, c.z) }); }
        for (const c of rec.colliders) { v.set(c.x, c.y, c.z).applyMatrix4(M); const turned = Math.abs(Math.sin(c.a)) > .707; colliders.push({ ...c, x: v.x, y: v.y, z: v.z, hx: c.hx * st.s[turned ? 2 : 0], hy: c.hy * st.s[1], hz: c.hz * st.s[turned ? 0 : 2], a: c.a + st.r * Math.PI / 180, ...(c.glass !== undefined ? { glass: gi[c.glass] ?? c.glass } : {}) }); }
        if (doorId) { const d = TOWER.DOORS.find(q => q.id === rec.meta.door); if (d) doors.push(moved(st, rec.pivot) || painted(st.m) ? { ...movedDoor(d, M, st, doorId), paint: painter(st.m) } : { ...d, id: doorId }); }
      };
      const painter = p => painted(p) ? obj => obj.traverse(o => { if (!o.isMesh || !o.material.userData.amb) return; const old = o.material, nm = makeMaterial(old.name, 'amb', p, tex); if (nm === old) return; old.userData.amb.forEach((a, i) => nm.userData.amb[i] = a); o.material = nm; }) : undefined;
      for (const id of hide) { const rec = list.get(id); if (!rec) continue; if (rec.meta.door) doors = doors.filter(d => d.id !== rec.meta.door); if (del.has(id)) { for (const q of patches(b, rec)) extra.push({ patch: q }); continue; } const st = edits.changed[id]; put(rec, st, rec.meta.door); extra.push({ rec, st }); if (moved(st, rec.pivot)) for (const q of patches(b, rec)) extra.push({ patch: q }); }
      for (const a of edits.added) {
        if (a.src.obj) { const rec = list.get(a.src.obj); if (!rec) continue; put(rec, a, rec.meta.door ? a.id : null); extra.push({ rec, st: a }); }
        else { const lib = buildLibrary(a.src.lib), M = stateMatrix(a), v = new THREE.Vector3();
          for (const c of lib.colliders) { v.set(c.x, c.y, c.z).applyMatrix4(M); colliders.push({ ...c, obj: 0, x: v.x, y: v.y, z: v.z, hx: c.hx * a.s[0], hy: c.hy * a.s[1], hz: c.hz * a.s[2], a: c.a + a.r * Math.PI / 180 }); }
          if (a.src.lib === 'door') doors.push({ ...movedDoor(LIB_DOOR, M, a, a.id), paint: painter(a.m) });
          extra.push({ lib, st: a }); }
      }
      return { ...b, meshes, glass, colliders, quads: b.quads.filter(q => !hide.has(q.obj)), quadCount: b.quads.length };
    },
    after(level) {
      for (const x of extra) {
        const g = new THREE.Group(); let at, k;
        if (x.patch) { const q = x.patch, b = { [q.mat]: boxMesh(q) }; g.add(...freeMeshes(b)); at = new THREE.Vector3(q.x, q.y - (q.y % FH > 1 ? 1.8 : 0), q.z); }
        else if (x.rec) { g.add(...levelMeshes(level, base, x.rec, x.st.m, tex)); stateMatrix(x.st).decompose(g.position, g.quaternion, g.scale); at = g.position.clone(); }
        else { g.add(...freeMeshes(x.lib.meshes, x.st.m, tex)); stateMatrix(x.st).decompose(g.position, g.quaternion, g.scale); at = g.position.clone(); if (x.st.src.lib === 'lamp') { const l = new THREE.PointLight(0xffb062, 3, 5, 2); l.position.set(0, 1.05, .1); g.add(l); } }
        k = Math.max(0, Math.min(NF, Math.floor((at.y + .5) / FH))); level.zone(def.zoneOf(at.x, at.y + 1, at.z)).add(g); lightFree(level, g, at, k);
      }
    },
  };
  Object.defineProperty(def, 'DOORS', { get: () => doors });
  return def;
}
export function boxMesh(q) { const x0 = q.x - q.w / 2, x1 = q.x + q.w / 2, z0 = q.z - q.d / 2, z1 = q.z + q.d / 2, up = q.y % FH < 1 ? 1 : -1; const p = [x0, q.y, z0, x1, q.y, z0, x1, q.y, z1, x0, q.y, z1]; return { p, n: [0, up, 0, 0, up, 0, 0, up, 0, 0, up, 0], uv: [x0, z0, x1, z0, x1, z1, x0, z1], i: up > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3] }; }
