// ЛАЗЕРНЫЙ ЦЕЛЕУКАЗАТЕЛЬ: пятно на преграде с мерцанием и едва заметный луч в пыльном воздухе.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { rayCapsule } from '../physics.js';
import { HDR_ENCODE, HDR_ADD, HDR_DECL, ADD, shared } from '../materials.js';
const COL = { red: [1, .035, .02], green: [.06, 1, .10] }, V = () => new THREE.Vector3(), A = V(), N = V(), D = V(), S = V();
const mat = (vs, fs, extra) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uExpT: shared.uExpT, col: { value: V() }, k: { value: 1 }, t: { value: 0 }, tE: { value: null } }, vertexShader: vs, fragmentShader: HDR_DECL + fs.replace('#OUT', HDR_ENCODE), ...extra });
export class Laser {
  constructor(scene) {
    this.dot = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat('varying vec2 u; void main(){ u = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', `varying vec2 u; uniform vec3 col; uniform float k, t; uniform sampler2D tE; float h(vec2 p){ return fract(sin(dot(p, vec2(12.99,78.23)) + floor(t*24.))*43758.5); }
      void main(){ float r = dot(u,u); if (r > 1.) discard; float core = exp(-r*16.), halo = exp(-r*7.)*.09*(.6+.8*h(floor(u*14.))); float a = clamp(core*1.5 + halo*2., 0., .97); gl_FragColor = vec4((col*(core*1.5 + halo) + vec3(pow(core,6.)*.25))*k/texture2D(tE, vec2(.5)).r, a); #OUT }`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0]), 3)); g.setIndex([0, 2, 1, 1, 2, 3]);
    this.beam = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { uExpT: shared.uExpT, a: { value: V() }, b: { value: V() }, col: { value: V() }, k: { value: 1 }, t: { value: 0 }, tE: { value: null } }, vertexShader: 'uniform vec3 a, b; varying float vS, vT, vD; void main(){ vec3 p = mix(a, b, position.x); vec3 s = normalize(cross(b - a, p - cameraPosition)); vD = distance(p, cameraPosition); p += s*position.y*max(.0012, vD*.0009); vS = position.y; vT = position.x*distance(a, b); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }',
      fragmentShader: HDR_DECL + `varying float vS, vT, vD; uniform vec3 col; uniform float k, t; uniform sampler2D tE; float n(float x){ float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(fract(sin(i*91.7)*4375.3), fract(sin((i+1.)*91.7)*4375.3), f); } void main(){ float d = n(vT*3. - t*.35)*.6 + n(vT*11. + t*.9)*.4; gl_FragColor = vec4(col*k*(.35 + d*d*1.6)*exp(-vS*vS*3.)*exp(-vT*.10)/texture2D(tE, vec2(.5)).r, 1.); ${HDR_ADD} }` }));
    for (const m of [this.dot, this.beam]) { m.frustumCulled = false; m.visible = false; scene.add(m); } this.beam.renderOrder = 4; this.dot.renderOrder = 5;
  }
  update(dt, game) {
    const W = game.weapon, c = W.cur, on = !!c.u.laser && !W.laserOff && W.draw < .6 && c.model.visible && game.player.alive; this.dot.visible = this.beam.visible = on; this.point = null; if (!on) return;
    const m = c.model.matrixWorld, R = CONFIG.attachments.laserRange; A.copy(c.u.laser).applyMatrix4(m); D.set((c.u.muzzle.x - c.u.laser.x) / 14, (c.u.muzzle.y - c.u.laser.y) / 14 + (c.u.rise ?? 0), -1).normalize().transformDirection(m);   // сведён со стволом на 14 м
    const h = game.physics.ray(A.x, A.y, A.z, D.x, D.y, D.z, R, q => q.mat === 'glass' || q.body); let t = h ? h.t : R, who = null; if (h) N.set(h.nx, h.ny, h.nz); for (const e of [...game.enemies, ...game.hostages]) { if (Math.hypot(e.pos.x - A.x, e.pos.z - A.z) > t + 1) continue; for (const z of e.hitZones()) { const q = rayCapsule(A, D, z.a, z.b, z.r * .9); if (q > 0 && q < t) { t = q; who = e; N.copy(D).negate(); } } }
    S.copy(A).addScaledVector(D, t); const cl = COL[c.u.laserColor] ?? COL.red, dist = S.distanceTo(game.player.eye); for (const q of [this.dot, this.beam]) { q.material.uniforms.col.value.fromArray(cl); q.material.uniforms.t.value = game.time; q.material.uniforms.tE.value = W.expTex; }
    this.dot.visible = !!h || !!who; if (this.dot.visible) { this.dot.position.copy(S).addScaledVector(N, .004 + dist * .0004); this.dot.lookAt(this.dot.position.x + N.x, this.dot.position.y + N.y, this.dot.position.z + N.z); this.dot.scale.setScalar(.022 + dist * .0062); this.dot.material.uniforms.k.value = .9 * (.92 + .08 * Math.sin(game.time * 61)); this.point = S; this.normal = N; this.on = who; }
    const u = this.beam.material.uniforms; u.a.value.copy(A); u.b.value.copy(S); u.k.value = .045 + (game.haze ?? 0) * .12;
  }
}
