// ПОДСКАЗКИ КЛАВИШ слева на экране: короткий постоянный список и то, что можно сделать прямо сейчас.
// Строка загорается, когда действие доступно. О врагах подсказки молчат: они не показывают ни счёт, ни чужие позиции.
import { CONFIG } from './config.js';
import { findClimb } from './climb.js';
import { findVault } from './vault.js';
const EVERY = .12;   // как часто пересчитываем, с
export class Hints {
  constructor(el) { this.el = el; el.hidden = true; this.on = true; this.t = 0; this.rows = new Map(); }
  update(g, dt) {
    if ((this.t -= dt) > 0) return; this.t = EVERY; const L = this.on && g.state === 'play' && g.player.alive ? list(g) : [], sig = JSON.stringify(L); if (sig === this.sig) return; this.sig = sig; this.el.hidden = !L.length; const seen = new Set();
    for (const [id, keys, text, lit] of L) {
      seen.add(id); let r = this.rows.get(id); if (!r) { const li = document.createElement('li'), k = document.createElement('span'), s = document.createElement('span'); k.className = 'k'; for (const q of keys) { const b = document.createElement('kbd'); b.textContent = q; k.append(b); } li.append(k, s); this.el.append(li); r = { li, s }; this.rows.set(id, r); }
      if (r.s.textContent !== text) r.s.textContent = text; r.li.classList.toggle('lit', !!lit); r.li.hidden = false;
    }
    for (const [id, r] of this.rows) if (!seen.has(id)) r.li.hidden = true;
    let last = null; for (const [id] of L) { const li = this.rows.get(id).li; if (last ? last.nextElementSibling !== li : this.el.firstElementChild !== li) last ? last.after(li) : this.el.prepend(li); last = li; }   // порядок строк как в списке
  }
}
// Строка: имя, клавиши, что делает, доступно ли прямо сейчас
function list(g) {
  const P = g.player, W = g.weapon, c = W.cur, T = W.task, C = P.climb;
  if (W.td) return []; if (T) return T.kind === 'cam' ? [['look', ['Мышь'], 'осмотреться', 1], ['out', ['Z'], 'убрать камеру', 1]] : T.kind === 'heal' ? [['stop', ['ЛКМ'], 'прервать']] : [['stopw', ['W'], 'прервать']];
  if (C) return C.phase === 'ladder' ? [['updown', ['W', 'S'], 'вверх, вниз', 1], C.h >= C.top - .002 ? ['inside', ['F'], 'залезть в окно', 1] : ['slide', ['C'], 'съехать вниз']] : [];
  const R = [['lean', ['Q', 'E'], 'выглянуть'], ['crouch', ['C'], 'присесть'], light(g.lights), reload(W, c)], home = !g.range;
  if (Object.values(W.list).some(n => n.c.nade && n.count > 0)) R.push(['nade', ['G'], 'граната']); if (home) R.push(['order', ['V'], 'крикнуть «На пол!»']);
  const h = heal(P); if (h) R.push(h); const d = home && !W.nd ? g._aimDoor() : null; R.push(use(g, P, d));
  if (d && d.angle < .08 && !P.air) R.push(['cam', ['Z'], 'камера под дверь', 1]); if (!P.lock && !findClimb(P) && findVault(P)) R.push(['over', ['Пробел'], 'перелезть', 1]); if (!home) R.push(['new', ['X'], 'новые мишени']);
  if (c.c.nade) R.push(['far', ['ЛКМ'], 'бросить далеко', 1], ['near', ['ПКМ'], 'бросить рядом', 1]); else if (c.c.melee) R.push(['cut', ['ЛКМ'], 'резать', 1], ['stab', ['ПКМ'], 'колоть', 1]); else if (c.kind === 'rifle' && c.u.kind === 'sniper' && W.ads > .7) R.push(['breath', ['Shift'], 'задержать дыхание', 1]);
  return R;
}
const light = L => L.batt < CONFIG.flashlight.low && L.spares > 0 ? ['light', ['T'], 'удерживать: новая батарея', 1] : ['light', ['T'], 'фонарь'];
// Горит, когда без R уже не выстрелить: осечка, патрон не дослан или магазин пуст
const reload = (W, c) => { const gun = !c.c.melee && !c.c.nade; return gun && (c.jam || W.unracked) ? ['reload', ['R'], 'передёрнуть затвор', 1] : ['reload', ['R'], 'перезарядить', gun && !c.chamber && !W.rel && c.spares.some(n => n > 0)]; };
function heal(P) { if (!(P.kits > 0 || P.bandages > 0)) return null; const hurt = P.arm > .05 || P.leg > .05 || P.bleed > 0 || P.hp < 80; return ['heal', ['H'], !hurt ? 'лечение' : P.arm >= P.leg && P.arm > .05 ? 'перевязать руку' : 'сделать укол', hurt]; }
function use(g, P, d) {
  const F = (t, lit = 1) => ['use', ['F'], t, lit]; if (g.range && !g.range.free) { const u = g.range.near(P); return u ? F(u === 'light' ? 'переключить свет' : 'снаряжение') : F('взаимодействие', 0); }
  if (g._captive()) return F('связать'); const c = findClimb(P); if (c) return F(c.from === 'ground' ? 'на лестницу' : c.from === 'out' ? 'влезть в окно' : c.f.ladder ? 'на лестницу' : 'вылезти в окно');
  return d ? F(d.angle < .12 ? 'открыть, удерживать: выбить' : d.angle < 1.2 ? 'открыть шире' : 'закрыть') : F('открыть, связать', 0);
}
