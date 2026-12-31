// ЗВУК: WebAudio. Позиционирование (HRTF), глушение стенами, звук из дверных проёмов, реверберация помещения, звон в ушах, рация, дыхание.
import { CONFIG } from './config.js';
import { clamp, rand, pick, damp } from './util.js';
import { file, json } from './files.js';
const A = CONFIG.audio, B = 'audio/';
export class GameAudio {
  constructor() { this.buf = {}; this.meta = {}; this.text = {}; this.ready = false; this.active = []; this.loops = []; this.ring = 0; this.radioQ = []; this.radioUntil = 0; this.lx = this.ly = this.lz = 0; this.subs = false; }
  async load(progress) {
    const idx = await json(B + 'index.json'); this.meta = idx.sounds; this.text = idx.text; this.irs = idx.ir; const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C({ latencyHint: 'interactive' });
    const files = [...Object.values(this.meta).flatMap(m => m.files), ...Object.values(this.irs ?? {}).map(r => r.f)]; await Promise.all(files.map(async f => { try { this.buf[f] = await this.ctx.decodeAudioData(await file(B + f)); } catch (e) { console.warn('звук не загружен', f, e.message); } progress?.(f); })); this._graph(); this.ready = true; return files.length;
  }
  _graph() {
    const c = this.ctx, g = v => { const n = c.createGain(); n.gain.value = v; return n; }; this.master = g(A.master * (this.volume ?? 1)); const comp = c.createDynamicsCompressor(); comp.threshold.value = -8; comp.knee.value = 4; comp.ratio.value = 14; comp.attack.value = .002; comp.release.value = .12; const trim = g(.598);   // компрессор браузера сам поднимает тихое на 4.5 дБ, возвращаем уровень обратно
    this.duck = c.createBiquadFilter(); this.duck.type = 'lowpass'; this.duck.frequency.value = 20000; this.world = g(1); this.world.connect(this.duck); this.duck.connect(comp); comp.connect(trim); trim.connect(this.master); this.master.connect(c.destination); this.voiceBus = g(1); this.voiceBus.connect(this.master);
    // микрофон камеры: лёгкая окраска
    // отклик каждой комнаты посчитан по её настоящей геометрии (tools/room_acoustics.js). Звучит один, при переходе плавно сменяется
    this.send = g(A.gunReverb); this.env = {}; for (const [id, r] of Object.entries(this.irs ?? {})) { const b = this.buf[r.f]; if (!b) continue; const cv = c.createConvolver(); cv.normalize = false; cv.buffer = b; const pre = g(r.k), e = g(0); pre.connect(cv); cv.connect(e); this.env[id] = { pre, e, on: false, off: 0 }; }
    const o = c.createOscillator(), o2 = c.createOscillator(); o.frequency.value = 6250; o2.frequency.value = 6263; this.ringG = g(0); o.connect(this.ringG); o2.connect(this.ringG); this.ringG.connect(this.master); o.start(); o2.start();
  }
  _room(id, t) {
    if (this.roomId !== id && this.env[id]) { const a = this.env[this.roomId], b = this.env[id]; if (a) { a.e.gain.setTargetAtTime(0, t, .12); a.off = t + 1; } if (!b.on) { this.send.connect(b.pre); b.e.connect(this.world); b.on = true; } b.off = 0; b.e.gain.setTargetAtTime(1, t, .06); this.roomId = id; }
    for (const e of Object.values(this.env)) if (e.on && e.off && t > e.off) { try { this.send.disconnect(e.pre); e.e.disconnect(); } catch { } e.on = false; e.off = 0; }
  }
  resume() { this.ctx?.resume(); }
  setVolume(v) { this.volume = v; this.master?.gain.setTargetAtTime(A.master * v, this.ctx.currentTime, .05); }
  // name; pos = null для звуков на бойце. o: rate, delay, loop, ref, send, follow, max
  play(name, pos, vol = 1, o = {}) {
    const m = this.meta[name]; if (!m || !this.ready || this.muted) return null; const fi = m.files.length > 1 ? this._var(name, m.files) : 0, b = this.buf[m.files[fi]]; if (!b) return null; vol *= m.g?.[fi] ?? 1; const c = this.ctx; if (this.active.length > 56 && !o.keep) return null;
    let d = 0, path = null, walls = 0; if (pos && !isFinite(pos.x + pos.y + pos.z)) return null; if (pos) { d = Math.hypot(pos.x - this.lx, pos.y - this.ly, pos.z - this.lz); if (d > (o.max ?? 60)) return null; walls = this.occ ? this.occ(pos) : 0; if (walls > .5 && o.path !== false) path = this.route?.(pos); }
    const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = (o.rate ?? 1) * (m.loop || o.exact ? 1 : rand(.965, 1.035)); s.loop = !!(o.loop || m.loop); const g = c.createGain(); let node = s; const h = { s, g, name, pos, vol: vol * m.v, o, walls };
    if (pos) { h.f = c.createBiquadFilter(); h.f.type = 'lowpass'; h.p = c.createPanner(); h.p.panningModel = 'HRTF'; h.p.distanceModel = 'inverse'; h.p.refDistance = o.ref ?? 1.6; h.p.rolloffFactor = 1.15; h.p.maxDistance = 90; node.connect(h.f); h.f.connect(g); g.connect(h.p); h.p.connect(this.world); this._place(h, path, true); h.at = c.currentTime + (o.delay ?? 0); const sd = c.createGain(); sd.gain.value = (o.send ?? .35) * (.35 + .65 * Math.min(1, d / 9)); g.connect(sd); sd.connect(this.send); h.sd = sd; } else { if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; node.connect(f); node = f; } node.connect(g); const t0 = c.currentTime + (o.delay ?? 0); if (o.att) { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(h.vol, t0 + o.att); } else g.gain.value = h.vol; g.connect(o.bus ?? this.world); if (o.send) { const sd = c.createGain(); sd.gain.value = o.send; g.connect(sd); sd.connect(this.send); } }
    s.start(c.currentTime + (o.delay ?? 0)); if (!s.loop) { this.active.push(h); s.onended = () => { const i = this.active.indexOf(h); if (i >= 0) this.active.splice(i, 1); h.done = true; try { g.disconnect(); h.p?.disconnect(); h.sd?.disconnect(); } catch { } o.onEnd?.(); }; } else this.loops.push(h); return h;
  }
  _var(n, f) { this._last ??= {}; let i; do i = Math.floor(Math.random() * f.length); while (f.length > 1 && i === this._last[n]); this._last[n] = i; return i; }
  _place(h, path, first) {
    const w = h.walls, t = this.ctx.currentTime, p = h.pos; let x = p.x, y = p.y, z = p.z, open = 0; if (path && w > .5) { const d = Math.hypot(path.x - this.lx, path.y - this.ly, path.z - this.lz) || 1, k = path.dist / d; x = this.lx + (path.x - this.lx) * k; y = this.ly + (path.y - this.ly) * k; z = this.lz + (path.z - this.lz) * k; open = clamp(1.15 - path.dist / 26, .15, 1) * (path.closed ? .45 : 1); }
    const eff = w * (1 - open * .72), fr = 19000 * Math.pow(.36, eff), ga = h.vol * Math.pow(1 - A.occlusionPerWall, eff); const set = (q, v) => first ? q.value = v : q.setTargetAtTime(v, t, .08); set(h.f.frequency, Math.max(240, fr)); set(h.g.gain, ga); if (h.p.positionX) { set(h.p.positionX, x); set(h.p.positionY, y); set(h.p.positionZ, z); } else h.p.setPosition(x, y, z);
  }
  stop(h, t = .2) { if (!h || h.done) return; h.g.gain.setTargetAtTime(0, this.ctx.currentTime, t / 3); try { h.s.stop(this.ctx.currentTime + t); } catch { } const i = this.loops.indexOf(h); if (i >= 0) this.loops.splice(i, 1); }
  stopAll() { for (const h of [...this.active, ...this.loops]) this.stop(h, .1); this.loops = []; this.wl = {}; this.wind = null; this.radioQ = []; this.radioUntil = 0; }
  // Голос персонажа: источник следует за головой
  say(key, pos, vol = 1, o = {}) { return this.play('v_' + key, pos, vol, { ref: 2.2, send: .5, keep: true, exact: true, ...o }); }
  // Громкость голоса в эту секунду, 0..1: по ней двигается челюсть
  level(h) {
    if (!h || h.done || h.at === undefined) return 0; const b = h.s.buffer; let e = b._env; if (!e) { const d = b.getChannelData(0), n = Math.floor(b.sampleRate / 50), L = Math.floor(d.length / n); e = new Float32Array(L); let m = 1e-6; for (let i = 0; i < L; i++) { let s = 0; for (let j = i * n; j < (i + 1) * n; j += 3) s += d[j] * d[j]; e[i] = Math.sqrt(s / (n / 3)); m = Math.max(m, e[i]); } for (let i = 0; i < L; i++) e[i] = Math.min(1, e[i] / m * 1.35); b._env = e; }
    return e[Math.floor((this.ctx.currentTime - h.at) * h.s.playbackRate.value * 50)] ?? 0;
  }
  radio(key, pri = 1, delay = 0) { if (this.radioQ.some(q => q.key === key)) return; this.radioQ.push({ key, pri, at: this.ctx.currentTime + delay }); this.radioQ.sort((a, b) => b.pri - a.pri); if (this.radioQ.length > 3) this.radioQ.length = 3; }
  // Выстрел рядом: звон и временная глухота
  deafen(k) { this.ring = Math.min(1, this.ring + k); }
  update(dt, eye, dir, up, info) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime, L = c.listener; this.lx = eye.x; this.ly = eye.y; this.lz = eye.z; if (L.positionX) { L.positionX.value = eye.x; L.positionY.value = eye.y; L.positionZ.value = eye.z; L.forwardX.value = dir.x; L.forwardY.value = dir.y; L.forwardZ.value = dir.z; L.upX.value = up.x; L.upY.value = up.y; L.upZ.value = up.z; } else { L.setPosition(eye.x, eye.y, eye.z); L.setOrientation(dir.x, dir.y, dir.z, up.x, up.y, up.z); }
    this._room(info.env, t);
    this.ring *= Math.exp(-dt / A.ringTime * 1.6); this.duck.frequency.setTargetAtTime(20000 * Math.pow(.045, clamp(this.ring * 1.25 - .12, 0, 1)), t, .03); this.ringG.gain.setTargetAtTime(Math.max(0, this.ring - .22) ** 1.5 * .02, t, .06);
    this.tick = (this.tick ?? 0) + dt; if (this.tick > .1) { this.tick = 0; for (const h of [...this.loops, ...this.active]) if (h.p && (h.s.loop || h.o.follow || h.s.buffer.duration > .8)) { h.walls = this.occ(h.pos); this._place(h, h.walls > .5 && h.o.path !== false ? this.route?.(h.pos) : null); } }
    // рация
    if (this.radioQ.length && t > this.radioUntil) { const i = this.radioQ.findIndex(q => t >= q.at); if (i >= 0) { const q = this.radioQ.splice(i, 1)[0], k = 'v_radio_' + q.key, b = this.buf[this.meta[k]?.files[0]]; if (b) { this.play('squelch', null, 1, { bus: this.voiceBus }); this.play(k, null, 1, { delay: .1, keep: true, exact: true, bus: this.voiceBus }); this.play('squelch', null, .7, { delay: b.duration + .16, bus: this.voiceBus }); this.radioUntil = t + b.duration + .7; this.onSubtitle?.(this.text[k], b.duration + .9, 'База'); } } }
    // дыхание и сердце
    this.br = (this.br ?? 1) - dt; if (this.br < 0 && info.alive) { const s = clamp(info.stress + info.wound * .9, 0, 1), hard = s > .42; this.inh = !this.inh; if (s > .22) this.play((hard ? 'h' : '') + (this.inh ? 'inhale' : 'exhale'), null, (.3 + s * .6) * (1 + info.wound * .5), { lp: 2600, att: .06 }); this.br = (this.inh ? .62 : .95) + (1 - s) * (this.inh ? .75 : 1.45) + rand(.12) - s * .12; if (info.wound > .5 && this.inh === false && Math.random() < .28) this.play('pain', null, .35); }
    this.hb = (this.hb ?? 1) - dt; if (this.hb < 0 && info.alive) { const s = clamp(info.stress * .7 + info.wound, 0, 1); if (s > .35) this.play('heart', null, (s - .3) * 1.2); this.hb = 1.02 - s * .5; }
  }
  // Постоянная атмосфера
  ambience(lamps) {
    this.play('amb_room', null, 1); this.wind = this.play('amb_wind', null, 1); this.drone = this.play('amb_drone', null, .0); this.nd = this.nd2 = this.nf = 1e9; if (!lamps || lamps === 'wind') { if (!lamps) { this.stop(this.wind, .1); this.wind = null; } this.tube = this.neon = this.tv = null; return; } this.nd2 = 3; const P = id => { const l = lamps.find(q => q.id === id); return { x: l.x, y: l.y, z: l.z }; }; this.tube = this.play('amb_tube', P('tube1'), .5, { ref: .7, path: false }); this.neon = this.play('amb_neon', P('tube2'), .6, { ref: .8, path: false }); this.tv = this.play('amb_tv', P('tv'), .7, { ref: .9 }); this.nd = 2; this.nf = 12;
  }
  // Погода: снаружи и внутри звучат разные записи, у окна улица слышнее (near: 0 в глубине здания, 1 у открытого окна)
  _weather(dt, t, outK, near, sills) {
    const e = this.wx, W = this.wl ??= {}, need = {}, k = Math.max(outK, near * .5); if (e && this.wind) { if (e.rain) { need.amb_rain = Math.max(outK, near * .34); need.amb_rainin = (1 - outK) * (.38 + Math.min(.45, near * .8) + (this.ly > 3 ? .14 : 0)); } else if (e.sand) need.amb_storm = Math.max(outK, .16 + near * .40); else if (e.time === 'day') need.amb_day = e.weather === 'fog' ? k * .55 : k; else if (e.time === 'evening') need.amb_dusk = k; }
    for (const [n, v] of Object.entries(need)) { let h = W[n]; if (!h || h.done || !this.loops.includes(h)) { h = W[n] = this.play(n, null, 1); h?.g.gain.setValueAtTime(0, t); } h?.g.gain.setTargetAtTime(this.meta[n].g[0] * v, t, .35); } for (const [n, h] of Object.entries(W)) if (!(n in need) && h) { this.stop(h, 1.5); delete W[n]; }
    if (!e?.rain || !this.wind) return; this.nt = (this.nt ?? rand(12, 30)) - dt; if (this.nt < 0 && !this.noThunder) { this.play('thunder', null, rand(.5, 1) * (.45 + .55 * k), { lp: outK ? 9000 : 700 + near * 2500, exact: true, keep: true }); this.nt = rand(28, 75); }
    this.ns = (this.ns ?? 1) - dt; if (this.ns < 0 && sills?.length) { this.play('sill', pick(sills), rand(.12, .4), { ref: 1.2, send: .3, path: false }); this.ns = rand(.12, .9); }
  }
  ambientTick(dt, outK, tension, near = 0, sills = null) {
    if (!this.ready) return; const t = this.ctx.currentTime, wx = this.wx; this._weather(dt, t, outK, near, sills); this.wind?.g.gain.setTargetAtTime(this.meta.amb_wind.g[0] * (this.windK ?? 1) * (.15 + outK * .85) * (wx?.rain ? .45 : wx?.sand ? .8 : wx?.day ? .6 : wx?.weather === 'fog' ? .5 : 1), t, .5); this.drone?.g.gain.setTargetAtTime(this.meta.amb_drone.g[0] * tension, t, 1.5); this.nd -= dt; if (this.nd < 0) { this.play('drip', { x: 1.0, y: .9, z: .4 }, .9, { ref: 1.2, send: .6 }); this.nd = rand(1.1, 3.8); }
    this.nd2 = (this.nd2 ?? 3) - dt; if (this.nd2 < 0) { this.play('drip', pick([{ x: 16.8, y: .1, z: 5.0 }, { x: 8.2, y: 3.3, z: 6.2 }, { x: 5.1, y: 3.3, z: 1.0 }]), .7, { ref: 1.1, send: .7 }); this.nd2 = rand(2.5, 8); } this.nf -= dt; if (this.nf < 0) { this.play('far', { x: rand(-6, 24), y: rand(2, 7), z: rand(-6, 18) }, rand(.3, .9), { ref: 6, send: .8, path: false }); this.nf = rand(14, 38); }
  }
}
