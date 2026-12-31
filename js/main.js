import { HQ, assembleHQ } from './level/hq_layout.js';
import { HQScene } from './hq.js';
import { openPlan, planOpen } from './plan_view.js';
// ТОЧКА ВХОДА: загрузка, цикл кадра, автоматическое разрешение, меню и перезапуск.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { preloadTextures, setTextureProgress, loadTex } from './materials.js';
import { Level } from './level/index.js';
import { RANGE } from './level/range_layout.js';
import { assembleTower } from './level/tower_layout.js';
import { editedTower } from './level/mapedits.js';
import { Tower } from './tower.js';
import { loadModels } from './assets.js';
import { GameAudio } from './audio.js';
import { Input } from './input.js';
import { Game } from './game.js';
import { Bodycam } from './effects/bodycam.js';
import { SunShadow } from './effects/sunshadow.js';
import { loadGround, buildGround } from './level/ground.js';
import { loadFlora, buildFlora } from './level/flora.js';
import { Mirror } from './effects/mirror.js';
import { SunMap } from './effects/sunmap.js';
import { createSky } from './effects/sky.js';
import { UI } from './ui.js';
import { Hints } from './hints.js';
import { Armory } from './armory.js';
import { clean } from './weapons/gear.js';
import { chooseQuality, easeQuality, quality, onQuality, toggleFx, resetFx, setQuality, FX_NAMES, NAMES, LEVELS } from './quality.js';
import { benchViews } from './hq.js';
import { initFiles } from './files.js';
import { clamp, damp } from './util.js';
const $ = id => document.getElementById(id), R = CONFIG.render, ui = new UI(), hints = new Hints($('keys')), canvas = $('view');
const keep = (k, v) => { try { localStorage.setItem('bodycam.' + k, v); } catch { } }, saved = k => { try { return localStorage.getItem('bodycam.' + k); } catch { return null; } };   // настройки помнит браузер; если хранилище недоступно, играем со значениями по умолчанию
let sunMap, armory, renderer, scene, camera, game, post, input, audio, last = 0, paused = true, started = false, avg = 16, slow = 0, quick = 0, frames = 0, playMs = 0;
async function boot() {
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); } catch (e) { ui.progress(0, 'Не удалось запустить WebGL. Включите аппаратное ускорение в настройках браузера.'); return; }
  renderer.setPixelRatio(1); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = true;
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, 1, .03, 170); camera.matrixAutoUpdate = true;
  ui.progress(0, 'Загрузка материалов, моделей и звука'); const packed = await initFiles(k => ui.progress(k * .35)); let done = 0; const total = 58 + 16 + 4 + 407 + 13 + 6, from = packed ? .35 : 0, tick = () => ui.progress(Math.min(.97, from + (1 - from) * ++done / total)); setTextureProgress(tick); audio = new GameAudio(); audio.volume = +$('vol').value; audio.onSubtitle = (t, d, who) => ui.subtitle(t, d, who); if (packed) ui.progress(.36);
  const level = new Level(), [, , models, , dirt] = await Promise.all([preloadTextures().then(loadGround), loadFlora(), loadModels(tick), audio.load(tick), loadTex('tex/dirt.webp', true, false, true, true)]); buildGround(renderer); await level.load(); level.outskirts.u.uFl.value = buildFlora(renderer); scene.add(level.group); const sky = createSky(scene);
  ui.progress(.98, 'Подготовка сцены'); await new Promise(r => setTimeout(r, 30)); let gear = null; try { gear = JSON.parse(saved('gear') ?? 'null'); } catch { } game = new Game(scene, level, models, audio, $('diff').value, clean(gear)); game.decals.ambientDirt(dirt); post = new Bodycam(renderer, scene, camera, game.lights, level); game.weapon.setExposure(post.exposureTex); game.sky = sky; post.game = game; post.mirror = new Mirror(renderer, scene); sunMap = new SunMap(renderer); sunMap.build(level); chooseQuality(quality.mode, game); setEnv();
  armory = new Armory(game, post, camera, renderer, saved('gear'), v => keep('gear', v)); $('gtext').textContent = armory.text; $('gearb').onclick = openGear; $('gdone').onclick = () => { armory.close(); game.weapon.setExposure(post.exposureTex); $('gtext').textContent = armory.text; if (game.range) { begin(!!document.fullscreenElement); return; } frameOnce(.016); ui.show('menu'); $('gearb').focus({ preventScroll: true }); }; game.onArmory = () => { halt(); input.unlock(); openGear(); };
  input = new Input(canvas); input.onUnlock = () => { if (game.state === 'play' || game.state === 'ending') pause(); }; input.onFree = v => $('hint').hidden = !v; resize(); addEventListener('resize', resize);
  // компиляция шейдеров заранее, чтобы не было рывков в игре
  for (const z of Object.values(level.zones)) z.visible = true; frameOnce(.016); renderer.compile(scene, camera); frameOnce(.016); game._vk = null; ui.progress(1); ui.show('menu'); last = performance.now(); requestAnimationFrame(loop); window.__bodycam = { quality: l => pickQuality(l), toggle: toggleFx, resetFx, bench, toHQ, toRange, toTower, toEditor, toMenu, game, post, armory, renderer, camera, input, audio, CONFIG, ui, hints, step: frameOnce, setPaused: v => paused = v, begin };
}
function setEnv() { const e = game.setEnv($('time').value, $('weather').value, post); ui.hour(e.hour); }
function openGear() { audio.resume(); audio.muted = false; ui.show('gear'); document.body.classList.remove('playing'); armory.open(); $('gdone').focus({ preventScroll: true }); }
// Редактор карты башни: отдельный режим, код грузится только при входе. Выход перезагружает страницу
let editing = false;
async function toEditor() {
  if (editing || !game) return; editing = true; paused = true; input.enabled = false; input.unlock(); audio.ctx?.suspend(); ui.show('load'); ui.progress(.3, 'Открываем редактор карты');
  try { const { openEditor } = await import('./editor/editor.js'); await openEditor(renderer); ui.show(null); document.body.classList.remove('playing'); } catch (e) { console.error(e); ui.progress(1, 'Редактор не открылся: ' + e.message); }
}
addEventListener('keydown', e => { if (e.code === 'F9' && !editing) { e.preventDefault(); toEditor(); } }, { capture: true });
document.getElementById('editb').onclick = toEditor;
// Полигон грузится при первом входе: отдельная геометрия и отдельный запечённый свет
let rangeWorld = null, rangeWait = false;
async function toRange() {
  if (rangeWait) return; rangeWait = true; try {
    audio.resume(); ui.show('load'); ui.progress(.15, 'Готовим полигон'); await new Promise(r => setTimeout(r, 40));
    if (!rangeWorld) { const level = new Level(RANGE); await level.load(); ui.progress(.7, 'Развешиваем мишени'); await new Promise(r => setTimeout(r, 20)); scene.add(level.group); rangeWorld = game.addRange(level); }
    started = false; world(rangeWorld); frameOnce(.016); renderer.compile(scene, camera); frameOnce(.016); ui.progress(1);
  } catch (e) { console.error(e); world(game.home); ui.show('menu'); $('gtext').textContent = 'Полигон не загрузился: ' + e.message + '. Проверьте соединение и попробуйте ещё раз.'; rangeWait = false; return; } rangeWait = false; begin($('full').checked);
}
// Небоскрёб: тоже грузится при первом входе
let towerWorld = null, towerWait = false;
// «Офис»: верхний этаж, только помещения
let hqWorld = null, hqWait = false;
async function toHQ() {
  if (hqWait) return; hqWait = true; try {
    audio.resume(); ui.show('load'); ui.progress(.2, 'Входим в здание'); await new Promise(r => setTimeout(r, 40));
    if (!hqWorld) { assembleHQ(); const level = new Level(HQ); await level.load(); scene.add(level.group); const keep = game.towerWorld; hqWorld = game.addTower(level, HQScene); game.towerWorld = keep; }
    started = false; world(hqWorld); frameOnce(.016); renderer.compile(scene, camera); frameOnce(.016); ui.progress(1);
  } catch (e) { console.error(e); world(game.home); ui.show('menu'); $('gtext').textContent = 'Офис не загрузился: ' + e.message; hqWait = false; return; } hqWait = false; begin($('full').checked);
}
async function toTower() {
  if (towerWait) return; towerWait = true; try {
    audio.resume(); ui.show('load'); ui.progress(.15, 'Поднимаемся на крышу'); await new Promise(r => setTimeout(r, 40));
    if (!towerWorld) { assembleTower(); const level = new Level(editedTower()); await level.load(); ui.progress(.7, 'Зажигаем город'); await new Promise(r => setTimeout(r, 20)); scene.add(level.group); towerWorld = game.addTower(level, Tower); }
    started = false; world(towerWorld); frameOnce(.016); renderer.compile(scene, camera); frameOnce(.016); ui.progress(1);
  } catch (e) { console.error(e); world(game.home); ui.show('menu'); $('gtext').textContent = 'Небоскрёб не загрузился: ' + e.message + '. Проверьте соединение и попробуйте ещё раз.'; towerWait = false; return; } towerWait = false; begin($('full').checked);
}
function world(w) { game.setWorld(w); post.setLevel(w.level); sunMap.use(w.level); game.applyEnv(); game.weapon.setExposure(post.exposureTex); post.reset = 2; const r = !!w.range; $('pgear').hidden = !r; $('hqlight').hidden = $('bench').hidden = !w.range?.lKey; $('benchout').hidden = true; $('again').textContent = w.range?.free ? 'Начать сначала' : r ? 'Новые мишени' : 'Начать заново'; }
function resize() { const k = Math.min(devicePixelRatio || 1, R.maxPixelRatio), w = Math.max(320, Math.round(innerWidth * k)), h = Math.max(200, Math.round(innerHeight * k)); renderer.setSize(w, h, false); post.resize(w, h); }
function frameOnce(dt) {
  const g = game, P = g.player, W = g.weapon; g.update(dt, input); const z = W.zoom, f = 2 * Math.atan(Math.tan(CONFIG.camera.fov * Math.PI / 360) / z) * 180 / Math.PI; if (Math.abs(camera.fov - f) > .01) { camera.fov = f; camera.updateProjectionMatrix(); } const S = g.scope?.on ? g.scope : null; if (S) { camera.fov = 88; camera.updateProjectionMatrix(); camera.position.copy(S.pos); camera.quaternion.copy(S.quat); } else { camera.position.copy(P.eye); camera.quaternion.copy(P.quat); } W.root.visible = !S; if (S !== post.scopeWas) { post.scopeWas = S; post.first = true; post.reset = 2; } post.snake = S ? 1 : 0; camera.updateMatrixWorld(true); g.cullActors(camera); (sunShadow ??= new SunShadow(renderer)).render(g, camera, dt);
  post.wound = damp(post.wound, clamp(P.wound * .8 + P.pain * .62 + (P.bleed > .1 ? .06 : 0) + (P.alive ? 0 : .5), 0, 1), 6, dt); post.supp = damp(post.supp ?? 0, P.suppress, P.suppress > (post.supp ?? 0) ? 16 : 3, dt); post.white = P.white; post.after = P.after; post.smoke = g.nades; post.flashBlind = damp(post.flashBlind, 0, 9, dt); if (g.hitFlash) { post.flashBlind = .5; g.hitFlash = 0; } post.death = g.result === 'dead' ? clamp((g.endT - 1.9) / 1.4, 0, 1) : 0; post.motion = clamp((Math.abs(input.dx) + Math.abs(input.dy)) / 60, 0, 1); W.setExposure(post.exposureTex); post.haze = g.haze; post.outside = !g.inside; post.render(dt, g.time); ui.clock(g.stats.t); hints.update(g, dt);
  if (g.state === 'ending' && g.result !== 'win' && g.endT > .8) { $('again2').hidden = false; if (input.hit('KeyR') || input.hit('Enter') || input.hit('Space')) { restart(); input.end(); return; } } input.end();
  if (g.state === 'ending' && g.endT > (g.result === 'win' ? 3.4 : 5.2)) finish();
}
// Непредвиденная ошибка в кадре не должна оставить игрока с зависшей картинкой: пишем её в консоль, снимаем незаконченное действие и играем дальше
let broke = 0, sunShadow = null;
function rescue(e) { if (broke++ < 5) console.error(e); const W = game.weapon, P = game.player; try { W._cancelHands(); W.rel = null; W.task?.end(); W.task = null; W.td = null; P.lock = null; } catch { } input.end(); }
function loop(now) {
  requestAnimationFrame(loop); const raw = now - last; last = now; if (armory.active) armory.frame(clamp(raw / 1000, .001, .05)); if (paused) return; const dt = clamp(raw / 1000, .001, .05); try { frameOnce(dt); } catch (e) { rescue(e); } adapt(raw); fpsTick(raw);
}
// Держим 60 FPS: при просадке снижаем внутреннее разрешение, при запасе возвращаем
function adapt(ms) { if (ms <= 0) return; frames++; playMs += ms; if (ms > 200) return; avg += (ms - avg) * .05; if (avg > R.targetMs * 1.22) { slow++; quick = 0; } else if (avg < R.targetMs * 1.06) { quick++; slow = Math.max(0, slow - 1); } else slow = Math.max(0, slow - 1); if (slow > 45 && easeQuality(game)) { slow = 0; avg = R.targetMs; } else if (slow > 45 && post.scale > R.minScale) { post.scale = Math.max(R.minScale, post.scale - .1); post.resize(post.w, post.h); slow = 0; avg = R.targetMs; } if (quick > 900 && post.scale < R.maxScale && !post.settled) { post.scale = Math.min(R.maxScale, post.scale + .1); post.resize(post.w, post.h); quick = 0; if (post.tries++ > 2) post.settled = true; } }
async function begin(full) {
  audio.resume(); if (full) { try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await navigator.keyboard?.lock?.(['ControlLeft', 'ControlRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyQ', 'KeyE', 'KeyF', 'KeyT', 'KeyB', 'KeyC', 'KeyG', 'KeyV', 'KeyH', 'KeyX', 'KeyZ', 'Space', 'Digit4', 'AltLeft']); } catch { } }
  ui.show(null); const got = await input.lock(); if (!paused) return; if (!got && document.hidden) return ui.show('pause'); input.clear(); input.enabled = true; if (!started) { audio.ambience(game.range ? game.range.amb ?? null : game.level.lampPos); started = true; } if (game.state === 'ready') game.start(); audio.muted = false; audio.ctx?.resume(); last = performance.now(); paused = false; post.reset = 2;
}
function halt() { paused = true; input.enabled = false; input.clear(); }
function pause() { if (paused) return; halt(); if (playMs) document.getElementById('fps').textContent = `Средняя частота: ${Math.round(frames * 1000 / playMs)} кадров в секунду, чёткость картинки ${Math.round(post.scale * 100)}%, качество: ${NAMES[quality.level].toLowerCase()}`; frames = playMs = 0; ui.show('pause'); audio.ctx?.suspend(); }
addEventListener('keydown', e => { if (!$('end').hidden && !e.repeat && (e.code === 'KeyR' || e.code === 'Enter') && document.activeElement?.id !== 'menu2') { e.preventDefault(); restart(); } });
function finish() { $('again2').hidden = true; game.state = 'done'; paused = true; input.enabled = false; input.clear(); input.unlock(); ui.end(game.result, game); audio.stopAll(); started = false; }
function toMenu() { $('again2').hidden = true; $('sub').replaceChildren(); started = false; if (game.range) world(game.home); else game.reset(); game._vk = null; post.reset = 2; ui.show('menu'); }
async function restart() { $('again2').hidden = true; if (!paused) halt(); if (game.range?.free) { game.reset(); game.weapon.setExposure(post.exposureTex); return begin(!!document.fullscreenElement); } if (game.range) { game.range.reset(); return begin(!!document.fullscreenElement); } started = false; ui.show('load'); ui.progress(1, 'Новая расстановка'); await new Promise(r => setTimeout(r, 40)); game.reset(); game.weapon.setExposure(post.exposureTex); game._vk = null; begin(!!document.fullscreenElement); }
$('go').onclick = () => begin($('full').checked); $('resume').onclick = () => begin($('full').checked && !!document.fullscreenElement); $('again').onclick = restart; $('retry').onclick = restart; $('menu1').onclick = $('menu2').onclick = toMenu; $('rangeb').onclick = toRange; $('towerb').onclick = toTower; for (const el of document.querySelectorAll('#hqlight input')) el.oninput = () => { hqWorld?.range?.setLight(el.dataset.l, +el.value); if (paused) frameOnce(.016); }; $('hqb').onclick = toHQ; $('planb').onclick = () => openPlan(); $('pgear').onclick = openGear; 
$('diff').onchange = e => { keep('diff', e.target.value); if (game) { game.difficulty = e.target.value; if (game.state === 'ready') game.reset(); game._vk = null; } }; for (const k of ['time', 'weather']) { if ([...$(k).options].some(o => o.value === saved(k))) $(k).value = saved(k); $(k).onchange = e => { keep(k, e.target.value); if (game) { setEnv(); game._vk = null; if (paused) frameOnce(.016); } }; }
// Качество: уровень и выключатель на каждый эффект; оба списка (меню и пауза) показывают одно и то же
try { quality.own = JSON.parse(saved('fx') ?? '{}') || {}; } catch { }
function syncFx() { for (const el of document.querySelectorAll('.fxs input')) el.checked = !!quality.fx[el.dataset.k]; $('gfx').value = $('gfx2').value = quality.mode; }
onQuality(fx => { if (post) { post.setFx(fx); const k = Math.min(post.scale, R.maxScale); if (k !== post.scale) { post.scale = k; post.resize(post.w, post.h); } } hqWorld?.range?.apply(); syncFx(); });
for (const box of document.querySelectorAll('.fxs')) { for (const [k, name] of Object.entries(FX_NAMES)) { const l = document.createElement('label'), c = document.createElement('input'); c.type = 'checkbox'; c.dataset.k = k; l.append(c, ' ' + name); box.append(l); c.onchange = () => { toggleFx(k, c.checked); keep('fx', JSON.stringify(quality.own)); if (paused && game) frameOnce(.016); }; } const b = document.createElement('button'); b.className = 'alt'; b.textContent = 'Как в выбранном уровне'; b.onclick = () => { resetFx(); keep('fx', '{}'); if (paused && game) frameOnce(.016); }; box.append(b); }
function pickQuality(v) { keep('gfx', v); quality.mode = v; if (game) { chooseQuality(v, game); post.scale = R.maxScale; post.settled = false; post.tries = 0; post.resize(post.w, post.h); if (paused) frameOnce(.016); } syncFx(); }
if ([...$('gfx').options].some(o => o.value === saved('gfx'))) quality.mode = $('gfx').value = saved('gfx'); $('gfx').onchange = $('gfx2').onchange = e => pickQuality(e.target.value); syncFx();
let fpsT = 0, fpsN = 0; $('fpson').checked = saved('fpson') === '1'; $('fpson').onchange = e => keep('fpson', e.target.checked ? 1 : 0);
function fpsTick(ms) { fpsT += ms; fpsN++; const o = $('fpsnow'), on = $('fpson').checked; if (o.hidden === on) o.hidden = !on; if (fpsT > 500) { if (on) o.textContent = `${Math.round(fpsN * 1000 / fpsT)} FPS · ${NAMES[quality.level]} · ${Math.round(post.scale * 100)}%`; fpsT = fpsN = 0; } }
// Замер: девять точек этажа на каждом уровне. Кадр рисуется до конца (readPixels ждёт видеокарту), поэтому частота экрана результат не ограничивает
async function bench() {
  const g = game, P = g.player, gl = renderer.getContext(), px = new Uint8Array(4), out = $('benchout'), old = { x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw, pitch: P.pitch, level: quality.level, own: quality.own, scale: post.scale }, res = {}; $('bench').disabled = true; out.hidden = false; quality.own = {};
  const put = (x, y, z, yaw, pitch) => { P.pos.set(x, y, z); P.yVis = y; P.vel.set(0, 0, 0); P.yaw = P.sYaw = yaw; P.pitch = P.sPitch = pitch; g.weapon.lastYaw = null; };
  try { for (const lv of ['low', 'mid', 'high']) { setQuality(lv, g); post.scale = R.maxScale; post.resize(post.w, post.h); const all = []; for (const [n, x, y, z, yaw, pitch] of benchViews()) { out.textContent = `Замер: ${NAMES[lv]}, ${n}…`; await new Promise(r => setTimeout(r, 30)); put(x, y, z, yaw, pitch); for (let i = 0; i < 3; i++) frameOnce(.016); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const N = 10, t = performance.now(); for (let i = 0; i < N; i++) frameOnce(.016); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); all.push([n, (performance.now() - t) / N]); } res[lv] = all; }
    const card = (() => { const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); })(), row = lv => { const a = res[lv].map(q => q[1]), m = a.reduce((x, y) => x + y) / a.length, w = res[lv].reduce((x, y) => y[1] > x[1] ? y : x); return `${NAMES[lv].padEnd(8)} в среднем ${(1000 / m).toFixed(0)} FPS (${m.toFixed(1)} мс), хуже всего ${(1000 / w[1]).toFixed(0)} FPS (${w[0]})`; };
    out.textContent = `Кадр ${post.w}×${post.h}, ${card}\n${LEVELS.map(row).join('\n')}`; } catch (e) { out.textContent = 'Замер не удался: ' + e.message; }
  quality.own = old.own; setQuality(old.level, g); post.scale = old.scale; post.resize(post.w, post.h); put(old.x, old.y, old.z, old.yaw, old.pitch); frameOnce(.016); $('bench').disabled = false; return res; }
$('bench').onclick = bench;
$('hints').onchange = e => { hints.on = e.target.checked; hints.t = 0; keep('hints', hints.on ? 1 : 0); }; if (saved('hints') === '0') $('hints').checked = hints.on = false;
$('full').onchange = e => keep('full', e.target.checked ? 1 : 0);
$('subs').onchange = e => { ui.subs = e.target.checked; keep('subs', ui.subs ? 1 : 0); }; $('sens').oninput = e => { keep('sens', e.target.value); CONFIG.player.mouse = .00165 * e.target.value; $('sensv').textContent = (+e.target.value).toFixed(2).replace('.', ','); };
$('vol').oninput = e => { keep('vol', e.target.value); $('volv').textContent = Math.round(e.target.value * 100) + '%'; audio?.setVolume(+e.target.value); }; if (saved('vol') !== null) { $('vol').value = saved('vol'); $('volv').textContent = Math.round($('vol').value * 100) + '%'; }
if (CONFIG.difficulty[saved('diff')]) $('diff').value = saved('diff'); if (saved('full') === '0') $('full').checked = false; if (saved('subs') === '0') $('subs').checked = ui.subs = false; if (+saved('sens') > 0) { $('sens').value = saved('sens'); $('sens').oninput({ target: $('sens') }); }
addEventListener('beforeunload', e => { if (!paused && game?.state === 'play' && !game.range) { e.preventDefault(); e.returnValue = ''; } });
boot().catch(e => { console.error(e); ui.progress(0, 'Ошибка загрузки: ' + e.message); });

addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && game.range?.free && !planOpen()) { e.preventDefault(); openPlan(); } });
