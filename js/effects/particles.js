// ЧАСТИЦЫ: дым, пыль, искры, щепки, штукатурка, кровь, вспышка; гильзы и выпавшие магазины с простой физикой.
import * as THREE from 'three';
import { rand, clamp } from '../util.js';
import { patch, HDR_ENCODE, HDR_ADD, HDR_DECL, ADD, TEX, shared } from '../materials.js';
import { casingGeometry } from '../weapons/models.js';
const MAX = 420;
function atlas() { // 4x2 клетки: 0 дым, 1 мягкая точка, 2 осколок, 3 искра, 4 вспышка-звезда, 5 вспышка-ком, 6 капля, 7 щепка
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), cell = (i, f) => { g.save(); g.beginPath(); g.rect(i % 4 * 256, (i / 4 | 0) * 256, 256, 256); g.clip(); g.translate(i % 4 * 256 + 128, (i / 4 | 0) * 256 + 128); f(); g.restore(); };
  const blob = (x, y, r, a, col = '255,255,255') => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  cell(0, () => { for (let i = 0; i < 46; i++) { const a = rand(6.28), d = Math.sqrt(rand()) * 62; blob(Math.cos(a) * d, Math.sin(a) * d, rand(18, 54), .16); } }); cell(1, () => blob(0, 0, 118, 1));
  cell(2, () => { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28, r = rand(50, 105); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); }); cell(3, () => { g.scale(1, .16); blob(0, 0, 124, 1); blob(0, 0, 80, 1); });
  cell(4, () => { for (let i = 0; i < 9; i++) { g.save(); g.rotate(i / 9 * 6.28 + rand(.4)); const l = rand(60, 126), w = rand(7, 20), q = g.createLinearGradient(0, 0, l, 0); q.addColorStop(0, 'rgba(255,240,210,.95)'); q.addColorStop(.5, 'rgba(255,190,110,.5)'); q.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -w); g.quadraticCurveTo(l * .5, -w * .5, l, 0); g.quadraticCurveTo(l * .5, w * .5, 0, w); g.fill(); g.restore(); } blob(0, 0, 60, 1, '255,244,220'); });
  cell(5, () => { for (let i = 0; i < 22; i++) { const a = rand(6.28), d = rand(52); blob(Math.cos(a) * d, Math.sin(a) * d, rand(20, 62), .3, '255,200,130'); } blob(0, 0, 66, 1, '255,240,214'); }); cell(6, () => { blob(0, 0, 70, 1); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 0, 46, 34, .4, 0, 7); g.fill(); }); cell(7, () => { g.fillStyle = '#fff'; g.rotate(.2); g.beginPath(); g.moveTo(-112, 4); g.lineTo(-20, -20); g.lineTo(110, -6); g.lineTo(30, 16); g.fill(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = 2; return t;
}
class Batch {
  constructor(tex, add) {
    this.n = 0; const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = {}; for (const [k, s] of [['iPos', 4], ['iCol', 4], ['iVel', 4]]) { const b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * s), s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); this.a[k] = b; } g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uExpT: shared.uExpT, t: { value: tex } }, transparent: true, depthWrite: false, ...(add ? ADD : {}), vertexShader: `attribute vec4 iPos,iCol,iVel; varying vec2 vU; varying vec4 vC; varying float vZ;
      void main(){ vec4 c=viewMatrix*vec4(iPos.xyz,1.); float cell=floor(iVel.w), rot=fract(iVel.w)*6.2831853; vec2 p=position.xy; vec3 v=(viewMatrix*vec4(iVel.xyz,0.)).xyz; float sl=length(v.xy);
      if(sl>.0001 && cell>2.5 && cell<3.5){ vec2 d=v.xy/sl; float st=clamp(length(iVel.xyz)*.9,1.,14.); c.xy+=(d*p.x*st+vec2(-d.y,d.x)*p.y)*iPos.w; } else { float s=sin(rot),q=cos(rot); c.xy+=vec2(p.x*q-p.y*s,p.x*s+p.y*q)*iPos.w; }
      vU=(vec2(mod(cell,4.),floor(cell/4.))+(p*.5+.5)*.98+.01)*vec2(.25,.5); vC=iCol; vZ=-c.z; gl_Position=projectionMatrix*c; }`, fragmentShader: HDR_DECL + `uniform sampler2D t; varying vec2 vU; varying vec4 vC; varying float vZ; void main(){ vec4 x=texture2D(t,vU); float f=smoothstep(.06,.4,vZ); gl_FragColor=vec4(${add ? 'x.rgb*vC.rgb*x.a*vC.a*f,1.' : 'vC.rgb,x.a*vC.a*f'}); ${add ? HDR_ADD : HDR_ENCODE} }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 9 : 8; g.instanceCount = 0;
  }
  begin() { this.n = 0; }
  put(x, y, z, s, r, g, b, a, vx, vy, vz, cell, rot) { if (this.n >= MAX) return; const i = this.n++ * 4; const P = this.a.iPos.array, C = this.a.iCol.array, V = this.a.iVel.array; P[i] = x; P[i + 1] = y; P[i + 2] = z; P[i + 3] = s; C[i] = r; C[i + 1] = g; C[i + 2] = b; C[i + 3] = a; V[i] = vx; V[i + 1] = vy; V[i + 2] = vz; V[i + 3] = cell + clamp(rot - Math.floor(rot), 0, .999); }
  end() { this.geo.instanceCount = this.n; for (const k in this.a) { this.a[k].clearUpdateRanges?.(); this.a[k].addUpdateRange?.(0, this.n * 4); this.a[k].needsUpdate = true; } this.mesh.visible = this.n > 0; }
}
// ПЛАМЯ: кадры рассчитаны как струя горячего газа (tools/flash). 0–3 вид вдоль ствола, 4–7 сбоку. iVel: направление ствола
class Fire extends Batch {
  constructor(tex) {
    super(tex, true); const m = this.mesh.material; m.vertexShader = `attribute vec4 iPos,iCol,iVel; varying vec2 vU; varying vec3 vC; varying float vZ;
      void main(){ vec4 c=viewMatrix*vec4(iPos.xyz,1.); float cell=floor(iVel.w), r=fract(iVel.w), k; vec2 p=position.xy; vec3 v=(viewMatrix*vec4(iVel.xyz,0.)).xyz; float s=length(v.xy)/max(length(v),.001);
      if(cell>3.5){ vec2 d=s>.001?v.xy/s:vec2(1.,0.); k=smoothstep(.20,.62,s); c.xy+=(d*(p.x+.70)*max(s,.35)+vec2(-d.y,d.x)*p.y*(r>.5?1.:-1.))*iPos.w; } else { k=1.-.72*smoothstep(.40,.92,s); float a=r*6.2831853, sn=sin(a), q=cos(a); c.xy+=vec2(p.x*q-p.y*sn,p.x*sn+p.y*q)*iPos.w; }
      vU=(vec2(mod(cell,4.),1.-floor(cell/4.))+(p*.5+.5)*.98+.01)*vec2(.25,.5); vC=iCol.rgb*iCol.a*k; vZ=-c.z; gl_Position=projectionMatrix*c; }`;
    m.fragmentShader = HDR_DECL + `uniform sampler2D t; varying vec2 vU; varying vec3 vC; varying float vZ; void main(){ vec3 x=texture2D(t,vU).rgb; gl_FragColor=vec4(x*x*vC*smoothstep(.05,.30,vZ),1.); ${HDR_ADD} }`; this.mesh.renderOrder = 10;
  }
}
// ОСКОЛКИ СТЕКЛА: падают, ложатся на пол и остаются лежать, зубья остаются в раме. По ним хрустят шаги
const SH = 360;
class Shards {
  constructor(scene, particles) {
    this.p = particles; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, .12, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, .6, 1]), 2)); g.setAttribute('airr', new THREE.InstancedBufferAttribute(new Float32Array(SH * 3), 3));
    this.m = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ color: 0xa9c2b8, roughness: .10, metalness: .15, transparent: true, opacity: .62, side: THREE.DoubleSide, depthWrite: false }), 'va'), SH); this.m.frustumCulled = false; this.m.receiveShadow = true; this.m.renderOrder = 2; scene.add(this.m); this.reset();
  }
  reset() { this.i = 0; this.live = []; this.piles = []; const M = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < SH; i++) this.m.setMatrixAt(i, M); this.m.instanceMatrix.needsUpdate = true; this.m.visible = false; }
  _next(p) { const i = this.i; this.i = (this.i + 1) % SH; this.live = this.live.filter(s => s.i !== i); const l = this.p._l(p.x, p.y, p.z), a = this.m.geometry.attributes.airr; a.setXYZ(i, ...l); a.needsUpdate = true; this.m.visible = true; return i; }
  // M: матрица стекла w×h, dir: куда летят осколки, at: место удара
  burst(M, w, h, dir, at) {
    const X = new THREE.Vector3().setFromMatrixColumn(M, 0), Y = new THREE.Vector3().setFromMatrixColumn(M, 1), Z = new THREE.Vector3().setFromMatrixColumn(M, 2), O = new THREE.Vector3().setFromMatrixPosition(M), m = new THREE.Matrix4(), P = (x, y) => O.clone().addScaledVector(X, x).addScaledVector(Y, y);
    for (let i = 0; i < 26; i++) { const x = rand(-.46, .46) * w, y = rand(-.46, .46) * h, p = P(x, y), near = Math.exp(-p.distanceTo(at) * 2.2), s = rand(.4, 1.3) + near * rand(1, 3.2); this.live.push({ i: this._next(p), p, v: new THREE.Vector3(dir.x * s + rand(-.5, .5), rand(-.4, .8) + near, dir.z * s + rand(-.5, .5)), q: new THREE.Quaternion().random(), w: new THREE.Vector3(rand(-9, 9), rand(-9, 9), rand(-9, 9)), s: new THREE.Vector3(rand(.025, .10), rand(.03, .13), 1), rest: 0 }); }
    for (let i = 0; i < 13; i++) { const e = i % 4, t = rand(-.45, .45), H = rand(.04, .17), W = rand(.06, .16), c = e === 0 ? [t * w, -h / 2, X, Y] : e === 1 ? [t * w, h / 2, X, Y.clone().negate()] : e === 2 ? [-w / 2, t * h, Y, X] : [w / 2, t * h, Y, X.clone().negate()], p = P(c[0], c[1]); m.makeBasis(c[2].clone().multiplyScalar(W), c[3].clone().multiplyScalar(H), Z.clone()); m.setPosition(p); this.m.setMatrixAt(this._next(p), m); }
    const f = P(0, 0); for (const k of [.35, 1]) { const x = f.x + dir.x * k, z = f.z + dir.z * k; this.piles.push({ x, z, y: this.p.physics.ground(x, z, f.y - .3) }); } this.m.instanceMatrix.needsUpdate = true;
  }
  crunch(p) { return this.piles.some(q => Math.abs(q.y - p.y) < .5 && Math.hypot(q.x - p.x, q.z - p.z) < .75); }
  update(dt) {
    if (!this.live.length) return; const M = this._M ??= new THREE.Matrix4(), dq = this._dq ??= new THREE.Quaternion(), ax = this._ax ??= new THREE.Vector3(), W = this.p.physics;
    for (let k = this.live.length - 1; k >= 0; k--) { const c = this.live[k]; c.v.y -= 9.8 * dt; const sp = Math.hypot(c.v.x, c.v.z) * dt; if (sp > .003) { const h = W.ray(c.p.x, c.p.y, c.p.z, c.v.x * dt / sp, 0, c.v.z * dt / sp, sp + .01, q => q.mat === 'glass' || q.slab); if (h) { const d = c.v.x * h.nx + c.v.z * h.nz; if (d < 0) { c.v.x -= 1.25 * d * h.nx; c.v.z -= 1.25 * d * h.nz; } } } c.p.addScaledVector(c.v, dt); const g = W.support(c.p.x, c.p.z, c.p.y, .01, .05) + .004; let flat = 0; if (c.p.y < g) { c.p.y = g; if (c.v.y < -1.2 && !c.hit) { c.hit = 1; if (Math.random() < .22) this.p.onShard?.(c.p); } c.v.y = Math.abs(c.v.y) * .18; if (c.v.y < .25) c.v.y = 0; c.v.x *= .45; c.v.z *= .45; c.w.multiplyScalar(.3); flat = 1; c.rest += dt; }
      const w = c.w.length(); if (w > .02) { dq.setFromAxisAngle(ax.copy(c.w).divideScalar(w), w * dt); c.q.premultiply(dq); } if (flat) { ax.set(0, 0, 1).applyQuaternion(c.q); const up = ax.y >= 0 ? 1 : -1, t = (this._t ??= new THREE.Quaternion()).setFromUnitVectors(ax, (this._u ??= new THREE.Vector3()).set(0, up, 0)); dq.identity().slerp(t, 1 - Math.exp(-22 * dt)); c.q.premultiply(dq); } M.compose(c.p, c.q, c.s); this.m.setMatrixAt(c.i, M); if (c.rest > .6) this.live.splice(k, 1); }
    this.m.instanceMatrix.needsUpdate = true;
  }
}
export class Particles {
  constructor(scene, level, lights, physics) {
    this.level = level; this.lights = lights; this.physics = physics; this.list = []; const t = atlas(); this.alpha = new Batch(t, false); this.add = new Batch(t, true); this.fire = new Fire(TEX.flash); this.gain = 1; scene.add(this.alpha.mesh, this.add.mesh, this.fire.mesh); this.tmp = [0, 0, 0]; this.amb = Array.from({ length: 6 }, () => new THREE.Vector3());
    // гильзы
    const g = casingGeometry(), m = patch(new THREE.MeshStandardMaterial({ color: 0xc8a050, metalness: .9, roughness: .32 }), 'va'); this.cas = new THREE.InstancedMesh(g, m, 90); g.setAttribute('airr', new THREE.InstancedBufferAttribute(new Float32Array(270), 3)); this.cas.frustumCulled = false; this.cas.castShadow = true; this.cas.count = 90; this.casings = []; this.ci = 0; const M = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 90; i++) this.cas.setMatrixAt(i, M); scene.add(this.cas); this.scene = scene; this.items = []; this.shards = new Shards(scene, this);
  }
  spawn(o) { if (this.list.length > MAX * .95) this.list.shift(); o.t = 0; o.rot ??= rand(); o.vr ??= 0; o.g ??= 0; o.drag ??= 0; o.grow ??= 0; o.a ??= 1; this.list.push(o); return o; }
  _l(x, y, z) { this.level.ambient(x, y, z, this.amb); let r = 0, g = 0, b = 0; for (const v of this.amb) { r += v.x; g += v.y; b += v.z; } return [r / 6, g / 6, b / 6]; }
  update(dt) {
    const A = this.alpha, D = this.add, F = this.fire; A.begin(); D.begin(); F.begin(); const L = this.tmp;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.t += dt; if (p.t >= p.life) { this.list.splice(i, 1); continue; } const k = p.t / p.life, d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.g * dt; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt; p.size += p.grow * dt * (1 - k * .6);
      if (p.floor !== undefined && p.y < p.floor + .006) { p.y = p.floor + .006; p.vy = Math.abs(p.vy) * .28; if (p.vy < .25) p.vy = 0; p.vx *= .5; p.vz *= .5; p.vr *= .4; }
      if (p.fire) { const f = Math.pow(1 - k, 1.35) * this.gain, c = 1 - k * .5; F.put(p.x, p.y, p.z, p.size, p.r * f, p.gr * f * c, p.b * f * c * c, p.a, p.dx, p.dy, p.dz, p.cell, p.rot); continue; }
      if (p.add) { const f = p.fade ? 1 - k * k : 1 - k; D.put(p.x, p.y, p.z, p.size, p.r * f, p.gr * f, p.b * f, p.a, p.vx * .028, p.vy * .028, p.vz * .028, p.cell, p.rot); continue; }
      if (!p.L || p.lt < p.t) { p.L = this._l(p.x, p.y, p.z); p.lt = p.t + .25; } this.lights.at(p.x, p.y, p.z, L); const e = p.cell === 0 ? .30 : .26, al = p.a * (p.fadeIn ? Math.min(1, p.t / p.fadeIn) : 1) * (p.cell === 0 ? (1 - k) * (1 - k) : k > .75 ? (1 - k) * 4 : 1);
      A.put(p.x, p.y, p.z, p.size, p.r * (L[0] + p.L[0]) * e, p.gr * (L[1] + p.L[1]) * e, p.b * (L[2] + p.L[2]) * e, al, 0, 0, 0, p.cell, p.rot);
    }
    A.end(); D.end(); F.end(); this._casings(dt); this._items(dt); this.shards.update(dt);
  }
  /* ---- готовые эффекты ---- */
  impact(kind, p, n, power = 1) {
    const fl = this.physics.ground(p.x, p.z, p.y), dust = (c, col, s0, a) => { for (let i = 0; i < c; i++) { const sp = rand(.25, 1.7) * power; this.spawn({ cell: 0, x: p.x + n.x * .02, y: p.y + n.y * .02, z: p.z + n.z * .02, vx: n.x * sp + rand(-.35, .35), vy: n.y * sp + rand(-.2, .4), vz: n.z * sp + rand(-.35, .35), size: rand(.02, .05), grow: rand(.16, .42) * s0, drag: 3.6, g: -.03, life: rand(.7, 2.0), a: a * rand(.5, 1), r: col[0], gr: col[1], b: col[2], vr: rand(-.1, .1) }); } };
    const bits = (c, col, cell, s, v = 2.6) => { for (let i = 0; i < c; i++) { const sp = rand(.6, v); this.spawn({ cell, x: p.x + n.x * .02, y: p.y + n.y * .02, z: p.z + n.z * .02, vx: n.x * sp + rand(-1, 1), vy: n.y * sp + rand(-.2, 1.7), vz: n.z * sp + rand(-1, 1), size: rand(.3, 1) * s, life: rand(.7, 1.8), g: 9.8, drag: .4, floor: fl, vr: rand(-3, 3), r: col[0], gr: col[1], b: col[2] }); } };
    const spark = (c, k = 1) => { for (let i = 0; i < c; i++) { const sp = rand(2, 9) * k; this.spawn({ cell: 3, add: true, x: p.x, y: p.y, z: p.z, vx: n.x * sp * .6 + rand(-1, 1) * sp * .5, vy: n.y * sp * .6 + rand(-.4, 1) * sp * .5, vz: n.z * sp * .6 + rand(-1, 1) * sp * .5, size: rand(.0022, .0045), life: rand(.12, .5), g: 9, drag: 1.2, floor: fl, r: 5, gr: 2.7, b: 1 }); } };
    switch (kind) {
      case 'dust': dust(7, [.62, .6, .56], 1.1, .5); bits(9, [.5, .48, .44], 2, .011); if (Math.random() < .35) spark(3, .7); break; case 'plaster': dust(9, [.8, .78, .73], 1.35, .55); bits(12, [.75, .73, .68], 2, .012); break;
      case 'wood': dust(4, [.42, .32, .22], .7, .35); bits(12, [.52, .37, .22], 7, .016, 3.2); break; case 'spark': spark(16); dust(2, [.4, .4, .4], .5, .22); break; case 'fabric': dust(6, [.45, .43, .38], .8, .34); bits(5, [.5, .47, .4], 7, .008, 1.6); break;
      case 'glass': bits(18, [.75, .85, .85], 2, .009, 2.8); break; case 'paper': bits(4, [.72, .69, .60], 7, .009, 1.8); break; case 'dirt': dust(6, [.3, .25, .19], 1, .5); bits(10, [.2, .16, .12], 2, .012); break;
      case 'blood': for (let i = 0; i < 9; i++) { const sp = rand(.4, 2.6); this.spawn({ cell: 6, x: p.x, y: p.y, z: p.z, vx: n.x * sp + rand(-.7, .7), vy: n.y * sp + rand(-.3, 1.1), vz: n.z * sp + rand(-.7, .7), size: rand(.004, .012), life: rand(.35, .8), g: 9, drag: .7, floor: fl, r: .32, gr: .015, b: .012 }); } for (let i = 0; i < 3; i++) this.spawn({ cell: 0, x: p.x, y: p.y, z: p.z, vx: n.x * rand(.3, 1.2), vy: rand(-.1, .3), vz: n.z * rand(.3, 1.2), size: .03, grow: rand(.18, .4), drag: 4, life: rand(.25, .5), a: .42, r: .3, gr: .03, b: .025 }); break;
    }
  }
  muzzle(p, d, k = 1, big = true) {
    // каждый выстрел горит по-своему: порох догорает то в стволе, то снаружи
    const h = rand(.55, 1.25), I = 17 * h; this.flame(p, d, .05, rand(.24, .33) * k * (.75 + h * .3), I, 0); this.flame(p, d, 0, rand(.26, .36) * k * (.7 + h * .35), I, 4);
    if (Math.random() < .5) for (let i = 0; i < 4; i++) { const s = rand(4, 13); this.spawn({ cell: 3, add: true, x: p.x, y: p.y, z: p.z, vx: d.x * s + rand(-1, 1), vy: d.y * s + rand(-1, 1), vz: d.z * s + rand(-1, 1), size: .0025, life: rand(.05, .16), g: 6, drag: 3, r: 5, gr: 2.8, b: 1.1 }); }
    for (let i = 0; i < (big ? 3 : 2); i++) { const s = rand(.5, 2.6); this.spawn({ cell: 0, x: p.x + d.x * .04, y: p.y + d.y * .04, z: p.z + d.z * .04, vx: d.x * s + rand(-.2, .2), vy: d.y * s + rand(-.05, .3), vz: d.z * s + rand(-.2, .2), size: rand(.02, .045), grow: rand(.22, .5), drag: 3.4, g: -.12, life: rand(.7, 1.9), a: rand(.12, .24), r: .72, gr: .73, b: .75, vr: rand(-.12, .12) }); }
  }
  // row 0: вид вдоль ствола, 4: сбоку. ball: огненный шар взрыва, одинаков со всех сторон
  flame(p, d, off, size, I, row, life = .046, ball = false, c = [1, 1, 1]) { this.spawn({ cell: row + (Math.random() * 4 | 0), fire: true, x: p.x + d.x * off, y: p.y + d.y * off, z: p.z + d.z * off, vx: d.x * .6, vy: d.y * .6, vz: d.z * .6, dx: ball ? 0 : d.x, dy: ball ? 0 : d.y, dz: ball ? 0 : d.z, size, grow: size * 7, life, r: I * c[0], gr: I * c[1], b: I * c[2] }); }
  wisp(p) { this.spawn({ cell: 0, x: p.x, y: p.y, z: p.z, vx: rand(-.05, .05), vy: rand(.12, .25), vz: rand(-.05, .05), size: .008, grow: .09, drag: .6, g: -.1, life: rand(.7, 1.3), a: .14, r: .7, gr: .72, b: .75, vr: rand(-.2, .2) }); }
  // Осколочный взрыв: вспышка, выброс пыли, искры, обломки, клубы, которые долго оседают
  explosion(p, inn) {
    const fl = this.physics.ground(p.x, p.z, p.y); for (let i = 0; i < 4; i++) this.flame({ x: p.x + rand(-.2, .2), y: p.y + rand(.1, .45), z: p.z + rand(-.2, .2) }, { x: 0, y: 1, z: 0 }, 0, rand(.9, 1.7), 46, 0, rand(.07, .13), true);
    for (let i = 0; i < 46; i++) { const a = rand(6.283), s = rand(5, 19), y = rand(-.1, 1); this.spawn({ cell: 3, add: true, x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * s * (1 - y * .5), vy: y * s * .8, vz: Math.sin(a) * s * (1 - y * .5), size: rand(.003, .007), life: rand(.15, .75), g: 9, drag: 1.5, floor: fl, r: 7, gr: 3.6, b: 1.2 }); }
    for (let i = 0; i < 34; i++) { const a = rand(6.283), s = rand(1.2, 7.5); this.spawn({ cell: 0, x: p.x + rand(-.1, .1), y: p.y + rand(0, .2), z: p.z + rand(-.1, .1), vx: Math.cos(a) * s, vy: rand(.2, 3.6), vz: Math.sin(a) * s, size: rand(.10, .24), grow: rand(.5, 1.0) * (inn ? 1 : 1.25), drag: rand(3.2, 5), g: -.05, life: rand(1.6, inn ? 5.5 : 3.6), a: rand(.35, .75), r: .52, gr: .49, b: .45, vr: rand(-.12, .12) }); }
    for (let i = 0; i < 10; i++) this.spawn({ cell: 0, x: p.x, y: p.y, z: p.z, vx: rand(-.9, .9), vy: rand(1.5, 4.5), vz: rand(-.9, .9), size: rand(.14, .26), grow: rand(.5, .9), drag: 2.6, g: -.25, life: rand(1.4, 3), a: .7, r: .14, gr: .13, b: .12, vr: rand(-.15, .15) });
    for (let i = 0; i < 30; i++) { const a = rand(6.283), s = rand(1.5, 8); this.spawn({ cell: Math.random() < .5 ? 2 : 7, x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * s, vy: rand(1, 6), vz: Math.sin(a) * s, size: rand(.006, .022), life: rand(1, 2.4), g: 9.8, drag: .5, floor: fl, vr: rand(-3, 3), r: .40, gr: .37, b: .33 }); }
  }
  bang(p) {
    for (let i = 0; i < 3; i++) this.flame(p, { x: 0, y: 1, z: 0 }, 0, rand(.8, 1.3), 120, 0, .08, true, [.8, 1.15, 2.1]); for (let i = 0; i < 26; i++) { const a = rand(6.283), s = rand(3, 11), y = rand(-.3, 1); this.spawn({ cell: 3, add: true, x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * s, vy: y * s, vz: Math.sin(a) * s, size: rand(.003, .005), life: rand(.1, .5), g: 7, drag: 2, r: 9, gr: 8, b: 6.5 }); }
    for (let i = 0; i < 16; i++) { const a = rand(6.283), s = rand(.5, 2.6); this.spawn({ cell: 0, x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * s, vy: rand(.1, 1.4), vz: Math.sin(a) * s, size: rand(.07, .16), grow: rand(.35, .7), drag: 3, g: -.1, life: rand(1.4, 3.6), a: rand(.25, .5), r: .82, gr: .83, b: .85, vr: rand(-.15, .15) }); }
  }
  door(p, n) { for (let i = 0; i < 9; i++) this.spawn({ cell: 0, x: p.x + rand(-.4, .4), y: p.y + rand(-.6, .9), z: p.z + rand(-.4, .4), vx: n.x * rand(.8) + rand(-.3, .3), vy: rand(-.2, .3), vz: n.z * rand(.8) + rand(-.3, .3), size: .05, grow: rand(.2, .5), drag: 2.5, life: rand(.9, 2.2), a: .2, r: .6, gr: .57, b: .5 }); }
  /* ---- гильзы ---- */
  casing(p, v, small) { const c = { p: p.clone(), v: v.clone(), q: new THREE.Quaternion().random(), w: new THREE.Vector3(rand(-28, 28), rand(-28, 28), rand(-28, 28)), s: small ? .55 : 1, i: this.ci, rest: 0, hits: 0 }; this.ci = (this.ci + 1) % 90; this.casings = this.casings.filter(q => q.i !== c.i); this.casings.push(c); const a = this.cas.geometry.attributes.airr, l = this._l(p.x, p.y, p.z); a.setXYZ(c.i, ...l); a.needsUpdate = true; }
  _casings(dt) {
    const M = this._m ??= new THREE.Matrix4(), dq = this._dq ??= new THREE.Quaternion(), ax = this._ax ??= new THREE.Vector3(), sc = this._sc ??= new THREE.Vector3(); let ch = false;
    for (const c of this.casings) {
      if (c.rest > .5) continue; ch = true; c.v.y -= 9.8 * dt; const sp = c.v.length() * dt; if (sp > .004) { const h = this.physics.ray(c.p.x, c.p.y, c.p.z, c.v.x * dt / sp, c.v.y * dt / sp, c.v.z * dt / sp, sp + .006, q => q.mat === 'glass'); if (h && h.t > 0) { const d = c.v.x * h.nx + c.v.y * h.ny + c.v.z * h.nz; if (d < 0) { c.v.x -= 1.42 * d * h.nx; c.v.y -= 1.42 * d * h.ny; c.v.z -= 1.42 * d * h.nz; c.v.multiplyScalar(.62); if (c.hits++ < 2 && -d > .8) this.onCasing?.(c.p, -d); c.w.multiplyScalar(.6); } } }
      c.p.addScaledVector(c.v, dt); const g = this.physics.ground(c.p.x, c.p.z, c.p.y + .3) + .006; if (c.p.y < g) { c.p.y = g; if (c.v.y < -.8 && c.hits++ < 3) this.onCasing?.(c.p, -c.v.y); c.v.y = Math.abs(c.v.y) * .32; c.v.x *= .62; c.v.z *= .62; c.w.multiplyScalar(.5); if (c.v.y < .25) { c.v.y = 0; c.v.x *= .8; c.v.z *= .8; c.w.x *= .4; c.w.z *= .4; if (c.v.lengthSq() < .002) { c.rest += dt * 4; ax.set(0, 1, 0).applyQuaternion(c.q); if (Math.abs(ax.y) > .05) { ax.y = 0; ax.normalize(); c.q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax); } } } }
      const w = c.w.length(); if (w > .01) { dq.setFromAxisAngle(ax.copy(c.w).divideScalar(w), w * dt); c.q.premultiply(dq); } M.compose(c.p, c.q, sc.setScalar(c.s)); this.cas.setMatrixAt(c.i, M);
    } if (ch) this.cas.instanceMatrix.needsUpdate = true;
  }
  /* ---- предметы: магазины, оружие ---- */
  drop(obj, p, q, v, w, o = {}) { obj.position.copy(p); obj.quaternion.copy(q); this.scene.add(obj); const it = { obj, v: v.clone(), w: w.clone(), h: o.h ?? .015, sound: o.sound, rest: 0, amb: o.amb, flat: o.flat }; this.items.push(it); if (this.items.length > 26) { const d = this.items.shift(); this.scene.remove(d.obj); } return it; }
  _items(dt) {
    for (const c of this.items) { if (c.rest > 1) continue; const p = c.obj.position; c.v.y -= 9.8 * dt; const sp = Math.hypot(c.v.x, c.v.z) * dt; if (sp > .002) { const h = this.physics.ray(p.x, p.y, p.z, c.v.x * dt / sp, 0, c.v.z * dt / sp, sp + .04, q => q.mat === 'glass' || q.slab); if (h) { const d = c.v.x * h.nx + c.v.z * h.nz; if (d < 0) { c.v.x -= 1.3 * d * h.nx; c.v.z -= 1.3 * d * h.nz; } } } p.addScaledVector(c.v, dt); const g = this.physics.ground(p.x, p.z, p.y + .3) + c.h;
      if (p.y < g) { p.y = g; if (c.v.y < -1 && !c.hit) { c.hit = true; c.sound?.(p, -c.v.y); } c.v.y = Math.abs(c.v.y) * .2; c.v.x *= .5; c.v.z *= .5; c.w.multiplyScalar(.35); if (c.v.y < .3) { c.v.y = 0; c.rest += dt * 2.4; if (c.flat) { const t = this._fq ??= new THREE.Quaternion(), e = new THREE.Euler().setFromQuaternion(c.obj.quaternion, 'YXZ'); t.setFromEuler(new THREE.Euler(0, e.y, (e.z >= 0 ? 1 : -1) * Math.PI / 2, 'YXZ')); c.obj.quaternion.slerp(t, 1 - Math.exp(-14 * dt)); } } }
      const w = c.w.length(); if (w > .02) c.obj.quaternion.premultiply((this._dq ??= new THREE.Quaternion()).setFromAxisAngle(this._ax.copy(c.w).divideScalar(w), w * dt)); if (c.amb) this.level.ambient(p.x, p.y + .15, p.z, c.amb); }
  }
}
