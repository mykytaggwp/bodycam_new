// РЕДАКТОР КАРТЫ БАШНИ: свободная камера, выбор и гизмо, материалы, библиотека, отмена, журнал, сохранение.
// Отдельная сцена на том же рендерере; игру не трогает. Выход перезагружает страницу.
import * as THREE from 'three';
import { TransformControls } from '../../vendor/addons/controls/TransformControls.js';
import { Level } from '../level/index.js';
import { TOWER, buildLibrary, X0, Z0, X1, Z1, FH, NF, CEIL } from '../level/tower_layout.js';
import { MATS } from '../level/materials_def.js';
import { towerEnv } from '../tower.js';
import { shared } from '../materials.js';
import * as M from '../level/mapedits.js';

const LOGKEY = 'bodycam.tower_log', D2R = Math.PI / 180;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const f2 = v => (Math.round(v * 100) / 100 || 0).toFixed(2), f1 = v => String(Math.round(v * 100) / 100 || 0).replace(/^(-?\d+)$/, '$1.0');
const vec = a => `(${a.map(f2).join(', ')})`, clone = o => JSON.parse(JSON.stringify(o));

export async function openEditor(renderer) {
  const level = new Level(TOWER); await level.load(); level.setEnv(towerEnv());
  // все лампы всех этажей горят ровно
  for (const l of level.lampState) { delete l.fl; l.flicker = 'none'; } level.activeFloor = 0; level.updateLamps(0, 0);
  const b = level.data, list = M.indexLevel(b), canvas = renderer.domElement;
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true; shared.uExpT.value = black;
  shared.uRain.value = 0; shared.uSunS.value = 0; shared.uSunOn.value = 0; shared.uCubeP.value.x = 0; shared.uMirP.value.y = 0; shared.uAmbMin.value = .2; shared.uHouse.value[0].set(X0, Z0, X1, Z1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 3.2; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.shadowMap.enabled = false;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x10151c); scene.add(new THREE.HemisphereLight(0xcfdcf0, 0x55483a, 1.1));
  const camera = new THREE.PerspectiveCamera(65, 1, .05, 300); camera.rotation.order = 'YXZ';
  const root = new THREE.Group(), patchG = new THREE.Group(); scene.add(root, patchG);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x5f7a86, roughness: .1, transparent: true, opacity: .25, side: THREE.DoubleSide, depthWrite: false });

  /* ---------- неподвижный остаток (то, что не объект) ---------- */
  { const rest = { pivot: [0, 0, 0], tris: {}, quads: b.quads.filter(q => !q.obj), off: list.values().next().value.off };
    for (const [mat, m] of Object.entries(b.meshes)) for (let t = 0; t < m.i.length / 3; t++) if (!m.o?.[t] || !list.has(m.o[t])) (rest.tris[mat] ??= []).push(t);
    scene.add(new THREE.Group().add(...M.levelMeshes(level, b, rest, null, {}))); }

  /* ---------- объекты ---------- */
  let edits = M.loadEdits(), saved = JSON.stringify(edits); const nodes = new Map();
  const lastNum = b.objects.length;
  function content(node, paint) { // меши объекта под текущий материал
    const g = node.obj; for (const c of [...g.children]) { g.remove(c); c.traverse(o => o.geometry?.dispose()); }
    const rec = node.rec;
    if (rec) {
      g.add(...M.levelMeshes(level, b, rec, paint, edits.textures));
      for (const i of rec.glass) { const q = b.glass[i], m = new THREE.Mesh(new THREE.PlaneGeometry(q.w, q.h), glassMat); m.matrixAutoUpdate = false; m.matrix.makeTranslation(-rec.pivot[0], -rec.pivot[1], -rec.pivot[2]).multiply(M.glassMatrix(q)); g.add(m); }
      const d = rec.meta.door && TOWER.DOORS.find(q => q.id === rec.meta.door); if (d) g.add(M.leafGroup(d, rec.pivot, paint, edits.textures));
    } else {
      g.add(...M.freeMeshes(buildLibrary(node.lib).meshes, paint, edits.textures)); if (node.lib === 'door') g.add(M.leafGroup(M.LIB_DOOR, [0, 0, 0], paint, edits.textures));
    }
  }
  const make = (id, rec, lib, num, name, lvl, room) => { const obj = new THREE.Group(); obj.rotation.order = 'YXZ'; obj.userData.id = id; root.add(obj); const n = { id, rec, lib, obj, num, name, level: lvl, room, sig: null }; nodes.set(id, n); return n; };
  for (const r of list.values()) make(r.id, r, null, r.id, r.name, r.level, r.room);
  const stateOf = n => n.rec ? edits.changed[n.id] ?? M.defState(n.rec.pivot) : edits.added.find(a => a.id === n.id);
  function sync() {
    for (const a of edits.added) if (!nodes.has(a.id)) { const rec = a.src.obj ? list.get(a.src.obj) : null; if (a.src.obj && !rec) continue; make(a.id, rec, a.src.lib, a.num, a.name, a.level, a.room); }
    const added = new Set(edits.added.map(a => a.id)), gone = new Set(edits.deleted);
    for (const n of [...nodes.values()]) if (typeof n.id === 'string' && !added.has(n.id)) { root.remove(n.obj); nodes.delete(n.id); }
    for (const c of [...patchG.children]) { patchG.remove(c); c.geometry.dispose(); }
    for (const n of nodes.values()) {
      const st = stateOf(n); n.deleted = gone.has(n.id);
      const sig = JSON.stringify(st.m ?? null); if (sig !== n.sig) { n.sig = sig; content(n, st.m); M.lightFree(level, n.obj, new THREE.Vector3(...st.p), n.level); }
      const key = st.p.join() + st.r + st.s.join(); n.obj.position.set(...st.p); n.obj.rotation.set(0, st.r * D2R, 0); n.obj.scale.set(...st.s);
      if (key !== n.key) { const first = n.key === undefined; n.key = key; if (!first) M.lightFree(level, n.obj, n.obj.position, n.level); }
      if (n.rec && typeof n.id === 'number' && (n.deleted || M.moved(st, n.rec.pivot))) for (const q of M.patches(b, n.rec)) { const ms = M.freeMeshes({ [q.mat]: M.boxMesh(q) }); patchG.add(...ms); for (const m of ms) M.lightFree(level, m, new THREE.Vector3(q.x, q.y - (q.y % FH > 1 ? 1.8 : 0), q.z), n.level); }
    }
    if (sel && (!nodes.has(sel.id) || sel.deleted)) select(null);
    visibility(); panel();
  }

  /* ---------- интерфейс ---------- */
  const style = el('style', { textContent: `
#view{filter:none!important;cursor:default}
#ed{position:fixed;inset:0;pointer-events:none;font:13px/1.45 "Segoe UI",system-ui,sans-serif;color:#e9ecea;z-index:20}
#ed>*{pointer-events:auto}#ed .box{position:absolute;background:#0d1114ee;border:1px solid #ffffff22;border-radius:6px;padding:8px}
#ed button,#ed select,#ed input,#ed textarea{font:inherit;color:inherit;background:#1b2126;border:1px solid #ffffff30;border-radius:4px;padding:3px 7px;width:auto;margin:0;letter-spacing:0;text-transform:none;min-height:0;box-shadow:none}
#ed button{cursor:pointer}#ed button:hover{background:#2a333a}#ed button.on{background:#2f6fb0;border-color:#8cc3ff}#ed button:disabled{opacity:.4}
#ed .bar{left:8px;top:8px;right:348px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
#ed .props{right:8px;top:8px;width:332px;max-height:calc(62vh - 16px);overflow:auto}
#ed .log{right:8px;bottom:8px;width:332px;height:38vh;display:flex;flex-direction:column;gap:6px}
#ed .log textarea{flex:1;resize:none;white-space:pre-wrap;font:12px/1.4 Consolas,monospace}
#ed .row{display:flex;gap:4px;align-items:center;margin:4px 0;flex-wrap:wrap}#ed .row>span{width:76px;color:#9aa5a3}
#ed input[type=number]{width:74px}#ed input[type=color]{width:44px;padding:0 2px;height:26px}#ed .props select{flex:1;min-width:0}
#ed .name{font-weight:600;word-break:break-all}#ed .tag{position:absolute;transform:translate(-50%,-100%);background:#0d1114dd;border:1px solid #ffd34d;border-radius:4px;padding:2px 7px;pointer-events:none;white-space:nowrap}
#ed .ask{left:50%;top:40%;transform:translateX(-50%);width:340px;z-index:2}
#ed .help{left:8px;bottom:8px;max-width:calc(100vw - 372px);color:#b9c2c0;font-size:12px}
` });
  const ui = el('div', { id: 'ed' }); document.head.append(style); document.body.append(ui);
  for (const id of ['osd', 'keys', 'sub', 'hint', 'again2']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; }
  const btn = (text, fn, title) => el('button', { textContent: text, onclick: e => { fn(e); e.currentTarget.blur(); }, title: title ?? '' });
  const opt = (v, t) => el('option', { value: v, textContent: t });
  const floorSel = el('select', { id: 'edFloor' }, opt('all', 'Всё здание'), opt(NF, 'Крыша'), ...[NF - 1, NF - 2, NF - 3].map(k => opt(k, M.floorText(k).replace('этаж', 'Этаж')))); floorSel.value = String(NF - 1);
  const hideB = btn('Скрыть потолок', () => { hideCeil = !hideCeil; visibility(); }); let hideCeil = true;
  const modeB = { translate: btn('Перемещение (W)', () => mode('translate')), rotate: btn('Поворот (E)', () => mode('rotate')), scale: btn('Масштаб (R)', () => mode('scale')) };
  const snap = el('input', { type: 'checkbox', id: 'edSnap', checked: true, onchange: () => snapping() });
  const libSel = el('select', { id: 'edLib' }, ...M.LIBRARY.map(([k, t]) => opt(k, t)));
  const undoB = btn('Отменить', () => undo(), 'Ctrl+Z'), redoB = btn('Повторить', () => redo(), 'Ctrl+Y');
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, id: 'edFile' });
  const bar = el('div', { className: 'box bar' }, floorSel, hideB, ...Object.values(modeB), el('label', {}, snap, ' сетка 0.1 м'), libSel, btn('Добавить из библиотеки', () => add(libSel.value)), undoB, redoB,
    btn('Сохранить карту', () => saveMap()), btn('Загрузить карту', () => file.click()), btn('Сбросить к исходной', () => reset()), btn('Выйти в игру', () => exit()), file);
  floorSel.onchange = () => { floorSel.blur(); select(null); visibility(); home(); };

  const nameE = el('div', { className: 'name' }), num = (step = .1) => el('input', { type: 'number', step });
  const P = [num(), num(), num()], Rr = num(15), S = [num(), num(), num()];
  const matSel = el('select', { id: 'edMat' }), tileE = num(), tintE = el('input', { type: 'color' }), roughE = num(), texFile = el('input', { type: 'file', accept: 'image/*', hidden: true, id: 'edTex' });
  const dupB = btn('Дублировать', () => duplicate()), delB = btn('Удалить', () => remove());
  const row = (t, ...k) => el('div', { className: 'row' }, el('span', { textContent: t }), ...k);
  const form = el('div', {}, row('X Y Z', ...P), row('Поворот °', Rr), row('Масштаб', ...S), row('Материал', matSel), row('', btn('Своя картинка…', () => texFile.click()), texFile), row('Тайлинг ×', tileE), row('Цвет-тон', tintE, btn('убрать', () => paint({ tint: undefined }))), row('Шероховат.', roughE), row('', dupB, delB));
  const props = el('div', { className: 'box props' }, nameE, form);
  const logE = el('textarea', { readOnly: true, id: 'edLog', spellcheck: false });
  const logBox = el('div', { className: 'box log' }, el('div', { className: 'row' }, btn('Копировать всё', () => copy()), btn('Очистить журнал', () => { logE.value = ''; keepLog(); }), btn('Сохранить журнал в .txt', () => download('tower_log.txt', logE.value, 'text/plain'))), logE);
  const tag = el('div', { className: 'tag', hidden: true }), note = el('div', { className: 'box help', textContent: 'Клик: выбрать. Правая кнопка мыши + мышь: осмотр; с ней WASD летать, Space/C вверх и вниз, Shift быстрее, колесо меняет скорость. Без неё W/E/R: гизмо. Del: удалить. Ctrl+Z / Ctrl+Y.' });
  ui.append(bar, props, logBox, tag, note);
  try { logE.value = localStorage.getItem(LOGKEY) ?? ''; } catch { }

  /* ---------- журнал ---------- */
  function keepLog() { try { localStorage.setItem(LOGKEY, logE.value); } catch { } }
  function log(text) { const d = new Date(), t = [d.getHours(), d.getMinutes()].map(v => String(v).padStart(2, '0')).join(':'); logE.value += `[${t}] ${text}\n`; logE.scrollTop = logE.scrollHeight; keepLog(); }
  const who = n => `${n.name} (id ${n.num}${n.level !== undefined ? ', ' + M.floorText(n.level) : ''}${n.room && n.room !== 'крыша' ? ', ' + n.room : ''})`;
  const coords = (p, n) => [p[0] - X0, p[1] - n.level * FH, p[2] - Z0];
  const matName = m => m?.tex?.startsWith('set:') ? m.tex.slice(4) : m?.tex ? m.tex : m?.mat ?? null;
  const baseMat = n => { if (n.rec) { const c = {}; for (const [k, t] of Object.entries(n.rec.tris)) c[k] = t.length; for (const q of n.rec.quads) c[q.mat] = (c[q.mat] ?? 0) + 40 * q.w * q.h; return Object.keys(c).filter(k => !k.startsWith('glow')).sort((a, z) => c[z] - c[a])[0] ?? 'glassg'; } return Object.keys(buildLibrary(n.lib).meshes)[0]; };
  function diff(n, a, z) {
    const out = [];
    if (a.p.join() !== z.p.join()) out.push(`позиция ${vec(coords(a.p, n))} -> ${vec(coords(z.p, n))}`);
    if (a.r !== z.r) out.push(`поворот ${Math.round(a.r * 10) / 10} -> ${Math.round(z.r * 10) / 10}`);
    if (a.s.join() !== z.s.join()) out.push(`масштаб (${a.s.map(f1).join(', ')}) -> (${z.s.map(f1).join(', ')})`);
    const x = a.m ?? {}, y = z.m ?? {};
    if (matName(x) !== matName(y)) out.push(`текстура ${matName(x) ?? baseMat(n)} -> ${matName(y) ?? baseMat(n)}`);
    if ((x.tile ?? 1) !== (y.tile ?? 1)) out.push(`тайлинг ${x.tile ?? 1} -> ${y.tile ?? 1}`);
    if ((x.tint ?? '') !== (y.tint ?? '')) out.push(`цвет-тон ${x.tint ?? 'нет'} -> ${y.tint ?? 'нет'}`);
    if (x.rough !== y.rough) out.push(`шероховатость ${x.rough ?? 'исходная'} -> ${y.rough ?? 'исходная'}`);
    return out.join('; ');
  }

  /* ---------- изменения и отмена ---------- */
  const past = [], future = [];
  const snapShot = () => JSON.stringify({ changed: edits.changed, deleted: edits.deleted, added: edits.added });
  function commit(change, text) { const before = snapShot(); change(); if (snapShot() === before) return; past.push({ before, text }); future.length = 0; if (past.length > 200) past.shift(); sync(); log(text); }
  function restore(json) { Object.assign(edits, JSON.parse(json)); for (const n of nodes.values()) n.key = null; sync(); }
  function undo() { const h = past.pop(); if (!h) return; future.push({ before: snapShot(), text: h.text }); restore(h.before); log('ОТМЕНА: ' + h.text); }
  function redo() { const h = future.pop(); if (!h) return; past.push({ before: snapShot(), text: h.text }); restore(h.before); log('ПОВТОР: ' + h.text); }
  // новое состояние объекта (transform или материал)
  function setState(n, next) {
    const prev = clone(stateOf(n)), text = diff(n, prev, next); if (!text) { sync(); return; }
    commit(() => { if (typeof n.id === 'number') { if (!M.moved(next, n.rec.pivot) && !M.painted(next.m)) delete edits.changed[n.id]; else edits.changed[n.id] = { p: next.p, r: next.r, s: next.s, m: M.painted(next.m) ? next.m : null }; } else Object.assign(edits.added.find(a => a.id === n.id), { p: next.p, r: next.r, s: next.s, m: M.painted(next.m) ? next.m : null }); }, `${who(n)}: ${text}`);
  }
  const R3 = v => Math.round(v * 1000) / 1000;
  const fromObj = n => ({ ...clone(stateOf(n)), p: n.obj.position.toArray().map(R3), r: R3(n.obj.rotation.y / D2R), s: n.obj.scale.toArray().map(v => R3(Math.max(.05, v))) });
  function paint(change) { if (!sel) return; const st = clone(stateOf(sel)), m = { ...(st.m ?? {}), ...change }; for (const k of Object.keys(m)) if (m[k] === undefined || m[k] === '') delete m[k]; if (m.tile === 1) delete m.tile; st.m = Object.keys(m).length ? m : null; setState(sel, st); }

  function addNode(src, state, kindName, lvl, room) {
    const k = edits.added.reduce((m, a) => Math.max(m, a.num), lastNum) + 1, id = 'n' + k, name = `${kindName}_новый_${k - lastNum}`, a = { id, num: k, name, level: lvl, room, src, ...state };
    commit(() => edits.added.push(a), `НОВЫЙ объект ${kindName} (id ${k}, ${M.floorText(lvl)}): позиция ${vec(coords(a.p, { level: lvl }))}, поворот ${a.r}, имя ${name}`);
    select(nodes.get(id));
  }
  const curFloor = () => floorSel.value === 'all' ? Math.max(0, Math.min(NF, Math.floor(camera.position.y / FH))) : +floorSel.value;
  function add(key) {
    const k = curFloor(), y = k * FH, d = camera.getWorldDirection(new THREE.Vector3()), o = camera.position, t = d.y < -.05 ? (y - o.y) / d.y : -1;
    const p = t > 0 && t < 40 ? o.clone().addScaledVector(d, t) : o.clone().addScaledVector(d, 4);
    const at = [Math.round(Math.max(X0 + .4, Math.min(X1 - .4, p.x)) * 10) / 10, y, Math.round(Math.max(Z0 + .4, Math.min(Z1 - .4, p.z)) * 10) / 10];
    addNode({ lib: key }, { p: at, r: 0, s: [1, 1, 1], m: null }, M.libName(key), k, '');
  }
  function duplicate() {
    if (!sel) return; const st = clone(stateOf(sel)); st.p = [R3(st.p[0] + .5), st.p[1], R3(st.p[2] + .5)];
    addNode(sel.rec ? { obj: sel.rec.id } : { lib: sel.lib }, { p: st.p, r: st.r, s: st.s, m: st.m ?? null }, sel.name.replace(/(_новый)?_\d+$/, ''), sel.level, sel.room);
  }
  function remove() {
    if (!sel) return; const n = sel; select(null);
    commit(() => { if (typeof n.id === 'number') edits.deleted.push(n.id); else edits.added = edits.added.filter(a => a.id !== n.id); }, `УДАЛЁН ${who(n)}, была позиция ${vec(coords(nodes.get(n.id) ? stateOf(n).p : n.obj.position.toArray(), n))}`);
  }

  /* ---------- сохранение ---------- */
  // в просмотрщике артефакта файл отдаётся через его загрузки, локально — обычной ссылкой
  async function download(name, text, type) {
    const d = await window.claude?.use?.('downloads'); if (d) { try { await d.save({ filename: name, data: text }); } catch (e) { say('Файл не сохранён: ' + (e?.message ?? e?.code ?? 'отменено')); } return; }
    const url = URL.createObjectURL(new Blob([text], { type })), a = el('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); }
  function prune() { const used = new Set([...Object.values(edits.changed), ...edits.added].map(s => s.m?.tex)); return { ...edits, objects: lastNum, textures: Object.fromEntries(Object.entries(edits.textures).filter(([k]) => used.has(k))) }; }
  // свои окна вместо confirm/alert: во встроенном просмотрщике системные не показываются
  function say(text, question) { return new Promise(done => { const close = v => { box.remove(); done(v); }, box = el('div', { className: 'box ask' }, el('div', { textContent: text }), el('div', { className: 'row' }, ...(question ? [btn('Да', () => close(true)), btn('Отмена', () => close(false))] : [btn('Понятно', () => close(true))]))); ui.append(box); }); }
  function saveMap() {
    const out = prune(), json = JSON.stringify(out, null, 1); let kept = true; try { localStorage.setItem(M.STORE, json); } catch { kept = false; }
    download('level_tower.json', json, 'application/json'); if (kept) saved = JSON.stringify(edits);
    log(`СОХРАНЕНО: изменено ${Object.keys(edits.changed).length}, добавлено ${edits.added.length}, удалено ${edits.deleted.length}${kept ? ' (файл и память браузера)' : ' (только файл: в память браузера не поместилось)'}`);
  }
  file.onchange = async () => {
    const f = file.files[0]; file.value = ''; if (!f) return;
    try { const e = JSON.parse(await f.text()); if (e?.v !== 1 || !Array.isArray(e.added) || !Array.isArray(e.deleted) || typeof e.changed !== 'object') throw new Error('это не файл карты башни');
      if (e.objects && e.objects !== lastNum) await say('Карта сделана для другой версии башни: часть правок может лечь не на те объекты.');
      select(null); const before = snapShot(); edits = { ...M.emptyEdits(), ...e }; for (const n of [...nodes.values()]) { if (typeof n.id === 'string') { root.remove(n.obj); nodes.delete(n.id); } else { n.sig = null; n.key = null; } }
      past.push({ before, text: 'загрузка карты' }); future.length = 0; sync(); try { localStorage.setItem(M.STORE, JSON.stringify(edits)); saved = JSON.stringify(edits); } catch { } log(`ЗАГРУЖЕНА карта из ${f.name}`);
    } catch (e) { say('Не удалось загрузить: ' + e.message); }
  };
  async function reset() {
    if (!await say('Вернуть башню к исходной? Все правки карты будут убраны.', true)) return; select(null);
    commit(() => { edits.changed = {}; edits.deleted = []; edits.added = []; }, 'СБРОС: карта возвращена к исходной'); try { localStorage.removeItem(M.STORE); saved = JSON.stringify(edits); } catch { }
  }
  async function exit() { if (JSON.stringify(edits) !== saved && !await say('Есть несохранённые правки. Выйти без сохранения?', true)) return; location.reload(); }
  async function copy() {
    try { await navigator.clipboard.writeText(logE.value); } catch { logE.select(); document.execCommand('copy'); getSelection().removeAllRanges(); }
  }
  texFile.onchange = async () => {
    const f = texFile.files[0]; texFile.value = ''; if (!f || !sel) return;
    try { const img = await createImageBitmap(f), k = Math.min(1, 1024 / Math.max(img.width, img.height)), size = v => 2 ** Math.round(Math.log2(Math.max(32, v * k))), c = el('canvas', { width: size(img.width), height: size(img.height) }); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let key = f.name.replace(/\.\w+$/, '').replace(/[^\w\-а-яё]+/gi, '_').slice(0, 24) || 'image', i = 1; const url = c.toDataURL('image/webp', .85); while (edits.textures[key] && edits.textures[key] !== url) key = key.replace(/_?\d*$/, '') + '_' + ++i; edits.textures[key] = url; paint({ tex: key, mat: undefined }); } catch (e) { say('Картинка не читается: ' + e.message); }
  };

  /* ---------- выбор, панель, гизмо ---------- */
  let sel = null;
  const tc = new TransformControls(camera, canvas); scene.add(tc.getHelper()); tc.setSpace('world'); tc.setSize(.8);
  let dragging = false;
  tc.addEventListener('dragging-changed', e => { dragging = e.value; if (!e.value && sel) { const st = fromObj(sel); sel.key = null; setState(sel, st); } });
  tc.addEventListener('objectChange', () => panel(true));
  function mode(m) { tc.setMode(m); tc.showX = tc.showZ = m !== 'rotate'; tc.showY = true; for (const [k, e] of Object.entries(modeB)) e.classList.toggle('on', k === m); }
  function snapping() { tc.setTranslationSnap(snap.checked ? .1 : null); tc.setRotationSnap(snap.checked ? 15 * D2R : null); tc.setScaleSnap(snap.checked ? .1 : null); }
  const box = new THREE.Box3Helper(new THREE.Box3(), 0xffd34d); box.material.depthTest = false; box.renderOrder = 10; box.visible = false; scene.add(box);
  function select(n) { sel = n; if (n) tc.attach(n.obj); else tc.detach(); box.visible = tag.hidden = !n; if (n) tag.textContent = `${n.name} (id ${n.num})`; if (n) box.visible = true; tag.hidden = !n; panel(); }
  function matOptions() {
    matSel.replaceChildren(opt('', sel ? 'исходный: ' + baseMat(sel) : 'исходный'),
      el('optgroup', { label: 'Материалы проекта' }, ...Object.keys(MATS).filter(k => !k.startsWith('glow')).sort().map(k => opt('m:' + k, k))),
      el('optgroup', { label: 'Текстуры проекта' }, ...M.TEXSETS().sort().map(k => opt('t:' + k, k))),
      el('optgroup', { label: 'Свои картинки' }, ...Object.keys(edits.textures).map(k => opt('u:' + k, k))));
    const m = sel && stateOf(sel).m; matSel.value = !m ? '' : m.tex?.startsWith('set:') ? 't:' + m.tex.slice(4) : m.tex ? 'u:' + m.tex : m.mat ? 'm:' + m.mat : '';
  }
  function panel(live) {
    form.hidden = !sel; nameE.textContent = sel ? `${sel.name} (id ${sel.num})` : 'Ничего не выбрано'; undoB.disabled = !past.length; redoB.disabled = !future.length; if (!sel) return;
    const st = live ? fromObj(sel) : stateOf(sel), c = coords(st.p, sel); P.forEach((e, i) => e.value = f2(c[i])); Rr.value = Math.round(st.r * 10) / 10; S.forEach((e, i) => e.value = f2(st.s[i]));
    if (live) return; matOptions(); const m = st.m ?? {}; tileE.value = m.tile ?? 1; tintE.value = m.tint ?? '#ffffff'; roughE.value = m.rough ?? MATS[m.mat ?? baseMat(sel)]?.r ?? 1;
  }
  P.forEach((e, i) => e.onchange = () => { if (!sel || !isFinite(+e.value) || e.value === '') return panel(); const st = clone(stateOf(sel)); st.p[i] = R3(+e.value + [X0, sel.level * FH, Z0][i]); setState(sel, st); });
  Rr.onchange = () => { if (!sel || Rr.value === '') return panel(); const st = clone(stateOf(sel)); st.r = +Rr.value; setState(sel, st); };
  S.forEach((e, i) => e.onchange = () => { if (!sel || !(+e.value > 0)) return panel(); const st = clone(stateOf(sel)); st.s[i] = Math.max(.05, +e.value); setState(sel, st); });
  matSel.onchange = () => { const v = matSel.value; matSel.blur(); paint({ mat: v.startsWith('m:') ? v.slice(2) : undefined, tex: v.startsWith('t:') ? 'set:' + v.slice(2) : v.startsWith('u:') ? v.slice(2) : undefined }); };
  tileE.onchange = () => paint({ tile: +tileE.value > 0 ? +tileE.value : undefined });
  tintE.onchange = () => paint({ tint: tintE.value === '#ffffff' ? undefined : tintE.value });
  roughE.onchange = () => paint({ rough: roughE.value === '' ? undefined : Math.max(0, +roughE.value) });

  /* ---------- видимость ---------- */
  const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  function visibility() {
    const f = floorSel.value, k = +f; hideB.classList.toggle('on', hideCeil);
    for (const n of nodes.values()) n.obj.visible = !n.deleted && (f === 'all' || n.level === k || n.rec?.meta.kind === 'stair' || (k === NF && n.level >= NF)) && !(hideCeil && f === 'all' && n.rec?.meta.kind === 'ceil');
    patchG.visible = true; clip.constant = k * FH + CEIL - .12; renderer.clippingPlanes = hideCeil && f !== 'all' && k < NF ? [clip] : [];
  }

  /* ---------- камера ---------- */
  const keys = new Set(); let look = false, speed = 5, yaw = 0, pitch = -.95;
  function home() { const k = floorSel.value === 'all' ? NF : +floorSel.value; camera.position.set((X0 + X1) / 2 - 2, k * FH + (floorSel.value === 'all' ? 18 : 12), Z1 + 5); yaw = 0; pitch = -.98; }
  const typing = e => /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'checkbox';
  addEventListener('keydown', e => {
    if (typing(e)) return; const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; } if (ctrl && e.code === 'KeyY') { e.preventDefault(); redo(); return; } if (ctrl) return;
    keys.add(e.code); if (e.code === 'Space') e.preventDefault();
    if (!look && !dragging) { if (e.code === 'KeyW') mode('translate'); if (e.code === 'KeyE') mode('rotate'); if (e.code === 'KeyR') mode('scale'); if (e.code === 'Delete') remove(); if (e.code === 'Escape') select(null); }
  }, { capture: true });
  addEventListener('keyup', e => keys.delete(e.code), { capture: true }); addEventListener('blur', () => { keys.clear(); look = false; });
  let down = null; const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => { document.activeElement?.blur?.(); if (e.button === 2) { look = true; canvas.setPointerCapture(e.pointerId); } if (e.button === 0) down = { x: e.clientX, y: e.clientY, gizmo: !!(sel && tc.axis) }; });
  canvas.addEventListener('pointermove', e => { if (look) { yaw -= e.movementX * .003; pitch = Math.max(-1.55, Math.min(1.55, pitch - e.movementY * .003)); } });
  addEventListener('pointerup', e => {
    if (e.button === 2) look = false; if (e.button !== 0 || !down) return; const d = down; down = null; if (d.gizmo || dragging || e.target !== canvas || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) return;
    select(pick(e.clientX, e.clientY));
  });
  function pick(x, y) {
    const r = canvas.getBoundingClientRect(); mouse.set((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1); ray.setFromCamera(mouse, camera);
    const clipY = renderer.clippingPlanes.length ? clip.constant : 1e9;
    for (const h of ray.intersectObjects(root.children.filter(o => o.visible), true)) if (h.point.y <= clipY) { let o = h.object; while (o.parent !== root) o = o.parent; return nodes.get(o.userData.id); }
    return null;
  }
  canvas.addEventListener('wheel', e => { e.preventDefault(); speed = Math.max(.5, Math.min(40, speed * (e.deltaY < 0 ? 1.2 : 1 / 1.2))); }, { passive: false });

  /* ---------- кадр ---------- */
  const size = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }; addEventListener('resize', () => setTimeout(size, 0)); size();
  let last = performance.now();
  const step = now => {
    const dt = Math.min(.05, (now - last) / 1000); last = now; camera.rotation.set(pitch, yaw, 0);
    if (look) { const v = new THREE.Vector3((keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0), 0, (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0)).applyEuler(camera.rotation); v.y += (keys.has('Space') ? 1 : 0) - (keys.has('KeyC') ? 1 : 0); camera.position.addScaledVector(v, speed * dt * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3 : 1)); }
    if (sel) { box.box.setFromObject(sel.obj); const p = new THREE.Vector3((box.box.min.x + box.box.max.x) / 2, box.box.max.y, (box.box.min.z + box.box.max.z) / 2).project(camera); tag.hidden = p.z > 1; tag.style.left = (p.x + 1) / 2 * innerWidth + 'px'; tag.style.top = Math.max(60, (1 - p.y) / 2 * innerHeight - 6) + 'px'; }
    renderer.setRenderTarget(null); renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(step);
  mode('translate'); snapping(); home(); sync();
  window.__editor = { nodes, camera, select, pick, get sel() { return sel; }, get edits() { return edits; }, log: logE, view: (x, y, z, yw, p) => { camera.position.set(x, y, z); yaw = yw; pitch = p; } };
}
