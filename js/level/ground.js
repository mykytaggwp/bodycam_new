// СЛОИ ЗЕМЛИ И СТЕН: наборы текстур, собранные видеокартой в массивы. Один массив с четырьмя слоями для двора, второй для улицы: сколько бы материалов ни было, шейдеру хватает двух выборок.
// Цвет хранится корнем из яркости, в четвёртом канале высота. Второй массив: нормаль, шероховатость, затенение в ямках.
import * as THREE from 'three';
import { TEX, loadTex, shared } from '../materials.js';
const YARD = ['asphalt', 'gravel', 'ground', 'leafy'];
// слой улицы: размер плитки в метрах
export const STREET = { leafy: 2.6, forest: 3.1, asphalt: 3.4, pave: 1.9, brick: 1.7, concrete: 3.2, panels: 3.0, metalp: 1.6, concdark: 2.4, planks: 1.5, oakbark: 1.1, ground: 2.2, mossy: 1.5 };
export const STREET_ID = Object.fromEntries(Object.keys(STREET).map((k, i) => [k, i]));
const EXTRA = ['leafy', 'gravel', 'forest', 'mossy', 'pave', 'oakbark'], HEIGHT = { ground: 'r', leafy: 'g', gravel: 'b' };
export async function loadGround() { const B = 'tex/'; await Promise.all([...EXTRA.map(async n => { const [c, m] = await Promise.all([loadTex(`${B}${n}_c.webp`, true), loadTex(`${B}${n}_n.webp`, false)]); TEX[n] = { c, n: m }; }), loadTex(B + 'ground_h.webp', false).then(t => TEX.ground_h = t)]); }
export function buildGround(r) {
  const S = new THREE.Scene(), C = new THREE.Camera(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const M = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { c: { value: null }, n: { value: null }, h: { value: null }, m: { value: new THREE.Vector4() }, w: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 u; uniform sampler2D c, n, h; uniform vec4 m; uniform float w; float H(float l){ return m.w > .5 ? clamp((dot(textureLod(c, u, l).rgb, vec3(.33)) - m.y)*m.z + .5, 0., 1.) : dot(textureLod(h, u, l).rgb, m.xyz); }
      void main(){ if (w < .5) { gl_FragColor = vec4(sqrt(texture2D(c, u).rgb), H(0.)); return; } vec3 q = texture2D(n, u).rgb; float ao = clamp(1. + (H(0.) - H(5.))*1.5 + (H(1.) - H(3.))*1.2, .25, 1.); gl_FragColor = vec4(q, ao); }` }), q = new THREE.Mesh(g, M); q.frustumCulled = false; S.add(q);
  const make = (names, size, aniso) => [0, 1].map(w => {
    const rt = new THREE.WebGLArrayRenderTarget(size, size, names.length, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso }); M.uniforms.w.value = w;
    names.forEach((k, i) => { const u = M.uniforms, t = TEX[k], ch = HEIGHT[k]; u.c.value = t.c; u.n.value = t.n; u.h.value = TEX.ground_h; if (ch) u.m.value.set(ch === 'r' ? 1 : 0, ch === 'g' ? 1 : 0, ch === 'b' ? 1 : 0, 0); else u.m.value.set(0, k === 'asphalt' ? .075 : .22, k === 'asphalt' ? 9 : 2.6, 1); rt.texture.generateMipmaps = i === names.length - 1; r.setRenderTarget(rt, i); r.render(S, C); }); r.setRenderTarget(null); return rt.texture;
  });
  [shared.uGc.value, shared.uGn.value] = make(YARD, 1024, 8); [shared.uOc.value, shared.uOn.value] = make(Object.keys(STREET), 512, 4); for (const k of EXTRA) { free(TEX[k].c); free(TEX[k].n); delete TEX[k]; } free(TEX.ground_h);   // исходники больше не нужны: освобождаем видеопамять
}
export function free(t) { t.dispose(); t.image?.close?.(); }
// ДВОР: старый асфальт в трещинах, вокруг щебень, грязь и дёрн с листьями. Слои сменяют друг друга по высоте рисунка: камни торчат из грязи, трава лезет в щели.
// Лужи стоят в низинах: уровень воды сравнивается с высотой земли, поэтому край рваный, а вокруг мокрая кромка.
export const YARD_GLSL = `
  uniform highp sampler2DArray uGc, uGn; float gAO1 = 1., gWetE = 0.;
  void yLay(int i, vec2 u, float k, float w, inout vec4 C, inout vec4 N, vec2 dx, vec2 dy) { // k: смешение с повёрнутой копией, чтобы не было видно повторов
    if (w < .004) return; float l = float(i); vec2 v = mat2(.829, .559, -.559, .829) * u * .77 + .37; vec2 dx2 = mat2(.829, .559, -.559, .829) * dx * .77, dy2 = mat2(.829, .559, -.559, .829) * dy * .77; vec4 a = k < .99 ? textureGrad(uGc, vec3(u, l), dx, dy) : vec4(0.), b = k > .01 ? textureGrad(uGc, vec3(v, l), dx2, dy2) : vec4(0.), p = k < .99 ? textureGrad(uGn, vec3(u, l), dx, dy) : vec4(0.), q = k > .01 ? textureGrad(uGn, vec3(v, l), dx2, dy2) : vec4(0.);
    q.xy = (q.xy * 2. - 1.) * mat2(.829, .559, -.559, .829) * .5 + .5; vec4 c = mix(a, b, k), n = mix(p, q, k); c.rgb *= c.rgb*(i == 1 ? .60 : i == 3 ? .85 : 1.); float t = clamp((w * 2.4 - 1.2) + (c.a - C.a) * 1.1 + .5, 0., 1.); t = smoothstep(.30, .70, t) * smoothstep(0., .06, w); C = mix(C, c, t); N = mix(N, n, t);
  }`;
export const YARD_MAIN = `
  { vec2 gy = vWPos.xz; float n1 = texture2D(uDetail, gy * .029 + .11, 1.).b, n2 = texture2D(uDetail, gy * .093 + .3).b, n3 = texture2D(uDetail, gy * .41).b, n4 = texture2D(uDetail, gy * 1.7 + .6).b;
    vec2 hb = max(vec2(-.3, -.3) - gy, gy - vec2(18.3, 12.3)); float wall = max(max(hb.x, hb.y), 0.), fence = max(min(min(gy.x + 9.3, 27.3 - gy.x), min(gy.y + 7.4, 22.4 - gy.y)), 0.), px = abs(gy.x - 9.1), path = smoothstep(.7, 2.0, px + step(gy.y, 12.4) * 3.);
    float tree = exp(-length(gy - vec2(-3., 17.)) * .9) + exp(-length(gy - vec2(20.5, 21.)) * .9) + exp(-length(gy - vec2(24., 14.)) * .9) + exp(-length(gy - vec2(-6., 9.)) * .9), edge = exp(-wall * 1.7) * .55 + exp(-fence * .42) * 1.05 + tree * 1.1, big = n1 * .62 + n2 * .28 + n3 * .10;
    float grs = clamp((big - .52) * 4.2 + edge * 1.0 - .10 + (n4 - .5) * .5, 0., 1.) * path, mud = clamp((texture2D(uDetail, gy * .041 + .57, 1.).b * .6 + n2 * .4 - .49) * 5. + edge * .9 + .12 + (n4 - .5) * .4, 0., 1.) * path, grv = clamp((n1 * .35 + texture2D(uDetail, gy.yx * .067 + .83).b * .65 - .50) * 5. + edge * .5 + .22 + (n4 - .5) * .7, 0., 1.) * (.35 + .65 * path);
    float k1 = smoothstep(.40, .60, texture2D(uDetail, gy * .061 + .21).b); vec2 u0 = gy / 2.3, dx = dFdx(gy), dy = dFdy(gy); vec4 C = vec4(.05, .05, .05, .45), N = vec4(.5, .5, .8, 1.);
    float crk = 0.; { float w1 = abs(texture2D(uDetail, gy * .083 + .37, 1.).b - .49), w2 = abs(texture2D(uDetail, gy * .149 + .71, 1.).g - .52); crk = max(smoothstep(.013, .003, w1), smoothstep(.010, .002, w2) * .8) * smoothstep(.36, .52, n3 * .5 + n2 * .5); }
    yLay(0, u0, k1, 1.5, C, N, dx / 2.3, dy / 2.3); vec4 ag = textureGrad(uGc, vec3(gy * 2.3, 1.), dx * 2.3, dy * 2.3), an = textureGrad(uGn, vec3(gy * 2.3, 1.), dx * 2.3, dy * 2.3);   // зерно: щебёнка в старом асфальте
    C.rgb = mix(C.rgb, ag.rgb * ag.rgb * vec3(.95, .98, 1.04), .45) * vec3(.74, .72, .69) * (.55 + .80 * n2) * (.72 + .50 * texture2D(uDetail, gy * 1.9).r) * (1. - .78 * crk); C.a = .50 - .35 * crk + .22 * (ag.a - .4); N.xy = mix(N.xy, an.xy, .55); N.a *= (1. - .6 * crk) * mix(1., an.a, .6); N.z = mix(.88, 1., n3);
    yLay(1, gy / 1.7, k1, max(grv, crk * .55), C, N, dx / 1.7, dy / 1.7); yLay(2, gy / 1.9 + .3, 1. - k1, mud, C, N, dx / 1.9, dy / 1.9); yLay(3, gy / 2.1, k1, grs, C, N, dx / 2.1, dy / 2.1);
    float basin = textureLod(uDetail, gy * .047 + .19, 4.6).b * .62 + textureLod(uDetail, gy * .131 + .7, 4.2).b * .38 + exp(-wall * 2.2) * .05 + (1. - path) * .02, dep = mix(.418, .474, uRain) - basin - (C.a - .5) * .050; gPud = smoothstep(0., .010, dep); gWetE = max(smoothstep(-.048, .004, dep) * .9, uRain * .85);
    diffuseColor.rgb = C.rgb * (.82 + .36 * n1) * mix(1., .40, gWetE) * mix(vec3(1.), mix(vec3(.55, .52, .44), vec3(.16, .15, .12), smoothstep(0., .05, dep)), gPud); gNR = vec3(mix(vec2(.5), N.xy, 1.35), mix(N.z, .34, gWetE * .8)); gAO1 = mix(1., N.a, .85) * (1. - gPud) + gPud; }`;
// Возраст наружных стен: подтёки, высолы, зелень у земли, разный тон кирпича
export const AGED_MAIN = `
  { vec3 an = abs(vWNor); bool sx = an.x > an.z; vec2 q = vec2(sx ? vWPos.z : vWPos.x, vWPos.y); float up = smoothstep(.55, .85, vWNor.y), side = 1. - smoothstep(.4, .7, an.y), t1 = texture2D(uDetail, (an.y > .6 ? vWPos.xz : q) * .071 + .13).b, t2 = texture2D(uDetail, (an.y > .6 ? vWPos.xz : q) * .37 + .57).b, t3 = texture2D(uDetail, (an.y > .6 ? vWPos.xz : q) * 1.9).b;
    #ifdef BRICKS
    float rw = floor(q.y / .1143 + .02); float bt = texture2D(uDetail, vec2(q.x * .47 + rw * .613, rw * .137)).b; vec3 tone = mix(vec3(.60, .56, .58), vec3(1.32, 1.16, 1.02), smoothstep(.36, .64, bt)); diffuseColor.rgb *= mix(vec3(1.), tone, .75);
    #endif
    diffuseColor.rgb *= .70 + .60 * t1; float run = texture2D(uDetail, vec2(q.x * .83 + .3, q.y * .037)).b * .55 + texture2D(uDetail, vec2(q.x * 2.9, q.y * .083 + .2)).b * .45, dk = smoothstep(.50, .66, run + (t2 - .5) * .25) * side;
    diffuseColor.rgb *= mix(vec3(1.), vec3(.50, .47, .42), dk * .8); float wh = smoothstep(.60, .72, texture2D(uDetail, vec2(q.x * .61 + .7, q.y * .11 + .4)).b * .6 + t2 * .4) * side; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .255, .23), wh * .34);
    float gr = smoothstep(.95, -.1, vWPos.y + (t2 - .5) * 1.7 + (t3 - .5) * .5) * side; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.052, .060, .026) * (.55 + .9 * t3), gr * .62); float ms = up * smoothstep(.48, .66, t2 * .65 + t3 * .35) * step(vWPos.y, 7.); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.058, .070, .022), vec3(.10, .095, .05), t3) * (.5 + t3), ms * .50); gNR.b = mix(gNR.b, .95, max(ms, gr * .7)); }`;
