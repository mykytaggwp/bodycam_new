// Отладочная схема башни: вид сверху на крышу и этажи из конфига js/level/tower_plan.js.
// Открывается кнопкой «Схема башни» в меню и клавишей M в сцене небоскрёба. Стрелки или 1–4 — этажи, Esc — закрыть.
import { PLAN } from './level/tower_plan.js';
import { walls, longLines, route } from './level/tower_plan_lib.js';

const FILL = { stair: '#3a3f4a', vest: '#2c3a46', corridor: '#3b4652', lobby: '#33404b', exec: '#2e3542', office: '#2d3640', meeting: '#22404a', kitchen: '#3a3a33', wc: '#2f3a3d', service: '#2a2d31', storage: '#33302a', server: '#1f2c3c', security: '#2b3340', machine: '#30302c', lounge: '#353042', solid: '#151719', roof: '#22272c' };
const PATH = { main: ['#ff5a4e', 'основной путь (короткий, простреливаемый)'], glass: ['#4fd6ff', 'обход через стеклянную переговорную'], service: ['#ffd34d', 'обход через техзону и вентиляцию'], store: ['#ff9d3a', 'обход через склады'] };
const DOORC = { door: '#c9b28a', stair: '#e8e8e8', service: '#8a9099', fire: '#d9534a', glass: '#7fe3ff', metal: '#9aa6b2', opening: '#666', locked: '#ff3b3b' };
const LIGHTC = { red: '#ff3030', panel: '#bcd4ff', lamp: '#ffc46a', screen: '#6fb6ff' };
const LEVELS = [PLAN.roof, ...PLAN.floors];

let root, cv, ctx, idx = 1, cache = new Map(), shown = { paths: true, guards: true, lights: true, lines: true, names: true };

function analyse(F) {
  if (cache.has(F)) return cache.get(F);
  const W = walls(F, PLAN.size), r = { W, routes: Object.fromEntries(Object.entries(F.paths ?? {}).map(([n, p]) => [n, route(F, p) ?? p])), proutes: (F.patrols ?? []).map(p => route(F, p.points) ?? p.points), lines: F.floors === undefined && F !== PLAN.roof ? longLines(F, W, 10, { doors: 1 }).slice(0, 3) : [], closed: F !== PLAN.roof ? longLines(F, W, 0, { doors: 0 })[0] : null };
  cache.set(F, r); return r;
}

function draw() {
  const F = LEVELS[idx], A = analyse(F), dpr = Math.min(2, devicePixelRatio || 1);
  const pw = Math.min(innerWidth - 40, 1400), S = Math.floor(Math.min((pw - 300) / 28, (innerHeight - 150) / 16)), ox = 30, oy = 40, w = 28 * S + 60 + 300, h = 16 * S + 90;
  cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const X = x => ox + x * S, Z = z => oy + (16 - z) * S;  // север сверху
  ctx.fillStyle = '#0d1014'; ctx.fillRect(0, 0, w, h);
  // окна города по фасаду
  ctx.fillStyle = '#0b1a2b'; ctx.fillRect(X(0) - 14, Z(16) - 14, 28 * S + 28, 16 * S + 28);
  ctx.font = '11px system-ui'; ctx.fillStyle = '#4c6a8a'; ctx.fillText('ЮГ — фасад на центр города', X(10), Z(0) + 12); ctx.fillText('СЕВЕР', X(13), Z(16) - 4);
  // комнаты
  for (const r of F.rooms) { const [x0, z0, x1, z1] = r.rect; ctx.fillStyle = FILL[r.type] ?? '#333'; ctx.fillRect(X(x0), Z(z1), (x1 - x0) * S, (z1 - z0) * S);
    if (r.type === 'stair') { ctx.strokeStyle = '#555c68'; ctx.lineWidth = 1; for (let z = z0 + .3; z < z1; z += .3) { ctx.beginPath(); ctx.moveTo(X(x0 + .2), Z(z)); ctx.lineTo(X(x1 - .2), Z(z)); ctx.stroke(); } } }
  // укрытия: столы, перегородки отсеков
  ctx.fillStyle = '#4a5560'; for (const c of F.cover ?? []) ctx.fillRect(X(c[0]), Z(c[3]), (c[2] - c[0]) * S, (c[3] - c[1]) * S);
  ctx.strokeStyle = '#6c7a88'; ctx.lineWidth = 1; for (const c of F.cover ?? []) ctx.strokeRect(X(c[0]), Z(c[3]), (c[2] - c[0]) * S, (c[3] - c[1]) * S);
  // стены
  for (const s of A.W.segs) {
    if (s.rect) { const [x0, z0, x1, z1, ] = s.rect; ctx.fillStyle = s.type === 'shelf' ? '#7a6a4f' : s.type === 'rack' ? '#2f6db0' : s.type === 'part' ? '#8d99a6' : s.type === 'screen' ? '#9fb0a0' : s.type === 'crates' ? '#8a6d3f' : s.type === 'antenna' ? '#aab' : '#6b6f75'; ctx.fillRect(X(x0), Z(z1), (x1 - x0) * S, (z1 - z0) * S); continue; }
    ctx.strokeStyle = s.type === 'glass' ? '#7fe3ff' : s.type === 'facade' ? '#5f8fbf' : '#d6dbe0'; ctx.lineWidth = s.type === 'facade' ? 4 : s.type === 'glass' ? 2.5 : 3; ctx.setLineDash(s.type === 'facade' ? [7, 3] : []);
    ctx.beginPath(); ctx.moveTo(X(s.a[0]), Z(s.a[1])); ctx.lineTo(X(s.b[0]), Z(s.b[1])); ctx.stroke(); }
  ctx.setLineDash([]);
  for (const [x, z] of F.columns ?? []) { ctx.fillStyle = '#c3c8ce'; ctx.fillRect(X(x - .3), Z(z + .3), .6 * S, .6 * S); }
  // двери: проём + полотно
  for (const d of A.W.doors) { if (!d.ok) { ctx.fillStyle = '#f0f'; ctx.fillRect(X(d.p[0]) - 4, Z(d.p[1]) - 4, 8, 8); continue; }
    const c = DOORC[d.kind] ?? '#ccc', h = d.seg.h, [x, z] = d.p, hw = d.w / 2; ctx.strokeStyle = c; ctx.lineWidth = 3;
    ctx.beginPath(); h ? (ctx.moveTo(X(x - hw), Z(z)), ctx.lineTo(X(x + hw), Z(z))) : (ctx.moveTo(X(x), Z(z - hw)), ctx.lineTo(X(x), Z(z + hw))); ctx.globalAlpha = .35; ctx.stroke(); ctx.globalAlpha = 1;
    if (d.kind !== 'opening') { const a = (d.open ?? 0) * 1.3 + .25, hx = h ? x - hw : x, hz = h ? z : z - hw, base = h ? 0 : Math.PI / 2; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(hx), Z(hz)); ctx.lineTo(X(hx + Math.cos(base + a) * d.w), Z(hz + Math.sin(base + a) * d.w)); ctx.stroke(); ctx.lineWidth = .8; ctx.beginPath(); ctx.arc(X(hx), Z(hz), d.w * S, -(base + a), -base, false); ctx.stroke(); } }
  // вентиляция
  ctx.strokeStyle = '#ffd34d'; ctx.setLineDash([3, 4]); ctx.lineWidth = 6; ctx.globalAlpha = .5; for (const v of F.vents ?? []) { ctx.beginPath(); v.forEach(([x, z], i) => i ? ctx.lineTo(X(x), Z(z)) : ctx.moveTo(X(x), Z(z))); ctx.stroke(); } ctx.globalAlpha = 1; ctx.setLineDash([]);
  // пути
  if (shown.paths) { let k = 0; for (const [n, pts] of Object.entries(A.routes)) { const c = PATH[n]?.[0] ?? '#fff', off = (k++ - 1) * 3; ctx.strokeStyle = c; ctx.lineWidth = n === 'main' ? 3 : 2.2; ctx.setLineDash(n === 'main' ? [] : [8, 5]); ctx.beginPath(); pts.forEach(([x, z], i) => i ? ctx.lineTo(X(x) + off, Z(z) + off) : ctx.moveTo(X(x) + off, Z(z) + off)); ctx.stroke(); ctx.setLineDash([]);
      for (let i = 1; i < pts.length; i += 2) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], mx = X((ax + bx) / 2) + off, mz = Z((az + bz) / 2) + off, an = Math.atan2(Z(bz) - Z(az), X(bx) - X(ax)); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(mx + Math.cos(an) * 6, mz + Math.sin(an) * 6); ctx.lineTo(mx + Math.cos(an + 2.5) * 6, mz + Math.sin(an + 2.5) * 6); ctx.lineTo(mx + Math.cos(an - 2.5) * 6, mz + Math.sin(an - 2.5) * 6); ctx.fill(); } } }
  // свет
  if (shown.lights) for (const l of F.lights ?? []) { const c = LIGHTC[l.kind], x = X(l.p[0]), z = Z(l.p[1]); if (l.on) { const g = ctx.createRadialGradient(x, z, 0, x, z, S * (l.kind === 'red' ? 1.6 : 2.2)); g.addColorStop(0, c + '55'); g.addColorStop(1, c + '00'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, z, S * 2.2, 0, 7); ctx.fill(); }
    ctx.strokeStyle = c; ctx.fillStyle = l.on ? c : '#0d1014'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, z, 4, 0, 7); ctx.fill(); ctx.stroke(); }
  // самые длинные линии видимости (одна дверь открыта)
  if (shown.lines) for (const L of A.lines) { ctx.strokeStyle = '#ff4df0'; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(X(L.p[0]), Z(L.p[1])); ctx.lineTo(X(L.q[0]), Z(L.q[1])); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#ff4df0'; ctx.font = '10px system-ui'; ctx.fillText(L.d.toFixed(1) + ' м', X((L.p[0] + L.q[0]) / 2) + 3, Z((L.p[1] + L.q[1]) / 2) - 3); }
  // картинные места
  for (const m of F.landmarks ?? []) { const x = X(m.p[0]), z = Z(m.p[1]); ctx.fillStyle = '#fff36b'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 3 : 7.5; ctx.lineTo(x + Math.cos(a) * r, z + Math.sin(a) * r); } ctx.fill(); }
  // враги
  if (shown.guards) { for (const [pi, p] of (F.patrols ?? []).entries()) { ctx.strokeStyle = '#ff8c8c'; ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]); ctx.beginPath(); A.proutes[pi].forEach(([x, z], i) => i ? ctx.lineTo(X(x), Z(z)) : ctx.moveTo(X(x), Z(z))); ctx.stroke(); ctx.setLineDash([]);
      p.points.forEach(([x, z], i) => { ctx.fillStyle = '#ff8c8c'; ctx.fillRect(X(x) - 3, Z(z) - 3, 6, 6); ctx.font = '9px system-ui'; ctx.fillText(`${p.id.replace('patrol_', 'п')}.${i + 1}`, X(x) + 4, Z(z) + 10); }); }
    for (const g of F.guards ?? []) { const x = X(g.p[0]), z = Z(g.p[1]), a = -(g.yaw - 90) * Math.PI / 180; ctx.fillStyle = '#ff2b2b'; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 10, z + Math.sin(a) * 10); ctx.lineTo(x + Math.cos(a + 2.4) * 7, z + Math.sin(a + 2.4) * 7); ctx.lineTo(x + Math.cos(a - 2.4) * 7, z + Math.sin(a - 2.4) * 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,60,60,.13)'; ctx.beginPath(); ctx.moveTo(x, z); ctx.arc(x, z, S * 5, a - .55, a + .55); ctx.fill(); ctx.fillStyle = '#ffb0b0'; ctx.font = 'bold 10px system-ui'; ctx.fillText(g.id.replace('spawn_guard_', 'g'), x + 8, z - 6); } }
  // подписи
  if (shown.names) { ctx.font = '11px system-ui'; ctx.textAlign = 'center'; for (const r of F.rooms) { if (!r.name || r.type === 'roof') continue; const [x0, z0, x1, z1] = r.rect, cw = (x1 - x0) * S; if (cw < 34) continue; ctx.fillStyle = '#e7ecf2cc'; const words = r.name.split(' '); const lines = cw < 70 && words.length > 1 ? words : [r.name]; lines.forEach((t, i) => ctx.fillText(t, X((x0 + x1) / 2), Z((z0 + z1) / 2) + 4 + (i - (lines.length - 1) / 2) * 12)); } ctx.textAlign = 'left'; }
  // масштаб
  ctx.strokeStyle = '#aaa'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(0), Z(0) + 28); ctx.lineTo(X(5), Z(0) + 28); ctx.stroke(); ctx.fillStyle = '#aaa'; ctx.font = '11px system-ui'; ctx.fillText('5 м', X(5) + 6, Z(0) + 32);
  ctx.fillText('вход: ' + (F.entry === 'A' ? 'лестница А (запад)' : F.entry === 'B' ? 'лестница Б (восток)' : F.entry) + '   →   выход: ' + (F.exit === 'A' ? 'лестница А (запад)' : 'лестница Б (восток)'), X(9), Z(0) + 32);
  // легенда
  const lx = X(28) + 34; let ly = oy; const T = (t, c = '#dfe4ea', b) => { ctx.fillStyle = c; ctx.font = (b ? 'bold ' : '') + '12px system-ui'; ctx.fillText(t, lx, ly); ly += 17; };
  T(F.name, '#fff', true); if (F.theme) T({ warm: 'свет: тёплые лампы, дерево', cold: 'свет: холодный офисный', tech: 'свет: грязный технический, красный аварийный', roof: 'ночь, ливень, огни города' }[F.theme], '#ffd9a8'); ly += 4;
  for (const [n] of Object.entries(F.paths ?? {})) { ctx.strokeStyle = PATH[n][0]; ctx.lineWidth = 3; ctx.setLineDash(n === 'main' ? [] : [8, 5]); ctx.beginPath(); ctx.moveTo(lx, ly - 4); ctx.lineTo(lx + 22, ly - 4); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#dfe4ea'; ctx.font = '12px system-ui'; ctx.fillText(PATH[n][1], lx + 28, ly); ly += 17; }
  ly += 6; T('▲ g — отметка spawn_guard_N, сектор обзора', '#ffb0b0'); T('■ п — точки patrol_N_pointK (туда и обратно)', '#ff8c8c'); T('★ картинное место', '#fff36b');
  T('● красный — аварийный свет', LIGHTC.red); T('● голубой — потолочная панель', LIGHTC.panel); T('● жёлтый — настольная лампа', LIGHTC.lamp); T('● синий — экраны', LIGHTC.screen); T('○ пустой кружок — лампа не горит', '#9aa');
  T('голубая линия — стекло, пунктир — фасад', '#7fe3ff'); T('серо-зелёное — высокие ширмы 1.8 м', '#9fb0a0'); T('жёлтый пунктир — вентиляция ползком', '#ffd34d'); T('коричневое — стеллажи, синее — стойки', '#b9a27a');
  ly += 6; T('Двери: ', '#fff', true); T('бежевая — обычная, серая — техническая', DOORC.door); T('красная — противопожарная, белая — лестница', DOORC.fire); T('голубая — стеклянная, сталь — металлическая', DOORC.glass);
  if (F !== PLAN.roof) { ly += 6; T('Линии видимости (розовые):', '#ff4df0', true); const L0 = A.closed?.d ?? 0; T(`двери закрыты: до ${L0.toFixed(1)} м`, '#ff9df5'); T(`открыть одну дверь: до ${(A.lines[0]?.d ?? L0).toFixed(1)} м`, '#ff9df5');
    const n = F.lights.filter(l => l.on).length; ly += 6; T(`Ламп: ${F.lights.length}, горит ${n}`, '#ccc'); T(`Отметок врагов: ${F.guards.length}, патрулей ${F.patrols.length}`, '#ccc'); T(`Мест для картинки: ${F.landmarks.length}`, '#ccc'); }
  ly += 10; for (const m of F.landmarks ?? []) T('★ ' + m.name, '#fff7a8');
  tabs();
}

function tabs() { root.querySelectorAll('[data-i]').forEach(b => b.classList.toggle('on', +b.dataset.i === idx)); }

export function openPlan(i) {
  if (!root) {
    root = document.createElement('div'); root.id = 'planview';
    root.innerHTML = `<style>#planview{position:fixed;inset:0;background:#07090c;z-index:60;overflow:auto;color:#dfe4ea;font:13px system-ui;padding:10px 16px}#planview .bar{display:flex;gap:6px;align-items:center;margin-bottom:6px;flex-wrap:wrap}#planview button{background:#1c232b;color:#dfe4ea;border:1px solid #33404d;padding:6px 12px;border-radius:4px;cursor:pointer}#planview button.on{background:#2f5f8f;border-color:#4f8fcf}#planview label{margin-left:10px;cursor:pointer}</style>
      <div class="bar"><b style="margin-right:8px">Схема башни</b>${LEVELS.map((F, i) => `<button data-i="${i}">${i ? 'Этаж ' + i : 'Крыша'}</button>`).join('')}
      ${Object.entries({ paths: 'пути', guards: 'враги', lights: 'свет', lines: 'видимость', names: 'подписи' }).map(([k, t]) => `<label><input type="checkbox" data-k="${k}" checked> ${t}</label>`).join('')}
      <span style="flex:1"></span><span style="opacity:.6">1–4 или стрелки — этажи, Esc — закрыть</span><button id="planclose">Закрыть</button></div><canvas></canvas>`;
    document.body.appendChild(root); cv = root.querySelector('canvas'); ctx = cv.getContext('2d');
    root.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { idx = +b.dataset.i; draw(); });
    root.querySelectorAll('[data-k]').forEach(c => c.onchange = () => { shown[c.dataset.k] = c.checked; draw(); });
    root.querySelector('#planclose').onclick = closePlan;
    addEventListener('keydown', e => { if (root.hidden) return; if (e.code === 'Escape') closePlan(); else if (/^Digit[1-4]$/.test(e.code)) { idx = +e.code.slice(5) - 1; draw(); } else if (e.code === 'ArrowRight' || e.code === 'ArrowDown') { idx = (idx + 1) % LEVELS.length; draw(); } else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') { idx = (idx + LEVELS.length - 1) % LEVELS.length; draw(); } else return; e.preventDefault(); e.stopPropagation(); }, true);
    addEventListener('resize', () => !root.hidden && draw());
  }
  if (i !== undefined) idx = i; root.hidden = false; document.exitPointerLock?.(); draw();
}
export function closePlan() { if (root) root.hidden = true; }
export const planOpen = () => !!root && !root.hidden;
