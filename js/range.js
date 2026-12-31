// ПОЛИГОН: мишени, рельсы, гонги, экраны у рубежа, рубильник. Новая мишень = запись в SHEETS, MOVERS, TURNERS, STEEL или GONGS.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { clamp, damp, rand, Spring } from './util.js';
import { material, patch, HDR_ENCODE, HDR_DECL, shared } from './materials.js';
import { LINE, RH, X0, X1, Z1, LANES, BOUNDS, SPAWN } from './level/range_layout.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, amb6 = () => Array.from({ length: 6 }, () => V());
// тип листа: man силуэт с зонами, duo силуэт с заложником (в светлую фигуру не стрелять), bull круги
const SHEETS = [{ x: LANES[0], z: 42, t: 'man' }, { x: LANES[1], z: 34, t: 'bull' }, { x: LANES[2], z: 24, t: 'man' }, { x: LANES[1] + 1.0, z: 5.2, t: 'man' }, { x: 109.6, z: 9.2, t: 'duo', stand: true }, { x: 112.5, z: 10.8, t: 'man', stand: true }];
const MOVERS = [{ a: 108.0, b: 113.0, z: 37.7, v: 1.35, t: 'man' }, { a: 101.2, b: 112.9, z: 22, v: 2.9, t: 'man' }], TURNERS = [{ x: 109.3, z: 29.2, t: 'man' }, { x: 110.9, z: 29.2, t: 'duo' }, { x: 112.5, z: 29.2, t: 'man' }];
const STEEL = [109.1, 110.1, 111.1, 112.1].map(x => ({ x, z: 33.2 })), GONGS = [{ x: 101.65, z: 8.6, r: .26 }, { x: 102.35, z: 8.6, r: .17 }, { x: 102.9, z: 8.6, r: .10 }], BOTTLES = [-.72, -.47, -.25, .02, .24, .5, .74].map(d => ({ x: 109.4 + d, y: .9, z: 42 }));
const SHEET_W = .52, SHEET_H = .84, PX = 700, BENCH = V(111.6, 0, 57.0), SWITCH = V(107.4, 1.35, Z1 - .02), LIGHTS = [[1, 2, 3, 6, 7, 8], [3, 6, 7, 8], [6, 8]];

/* ---------- рисунки ---------- */
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
function texture(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function body(g, cx, top, k, pad = 0) { // плечи и голова одним контуром
  g.beginPath(); g.ellipse(cx, top + 78 * k, 46 * k + pad, 60 * k + pad, 0, 0, 7); g.rect(cx - 20 * k, top + 110 * k, 40 * k, 50 * k); g.moveTo(cx - 128 * k - pad, top + 430 * k + pad); g.lineTo(cx - 128 * k - pad, top + 222 * k); g.quadraticCurveTo(cx - 126 * k - pad, top + 158 * k - pad, cx - 62 * k, top + 146 * k - pad); g.lineTo(cx + 62 * k, top + 146 * k - pad); g.quadraticCurveTo(cx + 126 * k + pad, top + 158 * k - pad, cx + 128 * k + pad, top + 222 * k); g.lineTo(cx + 128 * k + pad, top + 430 * k + pad); g.closePath();
}
function drawSheet(g, w, h, t) {
  g.globalCompositeOperation = 'source-over'; g.fillStyle = '#cfc9b6'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rand() < .5 ? '90,80,60' : '255,250,235'},${rand(.02, .06)})`; g.fillRect(rand(w), rand(h), rand(2, 40), rand(1, 3)); }
  const cx = w / 2; if (t === 'bull') { for (let i = 9; i >= 0; i--) { g.beginPath(); g.arc(cx, h * .47, 17 * (i + 1), 0, 7); g.fillStyle = i < 5 ? '#1b1c1e' : '#cfc9b6'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = i < 5 ? '#b9b4a4' : '#1b1c1e'; g.stroke(); } g.fillStyle = '#b9b4a4'; g.beginPath(); g.arc(cx, h * .47, 5, 0, 7); g.fill(); }
  else {
    const x = t === 'duo' ? cx + 34 : cx; body(g, x, 60, 1); g.fillStyle = '#232527'; g.fill(); g.lineWidth = 2.2; g.strokeStyle = '#8d8a7e'; for (const [ry, r2] of [[1, 88], [.62, 58], [.3, 30]]) { g.beginPath(); g.ellipse(x, 300, r2, 40 + 82 * ry, 0, 0, 7); g.stroke(); } g.beginPath(); g.ellipse(x, 136, 20, 28, 0, 0, 7); g.stroke();
    if (t === 'duo') { body(g, cx - 78, 196, .74); g.fillStyle = '#e9e4d4'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#3f5f52'; g.stroke(); g.fillStyle = '#3f5f52'; g.font = '700 21px "Segoe UI", sans-serif'; g.textAlign = 'center'; g.fillText('НЕ СТРЕЛЯТЬ', cx - 78, 392); }
  }
  g.strokeStyle = 'rgba(30,30,30,.55)'; g.lineWidth = 2; g.strokeRect(9, 9, w - 18, h - 18);
}
function punch(g, x, y, r, tilt = 0) { // пробоина: надорванный край, сама дыра прозрачная
  g.save(); g.translate(x, y); g.rotate(rand(6.28)); g.fillStyle = 'rgba(238,233,220,.95)'; g.beginPath(); for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283, q = r * rand(1.45, 2.15); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fill(); g.fillStyle = 'rgba(20,18,16,.75)'; g.beginPath(); g.arc(0, 0, r * 1.28, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, q = r * rand(.82, 1.12); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); g.restore();
}
function splat(g, x, y, r) { const q = g.createRadialGradient(x, y, 0, x, y, r * 2.4); q.addColorStop(0, 'rgba(60,62,66,1)'); q.addColorStop(.42, 'rgba(120,122,126,.95)'); q.addColorStop(1, 'rgba(90,90,90,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r * 2.4, 0, 7); g.fill(); g.strokeStyle = 'rgba(70,72,74,.7)'; g.lineWidth = 1.4; for (let i = 0; i < 9; i++) { const a = rand(6.28); g.beginPath(); g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.lineTo(x + Math.cos(a) * r * rand(2, 4.2), y + Math.sin(a) * r * rand(2, 4.2)); g.stroke(); } }

/* ---------- общее для всех мишеней ---------- */
class Target {
  constructor(R, o, name) { this.R = R; this.o = o; this.name = name; this.obj = new THREE.Group(); R.root.add(this.obj); this.hits = []; this.cols = []; this.mats = []; this.dist = Math.round(LINE - o.z); this.dirty = true; }
  mat(m) { this.mats.push(m); return m; }
  mesh(g, m, x = 0, y = 0, z = 0, p = this.obj) { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; p.add(q); return q; }
  col(o) { const c = this.R.physics.addDynamic({ x: 0, y: 0, z: 0, hx: .1, hy: .1, hz: .008, a: 0, mat: 'paper', walk: true, see: true, target: this, ...o }); this.cols.push(c); return c; }
  place(c, x, y, z, a = 0) { c.x = x; c.y = y; c.z = z; c.a = a; this.R.physics.updateDynamic(c); }
  light(p) { const a = this._a ??= amb6(); this.R.level.ambient(clamp(p.x, X0 + .2, X1 - .2), clamp(p.y, .4, 3.3), clamp(p.z, .8, Z1 - .5), a); for (const m of this.mats) a.forEach((v, i) => m.userData.amb[i].copy(v)); this.dirty = false; }
  // Лист или пластина с собственной картинкой
  face(w, h, draw, o = {}) { const [c, g] = canvas(Math.round(w * PX), Math.round(h * PX)); this.cv = c; this.g2 = g; this.draw = draw; this.tex = texture(c); this.fw = w; this.fh = h; draw(g, c.width, c.height); return this.mat(patch(new THREE.MeshStandardMaterial({ map: this.tex, roughness: o.r ?? .93, metalness: o.m ?? 0, alphaTest: .5, side: THREE.DoubleSide }), 'amb')); }
  mark(u, v, fn, r) { const x = u * this.cv.width, y = v * this.cv.height; fn(this.g2, x, y, r * PX); this.tex.needsUpdate = true; this.hits.push({ u, v }); this.last = { u, v }; this.R.show(this); }
  clear() { this.hits = []; this.last = null; if (this.cv) { this.g2.clearRect(0, 0, this.cv.width, this.cv.height); this.draw(this.g2, this.cv.width, this.cv.height); this.tex.needsUpdate = true; } }
  update() { }
}
/* ---------- бумага: висит, едет или поворачивается ---------- */
const local = V(), BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
class Sheet extends Target {
  constructor(R, o, name) {
    super(R, o, name); this.sw = new Spring(26, 1.5); this.tilt = new Spring(16, 1.3); this.x = o.x ?? o.a; this.dir = 1; this.wait = rand(.4, 1.2); this.v = 0; this.ang = 0; const m = this.face(SHEET_W, SHEET_H, (g, w, h) => drawSheet(g, w, h, o.t)); const st = this.mat(material('metaldark', 'amb')); this.y = o.stand ? 1.72 : 1.86;
    this.hang = new THREE.Group(); this.hang.position.y = this.y; this.obj.add(this.hang); this.sheet = this.mesh(new THREE.PlaneGeometry(SHEET_W, SHEET_H), m, 0, -SHEET_H / 2 - .012, 0, this.hang); this.mesh(BOX(SHEET_W + .05, .035, .022), st, 0, 0, 0, this.hang);
    if (o.stand || o.turn) { for (const s of o.turn ? [0] : [-1, 1]) this.mesh(BOX(.03, this.y, .03), o.turn ? st : this.mat(material('planks', 'amb')), s * (SHEET_W / 2 + .03), this.y / 2, .028); this.mesh(BOX(o.turn ? .22 : .7, .03, .4), st, 0, .015, 0); }
    else for (const s of [-1, 1]) this.mesh(BOX(.006, RH - .2 - this.y, .006), st, s * .2, (RH - .2 + this.y) / 2, 0);
    if (o.a !== undefined) { const rail = new THREE.Mesh(BOX(o.b - o.a + .7, .05, .05), this.rm = this.mat(material('metaldark', 'amb'))); rail.position.set((o.a + o.b) / 2, RH - .2, o.z); R.root.add(rail); this.cart = this.mesh(BOX(.5, .07, .09), st, 0, RH - .2, 0); }
    this.c = this.col({ hx: SHEET_W / 2, hy: SHEET_H / 2 }); if (o.turn) { this.ang = this.want = PI / 2; this.wait = rand(.5, 3); }
  }
  hit(p, n, dir, G) {
    local.copy(p); this.sheet.worldToLocal(local); const u = local.x / this.fw + .5, v = .5 - local.y / this.fh; if (u < 0 || u > 1 || v < 0 || v > 1) return;
    this.sw.kick(-Math.sign(dir.z || -1) * (this.o.stand || this.o.turn ? .25 : rand(.9, 1.5))); this.mark(u, v, punch, .0042); G.audio.play('paper', p, .9, { ref: 1.6, send: .5 }); G.particles.impact('paper', p, dir, .6);
  }
  update(dt, G) {
    const o = this.o; let move = false; if (o.a !== undefined) {
      if (this.wait > 0) { this.wait -= dt; this.v = damp(this.v, 0, 7, dt); if (this.wait <= 0) this.spd = o.v * rand(.8, 1.25); } else { const goal = this.dir > 0 ? o.b : o.a, left = Math.abs(goal - this.x), v0 = this.v; this.v = damp(this.v, this.dir * Math.min(this.spd, .25 + left * 2.4), 3.4, dt); this.tilt.kick(-(this.v - v0) * 1.5); if (left < .04) { this.dir *= -1; this.wait = rand(.35, 2.1); } }
      this.x += this.v * dt; move = Math.abs(this.v) > .002; this.motor = (this.motor ?? 0) - Math.abs(this.v) * dt; if (this.motor < 0) { this.motor = .42; G.audio.play('rail', V(this.x, RH - .2, o.z), .35 + Math.abs(this.v) * .12, { ref: 2.2, send: .4 }); }
    }
    if (o.turn) { this.wait -= dt; if (this.wait <= 0) { const show = this.want !== 0; this.want = show ? 0 : PI / 2; this.wait = show ? rand(1.3, 2.6) : rand(1.6, 5); G.audio.play('selector', V(o.x, 1.2, o.z), 2.4, { ref: 2.5, send: .5 }); } const a = this.ang; this.ang = damp(this.ang, this.want, 17, dt); move = Math.abs(a - this.ang) > .0004; this.hang.rotation.y = this.ang; }
    const s = this.sw, t = this.tilt; s.update(dt); t.update(dt); this.hang.rotation.x = s.x * .16; this.hang.rotation.z = t.x * .16; this.obj.position.set(this.x, 0, o.z); const still = !move && Math.abs(s.v) + Math.abs(t.v) < .02; if (still && this.still && !this.dirty) return; this.still = still; this.obj.updateMatrixWorld(true);
    local.set(0, 0, 0); this.sheet.localToWorld(local); this.place(this.c, local.x, local.y, local.z, this.ang); if (this.dirty || (o.a !== undefined && (this.lt = (this.lt ?? 0) + dt) > .12)) { this.lt = 0; this.light(local); if (this.rm) for (let i = 0; i < 6; i++) this.rm.userData.amb[i].copy(this._a[i]); }
  }
}
/* ---------- стальные попперы: падают от попадания ---------- */
class Popper extends Target {
  constructor(R, o, name) {
    super(R, o, name); const s = new THREE.Shape(); s.moveTo(-.075, 0); s.lineTo(-.10, .36); s.quadraticCurveTo(-.05, .44, -.06, .49); s.absarc(0, .60, .125, PI + .95, -.95, true); s.quadraticCurveTo(.05, .44, .10, .36); s.lineTo(.075, 0); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: true, bevelSize: .002, bevelThickness: .002, bevelSegments: 1, curveSegments: 14 }), P = g.attributes.position, U = g.attributes.uv; this.w = .28; this.h = .74; for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / this.w + .5, P.getY(i) / this.h);
    const m = this.face(this.w, this.h, (q, w, h) => { q.fillStyle = '#c9ccc8'; q.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { q.fillStyle = `rgba(${rand() < .4 ? '110,70,45' : '90,92,94'},${rand(.05, .22)})`; q.fillRect(rand(w), rand(h), rand(2, 16), rand(1, 5)); } }, { r: .55, m: .35 }); this.piv = new THREE.Group(); this.piv.position.set(0, .06, 0); this.obj.add(this.piv); this.mesh(g, m, 0, 0, -.006, this.piv); const st = this.mat(material('metaldark', 'amb')); this.mesh(BOX(.34, .05, .5), st, 0, .025, -.12); this.mesh(BOX(.2, .09, .05), st, 0, .06, .05); this.obj.position.set(o.x, 0, o.z); this.a = 0; this.av = 0;
    this.c1 = this.col({ hx: .092, hy: .22, hz: .008, mat: 'steel' }); this.c2 = this.col({ hx: .112, hy: .112, hz: .008, mat: 'steel' }); this.place(this.c1, o.x, .28, o.z); this.place(this.c2, o.x, .66, o.z);
  }
  hit(p, n, dir, G) { this.mark(clamp((p.x - this.o.x) / this.w + .5, 0, 1), clamp(1 - (p.y - .06) / this.h, 0, 1), splat, .012); G.particles.impact('spark', p, n); G.audio.play('gong', p, .8, { ref: 4, send: .7, rate: rand(1.25, 1.35) }); G.audio.play('hit_spark', p, .6, { ref: 2.5 }); if (!this.down) { this.down = true; this.av = -1.5 - (p.y - .1) * 2.2; for (const c of this.cols) c.off = true; } }
  clear() { super.clear(); this.up = this.down; this.down = false; }
  update(dt, G) {
    if (this.dirty) this.light(V(this.o.x, .5, this.o.z)); if (this.up) { this.a = Math.min(0, this.a + dt * 2.6); if (this.a === 0) { this.up = false; for (const c of this.cols) c.off = false; G.audio.play('latch', V(this.o.x, .3, this.o.z), .8, { ref: 2.5 }); } }
    else if (this.down && (this.a > -PI / 2 || Math.abs(this.av) > .05)) { this.av -= Math.sin(-this.a + .06) * 13 * dt; this.a += this.av * dt; if (this.a < -PI / 2) { this.a = -PI / 2; if (this.av < -1) G.audio.play('gundrop', V(this.o.x, .1, this.o.z - .4), 1.4, { ref: 3, send: .7 }); this.av = Math.abs(this.av) * .22; if (this.av < .5) this.av = 0; } } else return; this.piv.rotation.x = this.a;
  }
}
/* ---------- гонги на цепях ---------- */
class Gong extends Target {
  constructor(R, o, name) {
    super(R, o, name); const r = o.r, g = new THREE.CylinderGeometry(r, r, .014, 40), U = g.attributes.uv, P = g.attributes.position; for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / r / 2 + .5, .5 - P.getZ(i) / r / 2); g.rotateX(PI / 2); const m = this.face(r * 2, r * 2, (q, w) => { q.fillStyle = '#d5d2c4'; q.fillRect(0, 0, w, w); q.fillStyle = '#a5382c'; q.beginPath(); q.arc(w / 2, w / 2, w * .2, 0, 7); q.fill(); }, { r: .5, m: .3 }); this.top = 1.75; this.L = .42 + r; this.piv = new THREE.Group(); this.piv.position.set(0, this.top, 0); this.obj.add(this.piv);
    this.plate = this.mesh(g, m, 0, -this.L, 0, this.piv); const st = this.mat(material('metaldark', 'amb')); for (const s of [-1, 1]) this.mesh(BOX(.008, this.L - r * .7, .008), st, s * r * .55, -(this.L - r * .7) / 2, 0, this.piv); this.obj.position.set(o.x, 0, o.z); this.sw = new Spring(9.8 / this.L, .35); this.tw = new Spring(14, .5); this.c = this.col({ hx: r * .9, hy: r * .9, hz: .01, mat: 'steel' });
  }
  hit(p, n, dir, G) { const r = this.o.r, x = (p.x - this.o.x) / r, y = (p.y - (this.top - this.L)) / r; if (x * x + y * y > 1.02) return; this.mark(x / 2 + .5, .5 - y / 2, splat, .013); this.sw.kick(-.028 / (r * r + .02)); this.tw.kick(x * 3); G.particles.impact('spark', p, n); G.audio.play('gong', p, 1.3, { ref: 7, send: .8, rate: .62 + .11 / r * .5, exact: true }); }
  update(dt) { this.piv.rotation.x = clamp(this.sw.update(dt), -1.1, 1.1); this.plate.rotation.y = this.tw.update(dt) * .2; if (this.dirty) this.light(V(this.o.x, 1.2, this.o.z)); const s = this.piv.rotation.x; this.place(this.c, this.o.x, this.top - Math.cos(s) * this.L, this.o.z - Math.sin(s) * this.L); }
}
/* ---------- бутылки ---------- */
const PROF = [[.001, .002], [.034, .002], [.036, .015], [.036, .16], [.03, .19], [.0135, .225], [.0125, .28], [.015, .282], [.015, .296], [.001, .297]].map(a => new THREE.Vector2(...a));
class Bottle extends Target {
  constructor(R, o, name) { super(R, o, name); this.b = this.mesh(R.bg ??= new THREE.LatheGeometry(PROF, 12), this.mat(material(rand() < .6 ? 'glassg' : 'glassb', 'amb')), o.x, o.y, o.z + rand(-.08, .08)); this.c = this.col({ hx: .034, hy: .145, hz: .034, mat: 'glass' }); this.place(this.c, o.x, o.y + .15, this.b.position.z); }
  hit(p, n, dir, G) { this.b.visible = false; this.c.off = true; for (const [q, k] of [[n, 1], [dir, 1.3], [V(0, 1, 0), 1]]) G.particles.impact('glass', p, q, k); G.audio.play('glass', p, 1, { ref: 2.6, send: .6 }); this.hits.push(1); this.R.show(this); }
  clear() { super.clear(); this.b.visible = true; this.c.off = false; }
  update() { if (this.dirty) this.light(this.b.position); }
}
export class Range {
  constructor(game, level, physics) {
    Object.assign(this, { g: game, level, physics }); this.root = new THREE.Group(); level.zone('range').add(this.root); this.list = []; const add = (C, A, name, x = {}) => A.forEach(o => this.list.push(new C(this, { ...o, ...x }, name)));
    add(Sheet, SHEETS, 'Мишень'); add(Sheet, MOVERS, 'Движущаяся'); add(Sheet, TURNERS, 'Поворотная', { turn: true }); add(Popper, STEEL, 'Поппер'); add(Gong, GONGS, 'Гонг'); add(Bottle, BOTTLES, 'Бутылка'); this.mode = 0; this._signs(); this._screens(); this.show(null);
  }
  get spawn() { return SPAWN; }
  get bounds() { return BOUNDS; }
  /* --- таблички: дистанции на стенах, номера галерей, подсказки по клавишам --- */
  _label(w, h, draw, x, y, z, ry, k = 420) { const [c, g] = canvas(Math.round(w * k), Math.round(h * k)); draw(g, c.width, c.height); const m = patch(new THREE.MeshStandardMaterial({ map: texture(c), roughness: .85, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 }), 'amb'), q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(x, y, z); q.rotation.y = ry; q.receiveShadow = true; this.root.add(q); (this.signs ??= []).push([q, m]); return q; }
  _signs() {
    const F = '"Segoe UI", "Arial Narrow", sans-serif', num = t => (g, w, h) => { g.fillStyle = 'rgba(214,206,180,.86)'; g.font = `700 ${h * .82}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h * .54); };
    for (let d = 5; d <= 45; d += 5) for (const [x, r] of [[X0 + .012, PI / 2], [X1 - .012, -PI / 2]]) this._label(1.1, .5, num(d + ' м'), x, 1.95, LINE - d + (Math.abs((LINE - d) % 8) < .6 ? .7 : 0), r, 200);
    LANES.forEach((x, i) => this._label(.34, .34, (g, w, h) => { g.fillStyle = '#c9c3b0'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d1f20'; g.font = `800 ${h * .8}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, w / 2, h * .54); }, x, 2.42, LINE - .22, 0));
    const board = (rows, title) => (g, w, h) => { g.fillStyle = '#cdc7b4'; g.fillRect(0, 0, w, h); g.strokeStyle = '#26292a'; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#9c2f24'; g.fillRect(10, 10, w - 20, 78); g.fillStyle = '#efe9d8'; g.font = `800 46px ${F}`; g.textAlign = 'center'; g.fillText(title, w / 2, 66); g.textAlign = 'left'; rows.forEach(([k, t], i) => { const y = 148 + i * 66; g.fillStyle = '#26292a'; const kw = Math.max(54, k.length * 25 + 22); g.fillRect(34, y - 40, kw, 52); g.fillStyle = '#efe9d8'; g.font = `700 34px ${F}`; g.textAlign = 'center'; g.fillText(k, 34 + kw / 2, y - 2); g.textAlign = 'left'; g.fillStyle = '#26292a'; g.font = `600 35px ${F}`; g.fillText(t, 34 + kw + 20, y); }); };
    const rules = board([['X', 'новые мишени'], ['F', 'у верстака: оружие и обвес'], ['F', 'у рубильника: свет'], ['1 2 3', 'оружие, пистолет, нож'], ['4', 'гранаты: ЛКМ дальше, ПКМ ближе'], ['L  T', 'лазер, фонарь']], 'ПОЛИГОН'); this._label(1.5, 1.28, rules, X0 + .02, 1.72, 53.0, PI / 2); this._label(1.5, 1.12, rules, 107.02, 1.62, LINE - .30, 0).visible = false;
    const small = (k, t) => (g, w, h) => { g.fillStyle = '#cdc7b4'; g.fillRect(0, 0, w, h); g.fillStyle = '#26292a'; g.fillRect(12, 12, h - 24, h - 24); g.fillStyle = '#efe9d8'; g.font = `800 ${h * .56}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k, h / 2, h * .54); g.fillStyle = '#26292a'; g.font = `700 ${h * .42}px ${F}`; g.textAlign = 'left'; g.fillText(t, h + 6, h * .54); };
    this._label(.92, .2, small('F', 'СНАРЯЖЕНИЕ'), 111.6, 2.62, Z1 - .05, PI); this._label(.52, .16, small('F', 'СВЕТ'), SWITCH.x, 1.62, Z1 - .012, PI); for (const x of LANES) this._label(.62, .12, small('X', 'НОВЫЕ МИШЕНИ'), x, .80, LINE - .155, 0);
    const box = new THREE.Mesh(BOX(.16, .24, .08), material('plasticgrey', 'amb')); box.position.set(SWITCH.x, 1.36, Z1 - .04); this.lever = new THREE.Mesh(BOX(.03, .12, .04), material('paintred', 'amb')); this.lever.position.set(SWITCH.x, 1.36, Z1 - .10); this.root.add(box, this.lever); this.signs.push([box, box.material], [this.lever, this.lever.material]);
  }
  /* --- экран у рубежа: последняя поражённая мишень крупно --- */
  _screens() {
    const [c, g] = canvas(384, 512); this.sc = c; this.sg = g; this.st = texture(c); this.st.generateMipmaps = true; const m = this.sm = new THREE.ShaderMaterial({ uniforms: { uExpT: shared.uExpT, t: { value: this.st }, k: { value: .16 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: HDR_DECL + `varying vec2 u; uniform sampler2D t; uniform float k; void main(){ vec3 c = texture2D(t, u).rgb; c *= .92 + .08 * sin(u.y * 900.); gl_FragColor = vec4(c * k + .0012, 1.); ${HDR_ENCODE} }` }), S = (x, y, z, ry, rx, w) => { const o = new THREE.Group(), a = new THREE.Mesh(BOX(w + .03, w * 4 / 3 + .03, .03), material('plasticblack', 'amb')), b = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 4 / 3), m); b.position.z = .0162; o.add(a, b); o.position.set(x, y, z); o.rotation.set(rx, ry, 0, 'YXZ'); this.root.add(o); this.signs.push([o, a.material]); return o; };
    for (const x of LANES) S(x + .70, 1.19, LINE - .02, -.32, -.22, .24); const o = S(108.15, 1.36, LINE - .1, .25, -.1, .36), leg = new THREE.Mesh(BOX(.05, 1.2, .05), material('metaldark', 'amb')); leg.position.set(108.15, .6, LINE - .13); this.root.add(leg); this.signs.push([leg, leg.material]);
  }
  show(T) {
    const g = this.sg, w = 384, h = 512, F = '"Segoe UI", sans-serif'; g.fillStyle = '#0b1112'; g.fillRect(0, 0, w, h); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#9fd9c0'; g.font = `600 27px ${F}`; if (!T) { g.fillText('Полигон', 20, 44); g.fillStyle = '#6e8f84'; g.font = `400 23px ${F}`; g.fillText('Здесь появится мишень,', 20, 250); g.fillText('в которую вы попали.', 20, 282); this.st.needsUpdate = true; return; }
    g.fillText(T.name, 20, 40); g.textAlign = 'right'; g.fillText(T.dist + ' м', w - 20, 40); const y0 = 56, H0 = 366; if (T.cv) { const k = Math.min((w - 40) / T.cv.width, H0 / T.cv.height), W = T.cv.width * k, H = T.cv.height * k, x = (w - W) / 2, y = y0 + (H0 - H) / 2; g.fillStyle = '#050707'; g.fillRect(x, y, W, H); g.drawImage(T.cv, x, y, W, H); if (T.last) { g.strokeStyle = '#ff5a3c'; g.lineWidth = 3; g.beginPath(); g.arc(x + T.last.u * W, y + T.last.v * H, 13, 0, 7); g.stroke(); } } else { g.textAlign = 'center'; g.font = `600 40px ${F}`; g.fillText('Разбита', w / 2, 260); }
    g.fillStyle = '#9fd9c0'; g.font = `600 25px ${F}`; g.textAlign = 'left'; g.fillText('Попаданий: ' + T.hits.length, 20, 462); if (T.hits.length > 1 && T.cv && T instanceof Sheet) { let s = 0; for (const a of T.hits) for (const b of T.hits) s = Math.max(s, Math.hypot((a.u - b.u) * T.fw, (a.v - b.v) * T.fh)); g.fillText('Разброс: ' + (s * 100).toFixed(1).replace('.', ',') + ' см', 20, 494); } this.st.needsUpdate = true;
  }
  reset(quiet) { for (const t of this.list) t.clear(); this.show(null); if (!quiet) { this.g.audio.play('click', null, 2); this.g.audio.play('rail', V(107, 3, 30), 1.4, { ref: 8, send: .8 }); } }
  lights(mode) { this.mode = mode; for (const l of this.level.lampState) l.on = LIGHTS[mode].includes(l.ch); this.level.updateLamps(0, this.g.time); this.lever.rotation.x = [-.5, 0, .5][mode]; this.relight(); }
  relight() { for (const t of this.list) t.dirty = true; for (const [o, m] of this.signs) { const p = o.position; this.level.ambient(clamp(p.x, X0 + .25, X1 - .25), clamp(p.y, .4, 3.2), clamp(p.z, .8, Z1 - .35), m.userData.amb); } this.g._relit = true; }
  // F: верстак или рубильник. Возвращает true, если действие нашлось
  // Что под рукой: выключатель или стол со снаряжением
  near(P) { const at = (q, r) => { const x = q.x - P.eye.x, z = q.z - P.eye.z, l = Math.hypot(x, z); return l < r && (x * P.dir.x + z * P.dir.z) / (l || 1) > .35; }; return at(SWITCH, 1.7) ? 'light' : at(BENCH, 2.1) ? 'bench' : null; }
  use(P) {
    const u = this.near(P); if (u === 'light') { this.g.weapon.reachTo(V(SWITCH.x, SWITCH.y, SWITCH.z - .08)); this.lights((this.mode + 1) % 3); this.g.audio.play('latch', V(SWITCH.x, SWITCH.y, SWITCH.z), 1.6); this.g.audio.play('click', null, 1.4); return true; } if (u) { this.g.onArmory?.(); return true; } return false;
  }
  update(dt, input) {
    const G = this.g; for (const t of this.list) t.update(dt, G); for (const c of Object.values(G.weapon.list)) if (!c.c.melee) while (c.spares.length < 4) c.spares.push(c.c.mag); if (input?.hit('KeyX')) this.reset();
  }
}
