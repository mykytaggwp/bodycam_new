// КАПЛИ НА ОБЪЕКТИВЕ: дождь попадает на стекло нагрудной камеры, капли сливаются, сползают рывками, оставляют след и высыхают под крышей.
// Крупные капли считаются на процессоре и рисуются прямоугольниками, мелкая морось собирается в шейдере. Пока стекло сухое, проход не выполняется.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, rand } from '../util.js';
import { shared } from '../materials.js';
import { roomAt } from '../level/layout.js';
const R = CONFIG.rain, MAX = 160, T = v => ({ value: v });
export class LensRain {
  constructor() { this.list = []; this.film = []; this.asp = 1.78; this.reset(); }
  reset() { this.list.length = this.film.length = 0; this.wet = this.gear = this.t = this.wait = 0; this.out = false; this.look = 1; this.step = 0; this.air = 0; shared.uGear.value = 0; }
  get on() { return this.look > 0 && (this.wet > .004 || this.list.length > 0); }
  // Место на стекле: чаще по краям, в середине только мелочь. Единица длины — высота кадра, ноль в центре
  _land(r) { for (let i = 0; i < 8; i++) { const x = rand(-.5, .5) * this.asp, y = rand(-.5, .5), q = Math.hypot(x / this.asp, y) * 2; if (q < (r > .010 ? .62 : .30) || Math.random() > .10 + q * q * .8) continue; this._add(x, y, r); return; } }
  _add(x, y, r, kept) { if (this.list.length >= MAX - 40) return; for (const d of this.list) if (Math.hypot(d.x - x, d.y - y) < (d.r + r) * .9) { d.r = Math.min(.038, Math.cbrt(d.r ** 3 + r ** 3)); d.x += (x - d.x) * .2; return; } this.list.push({ x, y, r, s: Math.random(), k: kept ? 1 : 0, dry: Math.random() < .22 ? rand(.25, .45) : rand(.7, 1.5), crit: rand(.0135, .022), wait: rand(.3, 3), go: 0, v: 0, e: rand(.04, .22), w: rand(9) }); }
  // Встряска: часть капель срывается вниз, часть слетает
  _shake(k) { for (let i = this.list.length - 1; i >= 0; i--) { const d = this.list[i]; if (d.r < .007) continue; if (Math.random() < k * .30) this.list.splice(i, 1); else if (Math.random() < k && this._free(d)) { d.go = rand(.15, .5); d.v = d.vt = rand(.2, .5) * k; d.film = null; } } this.wet *= 1 - k * .12; }
  _free(d) { return Math.abs(d.x) > this.asp * .20 || d.y < -.22; }   // по середине кадра крупные капли не ползут
  update(dt, g) {
    const P = g.player, e = g.env, L = R.lens, play = g.state === 'play' || g.state === 'ending'; if (g.post) g.post.drops = this; if (g.range || !play) { if (this.wet || this.list.length || this.gear) this.reset(); return; }
    if ((this.wait -= dt) < 0) { this.wait = .12; const o = P.eye; this.out = !!e?.rain && !roomAt(o.x, o.y - .4, o.z) && !g.physics.ray(o.x, o.y, o.z, 0, 1, 0, 9, c => c.mat === 'glass'); }
    const f = this.out ? clamp(.62 + P.dir.y * 1.7 + P.speed * .06, .12, 2) : 0, z = g.weapon.zoom ?? 1; this.look = g.scope?.on ? 0 : clamp(1.30 - .30 * z, .2, 1);   // под прицелом с увеличением капли бледнее; камера под дверь своя, сухая
    if (f) { const eq = clamp(.42 + f * .4, .35, 1); this.wet += (eq - this.wet) * (1 - Math.exp(-dt * (.4 + f) / L.fill)); this.t += dt; if (Math.random() < dt * f * L.rate && this.list.length < L.drops * (.5 + .5 * eq)) this._land(L.size[0] + (L.size[1] - L.size[0]) * Math.pow(Math.random(), 2.6)); } else this.wet = Math.max(0, this.wet - dt / L.dry);
    const G = R.gear; this.gear = f ? Math.min(1, this.gear + dt / G.fill) : Math.max(0, this.gear - dt / G.dry); shared.uGear.value = this.gear;
    const st = Math.floor(P.stepPhase / Math.PI); if (st !== this.step) { this.step = st; if (P.fast && P.speed > 2.8) this._shake(.10); } if (P.air) this.air = -(P.vy1 ?? 0); else if (this.air) { if (this.air > 1.5) this._shake(clamp(this.air * .12, .2, .7)); this.air = 0; }
    for (const q of this.film) q.a -= dt / q.life; this.film = this.film.filter(q => q.a > 0); if (!this.list.length) return;
    const K = this.list, loss = (f ? .15 : 1) * dt * .026 / L.dry; for (let i = K.length - 1; i >= 0; i--) {
      const d = K[i]; d.k = Math.min(1, d.k + dt * 14); d.r -= loss * d.dry; if (d.r < .0016) { K.splice(i, 1); continue; }
      if (d.go > 0) { // сползает: рывок, потом стоит
        d.go -= dt; d.v += ((d.go > .08 ? d.vt ?? d.v : 0) - d.v) * (1 - Math.exp(-dt * 16)); const s = d.v * dt; d.y -= s; d.x += Math.sin(d.y * 31 + d.w) * s * .22; d.e += (.55 - d.e) * (1 - Math.exp(-dt * 6)); d.r *= 1 - s * .9; d.film ??= this._trail(d); d.film.x1 = d.x; d.film.y1 = d.y;
        if ((d.bead = (d.bead ?? .03) - s) < 0) { d.bead = rand(.018, .07); if (this.list.length < MAX - 50) K.push({ x: d.x + rand(-.4, .4) * d.r, y: d.y + d.r * 1.3, r: d.r * rand(.14, .34), s: Math.random(), k: 1, dry: rand(1.2, 2.6), crit: 1, wait: 9, go: 0, v: 0, e: rand(.1, .5), w: 0 }); }
        for (let j = K.length - 1; j >= 0; j--) { const q = K[j]; if (q === d || q.y > d.y || Math.hypot(q.x - d.x, q.y - d.y) > (q.r + d.r) * .85) continue; d.r = Math.min(.038, Math.cbrt(d.r ** 3 + q.r ** 3)); K.splice(j, 1); if (j < i) i--; }
        if (d.y < -.5 - d.r * 1.6) { const n = K.indexOf(d); if (n >= 0) K.splice(n, 1); continue; } if (d.go <= 0) { d.wait = rand(.2, 1.6); d.film = null; d.v = 0; }
      } else { d.e += (.16 - d.e) * dt * .8; if (d.r > d.crit && (d.wait -= dt) < 0 && this._free(d)) { d.go = rand(.2, 1.3); d.vt = rand(.03, .20) * (d.r / .02); } }
    }
  }
  _trail(d) { const q = { x0: d.x, y0: d.y, x1: d.x, y1: d.y, w: d.r * .72, a: 1, life: rand(2, 4.2), s: d.s }; if (this.film.length > 30) this.film.shift(); this.film.push(q); return q; }
  /* ---------- рисование ---------- */
  _build(mat, HF) {
    const RT = () => new THREE.WebGLRenderTarget(4, 4, { ...HF, type: THREE.UnsignedByteType }); this.sm = RT(); this.rt = RT(); const U = this.U = { t: T(null), tS: T(null), asp: T(1.78), wet: T(0), rt: T(0), look: T(1), px: T(new THREE.Vector2()) };
    this.mSm = mat('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.); for(int y=0;y<4;y++) for(int x=0;x<4;x++) c += texture2D(t, vUv + (vec2(x,y)-1.5)*.25*px).rgb; gl_FragColor = vec4(c/16., 1.); }', U);
    // весь кадр: копия, лёгкая муть по краям и морось. Клетка живёт несколько секунд, время идёт только под дождём, поэтому внутри новых капель нет
    const BL = `const float BL = ${R.lens.blur.toFixed(5)}; `; this.mAll = mat(BL + `uniform sampler2D t, tS; uniform float asp, wet, rt, look; void main(){ vec3 c = texture2D(t, vUv).rgb; vec2 p = (vUv-.5)*vec2(asp,1.); float q = length((vUv-.5)*2.), ed = smoothstep(.35, 1.25, q); c = mix(c, texture2D(tS, vUv).rgb, wet*look*(.04 + .22*ed));
      for(int i=0;i<2;i++){ float S = i==0 ? 27. : 61.; vec2 g = p*S + float(i)*7.3, id = floor(g), f = fract(g)-.5; float h = hash(id+3.1), ph = rt*(.07+.05*h) + hash(id+17.7), ep = floor(ph); ph -= ep; id += ep*13.; float n = hash(id+41.3), k = clamp((wet*mix(.16, .80, ed) - n)*7., 0., 1.)*smoothstep(0., .02, ph)*smoothstep(1., .72, ph); if(k <= .01) continue;
        float r = (.13 + .27*hash(id+5.9)*hash(id+77.))*(.45+.55*k), so = clamp(BL*S/r, .3, 1.), ct = 1. - .55*so; vec2 o = (vec2(hash(id+11.), hash(id+23.))-.5)*(1.-2.*r)*.8, v = (f-o)/r; v.y *= .78 + .16*h; v.x += .18*(h-.5)*v.y; float d = length(v); if(d > 1.) continue; vec2 u = vUv - v*vec2(1./asp,1.)*(.07+.10*d); vec3 s = texture2D(tS, clamp(u, .01, .99)).rgb; s = s*(1. + ct*(.14 - .75*d*d)) + ct*.16*luma(s)*smoothstep(.6, .0, length(v-vec2(-.25,.35))); c = mix(c, s, smoothstep(1., 1.-so, d)*k*look*(i==0 ? .85 : .65)); }
      gl_FragColor = vec4(c, 1.); }`, U);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const k of ['iA', 'iB']) { const a = this[k] = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = 0; this.geo = g;
    // крупная капля: перевёрнутая размытая картинка, тёмный ободок, блик. Плёнка следа: узкая полоска, сдвигает изображение вбок
    const m = mat(BL + `uniform sampler2D tS; uniform float asp; varying vec2 vP, vC; varying vec4 vB; void main(){ vec3 c; float a; vec2 k = vec2(1./asp, 1.);
      if(vB.z > .5){ float w = 1. + .22*sin(vP.y*7. + vB.x*50.), x = vP.x*1.2/w, y = vP.y*.5+.5; a = smoothstep(1., .55, abs(x))*smoothstep(0., .12, y)*smoothstep(1., .45 + .5*vB.y, y); c = texture2D(tS, vUv + vec2(-x*.020, .012)*k).rgb*(1.03 - .20*x*x + .08*x); a *= .60*vB.y*vB.w; }
      else { vec2 p = vP*1.3; float s = vB.x, an = atan(p.y, p.x), rr = 1. + .085*sin(an*2.+s*40.) + .065*sin(an*3.+s*91.) + .03*sin(an*5.+s*17.); p.x *= 1. + vB.w*.55*smoothstep(-.3, 1.1, p.y); vec2 q = p/rr; float d = length(q), so = clamp(BL/vB.z, .14, 1.), ct = 1. - .80*so*so; if(d > 1.22) discard; a = smoothstep(1. + so*.5, 1. - so*.8, d);
        vec2 u = mix(vC, vec2(.5), .30) - q*(.26 + .30*d*d)*k; c = texture2D(tS, clamp(u, .015, .985)).rgb; c = (c + texture2D(tS, clamp(u + vec2(.017, -.024), .015, .985)).rgb + texture2D(tS, clamp(u - vec2(.019, .010), .015, .985)).rgb)/3.; c *= 1. + ct*(.08 - .66*smoothstep(.46 - .2*so, 1.02 + .1*so, d)); c *= 1. + .26*ct*smoothstep(.1, -.75, q.y);
        float L = max(luma(texture2D(tS, vec2(vC.x, min(.96, vC.y+.22))).rgb), luma(texture2D(tS, vC).rgb)); vec2 h = (q - vec2(-.27, .40))*vec2(1., 1.5); c += exp(-dot(h,h)*mix(44., 9., so))*(.04 + .60*L)*mix(1., .35, so); a *= vB.y; }
      gl_FragColor = vec4(c, a); }`, U, { transparent: true });
    m.vertexShader = 'attribute vec4 iA, iB; uniform float asp; varying vec2 vUv, vP, vC; varying vec4 vB; void main(){ vP = position.xy; vB = iB; vec2 d = position.xy*iA.zw; if(iB.z > .5){ vec2 a = iA.zw; float l = length(a)+1e-5; a /= l; d = a*(position.y*(l+iB.z-1.)) + vec2(a.y,-a.x)*position.x*(iB.z-1.); vB.z = 1.; } vC = iA.xy/vec2(asp,1.)+.5; vUv = (iA.xy+d)/vec2(asp,1.)+.5; gl_Position = vec4(vUv*2.-1., 0., 1.); }';
    this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.m.renderOrder = 2;
  }
  // Возвращает кадр с каплями
  render(post) {
    if (!this.U) this._build(post.mat, post.HF); const U = this.U, w = post.w, h = post.h, sh = Math.min(90, h), sw = Math.round(sh * w / h), A = this.iA.array, B = this.iB.array; this.asp = U.asp.value = w / h; if (this.rt.width !== w || this.rt.height !== h) { this.rt.setSize(w, h); this.sm.setSize(sw, sh); }
    let n = 0; const lk = this.look, put = (x, y, a, b, s, al, k, e) => { if (n >= MAX) return; const i = n++ * 4; A[i] = x; A[i + 1] = y; A[i + 2] = a; A[i + 3] = b; B[i] = s; B[i + 1] = al; B[i + 2] = k; B[i + 3] = e; };
    for (const q of this.film) { const dx = (q.x0 - q.x1) / 2, dy = (q.y0 - q.y1) / 2; if (dy > .004) put((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, dx, dy, q.s, q.a, 1 + q.w, lk); }
    for (const d of this.list) { const r = d.r * (.7 + .3 * d.k) * 1.3, q = Math.hypot(d.x / this.asp, d.y) * 2; put(d.x, d.y, r * (1 - d.e * .10), r * (1 + d.e * .55), d.s, .93 * lk * d.k * Math.min(1, d.r / .003) * clamp(.45 + q, .5, 1), r / 1.3, d.e); }
    this.geo.instanceCount = n; for (const a of [this.iA, this.iB]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * 4); a.needsUpdate = true; }
    U.t.value = post.ldr.texture; U.tS.value = this.sm.texture; U.wet.value = this.wet; U.rt.value = this.t % 4000; U.look.value = lk; U.px.value.set(1 / sw, 1 / sh); post._pass(this.mSm, this.sm); post.qs.add(this.m); post._pass(this.mAll, this.rt); post.qs.remove(this.m); return this.rt.texture;
  }
}
