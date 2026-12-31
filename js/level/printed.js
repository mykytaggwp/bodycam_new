// Бумаги, нарисованные при загрузке: план здания на столе в штабе и листы на полу. Верх холста = дальний край листа
import * as THREE from 'three';
import { ROOMS, WALLS, OUTER, STAIRS, SPAWNS, W, D } from './layout.js';
import { HQ_USED, paintHQ, paintSign } from './hq_textures.js';
import { paintDecals } from './hq_decals.js';
import { mulberry } from '../util.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
function texture(c) { const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
function dataTexture(data, w, h, srgb) { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }
// Старая бумага: желтизна по краям, пятна, волокна
function aged(x, w, h, r, base = '#d9d2bd') {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { const px = r() * w, py = r() * h, R = (.05 + r() * .22) * w, g = x.createRadialGradient(px, py, 0, px, py, R); g.addColorStop(0, `rgba(${120 + r() * 40 | 0},${96 + r() * 30 | 0},60,${.03 + r() * .06})`); g.addColorStop(1, 'rgba(120,96,60,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  for (const [a, b, c2, d] of [[0, 0, 0, h * .10], [0, h, 0, h * .90], [0, 0, w * .08, 0], [w, 0, w * .92, 0]]) { const g = x.createLinearGradient(a, b, c2, d); g.addColorStop(0, 'rgba(96,72,38,.30)'); g.addColorStop(1, 'rgba(96,72,38,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
}
const ring = (x, px, py, R, a = .28) => { for (let i = 0; i < 3; i++) { x.strokeStyle = `rgba(74,48,24,${a * (1 - i * .3)})`; x.lineWidth = 5 - i * 1.4; x.beginPath(); x.arc(px + i, py - i, R + i * 1.5, .3 + i, 5.9 + i * .4); x.stroke(); } };

/* ---------- план здания: чертёж и пометки маркером ---------- */
function floorPlan(x, f, ox, oy, k) {
  const X = v => ox + v * k, Y = v => oy + v * k;
  x.strokeStyle = 'rgba(28,38,66,.92)'; x.lineCap = 'butt';
  const run = (ax, c, a, b, open, lw) => { x.lineWidth = lw; let p = a; for (const o of [...open].sort((q, w) => q.at - w.at)) { const q0 = o.at - o.w / 2, q1 = o.at + o.w / 2; seg(ax, c, p, q0); if (o.win) { x.lineWidth = 1.6; seg(ax, c - .09, q0, q1); seg(ax, c + .09, q0, q1); x.lineWidth = lw; } p = q1; } seg(ax, c, p, b); };
  const seg = (ax, c, a, b) => { if (b - a < .02) return; x.beginPath(); ax === 'x' ? (x.moveTo(X(a), Y(c)), x.lineTo(X(b), Y(c))) : (x.moveTo(X(c), Y(a)), x.lineTo(X(c), Y(b))); x.stroke(); };
  for (const o of OUTER) if (o.f === f) run(o.side === 'S' || o.side === 'N' ? 'x' : 'z', { S: D, N: 0, W: 0, E: W }[o.side], 0, o.side === 'S' || o.side === 'N' ? W : D, o.open, 6);
  for (const w of WALLS) if (w.f === f) run(w.ax, w.c, w.a, w.b, w.open, 3.4);
  x.lineWidth = 1.2; for (let i = 0; i <= STAIRS.steps; i++) { const z = STAIRS.zLand + (STAIRS.zEnd - STAIRS.zLand) * i / STAIRS.steps; seg('x', z, STAIRS.x0 + .1, STAIRS.x1 - .1); } seg('z', STAIRS.mid, STAIRS.zLand, STAIRS.zEnd);
  x.fillStyle = 'rgba(28,38,66,.75)'; x.font = '15px Georgia, serif'; x.textAlign = 'center'; let n = f ? 21 : 11; for (const o of ROOMS) if (o.f === f && !o.id.startsWith('stairs')) x.fillText(String(n++), X((o.x0 + o.x1) / 2), Y((o.z0 + o.z1) / 2) + 5);
}
export function plan() {
  const [c, x] = canvas(1024, 1024), r = mulberry(4), k = 26, H = 819; aged(x, 1024, H, r); x.fillStyle = '#8d8470'; x.fillRect(0, H, 1024, 1024 - H);
  // сгибы
  for (const p of [.25, .5, .75]) { const g = x.createLinearGradient(p * 1024 - 7, 0, p * 1024 + 7, 0); g.addColorStop(0, 'rgba(60,44,24,0)'); g.addColorStop(.48, 'rgba(60,44,24,.30)'); g.addColorStop(.54, 'rgba(255,250,232,.40)'); g.addColorStop(1, 'rgba(255,250,232,0)'); x.fillStyle = g; x.fillRect(p * 1024 - 7, 0, 14, H); } { const g = x.createLinearGradient(0, H / 2 - 7, 0, H / 2 + 7); g.addColorStop(0, 'rgba(60,44,24,0)'); g.addColorStop(.48, 'rgba(60,44,24,.32)'); g.addColorStop(.54, 'rgba(255,250,232,.4)'); g.addColorStop(1, 'rgba(255,250,232,0)'); x.fillStyle = g; x.fillRect(0, H / 2 - 7, 1024, 14); }
  x.fillStyle = 'rgba(28,38,66,.9)'; x.textAlign = 'left'; x.font = '24px Georgia, serif'; x.fillText('1 этаж', 30, 52); x.fillText('2 этаж', 532, 52); floorPlan(x, 0, 28, 78, k); floorPlan(x, 1, 530, 78, k);
  // красный маркер: посты, обход, заложники
  const mark = 'rgba(168,26,20,.86)', px = (f, v) => (f ? 530 : 28) + v * k, pz = v => 78 + v * k; x.strokeStyle = mark; x.fillStyle = mark; x.lineCap = x.lineJoin = 'round'; x.lineWidth = 4;
  const blob = (cx, cy, R) => { x.beginPath(); for (let i = 0; i <= 26; i++) { const a = i / 24 * 6.283 + .4, q = R * (1 + .10 * Math.sin(a * 2.3 + cx) + i * .003); x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q * 1.12, cy + Math.sin(a) * q); } x.stroke(); };
  for (const s of SPAWNS.enemies) { if (s.act === 'guard') { x.beginPath(); x.moveTo(px(s.f, s.x) - 7, pz(s.z) - 7); x.lineTo(px(s.f, s.x) + 7, pz(s.z) + 7); x.moveTo(px(s.f, s.x) + 7, pz(s.z) - 7); x.lineTo(px(s.f, s.x) - 7, pz(s.z) + 7); x.stroke(); } if (s.path && s.room.startsWith('corr')) { const [a, b] = s.path; x.setLineDash([13, 10]); x.beginPath(); x.moveTo(px(s.f, a[0]), pz(a[1]) + 1); x.lineTo(px(s.f, b[0]), pz(b[1]) - 2); x.stroke(); x.setLineDash([]); x.beginPath(); x.moveTo(px(s.f, b[0]) - 11, pz(b[1]) - 9); x.lineTo(px(s.f, b[0]), pz(b[1]) - 2); x.lineTo(px(s.f, b[0]) - 11, pz(b[1]) + 6); x.stroke(); } }
  blob(px(1, 13.6), pz(2.6), 62); x.font = 'italic 30px Georgia, serif'; x.save(); x.translate(px(1, 11.3), pz(1.1) - 44); x.rotate(-.06); x.fillText('тут держим', 0, 0); x.restore();
  x.lineWidth = 3.4; x.beginPath(); x.moveTo(px(0, 9.1), pz(12) + 74); x.quadraticCurveTo(px(0, 9.6), pz(12) + 40, px(0, 9.1), pz(12) + 14); x.moveTo(px(0, 9.1) - 9, pz(12) + 26); x.lineTo(px(0, 9.1), pz(12) + 14); x.lineTo(px(0, 9.1) + 10, pz(12) + 27); x.stroke();
  // записи от руки
  x.fillStyle = 'rgba(26,34,78,.88)'; x.font = 'italic 27px Georgia, serif'; const L = ['Смены:', '22-00   вход, коридор', '00-00   склад, кухня', '02-00   второй этаж, все', '04-00   вход, коридор'], M = ['Рация, канал 4', 'Батареи в ящике у окна', 'Свет во двор не включать', 'Утром звонок, никому не спать']; L.forEach((t, i) => { x.save(); x.translate(56 + r() * 6, 548 + i * 43); x.rotate(-.012 + r() * .02); x.fillText(t, 0, 0); x.restore(); }); M.forEach((t, i) => { x.save(); x.translate(560 + r() * 8, 560 + i * 46); x.rotate(.01 - r() * .025); x.fillText(t, 0, 0); x.restore(); });
  x.strokeStyle = 'rgba(26,34,78,.75)'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(54, 557); x.lineTo(148, 554); x.moveTo(556, 748 - 28); x.lineTo(912, 744 - 32); x.stroke(); ring(x, 456, 690, 47); ring(x, 905, 470, 44, .18);
  return texture(c);
}

/* ---------- листы: письмо, ведомость, газета, схема. Каждый занимает 362x512 в своей четверти ---------- */
const WORDS = 'акт осмотра помещения комиссия установила что здание признано аварийным и подлежит закрытию до проведения ремонта имущество передано на склад согласно описи ответственный подпись дата работы прекращены электроснабжение отключено жильцы уведомлены письменно срок исполнения перенесён материалы проверки направлены в отдел учёта'.split(' ');
export function pages() {
  const [c, x] = canvas(1024, 1024), r = mulberry(12), w = 362, h = 512; x.fillStyle = '#a9a28f'; x.fillRect(0, 0, 1024, 1024);
  const cell = (i, base, fn) => { x.save(); x.translate((i % 2) * 512, (i >> 1) * 512); x.beginPath(); x.rect(0, 0, w + 8, h); x.clip(); aged(x, w + 8, h, r, base); fn(); x.restore(); };
  const lines = (x0, y0, x1, y1, size, step, ink = 'rgba(30,30,34,.82)') => { x.fillStyle = ink; x.font = `${size}px "Times New Roman", Georgia, serif`; x.textAlign = 'left'; let i = Math.floor(r() * WORDS.length), first = true; for (let y = y0; y < y1; y += step) { const end = r() < .16; let px = x0 + (first ? 18 : 0); first = end; while (px < (end ? x0 + (x1 - x0) * .55 : x1)) { const t = WORDS[i++ % WORDS.length], tw = x.measureText(t).width; if (px + tw > x1) break; x.fillText(t, px, y); px += tw + size * .32; } } };
  cell(0, '#dcd7c8', () => { x.fillStyle = 'rgba(30,30,34,.88)'; x.font = 'bold 17px "Times New Roman", serif'; x.textAlign = 'center'; x.fillText('АКТ № 114', w / 2, 58); x.font = '13px "Times New Roman", serif'; x.fillText('осмотра жилого дома', w / 2, 78); lines(38, 112, w - 30, 400, 12.5, 16.5); x.strokeStyle = 'rgba(38,52,140,.6)'; x.lineWidth = 3; x.beginPath(); x.arc(238, 438, 36, 0, 6.3); x.stroke(); x.lineWidth = 1.4; x.beginPath(); x.arc(238, 438, 28, 0, 6.3); x.stroke(); x.beginPath(); x.moveTo(60, 448); x.bezierCurveTo(90, 410, 100, 470, 124, 438); x.bezierCurveTo(140, 420, 150, 462, 180, 436); x.stroke(); });
  cell(1, '#d5d2c2', () => { x.fillStyle = 'rgba(30,30,34,.88)'; x.font = 'bold 15px "Times New Roman", serif'; x.textAlign = 'center'; x.fillText('ВЕДОМОСТЬ', w / 2, 46); x.strokeStyle = 'rgba(30,30,34,.65)'; x.lineWidth = 1.2; for (let y = 64; y <= 472; y += 24) { x.beginPath(); x.moveTo(26, y); x.lineTo(w - 24, y); x.stroke(); } for (const q of [26, 58, 214, 272, w - 24]) { x.beginPath(); x.moveTo(q, 64); x.lineTo(q, 472); x.stroke(); } x.font = 'italic 13px Georgia, serif'; x.fillStyle = 'rgba(34,44,110,.85)'; for (let i = 0; i < 13; i++) { const y = 105 + i * 24; x.textAlign = 'left'; x.fillText(String(i + 1), 36, y); x.fillText(WORDS[Math.floor(r() * WORDS.length)] + ' ' + WORDS[Math.floor(r() * WORDS.length)], 64, y); x.fillText(String(1 + Math.floor(r() * 40)), 232, y); if (r() < .7) x.fillText(String(100 + Math.floor(r() * 900)), 288, y); } });
  cell(2, '#c9c3b1', () => { x.fillStyle = 'rgba(24,24,26,.9)'; x.font = 'bold 34px "Times New Roman", serif'; x.textAlign = 'center'; x.fillText('ВЕЧЕРНИЕ ВЕСТИ', w / 2 + 2, 48, w - 40); x.fillRect(20, 58, w - 40, 2); x.fillRect(20, 62, w - 40, 1); x.font = 'bold 18px "Times New Roman", serif'; x.fillText('Дом на окраине расселён', w / 2, 88); const g = x.createLinearGradient(0, 104, 0, 224); g.addColorStop(0, '#8e8a7d'); g.addColorStop(.55, '#77736a'); g.addColorStop(.56, '#4d4a44'); g.addColorStop(1, '#3a3833'); x.fillStyle = g; x.fillRect(22, 104, 206, 122); x.fillStyle = '#54514a'; x.fillRect(66, 124, 116, 66); x.fillStyle = '#24221f'; for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) x.fillRect(74 + i * 21, 132 + j * 28, 11, 15); lines(240, 112, w - 18, 230, 9.5, 11.5); for (const q of [22, 136, 250]) lines(q, 246, q + 102, 492, 9.5, 11.5); });
  cell(3, '#dedacd', () => { x.strokeStyle = 'rgba(30,34,60,.8)'; x.lineWidth = 2; x.strokeRect(44, 70, 260, 190); x.strokeRect(44, 70, 110, 90); x.strokeRect(200, 160, 104, 100); x.beginPath(); x.moveTo(154, 115); x.lineTo(304, 115); x.moveTo(122, 160); x.lineTo(122, 260); x.stroke(); x.lineWidth = 1; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(206 + i * 11, 166); x.lineTo(206 + i * 11, 196); x.stroke(); } x.fillStyle = 'rgba(30,34,60,.85)'; x.font = '13px Georgia, serif'; x.textAlign = 'left'; x.fillText('Схема электропроводки', 44, 48); lines(44, 300, w - 40, 470, 12, 17, 'rgba(34,44,110,.8)'); });
  return texture(c);
}
const flat = r => { const t = new THREE.DataTexture(new Uint8Array([128, 128, r, 255]), 1, 1); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
export const PRINTED = { ...Object.fromEntries(HQ_USED.map(k => ['@hq_' + k, () => paintHQ(k, texture, dataTexture)])), '@hq_sign': () => paintSign(texture), '@hq_decal': () => paintDecals(dataTexture), '@plan': () => ({ c: plan(), n: flat(225) }), '@page': () => ({ c: pages(), n: flat(232) }) };
