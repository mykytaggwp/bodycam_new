// КАЧЕСТВО ГРАФИКИ: три уровня и выключатель на каждый эффект. «Авто» начинает с высокого и само снижает уровень, если видеокарта не держит 60 кадров; потом падает разрешение (main.js, adapt).
import { CONFIG } from './config.js';
export const LEVELS = ['high', 'mid', 'low'], NAMES = { high: 'Высокое', mid: 'Среднее', low: 'Низкое' };
// mirror: размер отражения от кадра; inside: отражения на полах в доме; flora: доля травы, листьев и камней; mist: лучи солнца в дымке; scale: предел чёткости
const Q = { high: { mirror: .5, inside: true, flora: 1, mist: 1, scale: 1 }, mid: { mirror: .34, inside: false, flora: .55, mist: 1, scale: 1 }, low: { mirror: 0, inside: false, flora: .25, mist: 0, scale: .8 } };
// ao: 0 нет, 1 простое, 2 GTAO один срез, 3 GTAO два среза; vol: шаги луча; dust: доля пылинок; msaa: точек на пиксель
const FX = {
  high: { ao: 3, gobo: 1, vol: 7, dust: 1, relief: 1, gloss: 1, decals: 1, msaa: 4, smaa: 1, bloom: 1, vignette: 1, grain: 1, ca: 1, blur: 1, codec: 1 },
  mid: { ao: 2, gobo: 1, vol: 4, dust: .5, relief: 1, gloss: 1, decals: 1, msaa: 2, smaa: 1, bloom: 1, vignette: 1, grain: 1, ca: 1, blur: 0, codec: 1 },
  low: { ao: 0, gobo: 1, vol: 0, dust: 0, relief: 0, gloss: 0, decals: 1, msaa: 0, smaa: 1, bloom: 1, vignette: 1, grain: 1, ca: 0, blur: 0, codec: 1 },
};
export const FX_NAMES = { ao: 'Затенение углов (GTAO)', gobo: 'Полосы от жалюзи', vol: 'Лучи ламп и окон', dust: 'Пыль в лучах', relief: 'Рельеф материалов', gloss: 'Блики на полу', decals: 'Пятна и трещины', msaa: 'Сглаживание MSAA', smaa: 'Сглаживание SMAA', bloom: 'Свечение (bloom)', vignette: 'Виньетка', grain: 'Зерно', ca: 'Хроматическая аберрация', blur: 'Смаз движения', codec: 'Сжатие видео' };
export const quality = { mode: 'auto', level: 'high', own: {}, fx: { ...FX.high } };   // own: что игрок переключил сам
let sink = null; export function onQuality(fn) { sink = fn; }
const mix = () => { const p = FX[quality.level], o = {}; for (const k in p) o[k] = quality.own[k] === 0 ? 0 : quality.own[k] === 1 ? p[k] || FX.high[k] : p[k]; return o; };
export function setQuality(level, game) { quality.level = level; const q = Q[level], R = CONFIG.render; R.mirror = q.mirror; R.mirrorInside = q.inside; R.mist = q.mist; R.maxScale = q.scale; for (const m of game?.home.level.outskirts?.flora.sets ?? []) if (m.userData.yard) m.count = Math.round(m.userData.list.length * q.flora); quality.fx = mix(); sink?.(quality.fx); }
export function chooseQuality(mode, game) { quality.mode = mode; setQuality(mode === 'auto' ? 'high' : mode, game); }
export function toggleFx(key, on) { quality.own[key] = on ? 1 : 0; quality.fx = mix(); sink?.(quality.fx); }
export function resetFx() { quality.own = {}; quality.fx = mix(); sink?.(quality.fx); }
// Кадры идут медленно: вернуть true, если ещё есть что убрать
export function easeQuality(game) { if (quality.mode !== 'auto') return false; const i = LEVELS.indexOf(quality.level); if (i >= LEVELS.length - 1) return false; setQuality(LEVELS[i + 1], game); return true; }
