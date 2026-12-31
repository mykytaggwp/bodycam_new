// СВЕТ ОФИСА В ШЕЙДЕРЕ. Яркость и мягкие тени запечены (tools/lightbake), здесь добавляется то, чего нет в запечённом свете:
// рельеф и блики от настоящего положения ламп и полосы от жалюзи: окно это источник с шаблоном (рама, планки, шторы), край полос мягче с расстоянием.
import * as THREE from 'three';
const V3 = () => new THREE.Vector3(), V4 = () => new THREE.Vector4(), arr = f => Array.from({ length: 3 }, f);
// общие для всего этажа: x рельеф, y блики, z полосы от жалюзи; масштаб каналов карты света; цвет ламп и окон с учётом ползунков
export const hqShared = { uHqK: { value: new THREE.Vector4(1, 1, 1, 0) }, uHqS: { value: V3() }, uHqR: { value: V3() }, uHqB: { value: [V3(), V3()] } };
export const BLUR = .004, BLURK = .0042;
export const COOKIE_GLSL = `
  // доля открытого в решётке с шагом p, усреднённая по отрезку ±b
  float gridOpen(float x, float p, float o, float b) { float a = (x - b)/p, c = (x + b)/p; return ((floor(c)*o + min(fract(c), o)) - (floor(a)*o + min(fract(a), o)))/(c - a); }
  // q: точка на плоскости окна от его середины; k: половина ширины, половина высоты, вид (0 жалюзи, 1 штора), число створок; e: размытие
  float cookie(vec2 q, vec4 k, float e) {
    float r = smoothstep(-e, e, k.x - abs(q.x))*smoothstep(-e, e, k.y - abs(q.y)); if (r <= 0.) return 0.;
    float pw = 2.*k.x/k.w; r *= gridOpen(q.x + k.x - .03, pw, 1. - .06/pw, e);
    if (k.z < .5) r *= gridOpen(q.y + k.y, .12, .52, e); else { float cw = k.x - .11*floor(2.*k.x*.26/.11 + .5); r *= smoothstep(-e, e, cw - abs(q.x) + .018*sin(q.y*7. + sign(q.x)*2.)); }
    return r; }
`;
export const HQ_PARS = `
  uniform vec4 uHqK; uniform vec3 uHqS, uHqR, uHqB[2]; uniform int uHqN, uHqM; uniform vec4 uHqL[3], uHqD[3], uHqW[3], uHqQ[3], uHqZ[3]; vec3 gHq = vec3(0.); float gAOt = 1.;
  ${COOKIE_GLSL}`;
// L: положение, сила. D: направление, дальность. W: середина окна, канал. Q: размеры и вид. Z: куда падает свет, w: 0 стена вдоль Z, 1 вдоль X
export const HQ_MAIN = `
  { // gHq: облучённость от красных ламп и двух групп окон из карты света
    vec3 gN = normalize(vWNor), vw = normalize(cameraPosition - vWPos), hqI = uLamp[1]*gHq.x, B = vec3(0.), sp = vec3(0.); float px = length(fwidth(vWPos))*.32; bool rel = uHqK.x > .5, gls = uHqK.y > .5;
    if (rel || gls) { float E = gHq.x*uHqS.x, sg = 0., sn = 0.;
      for (int i = 0; i < 3; i++) { if (i >= uHqN) break; vec3 d = uHqL[i].xyz - vWPos; float r2 = dot(d, d), r = sqrt(r2); if (r > uHqD[i].w) continue; d /= r; float at = clamp((.7 - dot(d, uHqD[i].xyz))/.45, 0., 1.), rg = clamp((uHqD[i].w - r)/(uHqD[i].w*.45), 0., 1.); at *= at*(3. - 2.*at);
        float e = uHqL[i].w*at*rg/(r2 + .0164), n = max(dot(d, wN), 0.); sg += e*max(dot(d, gN), 0.); sn += e*n; if (gls && n > 0.) sp += (e*n)*BRDF_GGX((viewMatrix*vec4(d, 0.)).xyz, geometryViewDir, normal, material); }
      float vis = clamp(E/max(sg, 1e-4), 0., 1.); if (rel) hqI = max(hqI + uHqR*(sn - sg)*vis, hqI*.12); sp *= uHqR*vis; }
    vec2 Eb = gHq.yz; vec3 bt = uLamp[6]*Eb.x + uLamp[7]*Eb.y;
    for (int i = 0; i < 3; i++) { if (i >= uHqM) break; vec3 d = uHqZ[i].xyz, h = vWPos - uHqW[i].xyz; bool zx = uHqZ[i].w > .5; int c = uHqW[i].w > .5 ? 1 : 0; vec3 col = uHqB[c]; float t = zx ? h.z/d.z : h.x/d.x;
      vec3 a = h - d*t; vec2 q = vec2(zx ? a.x : a.z, a.y); float g = max(-dot(gN, d), 0.);
      if (t > 0. && g > .001 && abs(q.x) < uHqQ[i].x + .1 && abs(q.y) < uHqQ[i].y + .1) { float E = uHqQ[i].w*g, dr = min((c == 1 ? Eb.y*uHqS.z : Eb.x*uHqS.y), E), m = uHqK.z > .5 ? cookie(q, vec4(uHqQ[i].xyz, floor(uHqQ[i].x*2. + .5)), ${BLUR} + t*${BLURK} + px) : .5, nr = rel ? clamp(max(-dot(wN, d), 0.)/max(g, .08), 0., 2.) : 1.;
        bt += col*(dr*(m*nr - 1.)); if (gls && m > 0.) sp += col*(uHqQ[i].w*max(-dot(wN, d), 0.)*m*dr/E)*BRDF_GGX((viewMatrix*vec4(-d, 0.)).xyz, geometryViewDir, normal, material); }
      if (gls && roughnessFactor < .62) { // само окно в гладком полу и на мебели
        vec3 rf = reflect(-vw, wN); float dn = zx ? rf.z : rf.x, s = dn == 0. ? -1. : -(zx ? h.z : h.x)/dn; if (s > .05 && s < 16.) { vec3 b = h + rf*s; vec2 k = vec2(zx ? b.x : b.z, b.y); float f = .04 + (1. - roughnessFactor)*.7*pow(1. - max(dot(wN, vw), 0.), 5.), e = .02 + roughnessFactor*roughnessFactor*s*.9; sp += col*cookie(k, vec4(uHqQ[i].xyz, floor(uHqQ[i].x*2. + .5)), e)*f*uHqQ[i].w*1.6*smoothstep(.62, .30, roughnessFactor); } }
    }
    hqI += max(bt, vec3(0.)); float ao = gAOt * (.72 + .28*mapN.z); irradiance += hqI*ao; bSpec += hqI*(gls ? .35 : 1.)*ao; reflectedLight.directSpecular += sp*(ao*uHqK.y); bIrr *= gAOt; bSpec *= mix(1., gAOt, .7); }`;

// Данные комнаты для шейдера: до трёх ламп и трёх окон
export function zoneFx(id, lamps, wins) {
  const u = { uHqN: { value: Math.min(3, lamps.length) }, uHqM: { value: Math.min(3, wins.length) }, uHqL: { value: arr(V4) }, uHqD: { value: arr(V4) }, uHqW: { value: arr(V4) }, uHqQ: { value: arr(V4) }, uHqZ: { value: arr(V4) } };
  lamps.slice(0, 3).forEach((l, i) => { u.uHqL.value[i].set(l.x, l.y, l.z, l.power); u.uHqD.value[i].set(...norm(l.dir), l.range); });
  wins.slice(0, 3).forEach((w, i) => { u.uHqW.value[i].set(w.x, w.y, w.z, w.ch); u.uHqQ.value[i].set(w.hw, w.hh, w.kind, w.power); u.uHqZ.value[i].set(...norm(w.dir), w.alongX ? 1 : 0); });
  return { id, u };
}
const norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
