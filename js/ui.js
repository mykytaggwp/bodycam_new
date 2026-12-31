// ИНТЕРФЕЙС: метка записи камеры, меню, загрузка, экран итогов. Во время игры на экране только дата, время и REC.
import { CONFIG } from './config.js';
const $ = id => document.getElementById(id), p2 = n => String(n).padStart(2, '0');
export class UI {
  constructor() { this.subs = true; this.t0 = CONFIG.mission.date ? new Date(CONFIG.mission.date) : new Date(); this.t0.setHours(2, 47, 13); $('unit').textContent = CONFIG.mission.unitName; }
  hour(h) { this.t0.setHours(...h); this.ls = ''; }
  show(id) { for (const s of ['load', 'menu', 'gear', 'pause', 'end']) $(s).hidden = s !== id; document.body.classList.toggle('playing', !id); }
  progress(k, text) { $('bar').style.width = (k * 100).toFixed(1) + '%'; if (text) $('ltext').textContent = text; }
  clock(t) { const d = new Date(this.t0.getTime() + t * 1000), s = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}  ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`; if (s !== this.ls) { $('stamp').textContent = this.ls = s; $('rec').classList.toggle('off', d.getSeconds() % 2 === 1); } }
  subtitle(t, d, who) { if (!this.subs) return; const e = $('sub'); e.replaceChildren(); if (who && !t.startsWith(who)) { const b = document.createElement('b'); b.textContent = who; e.append(b); } e.append(t); clearTimeout(this.st); this.st = setTimeout(() => e.replaceChildren(), d * 1000); }
  // Короткий отчёт: спасённые, сдавшиеся, ранения, время
  end(r, g) {
    const s = g.stats, T = `${Math.floor(s.t / 60)}:${p2(Math.floor(s.t % 60))}`, H = g.hostages, live = H.filter(h => h.alive).length, E = g.enemies, dead = E.filter(e => !e.alive).length, tied = E.filter(e => e.alive && e.tied).length, gave = E.filter(e => e.alive && !e.active).length; $('sub').replaceChildren(); $('etitle').textContent = r === 'win' ? 'Здание зачищено' : r === 'dead' ? 'Боец погиб' : 'Заложник погиб';
    $('ereason').textContent = r === 'win' ? (H.length > 1 ? 'Оба заложника живы и вышли к группе.' : 'Заложник жив и вышел к группе.') : r === 'dead' ? ({ head: 'Попадание в голову.', blast: 'Осколки гранаты.', bleed: 'Потеря крови: рану не обработали вовремя.' }[g.killedBy] ?? 'Смертельное ранение.') + ' Запись камеры прервана.' : g.hostBy === 'blast' ? 'Заложника задело вашей гранатой. Операция остановлена.' : 'Попадание от вашего выстрела. Операция остановлена.';
    const rows = [['Спасено заложников', r === 'win' ? `${live} из ${H.length}` : `0 из ${H.length}`], ['Сдались', gave ? `${gave}${tied ? `, связаны ${tied}` : ''}` : 'никто'], ['Убито террористов', `${dead} из ${E.length}`], ['Ранения', s.wounds ? `${s.wounds}${s.healed ? `, обработано ${s.healed}` : ''}` : 'нет'], ['Время', T]]; if (s.executed) rows.push(['Убито сдавшихся', s.executed]);
    $('stats').replaceChildren(...rows.map(([a, b]) => { const d = document.createElement('div'), x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = b; d.append(x, y); return d; })); $('end').dataset.r = r; this.show('end');
  }
}
