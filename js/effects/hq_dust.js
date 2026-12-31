// Пыль в лучах: каждая пылинка плывёт внутри своего луча (окна или лампы) и видна, только пока на неё падает свет.
import * as THREE from 'three';
import { shared, HDR_DECL, HDR_ADD, ADD } from '../materials.js';
import { COOKIE_GLSL, BLUR, BLURK } from './hq_light.js';
export function buildDust(wins, lamps, colors) {
  let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647, p = [], a = [], q = [], z = [], c = [];
  const rows = []; const add = (...v) => rows.push(v);
  for (const w of wins) for (let k = 0; k < 95 * w.hw; k++) add([w.x, w.y, w.z], [(r() - .5) * 2 * w.hw, (r() - .5) * 2 * w.hh, .2 + r() * 3.8, r()], [w.hw, w.hh, w.kind, Math.floor(w.hw * 2 + .5)], [...w.dir, w.alongX ? 1 : 0], 1 + w.ch);
  for (const l of lamps) for (let k = 0; k < 34; k++) { const t = .25 + r() * 2.1, an = r() * 6.283, sp = Math.sqrt(r()) * .62 * t; add([l.x, l.y, l.z], [Math.cos(an) * sp, -t, Math.sin(an) * sp, r()], [0, 0, 0, 0], [l.dir[0], l.dir[1], l.dir[2], 0], 0); }
  for (let i = rows.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [rows[i], rows[j]] = [rows[j], rows[i]]; }   // вперемешку: при меньшем числе редеют все лучи поровну
  for (const [o, u, k, d, ch] of rows) { p.push(...o); a.push(...u); q.push(...k); z.push(...d); c.push(ch); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); for (const [n, v, m] of [['aU', a, 4], ['aK', q, 4], ['aD', z, 4], ['aC', c, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(v, m));
  const m = new THREE.ShaderMaterial({ uniforms: { uExpT: shared.uExpT, time: { value: 0 }, H: { value: 720 }, col: { value: colors } }, ...ADD,
    vertexShader: `attribute vec4 aU, aK, aD; attribute float aC; uniform float time, H; uniform vec3 col[3]; varying vec3 vC; ${COOKIE_GLSL}
      void main(){ float s = aU.w*40.; vec3 dr = vec3(sin(time*.11 + s), sin(time*.083 + s*1.7)*.8, sin(time*.097 + s*2.3))*.16 + vec3(sin(time*.43 + s*3.1), cos(time*.37 + s*2.7), sin(time*.51 + s))*.02; vec3 p; float k;
        if (aC > .5) { vec3 tn = aD.w > .5 ? vec3(1., 0., 0.) : vec3(0., 0., 1.); vec3 nrm = aD.w > .5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.); float dn = dot(aD.xyz, nrm); p = position + tn*aU.x + vec3(0., aU.y, 0.) + aD.xyz*(aU.z/abs(dn)) + dr; vec3 h = p - position; float t = dot(h, nrm)/dn; h -= aD.xyz*t; k = cookie(vec2(dot(h, tn), h.y), aK, ${BLUR} + t*${BLURK})*exp(-t*.25); }
        else { p = position + aU.xyz + dr; vec3 h = p - position; float l = length(h); k = smoothstep(.55, .95, dot(h/l, aD.xyz))*clamp(1. - l/3., 0., 1.)*.8/(l*l*.5 + .5); }
        vec4 mv = modelViewMatrix*vec4(p, 1.); float D = -mv.z; vC = col[int(aC + .5)]*k*(.4 + .6*sin(time*.9 + s*5.)*sin(time*.9 + s*5.))*smoothstep(.25, .7, D)*smoothstep(11., 6., D); gl_Position = projectionMatrix*mv; gl_PointSize = clamp(H*.0042*(.6 + fract(s*3.7))/D, 1., H*.006); if (k < .01 || D < .2) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `${HDR_DECL} varying vec3 vC; void main(){ vec2 q = gl_PointCoord - .5; float a = smoothstep(.5, .1, length(q)); gl_FragColor = vec4(vC*a, 1.); ${HDR_ADD} }` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 3; o.name = 'dust'; o.userData.n = rows.length; return o;
}
