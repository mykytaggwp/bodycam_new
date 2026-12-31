// ЦВЕТОКОРРЕКЦИЯ КАК В КИНО: плёночная кривая с мягким перегибом в светах, свой оттенок теней и светов на каждое время суток и погоду.
import * as THREE from 'three';
const V = a => new THREE.Vector3(...a);
// ev: поправка яркости, con: контраст вокруг серого, sat: насыщенность, lo и hi: оттенок теней и светов, lift: чёрная точка
const G = {
  day: { ev: 1.06, con: 1.10, sat: 1.10, lo: [.90, .985, 1.10], hi: [1.045, 1.005, .935], lift: [.000, .001, .003] },
  evening: { ev: 1.10, con: 1.06, sat: .98, lo: [.84, .96, 1.26], hi: [1.03, 1.0, .95], lift: [.001, .001, .004] },
  night: { ev: 1.02, con: 1.10, sat: .90, lo: [.80, .98, 1.16], hi: [1.03, 1.00, .95], lift: [.000, .002, .004] },
  rain: { ev: .74, con: 1.30, sat: 1.0, lo: [.84, .99, 1.14], hi: [.98, 1.01, 1.02], lift: [.000, .001, .003] },
  fog: { ev: .98, con: 1.16, sat: 1.10, lo: [.88, .98, 1.12], hi: [1.06, 1.005, .91], lift: [.000, .001, .002] },
  sand: { ev: .66, con: 1.20, sat: .86, lo: [.98, .97, .96], hi: [1.05, 1.0, .90], lift: [.002, .001, .000] },
  range: { ev: 1.02, con: 1.10, sat: 1.0, lo: [.93, 1.0, 1.06], hi: [1.03, 1., .96], lift: [.000, .001, .002] },
};
export const GRADE_GLSL = `uniform vec3 gLow, gHig, gLift; uniform vec3 gK; uniform float gSh;
  // Кривая ACES (приближение Стивена Хилла): света желтеют и белеют, а не упираются в потолок
  vec3 aces(vec3 c) { c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777)*c; vec3 a = c*(c + .0245786) - .000090537, b = c*(.983729*c + .4329510) + .238081; return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602)*(a/b), 0., 1.); }
  vec3 grade(vec3 c) { c *= gK.x*1.32; float l = dot(c, vec3(.2126, .7152, .0722)); c *= 1. + gSh*exp(-l*8.); c = max(mix(vec3(l), c, gK.z), 0.); c = .18*pow(c/.18 + 1e-5, vec3(gK.y)); l = dot(c, vec3(.2126, .7152, .0722)); c *= mix(gLow, gHig, smoothstep(.02, .55, l/(l + .30)*1.35)); return aces(c)*(1. - gLift) + gLift; }
`;
export const gradeUniforms = () => ({ gLow: { value: V([1, 1, 1]) }, gHig: { value: V([1, 1, 1]) }, gLift: { value: V([0, 0, 0]) }, gK: { value: V([1, 1, 1]) }, gSh: { value: 0 } });
// В доме тени важнее эффектности: контраст мягче, тени приподняты (gSh). k: 1 снаружи, 0 внутри
export function gradeInside(u, k) { const b = u.gK.base; if (b) { u.gK.value.x = b[0] * (b[2] - (b[2] - 1) * k); u.gK.value.y = b[1] * (.86 + .14 * k); u.gSh.value = b[3] + (.25 - b[3]) * k; } }
export function setGrade(u, e) { const g = !e ? G.range : G[e.weather] ?? G[e.time] ?? G.night, t = e && G[e.weather] ? G[e.time] : null, m = (a, b) => t ? a.map((v, i) => v * .6 + b[i] * .4) : a; u.gLow.value.set(...m(g.lo, t?.lo)); u.gHig.value.set(...m(g.hi, t?.hi)); u.gLift.value.set(...g.lift); const ev = t && e.time === 'night' ? Math.max(g.ev, 1.04) : t && e.time === 'evening' ? Math.max(g.ev, .92) : g.ev; u.gK.value.set(ev, g.con, t && e.time === 'night' ? Math.min(g.sat, .88) : g.sat); u.gK.base = [ev, g.con, e?.time === 'evening' ? 1.6 : 1.42, e?.time === 'evening' ? 2.4 : e?.time === 'day' ? 1.5 : .35]; }
