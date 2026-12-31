// PBR-материалы: MeshStandardMaterial + запечённый свет (атлас / вершины / пробы), грязь, лужи, пыль.
import * as THREE from 'three';
import { MATS } from './level/materials_def.js';
import { CONFIG } from './config.js';
import { file } from './files.js';
import { PRINTED } from './level/printed.js';
import { loadGlove } from './weapons/glove.js';
import { FIRE_GLSL } from './level/fire.js';
import { hqShared, HQ_PARS, HQ_MAIN } from './effects/hq_light.js';
import { YARD_GLSL, YARD_MAIN, AGED_MAIN } from './level/ground.js';

// Сжатие яркости перед сглаживанием MSAA: без него края ярких пятен рвутся. Обратное преобразование в bodycam.js
// Сила сжатия следует за экспозицией прошлого кадра: и в тёмном подвале, и на солнце белое попадает в середину шкалы, полутона не теряются
export const HOUSE_GLSL = 'uniform vec4 uHouse[2]; uniform vec4 uHouseY; float inHouse(vec3 p, float m, float dy){ vec4 a = uHouse[0], b = uHouse[1]; float k = step(a.x - m, p.x)*step(p.x, a.z + m)*step(a.y - m, p.z)*step(p.z, a.w + m)*step(p.y, uHouseY.x + dy); k = max(k, step(b.x - m, p.x)*step(p.x, b.z + m)*step(b.y - m, p.z)*step(p.z, b.w + m)*step(uHouseY.y, p.y)*step(p.y, uHouseY.z + dy)); return k; }\n';
export const HDR_DECL = 'uniform sampler2D uExpT; float hdrK(){ return clamp(texture2D(uExpT, vec2(.5)).r * .85, .08, 6.8); }\n';
export const HDR_ENCODE = '{ gl_FragColor.rgb = max(gl_FragColor.rgb, vec3(0.)); gl_FragColor.rgb /= 1. + hdrK() * max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)); }';
// Сложение света в сжатой шкале: фон гаснет ровно настолько, чтобы сумма не вышла за предел
export const HDR_ADD = '{ gl_FragColor.rgb = max(gl_FragColor.rgb, vec3(0.)); float hk = hdrK(), hm = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)); gl_FragColor = vec4(gl_FragColor.rgb / (1. + hk * hm), hk * hm / (1. + hk * hm)); }';
export const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
export const shared = {
  uExpT: { value: null },   // экспозиция прошлого кадра, 1×1
  uLM0: { value: null }, uLM1: { value: null }, uLM2: { value: null }, uLM3: { value: null }, uRain: { value: 0 }, uGear: { value: 0 }, uWx: { value: new THREE.Vector4() }, uDetail: { value: null }, uGc: { value: null }, uGn: { value: null }, uOc: { value: null }, uOn: { value: null }, uFire: { value: new THREE.Vector3() }, uFireC: { value: new THREE.Vector3() }, uMir: { value: null }, uMirP: { value: new THREE.Vector4() }, uMirF: { value: new THREE.Vector4() },   // отражение: картинка; высота воды, включено, размер кадра; туман
  uSunN: { value: null }, uSunF: { value: null }, uSunNM: { value: new THREE.Matrix4() }, uSunFM: { value: new THREE.Matrix4() }, uSunPx: { value: new THREE.Vector2(.01, .04) }, uSunS: { value: 0 },   // неподвижные тени дома и деревьев: ближняя и дальняя карты
  uSunT: { value: null }, uSunM: { value: new THREE.Matrix4() }, uSunOn: { value: 0 }, uSunE: { value: 1 },   // тени людей на солнце
  uLamp: { value: Array.from({ length: 10 }, () => new THREE.Vector3()) },    // цвет*яркость*масштаб каждого канала
  uAmbMin: { value: CONFIG.render.ambientMin },
  uHouse: { value: [new THREE.Vector4(0, 0, 18, 12), new THREE.Vector4(1, 1, 0, 0)] }, uHouseY: { value: new THREE.Vector4(6.5, 0, 0, 0) },   // где «внутри»: коробка дома (x0, z0, x1, z1) и вторая коробка; y: верх первой, низ и верх второй
  uCube: { value: null }, uCubeP: { value: new THREE.Vector4() },   // отражение луж из куб-карты: включено, высота крыши, сила
};
// Чёткая тень от солнца или луны по неподвижной карте. rad: размытие края в метрах; a: поворот узора выборки
export const SUN_GLSL = `uniform highp sampler2DShadow uSunN; uniform mat4 uSunNM; uniform vec2 uSunPx; uniform float uSunS;
  float sunTap(highp sampler2DShadow t, vec3 q, vec2 k, float a) { float s = 0.; for (int i = 0; i < 8; i++) { float r = sqrt((float(i) + .5) / 8.), b = float(i) * 2.39996 + a; s += texture(t, vec3(q.xy + vec2(cos(b), sin(b)) * r * k, q.z)); } return s / 8.; }
  float sunNear(vec3 p, vec3 n, float rad, float a) { vec3 q = (uSunNM * vec4(p + n * .022, 1.)).xyz; if (any(lessThan(q, vec3(.002))) || any(greaterThan(q, vec3(.998)))) return -1.; q.z -= .00022; return sunTap(uSunN, q, rad / (uSunPx.x * vec2(textureSize(uSunN, 0))), a); }
`;
export const SUN_FAR_GLSL = `uniform highp sampler2DShadow uSunF; uniform mat4 uSunFM;
  float sunFar(vec3 p, vec3 n, float rad, float a) { vec3 q = (uSunFM * vec4(p + n * .10, 1.)).xyz; if (any(lessThan(q, vec3(.002))) || any(greaterThan(q, vec3(.998)))) return 1.; q.z -= .0006; return sunTap(uSunF, q, rad / (uSunPx.y * vec2(textureSize(uSunF, 0))), a); }
`;
const texCache = {};
export let onTexture = () => {};
export function setTextureProgress(fn) { onTexture = fn; }
export function loadTex(url, srgb, wrap = true, mip = true, raw = false) {
  return texCache[url + srgb] ??= (async () => {
    const bmp = await createImageBitmap(new Blob([await file(url)], { type: 'image/webp' }), { imageOrientation: raw ? 'none' : 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = mip ? CONFIG.render.anisotropy : 1; t.generateMipmaps = mip; if (!mip) t.minFilter = THREE.LinearFilter; t.needsUpdate = true; onTexture(url); return t;
  })();
}
const BASE = 'tex/';
export async function preloadTextures() {
  const names = [...new Set(Object.values(MATS).map(m => m.t))].filter(n => n[0] !== '@'); for (const [k, f] of Object.entries(PRINTED)) TEX[k] = f();
  await Promise.all([loadTex(BASE + 'detail.webp', false).then(t => shared.uDetail.value = t), loadTex(BASE + 'flash.webp', false, false).then(t => TEX.flash = t), loadGlove(), Promise.all(['c', 'n', 'f'].map(k => loadTex(`${BASE}glove_${k}.webp`, k === 'c'))).then(([c, n, f]) => TEX.glove = { c, n, f }), ...names.flatMap(n => [loadTex(`${BASE}${n}_c.webp`, true), loadTex(`${BASE}${n}_n.webp`, false)])]);
  for (const n of names) TEX[n] = { c: await loadTex(`${BASE}${n}_c.webp`, true), n: await loadTex(`${BASE}${n}_n.webp`, false) };
}
export const TEX = {};

// Врезка в шейдер three.js. mode: 'lm' атлас, 'vl' свет в вершинах, 'amb' кубик окружения (двигающиеся объекты)
export function patch(mat, mode, o = {}) {
  const packed = !!o.packed, grime = o.grime ?? 0, wet = o.wet ?? 0;
  mat.userData.amb ??= Array.from({ length: 6 }, () => new THREE.Vector3());
  mat.userData.u ??= { uGrime: { value: grime }, uWet: { value: wet }, uAmb: { value: mat.userData.amb }, uGlow: { value: o.glow ?? 0 }, uDirt: { value: 0 }, uMask: { value: new THREE.Vector3(...(o.mask || [0, 0, 0])) }, uCloth: { value: new THREE.Vector4(o.cloth?.seed ?? 0, o.cloth?.camo ? 1 : 0, o.cloth?.dirt ?? .5, o.cloth?.plain ?? 0) }, uFace: { value: new THREE.Vector4(...(o.skin ?? o.eye ? [...(o.skin ?? o.eye).E, (o.skin ?? o.eye).U] : [0, 0, 0, 1])) }, uSunK: { value: new THREE.Vector2() }, uSkin: { value: new THREE.Vector4(o.skin?.stubble ?? 0, o.skin?.seed ?? 0, 0, 0) }, uKnit: { value: new THREE.Vector4(o.knit?.rib ?? .003, o.knit?.seed ?? 0, o.knit?.dirt ?? 0, 0) }, uKnitC: { value: new THREE.Vector3(...(o.knit?.color ?? [0, 0, 0])) }, uCa: { value: new THREE.Color(o.cloth?.camo?.[0] ?? 0) }, uCb: { value: new THREE.Color(o.cloth?.camo?.[1] ?? 0) }, uCc: { value: new THREE.Color(o.cloth?.camo?.[2] ?? 0) } };
  mat.defines = { ...(mat.defines || {}), [`MODE_${mode.toUpperCase()}`]: 1, ...(o.hq ? { HQ: 1 } : {}), ...(packed ? { PACKED_NR: 1 } : {}), ...(o.glow !== undefined ? { GLOW_CH: o.glow } : {}), ...(o.dyn ? { UV_GRIME: 1 } : {}), ...(o.cloth ? { CLOTH: 1 } : {}), ...(o.unit ? { UNIT: o.unit.kind } : {}), ...(o.skin?.relief ? { RELIEF: 1 } : {}), ...(o.veil ? { VEIL: 1 } : {}), ...(o.mask ? { MASK: 1 } : {}), ...(o.skin ? { SKIN: 1 } : {}), ...(o.hair ? { HAIRS: o.hair } : {}), ...(o.knit ? { KNIT: 1 } : {}), ...(o.eye ? { EYE: 1 } : {}), ...(o.lids ? { LIDS: 1 } : {}), ...(o.dim ? { DIM: o.dim.toFixed(2) } : {}), ...(o.yard ? { YARD: 1 } : {}), ...(o.coat ? { COAT: 1 } : {}), ...(o.card ? { CARD: 1 } : {}), ...(o.arm ? { ARM: 1, [o.arm === 'glove' ? 'ARM_GLOVE' : 'ARM_SLEEVE']: 1 } : {}), ...(o.hand ? { HAND: 1 } : {}), ...(o.gun ? { GUN: o.gun } : {}), ...(o.aged ? { AGED: 1 } : {}), ...(o.aged === 2 ? { BRICKS: 1 } : {}) };
  const ambient = mat.userData.u;
  mat.onBeforeCompile = s => {
    if (o.hq) Object.assign(s.uniforms, hqShared, o.hq); Object.assign(s.uniforms, shared, ambient, { uGlowK: { value: o.k ?? 1 }, uTile: { value: o.tile ?? 1 } }); if (o.unit) { const u = o.unit.look; Object.assign(s.uniforms, { uU: { value: u.camo }, uGearT: { value: new THREE.Vector4(u.gear.r, u.gear.g, u.gear.b, u.gearK) }, uUnit: { value: new THREE.Vector4(u.seed, u.dirt, u.wear, 0) }, uFabN: { value: TEX.fabric.n }, uFab: { value: TEX.fabric.c } }); } if (o.veil) Object.assign(s.uniforms, { uVeil: { value: new THREE.Vector4(o.veil.veilC.r, o.veil.veilC.g, o.veil.veilC.b, o.veil.veil) } }); if (o.lids) Object.assign(s.uniforms, { uBlink: o.lids.u, uEyeC: { value: new THREE.Vector4(...o.lids.eye) }, uLid: { value: new THREE.Vector4(...o.lids.lid) } }); if (o.arm) Object.assign(s.uniforms, { uFab: { value: TEX.fabric.c }, uLea: { value: TEX.leather.c }, uBlood: o.blood ?? { value: 0 } }); if (o.sleeve) Object.assign(s.uniforms, { uFabN: { value: TEX.fabric.n }, uElb: { value: o.sleeve.elb }, uTw: { value: o.sleeve.tw }, uTA: { value: o.sleeve.at }, uTD: { value: o.sleeve.dir } }); if (o.hand) Object.assign(s.uniforms, { uFlex: { value: o.hand.flex }, uBend: { value: o.hand.bend }, uGlF: { value: TEX.glove.f }, uFabN: { value: TEX.fabric.n } });
    s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      #ifdef LIDS
      float lidA = 0.; { // верхнее веко скользит по глазному яблоку вниз до нижнего; uBlink < 0 раскрывает глаза шире
        vec3 d = vec3(abs(position.x), position.yz) - uEyeC.xyz; float r = length(d) / uEyeC.w, lw = uLid.w * (d.x > 0. ? 1.24 : .98), q = min(1., d.x * d.x / (lw * lw)), an = atan(d.y, d.z), U = mix(uLid.x, uLid.z, q), L = mix(uLid.y, uLid.z, q), m = (U + L) * .5, k = smoothstep(.70, .80, r) * smoothstep(1.95, 1.25, r) * step(0., d.z);
        lidA = (U - L) * 1.07 * k * (an > m ? uBlink * (1. - smoothstep(U + .10, U + .95, an)) : -.14 * max(uBlink, 0.) * smoothstep(L - .7, L, an)); float cs = cos(lidA), sn = sin(lidA); objectNormal.yz = vec2(objectNormal.y * cs - objectNormal.z * sn, objectNormal.y * sn + objectNormal.z * cs); }
      #endif
      #ifdef ARM_SLEEVE
      int sH = position.x > 0. ? 0 : 1; vec2 sW = sH == 0 ? uElb.xy : uElb.zw; float sA = (sH == 0 ? uTw.x : uTw.y) * aReg.x; objectNormal = twist(normalize(normal * (1. - sW.x - sW.y) + aN1 * sW.x + aN2 * sW.y), uTD[sH], sA);
      #endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef LIDS
      if (lidA != 0.) { vec2 d = transformed.yz - uEyeC.yz; float cs = cos(lidA), sn = sin(lidA); transformed.yz = uEyeC.yz + vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs); }
      #endif
      #ifdef HAND
      { int id = int(aFx.x + .5); vFlex = aFx.y * (id == 15 ? clamp(dot(normalize(position.xy), uBend), 0., 1.) : uFlex[id]); transformed += normal * (aFx.z * .001 * vFlex); }   // ткань собирается на согнутом суставе
      #endif
      #ifdef ARM_SLEEVE
      transformed = twist(position + aP1 * sW.x + aP2 * sW.y - uTA[sH], uTD[sH], sA) + uTA[sH]; vAO = aAO.x * (1. - sW.x - sW.y) + aAO.y * sW.x + aAO.z * sW.y;   // форма ткани по углу локтя и поворот вслед за кистью
      #endif`).replace('#include <common>', `#include <common>
      #ifdef LIDS
      uniform float uBlink; uniform vec4 uEyeC, uLid;
      #endif
      varying vec3 vWPos; varying vec3 vWNor; uniform vec3 uLamp[10];
      #if defined(MASK) || defined(SKIN) || defined(HAIRS) || defined(EYE)
      varying vec3 vBind;
      #endif
      #ifdef SKIN
      varying vec3 vBnS;
      #endif
      #ifdef GUN
      attribute float aEdge; varying float vEdge;
      #endif
      #ifdef ARM
      varying vec3 vBp, vBn;
      #ifdef HAND
      attribute vec3 aFx; uniform float uFlex[16]; uniform vec2 uBend; varying float vFlex;
      #else
      attribute vec4 aReg; attribute vec3 aP1, aP2, aN1, aN2, aAO; uniform vec4 uElb; uniform vec2 uTw; uniform vec3 uTA[2], uTD[2]; varying vec4 vReg; varying vec2 vSu; varying float vAO;
      vec3 twist(vec3 v, vec3 a, float t) { float c = cos(t), s = sin(t); return v * c + cross(a, v) * s + a * dot(a, v) * (1. - c); }
      #endif
      #endif
      #ifdef MODE_LM
      attribute vec2 lmuv; varying vec2 vLm;
      #endif
      #ifdef MODE_VL
      attribute vec3 vl0; attribute vec3 vl1; attribute vec3 vl2; attribute float vl3; varying vec3 vIrr; varying float vSun;
      #ifdef HQ
      varying vec3 vHq;
      #endif
      #endif
      #ifdef MODE_VA
      attribute vec3 airr; varying vec3 vIrr;
      #endif`).replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wp4 = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4;
      #endif
      vWPos = (modelMatrix * wp4).xyz; vWNor = normalize(mat3(modelMatrix) * objectNormal);
      #if defined(MASK) || defined(SKIN) || defined(HAIRS) || defined(EYE)
        vBind = position;
      #endif
      #ifdef SKIN
        vBnS = normal;
      #endif
      #ifdef GUN
        vEdge = aEdge;
      #endif
      #ifdef ARM
        vBn = normal;
        #ifdef HAND
        vBp = position;
        #else
        vReg = aReg; vBp = position / 1.72; vSu = uv;
        #endif
      #endif
      #ifdef MODE_LM
        vLm = lmuv;
      #endif
      #ifdef MODE_VA
        vIrr = airr;
      #endif
      #ifdef MODE_VL
        #ifdef HQ
        vSun = 0.; vHq = vec3(vl0.g*vl0.g, vl2.r*vl2.r, vl2.g*vl2.g); vIrr = uLamp[2]*(vl0.b*vl0.b)+uLamp[3]*(vl1.r*vl1.r)+uLamp[4]*(vl1.g*vl1.g)+uLamp[5]*(vl1.b*vl1.b);
        #else
        vSun = vl0.r*vl0.r; vIrr = uLamp[1]*(vl0.g*vl0.g)+uLamp[2]*(vl0.b*vl0.b)+uLamp[3]*(vl1.r*vl1.r)+uLamp[4]*(vl1.g*vl1.g)+uLamp[5]*(vl1.b*vl1.b)+uLamp[6]*(vl2.r*vl2.r)+uLamp[7]*(vl2.g*vl2.g)+uLamp[8]*(vl2.b*vl2.b)+uLamp[9]*(vl3*vl3);
        #endif
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      ${HDR_DECL}${HOUSE_GLSL}
      varying vec3 vWPos; varying vec3 vWNor; uniform vec3 uLamp[10]; uniform sampler2D uDetail; uniform float uGrime, uWet, uAmbMin, uGlowK, uDirt, uRain; uniform vec4 uWx; uniform float uGear, uTile; vec3 gRip = vec3(0.); vec2 gWr = vec2(0.);   // намокание: насколько глаже ткань и где капля
      #ifdef MODE_LM
      varying vec2 vLm; uniform sampler2D uLM0, uLM1, uLM2, uLM3;
      #endif
      #if defined(MODE_VL) || defined(MODE_VA)
      varying vec3 vIrr;
      #endif
      #ifdef HQ
      #ifdef MODE_VL
      varying vec3 vHq;
      #endif
      ${HQ_PARS}
      #endif
      #ifdef MODE_AMB
      uniform vec3 uAmb[6];
      #endif
      float gH = 0., gWear = 0.;
      #ifdef GUN
      varying float vEdge;
      #endif
      #ifdef ARM
      varying vec3 vBp, vBn; uniform sampler2D uFab, uLea; uniform float uBlood;
      #ifdef HAND
      varying float vFlex; uniform sampler2D uGlF, uFabN; vec3 gGN = vec3(0., 0., 1.); float gAO = 1., gRg = .8, gFz = 0.;
      #else
      varying vec4 vReg; varying vec2 vSu; varying float vAO; uniform sampler2D uFabN; float gAO = 1.; const float gFz = 1.; vec2 gWv = vec2(0.);
      #endif
      vec3 gGeo = vec3(0., 0., 1.);
      vec3 tri(sampler2D t, float s) { vec3 w = pow(abs(normalize(vBn)), vec3(4.)); w /= w.x + w.y + w.z; return texture2D(t, vBp.zy * s, .9).rgb * w.x + texture2D(t, vBp.xz * s, .9).rgb * w.y + texture2D(t, vBp.xy * s, .9).rgb * w.z; }
      #endif
      #if defined(ARM) || defined(SKIN) || defined(KNIT)
      vec3 bumpH(vec3 p, vec3 n, float h, float fd) { vec3 sx = dFdx(p), sy = dFdy(p), a = cross(sy, n), b = cross(n, sx); float d = dot(sx, a) * fd; vec3 g = sign(d) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(d) * n - g); }
      #endif
      #ifdef YARD
      ${YARD_GLSL}
      #endif
      #if defined(MASK) || defined(SKIN) || defined(HAIRS) || defined(EYE)
      varying vec3 vBind;
      #endif
      #ifdef EYE
      uniform vec4 uFace;
      #endif
      #ifdef KNIT
      uniform vec4 uKnit; uniform vec3 uKnitC;
      #endif
      #ifdef MASK
      uniform vec3 uMask;
      #endif
      #ifdef SKIN
      varying vec3 vBnS; uniform vec4 uFace, uSkin; float gRg = .6;
      #endif
      #ifdef UNIT
      uniform vec3 uU[5]; uniform vec4 uGearT, uUnit; uniform sampler2D uFabN, uFab; vec2 gFn = vec2(0.);
      #endif
      #ifdef VEIL
      uniform vec4 uVeil;
      #endif
      #ifdef CLOTH
      uniform vec4 uCloth; uniform vec3 uCa, uCb, uCc;
      #endif
      uniform highp sampler2D uSunT; uniform mat4 uSunM; uniform float uSunOn, uSunE; const vec3 SUND = vec3(-.50161, .60193, .62200);
      ${SUN_GLSL}
      ${FIRE_GLSL}
      float sunNoise() { return fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))*6.283; }
      // Сколько солнца заслонили люди: 1 свет, 0 тень
      float sunMap(vec3 p, float bias, float rad) {
        vec3 q = (uSunM*vec4(p, 1.)).xyz*.5 + .5; if (any(lessThan(q, vec3(.004))) || any(greaterThan(q, vec3(.996)))) return 1.; float s = 0., a = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))*6.283; mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a))/1536.;
        for (int i = 0; i < 6; i++) { float k = float(i) + .5, b = k*2.4; s += step(q.z - bias, texture2D(uSunT, q.xy + r*vec2(cos(b), sin(b))*sqrt(k/6.)*rad).r); } vec2 ed = smoothstep(vec2(0.), vec2(.05), min(q.xy, 1. - q.xy)); return mix(1., s/6., ed.x*ed.y);
      }
      #if defined(MODE_LM) || defined(MODE_VL)
      uniform sampler2D uMir; uniform vec4 uMirP, uMirF; uniform samplerCube uCube; uniform vec4 uCubeP;
      #ifdef MODE_VL
      varying float vSun;
      #endif
      // e: свет солнца из запечённой карты. Если есть чёткая карта теней, из запечённого остаётся только отражённая часть, а прямые лучи считаются по нормали каждой точки
      float sunVis(float e) {
        float nl = dot(normalize(vWNor), SUND), E = uSunE*max(nl, .02);
        if (uSunS > .5) return nl < .02 ? 1. : max(.06*min(1., e/E), 1. - E/max(e, 1e-4)*smoothstep(.12, .85, e/E));
        if (uSunOn < .5 || e < .02) return 1.; float lit = smoothstep(.35, .75, e/(uSunE*max(nl, .08)))*step(.02, nl); return lit <= 0. ? 1. : 1. - lit*(1. - sunMap(vWPos + vWNor*.012, .00035, 2.3))*.90;
      }
      float sunDirect(float e) { // доля прямого солнца в точке
        vec3 n = normalize(vWNor); float nl = dot(n, SUND); if (uSunS < .5 || nl < .015) return 0.; float c = smoothstep(.015, .07, e/(uSunE*max(nl, .05)));
        #ifdef MODE_VL
        if (vWPos.x < -.05 || vWPos.x > 18.05 || vWPos.z < -.05 || vWPos.z > 12.05) c = 1.;   // на улице у крупных предметов мало вершин: верим только карте теней
        #endif
        if (c <= 0.) return 0.;
        float s = sunNear(vWPos, n, .030, sunNoise()); if (s < 0.) s = smoothstep(.3, .7, e/(uSunE*nl)); if (uSunOn > .5 && s > 0.) s *= sunMap(vWPos + n*.012, .00035, 2.3); return s*c; }
      #elif defined(MODE_AMB)
      uniform vec2 uSunK;   // x: стоит ли владелец на солнце, y: накладывать ли тень людей (на оружие в кадре нет)
      #endif
      vec3 h3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
      vec3 bead(vec2 g, float k) { // капля в своей клетке: наклон поверхности и маска. k: сколько клеток занято
        vec2 id = floor(g); vec3 h = h3(id); float r = (.13 + .28 * h.z * h.z) * clamp((k - h.x) * 5., 0., 1.); if (r < .03) return vec3(0.); vec2 d = (fract(g) - .5 - (h3(id + 57.).xy - .5) * (1. - 2.2 * r)) / r; float l = dot(d, d); return l > 1. ? vec3(0.) : vec3(d, smoothstep(1., .55, l)); }
      #if defined(MODE_LM) || defined(MODE_VL)
      vec2 ring(vec2 g, float t) { // круг от капли: у каждой клетки своё время, каждый раз новое место
        vec2 id = floor(g); float h = h3(id).x, p = t * (.9 + .5 * h) + h * 9., n = floor(p); p -= n; vec2 d = fract(g) - .3 - .4 * h3(id + n * 17.).yz; float l = length(d), k = (l - p * .28) / (.035 + .045 * p); return d / (l + .002) * sin(k * 3.) * exp(-k * k * 1.4) * (1. - p) * (1. - p); }
      vec2 rill(vec2 q, float s, float t) { // струйка: ползёт вниз, голова толще хвоста. x: сколько воды, y: наклон поверхности вбок
        float x = q.x * s + .50 * sin(q.y * 2.3 + s) + .16 * sin(q.y * 8.7 + q.x * 3.), id = floor(x); vec3 h = h3(vec2(id, s)); float y = q.y * (.35 + .5 * h.z) + t * (.10 + .34 * h.y * h.y) + h.x * 9., p = fract(y); h = h3(vec2(id + 31., floor(y) + s)); if (h.x > .70) return vec2(0.);
        float e = fract(x) - .5 - (h.y - .5) * .4, w = mix(.10, .24, exp(-p * 16.)) * (.7 + .6 * h.z), k = e / w; return vec2(1., k) * smoothstep(1., .35, abs(k)) * smoothstep(0., .012, p) * pow(1. - p, 1.3); }
      #endif
      vec3 bakedIrr(vec3 n) {
        #ifdef MODE_LM
          vec3 a = texture2D(uLM0, vLm).rgb, b = texture2D(uLM1, vLm).rgb, c = texture2D(uLM2, vLm).rgb; a *= a; b *= b; c *= c;
          #ifdef HQ
          gHq = vec3(a.g, c.r, c.g); return uLamp[2]*a.b+uLamp[3]*b.r+uLamp[4]*b.g+uLamp[5]*b.b + uAmbMin;
          #endif
          float e = texture2D(uLM3, vLm).r; e *= e;
          return uLamp[0]*(a.r*sunVis(a.r))+uLamp[1]*a.g+uLamp[2]*a.b+uLamp[3]*b.r+uLamp[4]*b.g+uLamp[5]*b.b+uLamp[6]*c.r+uLamp[7]*c.g+uLamp[8]*c.b+uLamp[9]*e + uAmbMin;
        #elif defined(MODE_VL)
          #ifdef HQ
          gHq = vHq;
          #endif
          return vIrr + uLamp[0]*(vSun*sunVis(vSun)) + uAmbMin;
        #elif defined(MODE_VA)
          return vIrr + uAmbMin;
        #else
          vec3 q = n * n; return q.x * (n.x > 0. ? uAmb[0] : uAmb[1]) + q.y * (n.y > 0. ? uAmb[2] : uAmb[3]) + q.z * (n.z > 0. ? uAmb[4] : uAmb[5]) + uAmbMin;
        #endif
      }`).replace('#include <map_fragment>', `#include <map_fragment>
      float gPud = 0.0; vec3 gNR = vec3(.5,.5,1.);
      #if defined(PACKED_NR) && !defined(YARD)
      { vec4 n4 = texture2D(normalMap, vNormalMapUv); gNR = n4.xyz;
      #ifdef HQ
      gAOt = n4.a;
      #endif
      }
      #endif
      #ifdef MASK
      { float mk = step(uMask.x, vBind.y) * smoothstep(uMask.y + .003, uMask.y - .003, vBind.y) * step(abs(vBind.x), uMask.z); float kn = .5 + .5 * sin(vBind.y * 1500.) * sin(vBind.x * 1300.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.0135,.0140,.0150) * (.75 + .5 * kn), mk); }
      #endif
      #ifdef SKIN
      { // кожа: пятна тона, румянец на носу, щеках и ушах, тени под глазами, щетина, поры и жирный блеск
        vec3 b = (vBind - uFace.xyz) / uFace.w, w = pow(abs(normalize(vBnS)), vec3(4.)); w /= w.x + w.y + w.z; vec3 o = b + uSkin.y * 3.7;
        #define TRS(s) (texture2D(uDetail, o.zy * s, .3).rgb * w.x + texture2D(uDetail, o.xz * s, .3).rgb * w.y + texture2D(uDetail, o.xy * s, .3).rgb * w.z)
        vec3 d1 = TRS(2.7), d2 = TRS(9.3), d3 = TRS(41.); float hd = smoothstep(-.19, -.13, b.y), ax = abs(b.x), t1 = d1.b * .6 + d2.g * .4;
        diffuseColor.rgb *= mix(vec3(.84, .76, .72), vec3(1.05, 1.03, 1.02), smoothstep(.26, .74, t1));
        float ch = exp(-(pow((ax - .036) / .020, 2.) + pow((b.y + .034) / .020, 2.))), ns = exp(-(pow(b.x / .017, 2.) + pow((b.y + .036) / .017, 2.))) * step(-.01, b.z), er = smoothstep(.066, .076, ax) * smoothstep(.045, .02, abs(b.y + .018)); diffuseColor.rgb *= mix(vec3(1.), vec3(1.02, .79, .75), clamp((ch * .8 + ns + er * .6) * (.55 + .6 * d2.b), 0., 1.) * hd);
        float ue = exp(-(pow((ax - .031) / .017, 2.) + pow((b.y + .016) / .010, 2.))) + .8 * exp(-(pow((ax - .030) / .020, 2.) + pow((b.y - .013) / .008, 2.))); diffuseColor.rgb *= 1. - vec3(.24, .32, .30) * clamp(ue, 0., 1.) * hd;
        float lip = smoothstep(.10, .26, (diffuseColor.r - diffuseColor.g) / max(diffuseColor.r, .001) - .40), jw = smoothstep(-.036, -.056, b.y + ax * .35 - .012 * d2.b) * smoothstep(-.150, -.118, b.y) * smoothstep(-.085, -.050, b.z) * (1. - lip), st = jw * hd * uSkin.x; vec3 d4 = TRS(147.), d5 = TRS(83.); float dots = smoothstep(.40, .62, d4.b * .55 + d5.g * .45); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.034, .030, .029), clamp(st * (.26 + .30 * dots) * (.75 + .5 * d2.g), 0., .85));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.52, .47, .42), smoothstep(.60, .78, d1.r * .55 + d2.r * .45) * .55);   // грязь
        float vn = smoothstep(.022, .006, abs(d1.g * .7 + d2.r * .3 - .5)) * (1. - hd); diffuseColor.rgb *= 1. - vec3(.13, .07, .03) * vn;
        float tz = exp(-(pow(b.x / .030, 2.) + pow((b.y - .030) / .040, 2.))) * .7 + ns; gRg = mix(.66, .43, clamp(tz * hd + .35 * d2.b, 0., 1.)) + .10 * (d3.r - .5); gRg = mix(gRg, .82, clamp(st, 0., 1.) * .6);
        float px = length(fwidth(b)), fine = smoothstep(.0030, .0009, px); gH = (d3.b * mix(.00002, .00042, smoothstep(.0003, .0010, px)) + d2.g * .00030 - vn * .0002) * fine * uFace.w; }
      #endif
      #ifdef HAIRS
      { vec3 hb = texture2D(uDetail, vBind.xy * 9. + vBind.z * 3.).rgb, hd = texture2D(uDetail, vec2(vBind.x * 61. + vBind.z * 37., vBind.y * 23.)).rgb; 
        #if HAIRS == 2
        float hl = mix(.70, sampledDiffuseColor.g, smoothstep(.40, .92, sampledDiffuseColor.a)); diffuseColor.rgb = diffuse * (.07 + 1.35 * hl * hl * hl) * (.72 + .5 * hd.b) * (.80 + .40 * hb.g); diffuseColor.a = clamp(diffuseColor.a + (hl - .72) * .9 * smoothstep(.98, .6, diffuseColor.a), 0., 1.);   // пряди глубже, край волос рваный
        #else
        diffuseColor.rgb *= (.55 + .70 * hd.b) * (.70 + .60 * hb.g);
        #endif
      }
      #endif
      #ifdef EYE
      { // глаз: тень верхнего века, розовые уголки, белок не белый
        vec3 b = (vBind - uFace.xyz) / uFace.w; float sat = diffuseColor.r - diffuseColor.b, wh = smoothstep(.10, .04, abs(sat)) * smoothstep(.10, .22, diffuseColor.g), co = smoothstep(.0085, .0135, abs(abs(b.x) - .0305)); diffuseColor.rgb *= mix(1., .34, smoothstep(-.0010, .0062, b.y)) * mix(vec3(1.), vec3(.86, .74, .68), co * wh); }
      #endif
      #ifdef KNIT
      { // вязаная ткань. Развёртка в метрах: столбики вдоль лица, петли ёлочкой, ворс по краю, пыль и влажное пятно у рта
        vec2 m = vMapUv; float hem = step(1., m.y); m.y -= hem * 2.; float px = length(fwidth(m)), P = uKnit.x, a = m.x / P, f1 = smoothstep(.60, .20, px / P), f2 = smoothstep(.55, .16, px / .0019), rb = mix(.5, .5 + .5 * cos(6.28318 * a), f1), st = mix(.5, .5 + .5 * cos(6.28318 * (m.y / .0019 + abs(fract(a) - .5) * 1.7)), f2);
        vec3 n1 = texture2D(uDetail, m * 3.1 + uKnit.y).rgb, n2 = texture2D(uDetail, m * 15. + uKnit.y * 3.).rgb, n3 = texture2D(uDetail, m * 71.).rgb; float big = step(.0024, P);
        vec3 c = uKnitC * mix(1., .58 + .84 * rb, .55 + .45 * big) * (.76 + .48 * st) * (.72 + .56 * n1.b) * (.86 + .28 * n2.g); c += uKnitC * 1.1 * smoothstep(.66, .84, n3.b * .55 + n2.b * .45) * smoothstep(.0030, .0010, px);
        c = mix(c, vec3(.060, .051, .040), smoothstep(.50, .22, n1.r * .62 + n2.r * .38) * uKnit.z * .7); float damp = exp(-(pow(m.x / .030, 2.) + pow((m.y + .071) / .021, 2.))) * (1. - hem); c *= 1. - .38 * damp * (.6 + .8 * n1.g);
        float nv = 1. - abs(dot(normalize(vWNor), normalize(cameraPosition - vWPos))); c += (uKnitC * .9 + .004) * nv * nv * nv; diffuseColor.rgb = c; gH = ((rb - .5) * mix(.00016, .00050, big) + (st - .5) * .00016 + n2.b * .00030 * smoothstep(.004, .0012, px)) * 1.4; }
      #endif
      #ifdef CLOTH
      { vec2 cu = vMapUv + uCloth.x; vec3 e1 = texture2D(uDetail, cu * 1.1).rgb, e2 = texture2D(uDetail, cu * 2.9 + .31).rgb, e3 = texture2D(uDetail, cu * 11.).rgb;
        if (uCloth.y > .5) { float lum = dot(diffuseColor.rgb, vec3(.3,.59,.11)) * 3.2, a = smoothstep(.49, .515, e1.b * .62 + e2.b * .38), b = smoothstep(.52, .545, e1.g * .5 + e2.b * .5); diffuseColor.rgb = mix(mix(uCa, uCb, a), uCc, b) * clamp(lum, .3, 1.1) * .62; }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.045,.050,.046), uCloth.w); float di = smoothstep(.58, .2, e1.r * .55 + e2.r * .45); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.030,.026,.020), di * uCloth.z); diffuseColor.rgb *= .8 + .4 * e3.b; }
      #endif
      #ifdef VEIL
      { // маска: 1 закрывает рот и нос, 2 балаклава с прорезью для глаз
        vec3 b = (vBind - uFace.xyz) / uFace.w; float ax = abs(b.x), lo = -.0195 - .010 * smoothstep(.012, .0, ax) + .006 * smoothstep(.02, .06, ax), top = .0175 - .004 * smoothstep(.03, .055, ax), px = length(fwidth(b)), e = .0012 + px;
        float w = smoothstep(lo + e, lo - e, b.y); if (uVeil.w > 1.5) w = max(max(w, smoothstep(top - e, top + e, b.y)), smoothstep(.054 - e, .054 + e, ax)); w *= step(.5, uVeil.w);
        if (w > .002) { float hem = min(abs(b.y - lo + .004), uVeil.w > 1.5 ? abs(b.y - top - .004) : 1.), fin = smoothstep(.0026, .0008, px), rb = .5 + .5 * cos(6.28318 * (b.x + b.z * .6) / .0032), st = .5 + .5 * cos(6.28318 * b.y / .0021); vec3 n1 = texture2D(uDetail, b.xy * 4.1 + b.z * 2.3).rgb, c = uVeil.rgb * (.74 + .5 * n1.b) * mix(1., .62 + .50 * rb * st + .2 * rb, fin);
          c *= 1. - .30 * smoothstep(.0030, .0, hem); float nv = 1. - abs(dot(normalize(vWNor), normalize(cameraPosition - vWPos))); c += (uVeil.rgb * .8 + .004) * nv * nv * nv; diffuseColor.rgb = mix(diffuseColor.rgb, c, w); gRg = mix(gRg, .95, w); gH = mix(gH, (rb * .5 + st * .35) * .00028 * fin * uFace.w, w); } }
      #endif
      #ifdef UNIT
      { // форма: цвета пятен выбираются здесь, в картинке только их границы и затенение. Снаряжение: запечённый цвет, перекраска, пыль. Вблизи проступает плетение
        float px = length(fwidth(vMapUv)); vec3 d1 = texture2D(uDetail, vMapUv * 3.1 + uUnit.x).rgb, d2 = texture2D(uDetail, vMapUv * 13. + uUnit.x * 1.7).rgb; float fin = smoothstep(.00115, .00032, px);
        #if UNIT == 1
        float sh = gNR.b; vec3 m = sqrt(clamp(sampledDiffuseColor.rgb, 0., 1.)), f = texture2D(uFab, vMapUv * 62.).rgb; float sc = smoothstep(.55, .85, min(m.r, min(m.g, m.b))); vec3 c = mix(mix(mix(uU[0], uU[1], m.r), uU[2], m.g), uU[3], m.b); c = mix(c, uU[4], sc);
        vec2 g = (.5 - abs(fract(vMapUv * 330.) - .5)) / 330.; float rs = smoothstep(.00026, .00008, min(g.x, g.y)) * fin * (1. - sc); c *= sh * 1.28 * uUnit.z * mix(1., .72 + .56 * dot(f, vec3(.33)) + .16 * rs, .30 + .70 * fin);
        c *= .84 + .30 * d1.b; float du = smoothstep(.62, .30, d1.r * .6 + d2.r * .4) * uUnit.y; c = mix(c, vec3(.075, .063, .044), du * .22); gNR.b = .93; gFn = (texture2D(uFabN, vMapUv * 62.).xy * 2. - 1.) * .42 * fin;
        #else
        vec3 c = diffuseColor.rgb; float l = dot(c, vec3(.3, .59, .11)), so = smoothstep(.74, .84, gNR.b); c = mix(c, uGearT.rgb * l * 6.2, uGearT.w * smoothstep(.02, .06, l) * so); vec3 f = texture2D(uFab, vMapUv * 58.).rgb; c *= .52 * uUnit.z * (.86 + .26 * d1.b) * mix(1., .76 + .48 * dot(f, vec3(.33)), fin * so);
        c = mix(c, vec3(.058, .050, .037), smoothstep(.60, .28, d1.g * .6 + d2.r * .4) * uUnit.y * .26 * smoothstep(.2, .5, gNR.b)); gFn = (texture2D(uFabN, vMapUv * 58.).xy * 2. - 1.) * .40 * fin * so;
        #endif
        float nv = 1. - abs(dot(normalize(vWNor), normalize(cameraPosition - vWPos))); c += (.003 + c * .35) * nv * nv * nv * smoothstep(.7, .9, gNR.b); diffuseColor.rgb = c; }
      #endif
      #ifdef ARM_GLOVE
      { // рельеф и цвет запечены (tools/glove). Вторая карта: ткань на согнутых суставах и затенение; вблизи добавляется плетение
        vec3 g0 = texture2D(normalMap, vMapUv).xyz, g1 = texture2D(uGlF, vMapUv).xyz; gRg = g0.b; gAO = g1.b; float fb = smoothstep(.62, .84, gRg), px = length(fwidth(vMapUv)) * 38., k = clamp(vFlex, 0., 1.); vec2 n2 = mix(g0.xy, g1.xy, k) * 2. - 1.;
        vec2 fn = texture2D(uFabN, vMapUv * 38.).xy * 2. - 1.; n2 += fn * .30 * fb * smoothstep(.02, .004, px); gGN = vec3(n2, sqrt(max(.04, 1. - dot(n2, n2)))); gAO *= 1. - .22 * k;
        float nv = 1. - abs(dot(normalize(vWNor), normalize(cameraPosition - vWPos))); diffuseColor.rgb += (.005 + diffuseColor.rgb * .8) * fb * nv * nv * nv; gFz = fb; }   // ворс светится по краю
      #endif
      #ifdef ARM_SLEEVE
      { // рипстоп: редкая сетка толстых нитей, приглушённый камуфляж, строчки по шву, манжете и хлястику
        float px = length(fwidth(vSu)), cf = step(.5, vReg.y), tb = step(1.5, vReg.y); vec2 cu = tb > .5 ? vSu + vec2(.11, .43) : vSu; vec3 e1 = texture2D(uDetail, cu * 2.7).rgb, e2 = texture2D(uDetail, cu * 6.3 + .37).rgb, e3 = texture2D(uDetail, cu * 19.).rgb, f = texture2D(uFab, cu * 34.).rgb; float fl = dot(f, vec3(.33)), fin = smoothstep(.00075, .00025, px); gAO = vAO;
        float a = smoothstep(.485, .505, e1.b * .62 + e2.b * .38), b = smoothstep(.515, .535, e1.g * .5 + e2.b * .5); vec3 c = mix(mix(vec3(.0290,.0315,.0250), vec3(.0450,.0420,.0320), a), vec3(.0150,.0160,.0146), b);
        vec2 g = (.5 - abs(fract(cu / .0052) - .5)) * .0052; float rs = smoothstep(.00036, .00014, min(g.x, g.y)) * fin; c *= mix(1., .70 + .62 * fl + .14 * rs, .35 + .65 * fin);
        float R = vReg.z, sd = (1. - vReg.w) * .155, Tc = .4230, Te = .4700, dc = min(min(abs(R - Tc - .0032), abs(R - Tc - .0060)), min(abs(R - Te + .0070), abs(R - Te + .0098))), ds = min(abs(sd - .0030), abs(sd - .0062)), dt = abs(abs(vSu.y) - .0131), d = tb > .5 ? dt : mix(ds, min(dc, 1.), cf); float al = tb > .5 || cf > .5 ? vSu.x : vSu.y, st = smoothstep(.00042, .00016, d) * step(.28, fract(al / .0026)) * smoothstep(.0011, .0005, px), gr = smoothstep(.0011, .0002, d);
        c = mix(c, vec3(.040,.039,.033), st * .60); c *= 1. - .16 * gr * (1. - st); float sm = smoothstep(.0009, .0002, sd) * (1. - tb); c *= 1. - .55 * sm;
        gWv = (texture2D(uFabN, cu * 34.).xy * 2. - 1.) * .34 * fin; gH = rs * .00005 * fin + st * .00022 - gr * .00030 - sm * .0006;
        float cr = smoothstep(.030, .004, abs(e2.g * .6 + e3.g * .4 - .5)); gH -= cr * .00012 * fin; c *= 1. - .10 * cr;   // мелкие заломы
        c = mix(c, vec3(.052,.046,.037), smoothstep(.50, .24, e1.r * .5 + e2.r * .5) * .30); c *= min(1.12, .22 + 1.45 * vAO);
        float nv = 1. - abs(dot(normalize(vWNor), normalize(cameraPosition - vWPos))); c += (.004 + c * .45) * nv * nv * nv * nv; diffuseColor.rgb = c; }
      #endif
      #ifdef ARM
      if (uGear > .003) { // ткань темнеет пятнами и блестит, на ней лежат мелкие капли
        vec3 a3 = abs(normalize(vBn)); vec2 m = a3.y > max(a3.x, a3.z) ? vBp.xz : a3.x > a3.z ? vBp.zy : vBp.xy; float px = length(fwidth(vBp)), up = .5 + .5 * vWNor.y, wt = uGear * (.45 + .55 * up), sk = tri(uDetail, 6.3).b, so = smoothstep(0., .35, wt * 1.25 - sk * .75);
        #ifdef ARM_GLOVE
        const vec2 BD = vec2(.30, .40);
        #else
        const vec2 BD = vec2(.10, .20);   // ткань впитывает, капель на ней меньше
        #endif
        vec3 b1 = bead(m * 250., wt * BD.x), b2 = bead(m * 460. + 1.7, wt * BD.y); b1.z *= smoothstep(.0034, .0012, px); b2.z *= smoothstep(.0024, .0010, px); float bz = max(b1.z, b2.z); gWr = vec2(so * .5, bz * .62); gH += b1.z * .0011 + b2.z * .0005; diffuseColor.rgb *= 1. - .46 * so - .12 * bz; }
      if (uBlood > .01) { vec3 b1 = tri(uDetail, 7.3), b2 = tri(uDetail, 17.1); float bn = b1.b * .62 + b2.b * .38, bk = smoothstep(.80 - .46 * uBlood, .86 - .46 * uBlood, bn), wet = smoothstep(.92 - .46 * uBlood, .99 - .46 * uBlood, bn);
      #ifdef ARM_SLEEVE
      bk *= .75 * vAO;
      #endif
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.040,.004,.003), vec3(.085,.004,.003), wet), bk * .92); }
      #endif
      #ifdef GUN
      { vec3 k1 = texture2D(uDetail, vMapUv * .83).rgb, k2 = texture2D(uDetail, vMapUv * 3.7 + .21).rgb; float ns = k1.b * .5 + k2.b * .5; gWear = smoothstep(.62, .98, vEdge) * smoothstep(.49, .68, ns) * .8; gWear = max(gWear, smoothstep(.745, .80, ns) * .30);
        float br = texture2D(uDetail, vMapUv * vec2(.35, 9.)).b;   // след фрезы
        vec3 s1 = texture2D(uDetail, vMapUv * vec2(.21, 1.3) + .7).rgb, s2 = texture2D(uDetail, vMapUv * vec2(1.1, .17) + .13).rgb; float px = length(fwidth(vMapUv)) * 9., sc = max(smoothstep(.010 + px * .02, 0., abs(s1.b - .47)) * step(.52, s2.r), smoothstep(.010 + px * .02, 0., abs(s2.b - .53)) * step(.55, s1.g)) * smoothstep(.5, .1, px);   // царапины
        #if GUN == 1
        diffuseColor.rgb *= .78 + .30 * k1.g; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24,.235,.225), gWear * .85); gNR.b = mix(gNR.b * (.70 + .30 * k2.r + .22 * br), .42, gWear); diffuseColor.rgb += .022 * sc; gNR.b *= 1. - .25 * sc;
        #else
        diffuseColor.rgb *= .80 + .32 * k1.g; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.7 + .010, gWear * .7); gNR.b *= .82 + .30 * k2.r; gWear = 0.; diffuseColor.rgb += .016 * sc;
        #endif
        float sm = smoothstep(.55, .85, k1.g * .6 + k2.g * .4); gNR.b *= 1. - sm * .22; }   // следы рук и масла: местами глаже
      if (uGear > .003) { float gd = distance(cameraPosition, vWPos); if (gd < 1.6) { // оружие в руках намокло: плёнка и бусины воды, сверху больше
        vec2 m = vMapUv * uTile; float px = length(fwidth(m)), up = .5 + .5 * vWNor.y, k = uGear * smoothstep(1.6, 1.2, gd); vec3 b1 = bead(m * 210., k * (.22 + .50 * up)), b2 = bead(m * 420. + 3.1, k * (.34 + .46 * up)); b1.z *= smoothstep(.0034, .0012, px); b2.z *= smoothstep(.0024, .0010, px) * (1. - b1.z); float bz = max(b1.z, b2.z);
        diffuseColor.rgb *= 1. - .22 * k - .25 * bz; gNR.b *= 1. - .34 * k; gNR.xy = mix(gNR.xy, .5 + (b1.z > b2.z ? b1.xy : b2.xy) * .40, bz); gNR.b = mix(gNR.b, .14, bz); } }
      #endif
      #ifdef CARD
      { // гофрокартон: ровный крафт, еле заметные волны, заломы и подтёки
        vec2 cu = vMapUv * 1.2; float o1 = fract(dot(floor(vWPos * 1.7), vec3(.37, .61, .83))); vec3 k1 = texture2D(uDetail, cu * .9 + o1).rgb, k2 = texture2D(uDetail, cu * 3.1 + o1 * 3.).rgb, k3 = texture2D(uDetail, cu * 14.).rgb;
        float px = length(fwidth(cu)), fl = sin(cu.x * 838.) * smoothstep(.0042, .0012, px); vec3 c = vec3(.270, .172, .092) * (.86 + .15 * k1.g + .07 * k2.b + .035 * k3.r); c *= 1. + .06 * fl;
        float cr = smoothstep(.020, .004, abs(k1.b * .7 + k2.g * .3 - .47)) * smoothstep(.45, .7, k1.g), w = k1.r * .72 + k2.r * .28, st = smoothstep(.40, .37, w), rim = smoothstep(.028, .0, abs(w - .39)); c = mix(c, c * 1.22 + .010, cr * .35); c *= 1. - .16 * st - .20 * rim;
        diffuseColor.rgb = c; gNR = vec3(.5 + (cr - .5) * .10, .5 + fl * .05, .92); }
      #endif
      #ifdef YARD
      ${YARD_MAIN}
      #elif defined(AGED)
      ${AGED_MAIN}
      #endif
      #ifndef YARD
      if (uGrime > 0.001) {
        vec3 an = abs(vWNor); vec2 duv = an.y > .6 ? vWPos.xz : (an.x > an.z ? vWPos.zy : vWPos.xy);
        #ifdef UV_GRIME
          duv = vMapUv * .9;
        #endif
        vec3 d1 = texture2D(uDetail, duv * .23).rgb, d2 = texture2D(uDetail, duv * .71 + .37).rgb;
        float g = d1.r * .6 + d2.r * .4, nz = d1.b * .65 + d2.b * .35, ry = vWPos.y - (vWPos.y > 3.1 ? 3.2 : 0.0);
        diffuseColor.rgb *= 1.0 - uGrime * .62 * smoothstep(.62, .16, g);
        #if defined(MODE_LM) || defined(MODE_VL)
        if (an.y < .6) {
          float low = smoothstep(.62, 0., ry + (nz - .5) * .95), top = smoothstep(2.15, 3.0, ry + (d1.g - .5) * 1.1);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.40,.35,.29), low * min(1., uGrime) * .8);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.55,.50,.40), top * min(1., uGrime) * .55);
        }
        #endif
        if (an.y > .6 && vWNor.y > 0.) {
          float du = smoothstep(.35, .9, d2.g * .6 + d1.g * .4) * min(1., uGrime);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.115,.105,.09), du * .5); gNR.b = mix(gNR.b, .95, du * .6);
          float np = texture2D(uDetail, duv * .19 + .23, 3.).b * .62 + texture2D(uDetail, duv * .47 + .61, 2.).b * .38; gPud = uWet > 0. ? smoothstep(.0, .055, mix(nz, np, .86) - (1.00 - uWet * .72)) : 0.;
          diffuseColor.rgb *= 1. - gPud * .5;
        }
      }
      #endif
      #if defined(MODE_LM) || defined(MODE_VL)
      if (uRain > .01) { // дождь: снаружи всё темнеет и блестит, на плоском стоят лужи
        float ou = 1. - inHouse(vWPos, .30, 0.); float px = length(fwidth(vWPos)); if (ou > .5) { float fl = smoothstep(.6, .9, vWNor.y), n0 = texture2D(uDetail, vWPos.xz * .31 + .37).b;
          #ifndef YARD
          gPud = max(gPud, fl * smoothstep(.44, .60, n0) * uRain); diffuseColor.rgb *= 1. - uRain * (.38 + .22 * fl); gNR.b *= 1. - uRain * .45;
          #endif

          float fa = uWx.y * (1. - step(7.8, vWPos.x)*step(vWPos.x, 10.4)*step(12.2, vWPos.z)*step(vWPos.z, 13.55)*step(vWPos.y, 2.5)); // идёт дождь и сверху нет козырька
          if (fa > .01) {
            #ifdef COAT
            { gPud = 0.; bvec3 ax = greaterThan(abs(vWNor), vec3(.6)); vec2 m = ax.y ? vWPos.xz : ax.x ? vWPos.zy : vWPos.xy; float cl = 1. - .45 * step(abs(vWNor.y), .6); vec3 b1 = bead(m * 105., .72 * cl) * smoothstep(.0080, .0026, px), b2 = bead(m * 220. + 2.3, .80 * cl) * smoothstep(.0045, .0015, px); vec3 b = b1.z > b2.z ? b1 : b2; b.xy *= b.z * .55; gRip += ax.y ? vec3(b.x, 0., b.y) : ax.x ? vec3(0., b.y, b.x) : vec3(b.xy, 0.); gNR.b = mix(gNR.b, .12, min(b.z, 1.)); diffuseColor.rgb *= 1. - .30 * min(b.z, 1.); }   // на лаке и стекле вода собирается в бусины
            #endif
            float up = smoothstep(.75, .97, vWNor.y) * smoothstep(.024, .007, px);
            #ifdef COAT
            up = 0.;
            #endif
            if (up > .01) { vec2 r = ring(vWPos.xz * 3.7, uWx.x) + ring(vWPos.xz * 6.1 + 4.7, uWx.x * 1.15) + ring(vWPos.zx * 9.7 + 1.3, uWx.x * 1.3); gRip.xz = r * up * fa * mix(.24, .80, gPud); }   // круги на лужах и мокром бетоне, вдали гаснут
            if (gPud > .01) gRip.xz += (texture2D(uDetail, vWPos.xz * .83 + uWx.x * vec2(.021, -.017)).rg - .5) * .11 * gPud * fa;   // рябь
            float vs = smoothstep(.62, .30, abs(vWNor.y)); if (vs > .01) { // по отвесному стекает вода: плёнка пятнами и бегущие струйки
              bool sx = abs(vWNor.x) > abs(vWNor.z); vec2 q = vec2(sx ? vWPos.z : vWPos.x, vWPos.y); float f1 = textureLod(uDetail, q * vec2(1.3, .13) + .4, max(0., log2(px * 700.))).g * .6 + textureLod(uDetail, q * vec2(.47, .21) + .1, max(0., log2(px * 240.))).b * .4, film = smoothstep(.40, .60, f1) * vs * fa; gNR.b = max(gNR.b, .36 * vs * fa); float nr = smoothstep(.016, .004, px) * vs * fa;
              vec2 w = nr > .01 ? (rill(q, 7.3, uWx.x) + rill(q + 5.7, 15.1, uWx.x)) * nr : vec2(0.); w.x = min(w.x, 1.);
              diffuseColor.rgb *= 1. - .32 * film - .32 * w.x; gNR.b = mix(gNR.b, max(gNR.b * .62, .27), film); gNR.b = mix(gNR.b, .12, w.x * .8); gNR.xy = mix(gNR.xy, vec2(.5), min(.9, film * .50 + w.x * .5)); w.y *= .80; gRip += sx ? vec3(0., 0., w.y) : vec3(w.y, 0., 0.); }
          } }
      }
      #endif
      #if defined(MODE_AMB) && (!defined(PACKED_NR) || defined(UNIT)) && !defined(ARM) && !defined(EYE)
      if (uRain * uWx.y > .01) { gWr.x = uWx.y * (1. - smoothstep(-.6, -.2, vWPos.x)*smoothstep(18.6, 18.2, vWPos.x)*smoothstep(-.6, -.2, vWPos.z)*smoothstep(12.6, 12.2, vWPos.z)) * (.60 + .40 * vWNor.y); diffuseColor.rgb *= 1. - .42 * gWr.x; gNR.b *= 1. - .35 * gWr.x; }   // люди снаружи: одежда темнее и блестит
      #endif
      #ifdef GLOW_CH
        totalEmissiveRadiance += uLamp[GLOW_CH] * uGlowK;
      #endif`);
    if (o.skin) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRg, .2, 1.) * (1. - .35 * gWr.x);'); else if (o.arm === 'glove') s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(gRg, .06, 1.) * (1. - .40 * gWr.x), .16, gWr.y);'); else if (!packed && mode === 'amb') s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor * (1. - .40 * gWr.x), .16, gWr.y);');
    if (o.arm === 'glove') s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'gGeo = normal; normal = normalize(tbn * gGN); if (uGear > .003) normal = bumpH(-vViewPosition, normal, gH, faceDirection);');
    else if (o.arm) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `gGeo = normal; { // плетение по развёртке: без ступенек, которые даёт разность высот между пикселями вблизи
        vec2 d1 = dFdx(vSu), d2 = dFdy(vSu); vec3 p1 = dFdx(-vViewPosition), p2 = dFdy(-vViewPosition); float s = sign(d1.x * d2.y - d1.y * d2.x); normal = normalize(normal + s * (gWv.x * normalize(p1 * d2.y - p2 * d1.y + 1e-12) + gWv.y * normalize(p2 * d1.x - p1 * d2.x + 1e-12))); } normal = bumpH(-vViewPosition, normal, gH, faceDirection);`);
    else if (o.skin?.relief) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '{ vec3 mn = texture2D(normalMap, vNormalMapUv).xyz * 2. - 1.; normal = normalize(tbn * vec3(mn.xy, sqrt(max(.05, 1. - dot(mn.xy, mn.xy))))); } normal = bumpH(-vViewPosition, normal, gH, faceDirection);'); else if (o.skin || o.knit) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'normal = bumpH(-vViewPosition, normal, gH, faceDirection);');
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${HDR_ENCODE}`);
    if (packed) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(roughness * gNR.b, .05, 1.); roughnessFactor = mix(roughnessFactor, .07, gPud);`)
      .replace('#include <normal_fragment_maps>', `vec3 mapN; mapN.xy = (gNR.xy * 2. - 1.) * normalScale * (1. - gPud);${o.unit ? ' mapN.xy += gFn;' : ''} mapN.z = sqrt(max(.05, 1. - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); if (dot(gRip, gRip) > 0.) normal = normalize(normal + mat3(viewMatrix) * gRip);`);
    if (o.arm) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
      #undef RE_Direct
      #define RE_Direct RE_Direct_Cloth
      // Свет вскользь: у границы тени мелкий рельеф сходит на нет, граница плавная, а не из отдельных светлых точек
      void RE_Direct_Cloth(IncidentLight l, vec3 p, vec3 n, vec3 v, vec3 cn, PhysicalMaterial m, inout ReflectedLight r) { float g = dot(gGeo, l.direction); l.color *= smoothstep(-.02, .20, g); RE_Direct_Physical(l, p, normalize(mix(gGeo, n, smoothstep(.02, .42, g))), v, cn, m, r); }`);
    if (o.gun === 1) s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, .92, gWear);');
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      vec3 wN = inverseTransformDirection(normal, viewMatrix), bIrr = bakedIrr(wN);
      { float fk = fireAt(vWPos); if (fk > 0.) { IncidentLight fl; fl.direction = normalize((viewMatrix*vec4(uFire - vWPos, 0.)).xyz); fl.color = uFireC*fk; fl.visible = true; RE_Direct(fl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); } }
      #if defined(MODE_LM) || defined(MODE_VL)
      bIrr *= clamp(1. + .75*(wN.y - normalize(vWNor).y), .35, 1.5);   // неба сверху больше: верхние грани рельефа светлее нижних
      if (uSunS > .5) {
        #ifdef MODE_LM
        float se = texture2D(uLM0, vLm).r; se *= se;
        #else
        float se = vSun;
        #endif
        float sd = sunDirect(se); if (sd > .002) { IncidentLight sl; sl.direction = normalize((viewMatrix*vec4(SUND, 0.)).xyz); sl.color = uLamp[0]*(uSunE*sd); sl.visible = true; RE_Direct(sl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }
      }
      #endif
      #ifdef PACKED_NR
        bIrr *= .72 + .28 * mapN.z;
      #endif
      #ifdef YARD
        bIrr *= gAO1; reflectedLight.directDiffuse *= mix(1., gAO1, .6);
      #endif
      #ifdef ARM
        bIrr *= gAO; reflectedLight.directDiffuse *= mix(1., gAO, .55); reflectedLight.directSpecular *= gAO * (1. - .55 * gFz); reflectedLight.directDiffuse *= smoothstep(.05, .42, gAO);   // у ткани блик слабый: глубже чёрное, заметнее литые накладки
      #endif
      vec3 bSpec = bIrr;
      #ifdef ARM_GLOVE
        { vec3 rf = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix); float rg = material.roughness, hz = smoothstep(-.06 - rg * .5, .10 + rg * .6, rf.y); bSpec = mix(bakedIrr(rf) * mix(.16, 1.35, hz) * gAO, bIrr, smoothstep(.25, .75, rg)); }   // накладка и стекло отражают небо над горизонтом
      #endif
      #ifdef MODE_AMB
      if (uSunOn*uSunK.x > .01) { // человек и оружие на солнце: прямой свет с одной стороны, собственная тень с другой
        vec3 sn = inverseTransformDirection(normal, viewMatrix), sr = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix); float nl = max(dot(sn, SUND), 0.), v = uSunK.y > .5 && nl > 0. ? sunMap(vWPos + sn*.03, .0006, 2.) : 1., vs = nl > 0. && uSunS > .5 ? sunNear(vWPos, sn, .045, sunNoise()) : 1., ex = clamp(2./(pow(material.roughness, 4.) + .002), 4., 500.); if (vs >= 0.) v *= vs; vec3 sc = uLamp[0]*(uSunE*uSunK.x*v);
        bIrr = bIrr*mix(1., .55, uSunK.x) + sc*nl; bSpec = bIrr + sc*pow(max(dot(sr, SUND), 0.), ex)*(ex + 2.)*.11; }
      #endif
      #ifdef DIM
        bIrr *= DIM; bSpec *= DIM * .5;   // внутри рта темно
      #endif
      #ifdef GUN
        { vec3 rf = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix); float hz = smoothstep(-.10 - material.roughness * .35, .16 + material.roughness * .45, rf.y); bSpec = mix(bakedIrr(rf), bIrr, material.roughness * .35) * mix(.11, 1.14, hz) * mix(1., .55, material.roughness); }   // металл отражает то, что над ним, а не то, на что смотрит
      #endif
      #ifdef YARD
        if (gPud > .01) { // лужа отражает дом, забор и небо над ними
          vec3 rf = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix); rf.y = max(rf.y, .002); vec3 a = (vec3(-.3, 0., -.3) - vWPos) / rf, b = (vec3(18.3, 6.7, 12.3) - vWPos) / rf, lo = min(a, b), hi = max(a, b); float t0 = max(lo.x, max(lo.y, lo.z)), t1 = min(hi.x, min(hi.y, hi.z));
          vec2 f = (mix(vec2(-9., -7.), vec2(27., 22.2), step(vec2(0.), rf.xz)) - vWPos.xz) / rf.xz; float fy = rf.y * min(f.x, f.y), sky = smoothstep(2.1, 2.5, fy + .25 * sin((vWPos.x + vWPos.z) * 3.)), k = mix(.16, 1.25, sky); if (t1 > max(t0, 0.)) { vec3 h = vWPos + rf * max(t0, 0.); float w = abs(fract(h.x / 3.) - .5) + abs(fract(h.z / 3.) - .5); k = mix(.20, .07, smoothstep(.62, .58, w) * step(1., h.y)); }
          k *= 1. - clamp(dot(gRip.xz, normalize(cameraPosition.xz - vWPos.xz)) * 1.3, -.7, .6); k *= mix(1.05, .34, smoothstep(.12, .75, dot(normal, geometryViewDir))); bSpec *= mix(.40, 1., gPud); bSpec *= mix(vec3(1.), vec3(.90, .97, 1.06) * k, gPud); }   // у воды отвесный блик слабее, чем у камня
      #endif
      #ifdef COAT
        { vec3 rf = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix); bSpec *= mix(.08, .52, smoothstep(-.06 - material.roughness * .3, .22 + material.roughness * .5, rf.y)); }   // лак и стекло отражают небо, а не землю
      #endif
      #ifdef EYE
        { vec3 rf = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix), lw = vec3(.3, .59, .11), ld = vec3(dot(uAmb[0] - uAmb[1], lw), dot(uAmb[2] - uAmb[3], lw), dot(uAmb[4] - uAmb[5], lw)), hi = max(max(max(uAmb[0], uAmb[1]), max(uAmb[2], uAmb[3])), max(uAmb[4], uAmb[5])); bSpec = bakedIrr(rf) * mix(.35, 1.6, smoothstep(-.1, .5, rf.y)) + hi * 9. * smoothstep(.945, .985, dot(rf, normalize(ld + vec3(0., 1e-4, 0.)))); }   // живой глаз: влажный блик от самой светлой стороны
      #endif
      #ifdef ARM
        reflectedLight.directSpecular *= 1. - 1.3 * gWr.x * (1. - gWr.y);   // мокрая ткань темнеет, но не блестит как атлас
      #endif
      #if defined(HQ) && defined(PACKED_NR)
      ${HQ_MAIN}
      #endif
      irradiance += bIrr;
      { float nv = saturate(dot(normal, geometryViewDir)); vec4 r4 = material.roughness * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a4 = min(r4.x * r4.x, exp2(-9.28 * nv)) * r4.x + r4.y; vec2 ab = vec2(-1.04, 1.04) * a4 + r4.zw;
        reflectedLight.indirectSpecular += bSpec * RECIPROCAL_PI * (material.specularColor * ab.x + ab.y) * mix(1.4, .8, material.roughness)
        #ifdef ARM
          * mix(.55, .75, gWr.x)
        #endif
          ; }
      #if (defined(MODE_LM) || defined(MODE_VL)) && defined(PACKED_NR)
      if (uMirP.y > .5 && abs(vWPos.y - uMirP.x) < .2 && vWNor.y > .9) { // вода, мокрый асфальт, гладкие полы: отражение сцены. Рябь сдвигает точку, шероховатость размывает
        float gls = smoothstep(.62, .24, roughnessFactor)*.75, mw = max(gPud, gls);
        #ifdef YARD
        mw = max(mw, gWetE*.8);
        #endif
        if (mw > .01) { vec3 vw = cameraPosition - vWPos; float D = length(vw), nv = max(dot(wN, vw)/D, 0.), rg = roughnessFactor*(1. - gPud); vec2 s = gl_FragCoord.xy/uMirP.zw; s.y = 1. - s.y; vec2 rp = gRip.xz + (texture2D(uDetail, vWPos.xz*.61).rg - .5)*.02 + (wN.xz - vWNor.xz)*.35*(1. - gPud); s += vec2(dot(rp, vec2(viewMatrix[0][0], viewMatrix[2][0])), dot(rp, vec2(viewMatrix[0][2], viewMatrix[2][2])))*min(.30, .38/(D + .6));
        float ln = clamp(length(gRip.xz)*4., 0., 1.); vec3 m = textureLod(uMir, clamp(s, .002, .998), min(6., ln*2. + rg*9.)).rgb; m /= max(.0015, 1. - hdrK()*max(m.r, max(m.g, m.b))); m = mix(m, uMirF.rgb, uMirF.a); float f0 = mix(.035, .045, gPud), f = f0 + (max(1. - rg*1.15, f0) - f0)*pow(1. - nv, mix(5., 4.2, gPud)); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, m*f, mw); } }
      if (uCubeP.x > .5 && vWPos.y > uCubeP.y && vWNor.y > .9 && inHouse(vWPos, 0., 0.) < .5) { // крыша: лужи отражают город из куб-карты, рябь от капель качает отражение
        float mw = max(gPud, smoothstep(.62, .24, roughnessFactor)*.6); if (mw > .01) { vec3 vw = cameraPosition - vWPos; float D = length(vw); vw /= D; float nv = max(dot(wN, vw), 0.), rg = roughnessFactor*(1. - gPud); vec3 n2 = normalize(vec3(0., 1., 0.) + vec3(gRip.x, 0., gRip.z)*2.2 + (wN - vWNor)*.6*(1. - gPud)); vec3 rf = reflect(-vw, n2); rf.y = abs(rf.y);
          float ln = clamp(length(gRip.xz)*4., 0., 1.); vec3 m = textureLod(uCube, rf, min(7., ln*2. + rg*10.)).rgb*uCubeP.z; float f0 = mix(.035, .045, gPud), f = f0 + (max(1. - rg*1.15, f0) - f0)*pow(1. - nv, mix(5., 4.2, gPud)); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, m*f, mw); } }
      #endif`);
  };
  mat.customProgramCacheKey = () => `${mode}${o.hq ? 'hq' : ''}|${packed}|${o.glow ?? ''}|${!!o.dyn}|${!!o.cloth}|${!!o.mask}${!!o.skin}${o.hair ?? 0}${!!o.knit}${!!o.eye}${!!o.lids}${o.dim ?? ''}|${!!o.yard}${o.aged || ''}|${!!o.coat}|${!!o.card}|${o.arm ?? ''}${o.hand ? 'h' : ''}|${o.gun || ''}|${o.unit?.kind ?? ''}${!!o.skin?.relief}${!!o.veil}`;
  return mat;
}
const matCache = {};
export function material(name, mode, own, fx) {   // own: отдельный экземпляр (перекраска объекта в редакторе карты)
  const key = name + mode + (fx?.id ?? ''); if (!own && matCache[key]) return matCache[key];
  const d = MATS[name]; if (!d) throw new Error('Материал не найден: ' + name);
  const t = TEX[d.t], ground = name === 'x_ground' && mode === 'lm', m = new THREE.MeshStandardMaterial({ map: ground ? null : t.c,   // у двора своя пара массивов: общий предел 16 текстур на шейдер
    normalMap: t.n, color: new THREE.Color(d.c).convertSRGBToLinear ? new THREE.Color(d.c) : d.c, roughness: d.r, metalness: d.m });
  if (d.flat) m.normalScale.set(.25, .25); else if (d.n) m.normalScale.set(d.n, d.n); m.name = name;
  if (d.decal) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
  patch(m, mode, { packed: true, hq: fx?.u, grime: d.grime * (mode === 'amb' ? .8 : 1), wet: mode === 'lm' ? d.wet ?? 0 : 0, dyn: mode === 'amb', glow: d.glow, k: d.k, yard: name === 'x_ground' && mode === 'lm', aged: /^(x_brick|x_step|x_base|x_brick2)$/.test(name) && mode !== 'amb' ? (name.startsWith('x_brick') ? 2 : 1) : 0, coat: /^(goglass|carglass|paintvan|paintcar|lens|taillens|amber)$/.test(name), card: name === 'cardboard', dim: d.dim, tile: d.s, gun: mode === 'amb' && name.startsWith('g_') && !/edge|sight|brass/.test(name) ? (/poly|mag|wood|tan/.test(name) ? 2 : 1) : 0 });
  return mode === 'amb' || own ? m : matCache[key] = m;   // у движущихся объектов свой экземпляр: свой окружающий свет
}
export const tile = name => MATS[name].s;
