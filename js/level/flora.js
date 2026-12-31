// РАСТЕНИЯ, ЛИСТЬЯ, КАМНИ. Тысячи копий рисуются экземплярами: одна сетка, у каждой копии своё место, поворот, цвет и свет.
// Двор разбит на клетки, улица на секторы вокруг дома: видеокарта получает только то, что попало в кадр. Подробность дерева выбирается один раз: боец не выходит за забор.
import * as THREE from 'three';
import { file } from '../files.js';
import { loadTex, shared, HDR_ENCODE, SUN_FAR_GLSL } from '../materials.js';
import { OUT_GLSL } from './outshade.js';
import { STREET_ID, free } from './ground.js';
import { mulberry, clamp } from '../util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), W = 248, H = 200, X0 = -9.4, Z0 = -7.4, ST = .15;
export let FLORA = null;
export async function loadFlora() {
  const [b, m, ...t] = await Promise.all([file('flora/flora.bin'), file('flora/yard.bin'), ...[0, 1, 2, 3, 4, 5].map(i => loadTex(`flora/f${i}.webp`, true))]), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n, geo = {};
  for (const [k, parts] of Object.entries(head)) { // все части модели в одну сетку: слой текстуры лежит в вершине
    let nv = 0, ni = 0; for (const p of parts) { nv += p.p[1] / 3; ni += p.i[1]; } const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), U = new Float32Array(nv * 3), I = new Uint16Array(ni); let v = 0, j = 0;
    for (const p of parts) { const a = new Int16Array(b, o + p.p[0], p.p[1]), q = new Int8Array(b, o + p.n[0], p.n[1]), u = new Uint16Array(b, o + p.u[0], p.u[1]), i = new Uint16Array(b, o + p.i[0], p.i[1]), c = p.p[1] / 3; for (let e = 0; e < c; e++) { for (let d = 0; d < 3; d++) { P[(v + e) * 3 + d] = a[e * 3 + d] / 32767 * p.ps; N[(v + e) * 4 + d] = q[e * 3 + d]; } U[(v + e) * 3] = p.uo[0] + u[e * 2] / 65535 * p.us[0]; U[(v + e) * 3 + 1] = p.uo[1] + u[e * 2 + 1] / 65535 * p.us[1]; U[(v + e) * 3 + 2] = p.l; } for (const e of i) I[j++] = e + v; v += c; }
    const g = geo[k] = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uvl', new THREE.BufferAttribute(U, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
  }
  FLORA = { geo, tex: t, mask: new Uint8Array(m) };
}
// Слои листвы в массив: цвет корнем из яркости, прозрачность как есть
export function buildFlora(r) {
  const S = new THREE.Scene(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const M = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { t: { value: null } }, vertexShader: 'varying vec2 u; void main(){ u = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ vec4 c = textureLod(t, u, 0.); gl_FragColor = vec4(sqrt(c.rgb), c.a); }' }), q = new THREE.Mesh(g, M); q.frustumCulled = false; S.add(q); const n = FLORA.tex.length;
  const rt = new THREE.WebGLArrayRenderTarget(1024, 1024, n, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 }); FLORA.tex.forEach((t, i) => { M.uniforms.t.value = t; rt.texture.generateMipmaps = i === n - 1; r.setRenderTarget(rt, i); r.render(S, new THREE.Camera()); }); r.setRenderTarget(null); FLORA.tex.forEach(free); FLORA.tex = []; return rt.texture;
}
const VERT = `attribute vec3 uvl; attribute vec4 iT; attribute vec3 aI; varying vec3 vP, vN, vU, vI; varying vec4 vT; uniform float uT, uWind; uniform vec3 uPl; uniform vec2 uFade;
  void main(){ vec4 p = vec4(position, 1.); vec3 n = normal; mat4 m = instanceMatrix; vec3 o = m[3].xyz; vU = uvl; vT = iT; vI = aI; float h = position.y;
  #ifdef LITTER
    float id = floor(iT.w*8.); vU.xy = vec2((512. + mod(id, 4.)*128. + uvl.x*128.)/1024., 1. - (512. + floor(id/4.)*128. + (1. - uvl.y)*128.)/1024.);
  #endif
    p = m*p; n = normalize(mat3(m)*n); float ph = o.x*1.7 + o.z*2.3;
  #ifdef TREE
    float s = h*h*.0009*uWind; p.x += (sin(uT*.62 + ph) + .35*sin(uT*1.71 + ph*2.))*s; p.z += sin(uT*.53 + ph*1.3)*s*.8; if (uvl.z > -.5) { vec3 q = position*1.9 + ph; p.xyz += vec3(sin(uT*2.3 + q.y + q.x), sin(uT*2.9 + q.z)*.6, cos(uT*2.1 + q.y - q.z))*.022*uWind; }
  #elif !defined(LITTER)
    float s = h*h*.62*uWind; p.x += (sin(uT*1.5 + ph) + .5*sin(uT*3.7 + ph*3.))*s*.5 + s*.35; p.z += sin(uT*1.9 + ph*1.4)*s*.4; vec2 d = o.xz - uPl.xz; float r = length(d), k = smoothstep(.75, .15, r)*step(abs(o.y - uPl.y), .6); p.xz += d/max(r, .05)*k*min(h, .5)*.8; p.y -= k*h*.65; n = normalize(mix(n, vec3(0., 1., 0.), .6));   // трава стелется под ногами
  #endif
  #ifdef FADE
    float D = distance(cameraPosition, o), q = fract(ph*7.31)*.5 + .5; p.xyz = mix(p.xyz, o, smoothstep(uFade.x*q, uFade.y*q, D));
  #endif
    vP = (modelMatrix*p).xyz; vN = n; gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.); }`;
const LEAF = `uniform highp sampler2DArray uFl, uOc, uOn; varying vec3 vP, vN, vU, vI; varying vec4 vT; float leafA(vec4 c) { vec2 d = fwidth(vU.xy)*1024.; float l = max(0., log2(max(max(d.x, d.y), 1e-3))); return c.a*(1. + l*.24); }`;
// Общий материал листвы. o.tree дерево или куст, o.litter опавшие листья, o.fade исчезает вдали
export function leafMaterial(u, NL, o = {}) {
  const defines = { NL, ...(o.tree ? { TREE: 1 } : {}), ...(o.litter ? { LITTER: 1 } : {}), ...(o.fade ? { FADE: 1 } : {}) }, uniforms = { ...u, uFade: { value: new THREE.Vector2(...(o.fade ?? [1, 2])) } };
  const m = new THREE.ShaderMaterial({ uniforms, defines, side: THREE.DoubleSide, alphaToCoverage: true, vertexShader: VERT, fragmentShader: OUT_GLSL + LEAF + `
    void main(){ vec3 v = normalize(cameraPosition - vP), n = normalize(vN), alb; float a = 1., tr = 0., sh = .03; vec3 amb;
      if (vU.z < -.5) { // кора
        vec2 q = vU.xy*vec2(2., 1.); vec4 c = texture(uOc, vec3(q, ${STREET_ID.oakbark}.)), w = texture(uOn, vec3(q, ${STREET_ID.oakbark}.)); alb = c.rgb*c.rgb*mix(vec3(.62, .60, .56), vec3(.95, .85, .72), vT.w); alb = mix(alb, vec3(.060, .070, .028), smoothstep(.45, .7, texture2D(uDetail, vP.xz*.7 + vP.y*.31).b)*.55*smoothstep(3.5, 0., vP.y)); vec3 t = normalize(cross(vec3(0., 1., 0.), n) + 1e-4); vec2 g = w.xy*2. - 1.; n = normalize(n + (t*g.x + cross(n, t)*g.y)*1.3); if (!gl_FrontFacing) n = -n; amb = cube(n)*mix(.5, 1., w.a)*w.a;
      } else {
        vec4 c = texture(uFl, vU); a = leafA(c); float cut = .42;
        #ifdef TREE
        cut += (1. - vT.w)*.9*smoothstep(.44, .52, texture2D(uDetail, vU.xy*3.1 + fract(vT.xy*7.)).b);   // часть листьев облетела
        #endif
        a = (a - cut)/max(fwidth(a), .02) + .5; if (a < .05) discard; a = min(a, 1.); alb = c.rgb*c.rgb; float g = clamp((alb.g - max(alb.r, alb.b)*1.02)/max(alb.g, 1e-3)*4., 0., 1.), l = dot(alb, vec3(.3, .6, .1)); alb = mix(alb, vT.rgb*l*(1.6 + .9*texture2D(uDetail, vU.xy*5.).b), g); tr = .9; if (!gl_FrontFacing) n = -n;
        #ifdef TREE
        n = normalize(n + vec3(0., .25, 0.)); vec3 up = vec3(0., 1., 0.); amb = cube(n)*.55 + cube(up)*.25; alb *= .85 + .5*g;
        #else
        amb = vI*mix(.55, 1.1, n.y*.5 + .5); 
        #ifndef LITTER
        float k = clamp(vU.z < 3.5 ? 1. : 1., 0., 1.); amb *= k;
        #else
        n = normalize(n + (texture2D(uDetail, vU.xy*9.).rgb - .5)*.3); alb *= vT.rgb*(1. - .45*uRain); tr = .25; sh += uRain*.5;
        #endif
        #endif
      }
      #ifdef TREE
      amb *= vI;
      #endif
      float s = sunAt(vP, vec3(0.)); vec3 o = outLight(vP, n, v, alb, amb, tr, vec2(sh, 14.), s); gl_FragColor = vec4(outFog(o, vP), 1.); ${HDR_ENCODE} gl_FragColor.a = a; }` });
  // для карты теней: только форма листа
  const d = new THREE.ShaderMaterial({ uniforms, defines, side: THREE.DoubleSide, colorWrite: false, vertexShader: VERT, fragmentShader: `uniform sampler2D uDetail; ` + LEAF + `void main(){ if (vU.z > -.5) { float cut = .35;
      #ifdef TREE
      cut += (1. - vT.w)*.9*smoothstep(.44, .52, texture2D(uDetail, vU.xy*3.1 + fract(vT.xy*7.)).b);
      #endif
      if (texture(uFl, vU).a < cut) discard; } gl_FragColor = vec4(1.); }` }); m.userData.depth = d; return m;
}
const AUTUMN = [[.95, .62, .16], [.90, .42, .12], [.78, .70, .20], [.62, .42, .20], [.70, .74, .26], [.88, .54, .14]], SECT = 8, sector = (x, z) => Math.min(SECT - 1, Math.floor((Math.atan2(z - 6, x - 9) / Math.PI + 1) * SECT / 2));
export class Flora {
  constructor(parent, u, NL) {
    this.u = u; this.parent = parent; this.sets = []; this.tris = 0; const R = this.R = mulberry(20261227), r = this.r = (a, b) => a + (b - a) * R(), q = 1, tree = leafMaterial(u, NL, { tree: true }), grass = leafMaterial(u, NL, { fade: [17, 26] }), litter = leafMaterial(u, NL, { litter: true, fade: [13, 20] }); this.q = q; this._forest(tree); this._yard(grass, litter);
  }
  mask(x, z, k) { const i = (x - X0) / ST | 0, j = (z - Z0) / ST | 0; return i < 0 || j < 0 || i >= W || j >= H ? 0 : FLORA.mask[(j * W + i) * 3 + k] / 255; }
  // list: [x, y, z, масштаб, поворот, наклон, [r,g,b,a], растяжение по высоте]. key делит на группы, которые отсекаются целиком
  put(name, mat, list, key, o = {}) {
    const G = typeof name === 'string' ? FLORA.geo[name] : name, B = new Map(); for (const e of list) { const k = key(e[0], e[2]); B.has(k) ? B.get(k).push(e) : B.set(k, [e]); } const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), ax = V();
    for (const L of B.values()) { if (o.yard) for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(this.R() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }   // порядок случайный: при низком качестве рисуется только начало списка
      const g = new THREE.BufferGeometry(); for (const k in G.attributes) g.setAttribute(k, G.attributes[k]); g.setIndex(G.index); const n = L.length, t = new Float32Array(n * 4), a = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), m = new THREE.InstancedMesh(g, mat, n); g.boundingSphere = G.boundingSphere;
      L.forEach((e, i) => { ax.set(Math.cos(e[4] * 3.7), 0, Math.sin(e[4] * 3.7)); m.setMatrixAt(i, M.compose(V(e[0], e[1], e[2]), Q.setFromAxisAngle(Y, e[4]).premultiply(T.setFromAxisAngle(ax, e[5] ?? 0)), V(e[3], e[3] * (e[7] ?? 1), e[3]))); t.set(e[6], i * 4); }); g.setAttribute('iT', new THREE.InstancedBufferAttribute(t, 4)); g.setAttribute('aI', a); m.computeBoundingSphere(); m.boundingSphere.radius += .4; m.castShadow = m.receiveShadow = false; m.matrixAutoUpdate = false;
      if (o.shadow) m.userData.sunMat = mat.userData.depth; else m.userData.noSun = true; if (o.far) m.userData.farOnly = true; m.userData.list = L; m.userData.yard = !!o.yard; m.layers.enable(o.mirror ? 1 : 0); this.parent.add(m); this.sets.push(m); this.tris += G.index.count / 3 * n;
    }
  }
  _forest(mat) {
    const { r, R } = this, S = [], near = []; const put = (sp, x, z, s, o = {}) => S.push({ sp, x, z, s, ...o });
    for (const [x, z, h] of [[-3, 17, 7], [20.5, 21, 7.5], [24, 14, 8], [-6, 9, 7], [1.5, 24.5, 8], [16, 25, 9], [8, 26, 7]]) put('oak', x, z, h / 10.4 * 1.12);   // деревья двора стоят там же, где раньше: у них есть столкновения
    for (let i = 0; i < 120; i++) { const x = r(-62, 44), z = r(-34, -10.5) - (Math.abs(x - 9) < 14 && R() < .8 ? 20 : 0); if (Math.hypot(x - 9, (z + 36) * 1.4) < 15) continue; put(R() < .42 ? 'pine' : 'oak', x, z, r(.75, 1.25)); }
    for (let x = -66; x < 58; x += r(5, 9)) put('oak', x, 40 + r(-.4, 1.8), r(.6, .95)); for (let i = 0; i < 13; i++) put(R() < .25 ? 'pine' : 'oak', r(-18, -12.5), r(-6, 24), r(.6, .95)); for (let i = 0; i < 6; i++) put('oak', r(28.9, 29.9), -6 + i * 5 + r(-1, 1), r(.45, .62)); for (let i = 0; i < 34; i++) put(R() < .3 ? 'pine' : 'oak', r(-60, 70), r(60, 78), r(.8, 1.2));
    for (let i = 0; i < 60; i++) { const s = R(); s < .4 ? put('bush', r(-13, -10), r(-7, 23), r(1.4, 2.6)) : s < .7 ? put('bush', r(-10, 27), r(-10.5, -8.4), r(1.5, 2.8)) : s < .85 ? put('bush', r(27.9, 29.6), r(-6, 22), r(1.3, 2.3)) : put('bush', R() < .5 ? r(-9, 5.5) : r(12.5, 27), r(23.3, 25), r(1.2, 2.2)); }
    for (const [x, z, s] of [[-8.6, -6.6, 1.5], [-8.7, 12.4, 1.25], [26.5, -6.4, 1.6], [26.6, 9.2, 1.3], [-8.5, 21.3, 1.35], [26.4, 21.5, 1.45], [18.9, -6.8, 1.2], [5.2, -6.9, 1.3]]) put('bush', x, z, s);
    const by = {}; for (const t of S) { const d = Math.hypot(Math.max(-9 - t.x, 0, t.x - 27), Math.max(-7 - t.z, 0, t.z - 22.3)), l = t.sp === 'bush' ? (d < 3 ? 0 : 1) : d < 3.5 ? 0 : d < 16 ? 1 : d < 42 ? 2 : 3, c = t.sp === 'pine' ? [.55, .62, .34, 1] : t.sp === 'bush' ? (R() < .35 ? [.62, .66, .28, .9] : [...AUTUMN[R() * 6 | 0], r(.35, .75)]) : [...AUTUMN[R() * 6 | 0], r(.25, .72)]; (by[t.sp + l] ??= []).push([t.x, -.04, t.z, t.s, R() * 6.28, r(-.03, .03), c, r(.92, 1.1)]); }
    for (const [k, l] of Object.entries(by)) this.put(k, mat, l, sector, { shadow: true, mirror: true }); this.trees = S.length;
  }
  _yard(grass, litter) {
    const { r, R, q } = this, cell = (x, z) => Math.floor((x + 30) / 9) * 1e3 + Math.floor((z + 30) / 9), free = (x, z) => !(x > -.42 && x < 18.42 && z > -.42 && z < 12.42) && !(Math.abs(x - 9.1) < 1.12 && z > 12) && Math.abs(z - 22.5) > .1 && !(x > 7.6 && x < 10.6 && z > 21.8 && z < 23.6) && !(x > 12.2 && x < 17 && z > 16.2 && z < 18.6), T = [], D = [], A = [], N = [], L = [], C = () => { const k = R(); return k < .45 ? [.60, .58, .24, 1] : k < .8 ? [.80, .68, .34, 1] : [.46, .56, .20, 1]; };
    const near = (x, z) => Math.min(Math.abs(x + 9.3), Math.abs(27.3 - x), Math.abs(z + 7.4), Math.abs(22.4 - z), Math.hypot(Math.max(-.36 - x, 0, x - 18.36), Math.max(-.36 - z, 0, z - 12.36)));
    for (let z = Z0; z < Z0 + H * ST; z += .19) for (let x = X0; x < X0 + W * ST; x += .19) { const X = x + r(0, .19), Z = z + r(0, .19); if (!free(X, Z)) continue; const g = this.mask(X, Z, 0) * (1 - this.mask(X, Z, 2) * .8), e = near(X, Z), k = R(); if (k < g * .74 * q) (R() < .62 ? T : D).push([X, -.03, Z, r(.75, 1.5) * (.7 + g * .6), R() * 6.28, r(-.16, .16), C(), r(.8, 1.35)]); else if (k < .015 + (e < .35 ? .16 : 0) * q) D.push([X, -.02, Z, r(.6, 1.1), R() * 6.28, r(-.2, .2), C(), r(.8, 1.3)]); if (e < .8 && R() < .045 * (g + .3) * q) A.push([X, -.03, Z, r(.55, .95), R() * 6.28, r(-.1, .1), [.78, .70, .36, 1]]); if (g > .35 && R() < .008) N.push([X, -.01, Z, r(.8, 1.2), R() * 6.28, 0, [.55, .72, .22, 1]]); }
    for (let i = 0; i < 2600 * q; i++) { const s = R(), X = s < .4 ? r(-40, 58) : s < .7 ? r(-20, -9.6) : r(27.6, 31), Z = s < .4 ? (R() < .5 ? r(22.8, 25.5) : r(38.2, 43)) : r(-14, 26); if (free(X, Z) && !(X > 6.2 && X < 11.8 && Z > 22)) (R() < .5 ? D : T).push([X, -.10, Z, r(1.1, 2.0), R() * 6.28, r(-.12, .12), C(), r(.9, 1.4)]); if (i % 6 === 0 && free(X, Z) && !(X > 6.2 && X < 11.8 && Z > 22)) A.push([X, -.1, Z, r(.8, 1.3), R() * 6.28, 0, [.78, .70, .36, 1]]); }
    // листья: под деревьями, вдоль забора и стен, куда их сдувает, и россыпью по двору
    const leaf = (x, z, y = .006) => { if (free(x, z) || y > .1) { const k = r(.75, 1.15); L.push([x, y + R() * .012, z, r(.034, .062), R() * 6.28, r(-.35, .35), [k, k, k, R()]]); } }, trees = [[-3, 17, 4], [20.5, 21, 4.2], [24, 14, 4.4], [-6, 9, 4], [1.5, 22, 3.5], [16, 22, 3.5]];
    for (let i = 0; i < 5200 * q; i++) { const s = R(); if (s < .5) { const [a, b, d] = trees[R() * trees.length | 0], w = R() * 6.28, e = Math.pow(R(), .6) * d; leaf(clamp(a + Math.cos(w) * e, -9.2, 27.2), clamp(b + Math.sin(w) * e, -7.3, 22.3)); } else if (s < .78) { const e = Math.pow(R(), 2.2) * .7, p = R() * 4 | 0; p < 1 ? leaf(-9.25 + e, r(-7.3, 22.3)) : p < 2 ? leaf(27.2 - e, r(-7.3, 22.3)) : p < 3 ? leaf(r(-9.2, 27.2), 22.35 - e) : R() < .5 ? leaf(r(-.4, 18.4), 12.45 + e) : leaf(R() < .5 ? -.45 - e : 18.45 + e, r(0, 12)); } else leaf(r(-9.2, 27.2), r(-7.3, 22.3)); }
    for (let i = 0; i < 90; i++) { const x = r(8.1, 10.1), z = r(13.6, 21.8); L.push([x, .034, z, r(.034, .058), R() * 6.28, r(-.2, .2), [1, 1, 1, R()]]); }
    this.put('tuft', grass, T, cell, { yard: true }); this.put('dry', grass, D, cell, { yard: true }); this.put('tall', grass, A, cell, { yard: true, shadow: true }); this.put('dandelion', grass, N, cell, { yard: true }); this.put(leafGeo(), litter, L, cell, { yard: true }); this.count = T.length + D.length + A.length + N.length + L.length;
  }
  // Свет неба у каждого пучка: из проб уровня, по сетке, чтобы не считать десять тысяч раз
  light(level) {
    const L0 = shared.uLamp.value[0], keep = L0.clone(), C = new Map(), a = Array.from({ length: 6 }, () => V()), at = (x, z) => { const X = clamp(Math.round(x / .8) * .8, -9, 27), Z = clamp(Math.round(z / .8) * .8, -7, 22), k = X * 1e4 + Z; let c = C.get(k); if (!c) { const far = X < -.8 || X > 18.8 || Z < -.8 || Z > 17.2; if (far) level.ambient(24, 3.5, 20, a); else level.ambient(X, .55, Z, a);   // дальше сетки проб берём открытое небо
      c = V().copy(a[2]).multiplyScalar(far ? .62 : .72).addScaledVector(a[4], .10).addScaledVector(a[5], .09).addScaledVector(a[0], .09); C.set(k, c); } return c; };
    L0.set(0, 0, 0); for (const m of this.sets) { const I = m.geometry.attributes.aI; m.userData.list.forEach((e, i) => { if (m.userData.yard) { const c = at(e[0], e[2]); I.setXYZ(i, c.x, c.y, c.z); } else I.setXYZ(i, 1, 1, 1); }); I.needsUpdate = true; } L0.copy(keep);
  }
}
function leafGeo() { // чуть выгнутый листок из четырёх треугольников
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, .10, -1, 1, .10, -1, -1, .26, 0, 1, .26, 0, -1, .06, 1, 1, .06, 1]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, -.2, 0, 1, -.2, 0, 1, 0, 0, 1, 0, 0, 1, .2, 0, 1, .2]), 3)); g.setAttribute('uvl', new THREE.BufferAttribute(new Float32Array([0, 1, 5, 1, 1, 5, 0, .5, 5, 1, .5, 5, 0, 0, 5, 1, 0, 5]), 3)); g.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
