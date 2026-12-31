// СНАРЯЖЕНИЕ: что можно выбрать в меню и как обвес меняет характеристики. Сами числа лежат в config.js
import { CONFIG } from '../config.js';
const W = CONFIG.weapons, A = CONFIG.attachments;
export const DEFAULT = { primary: 'carbine', sight: 'dot', muzzle: 'brake', grip: 'none', light: 'on', laser: 'off', mag: 'std', color: 'black', psight: 'iron', pmuzzle: 'none', plight: 'on', plaser: 'off', pmag: 'std' };
export const OPTIONS = {
  primary: { t: 'Оружие', o: { carbine: 'Автомат', smg: 'Пистолет-пулемёт', shotgun: 'Дробовик', sniper: 'Снайперская' } },
  sight: { t: 'Прицел', o: { iron: 'Мушка', dot: 'Точка', holo: 'Голограф', scope: 'Оптика 2,3×', long: 'Оптика 5×' } },
  muzzle: { t: 'Ствол', o: { brake: 'Пламегаситель', comp: 'Компенсатор', sup: 'Глушитель' } },
  grip: { t: 'Рукоять', o: { none: 'Нет', vert: 'Вертикальная', angled: 'Угловая' } },
  light: { t: 'Фонарь', o: { on: 'На оружии', off: 'Только на каске' } },
  laser: { t: 'Лазер', o: { off: 'Нет', red: 'Красный', green: 'Зелёный' } },
  mag: { t: 'Магазин', o: { std: 'Обычный', ext: 'Увеличенный' } },
  color: { t: 'Цвет', o: { black: 'Чёрный', tan: 'Песочный', olive: 'Олива' } },
  psight: { t: 'Прицел', o: { iron: 'Мушка', dot: 'Точка' } },
  pmuzzle: { t: 'Ствол', o: { none: 'Обычный', sup: 'Глушитель' } },
  plight: { t: 'Фонарь', o: { on: 'На оружии', off: 'Только на каске' } },
  plaser: { t: 'Лазер', o: { off: 'Нет', red: 'Красный', green: 'Зелёный' } },
  pmag: { t: 'Магазин', o: { std: 'Обычный', ext: 'Увеличенный' } },
};
export const clean = L => { const r = {}; for (const k in DEFAULT) r[k] = OPTIONS[k].o[L?.[k]] ? L[k] : DEFAULT[k]; return r; };
// Характеристики конкретной сборки
export function configure(kind, L) {
  const base = { carbine: W.rifle, smg: W.smg, shotgun: W.shotgun, sniper: W.sniper, pistol: W.pistol }[kind], p = kind === 'pistol', c = structuredClone(base), on = p ? [A.sight[L.psight === 'dot' ? 'mini' : 'iron'], A.muzzle[L.pmuzzle === 'sup' ? 'sup' : 'none'], A.laser[L.plaser], A.mag[L.pmag]] : [A.sight[L.sight], A.muzzle[L.muzzle], A.grip[L.grip], A.laser[L.laser], A.mag[L.mag]]; c.recoilMul = c.hipMul = c.flash = 1;
  for (const m of on) { if (!m) continue; c.adsTime *= m.ads ?? 1; c.drawTime *= m.draw ?? 1; c.recoilMul *= m.recoil ?? 1; c.hipMul *= m.hip ?? 1; c.flash *= m.flash ?? 1; c.loudness *= m.loud ?? 1; if (m.zoom) c.zoom = m.zoom; if (m.quiet) { c.loudness = base.quiet; c.sup = true; } if (m.mag) { c.mag = base.magExt; c.reload *= m.reload; c.reloadEmpty *= m.reload; } }
  return c;
}
