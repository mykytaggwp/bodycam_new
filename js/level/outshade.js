// СВЕТ НА УЛИЦЕ: общий шейдер домов, деревьев, травы и камней. Солнце или луна с чёткой тенью, небо, три фонаря, фонарик бойца с тенью, вспышки, костёр, дымка.
import * as THREE from 'three';
import { shared, SUN_GLSL, SUN_FAR_GLSL, HDR_DECL } from '../materials.js';
import { BEAM_GLSL } from '../effects/beam.js';
import { FIRE_GLSL } from './fire.js';
import { MOON } from './layout.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), t = v => ({ value: v });
export function outUniforms(lamps) {
  return { ...Object.fromEntries(['uExpT', 'uDetail', 'uOc', 'uOn', 'uSunN', 'uSunNM', 'uSunF', 'uSunFM', 'uSunPx', 'uSunS', 'uRain', 'uFire', 'uFireC'].map(k => [k, shared[k]])), uFl: t(null), uA: t(Array.from({ length: 6 }, () => V())), uL: t(lamps.map(l => new THREE.Vector4(l.x, 7.6, l.z + 2, 1))), uT: t(0), uSP: t(V()), uSD: t(V(0, 0, -1)), uSI: t(0), uBS: t(null), uBM: t(new THREE.Matrix4()), uFP: t(V()), uFC: t(V()), uEP: t(V()), uEC: t(V()), uFd: t(.0125), uFc: t(V(.0205, .02, .0215)), uGk: t(1), uSunC: t(V()), uSky: t(V()), uHor: t(V()), uPl: t(V(0, -9, 0)), uWind: t(1) };
}
const S = V(...MOON.dir).normalize(), f = v => v.toFixed(5);
export const OUT_GLSL = HDR_DECL + BEAM_GLSL + SUN_GLSL + SUN_FAR_GLSL + FIRE_GLSL + `
  uniform vec3 uA[6], uSP, uSD, uFP, uFC, uEP, uEC, uFc, uSunC, uSky, uHor; uniform vec4 uL[NL]; uniform float uT, uSI, uFd, uGk, uRain; uniform highp sampler2DShadow uBS; uniform mat4 uBM; uniform sampler2D uDetail;
  const vec3 SUND = vec3(${f(S.x)}, ${f(S.y)}, ${f(S.z)}), LAMP = vec3(1., .50, .17);
  float ign() { return fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))*6.283; }
  float sunAt(vec3 p, vec3 n) { if (uSunS < .5 || uSunC.x < 1e-4) return 0.; float a = ign(), s = sunNear(p, n, .030, a); return s < 0. ? sunFar(p, n, .11, a) : s; }
  vec3 cube(vec3 n) { vec3 q = n*n; return mix(uA[1], uA[0], step(0., n.x))*q.x + mix(uA[3], uA[2], step(0., n.y))*q.y + mix(uA[5], uA[4], step(0., n.z))*q.z; }
  // tr: сколько света проходит сквозь лист, sh: блик (сила, острота)
  vec3 outLight(vec3 p, vec3 n, vec3 v, vec3 alb, vec3 amb, float tr, vec2 sh, float sun) {
    vec3 e = amb, sp = vec3(0.); float nl = dot(n, SUND); { float k = max(nl, 0.) + tr*(max(-nl, 0.)*.75 + pow(max(-dot(v, SUND), 0.), 5.)*.55); e += uSunC*sun*k; sp += uSunC*sun*step(0., nl)*pow(max(dot(reflect(-v, n), SUND), 0.), sh.y)*(sh.y + 2.)*.16*sh.x; }
    for (int i = 0; i < NL; i++) { vec3 l = uL[i].xyz - p; float r2 = dot(l, l); l *= inversesqrt(r2); float c = smoothstep(.12, .62, l.y)*uL[i].w*26./(r2 + 3.); e += LAMP*c*(max(dot(n, l)*.85 + .15, 0.) + tr*max(-dot(n, l), 0.)*.5); }
    if (uSI > 0.) { vec3 l = uSP - p; float r2 = dot(l, l); l *= inversesqrt(r2); float k = dot(-l, uSD); if (k > .618) { float b = beamK(tan(acos(min(k, 1.)))/.839); vec4 q = uBM*vec4(p + n*.02, 1.); q.xyz /= q.w; if (r2 < 1000. && all(greaterThan(q.xy, vec2(.002))) && all(lessThan(q.xy, vec2(.998)))) b *= texture(uBS, vec3(q.xy, q.z - .0010)); e += vec3(.81, .87, 1.)*b*uSI*(max(dot(n, l), 0.) + tr*.45*max(-dot(n, l), 0.) + tr*.15)/(r2 + .05); } }
    if (uFC.x > 0.) { vec3 l = uFP - p; float r2 = dot(l, l); e += uFC*max(dot(n, l)/sqrt(r2)*.8 + .2, 0.)/(r2 + .3); } if (uEC.x > 0.) { vec3 l = uEP - p; float r2 = dot(l, l); e += uEC*max(dot(n, l)/sqrt(r2)*.8 + .2, 0.)/(r2 + .3); }
    { float k = fireAt(p); if (k > 0.) { vec3 l = normalize(uFire - p); e += uFireC*k*max(dot(n, l)*.85 + .15 + tr*.3, 0.); } }
    return (alb*e + sp)*.3183; }
  vec3 outFog(vec3 o, vec3 p) { vec3 d = p - cameraPosition; float D = length(d); d /= D; float fog = 1. - exp(-max(D - 9., 0.)*uFd*mix(1., .35, smoothstep(2., 26., p.y))); vec3 fc = uFc + uSunC*(pow(max(dot(d, SUND), 0.), 6.)*.030 + .0015)*step(.0001, uFd); for (int i = 0; i < NL; i++) { vec3 l = uL[i].xyz - cameraPosition; float a = clamp(dot(l, d), 0., D), m = length(l - d*a); fc += LAMP*uL[i].w*.05/(m*m*.35 + 4.); } return mix(o, fc, fog*.92); }
`;
// Кадр за кадром: фонарик, вспышки, ветер
export function outUpdate(u, dt, game) {
  u.uT.value = (u.uT.value + dt) % 4000; const L = game.lights, s = L.spot; u.uSP.value.copy(s.position); u.uSD.value.copy(L.dir); u.uBS.value = s.shadow.map?.depthTexture ?? null; u.uSI.value = u.uBS.value ? s.intensity : 0; u.uBM.value.copy(s.shadow.matrix); for (const [l, p, c] of [[L.flash, 'uFP', 'uFC'], [L.eflash, 'uEP', 'uEC']]) { u[p].value.copy(l.position); u[c].value.set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity); } u.uPl.value.copy(game.player.pos);
}
export function outEnv(u, e) { u.uSunC.value.set(...e.sun).multiplyScalar(MOON.power); u.uSky.value.set(...e.zen); u.uHor.value.set(...e.hor); u.uWind.value = e.wind; u.uFd.value = e.street.fog; u.uFc.value.set(...e.street.c); u.uGk.value = e.lamps ? 1 : .15; }
