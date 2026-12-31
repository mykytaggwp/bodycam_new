// ОРУЖИЕ ИГРОКА: положение в руках, отставание, дыхание, отдача, прицел, перезарядка, упор в стену, стрельба, нож.
import * as THREE from 'three';
import { CONFIG, DEG } from '../config.js';
import { clamp, damp, lerp, rand, Spring, smooth, spline } from '../util.js';
import { buildPrimary, buildPistol, buildKnife, buildMagMesh, buildNade, rounds } from './models.js';
import { Arms } from './arms.js';
import { orient, mix, curled } from './hands.js';
import { Clip, Bump, magTrack } from './anim.js';
import { CLIPS } from './clips/index.js';
import { HDR_ENCODE, HDR_DECL, shared } from '../materials.js';
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q4 = () => new THREE.Quaternion(), W = CONFIG.weapons, HN = W.handling, N = CONFIG.grenades, NADES = ['frag', 'flash', 'smoke'];
// Положения в руках: hip у бедра, ads расстояние до прицела, fast при быстром шаге
const KN = { p: V3(.150, -.150, -.400), h: [.62, .34, -.06] };
const POSE = {
  rifle: { hip: V3(.094, -.160, -.245), hipR: [.008, .026, -.058], ads: -.235, fast: V3(.088, -.182, -.300), fastR: [.36, .73, .20] },
  smg: { hip: V3(.088, -.148, -.258), hipR: [.008, .026, -.062], ads: -.235, fast: V3(.050, -.158, -.275), fastR: [-.26, .74, .40] },
  shotgun: { hip: V3(.096, -.163, -.244), hipR: [.004, .024, -.050], ads: -.235, fast: V3(.092, -.196, -.300), fastR: [.30, .78, .24] },
  sniper: { hip: V3(.096, -.168, -.244), hipR: [.004, .024, -.044], ads: -.235, fast: V3(.096, -.214, -.300), fastR: [.42, .66, .16] },
  pistol: { hip: V3(.038, -.114, -.375), hipR: [.012, .010, -.02], ads: -.44, fast: V3(.004, -.126, -.335), fastR: [-.44, .52, .22] },
  knife: { hip: KN.p, hipR: [0, 0, 0], ads: -.4, fast: V3(.175, -.235, -.300), fastR: [0, 0, 0] },
  nade: { hip: V3(.112, -.112, -.365), hipR: [0, 0, 0], ads: -.4, fast: V3(.170, -.245, -.290), fastR: [0, 0, 0] },
};
// Толчок в руки при выстреле сверх отдачи: [м/с вверх, м/с назад, град/с крен]. Угол ствола не трогает, поэтому точка попадания прежняя
const JOLT = { carbine: [.03, .30, 42], pistol: [.12, .55, 70], smg: [.02, .10, 24], shotgun: [.34, 1.10, 120], sniper: [.22, .95, 70] };
const REACH = { rifle: .24, pistol: .34, knife: .3, nade: .3 };
// ГРАНАТА в руке. Кулак и кисть задаются так же, как у ножа: [доля, x y z, крен, к мизинцу, сгиб]
const NH = [.30, .10, .05], NADE = {
  pull: [[0, 0, 0, 0, ...NH], [.28, -.078, .030, .030, .34, .10, .05], [.46, -.086, .040, .022, .28, .10, .06], [.53, -.092, .036, .018, .24, .10, .06], [.62, -.052, .044, .040, .40, .10, .00], [1, .048, .070, .120, .85, .15, -.30]],
  low: [[0, .048, .070, .120, .85, .15, -.30], [1, .020, -.070, .120, .30, .25, -.25]],
  over: { rel: .40, K: [[0, .048, .070, .120, .85, .15, -.30], [.20, .085, .110, .205, 1.05, .05, -.55], [.40, -.010, .120, -.150, .95, .35, .15], [.58, -.080, -.045, -.150, .85, .50, .55], [.80, -.060, -.185, -.030, .55, .32, .30], [1, .017, -.172, 0, .30, .10, .28]] },
  under: { rel: .46, K: [[0, .020, -.070, .120, .30, .25, -.25], [.22, .030, -.115, .215, .25, .30, -.35], [.46, -.010, -.030, -.130, .05, .05, .15], [.62, -.020, .020, -.160, .05, -.05, .30], [1, .017, -.172, 0, .30, .10, .28]] },
};
// НОЖ. Поза задаётся от руки: где кулак, крен предплечья (+ ладонь вниз, - ладонь вверх), наклон кисти к мизинцу и сгиб к ладони.
// Направление предплечья даёт IK, клинок следует за кистью, поэтому запястье не ломается ни в одном кадре.
// Удары: [доля, смещение кулака x y z, крен, к мизинцу, сгиб]. Справа налево ладонью вверх, слева направо ладонью вниз, укол
const CUT = [
  { T: .50, hit: .36, roll: -.5, K: [[0, 0, 0, 0, .62, .34, -.06], [.12, .055, .020, .070, .10, .10, -.25], [.22, .110, .060, .060, -.85, -.10, -.45], [.31, .040, .070, -.080, -1.20, .15, -.20], [.40, -.120, .020, -.130, -1.25, .42, .15], [.50, -.235, -.045, -.060, -1.05, .50, .45], [.64, -.200, -.085, .020, -.35, .45, .35], [.82, -.065, -.040, .020, .35, .38, .05], [1, 0, 0, 0, .62, .34, -.06]] },
  { T: .54, hit: .38, roll: .5, K: [[0, 0, 0, 0, .62, .34, -.06], [.15, -.110, .040, .060, 1.10, .10, .25], [.26, -.200, .070, .050, 1.50, -.05, .50], [.35, -.110, .065, -.080, 1.55, .15, .20], [.44, .030, .025, -.130, 1.45, .45, -.20], [.55, .140, -.040, -.060, 1.15, .52, -.50], [.70, .110, -.070, .020, .90, .45, -.30], [.86, .035, -.025, .010, .70, .38, -.10], [1, 0, 0, 0, .62, .34, -.06]] },
  { T: .62, hit: .34, roll: .15, K: [[0, 0, 0, 0, .62, .34, -.06], [.14, .030, .010, .110, 1.00, .50, .05], [.23, .035, .030, .130, 1.25, .60, .05], [.32, -.070, .075, -.150, 1.45, .64, .02], [.40, -.085, .070, -.175, 1.70, .64, .02], [.50, -.060, .050, -.110, 1.60, .60, .04], [.66, -.005, .010, .060, 1.05, .46, 0], [.84, .010, -.010, .020, .72, .36, -.05], [1, 0, 0, 0, .62, .34, -.06]] },
];
// Тихое снятие: [доля, вес, смещение острия от шеи врага, крен, к мизинцу, сгиб] для ножа и [доля, вес, смещение от рта, вес разворота] для левой ладони
const TD = { T: 2.0, grab: .20, stab: .37, twist: .55, drop: .63,
  R: [[0, 0, .10, 0, .05, .62, .34, -.06], [.09, .10, .16, .02, .06, .80, .36, -.05], [.20, .80, .17, .05, .05, 1.15, .44, .0], [.31, 1, .150, .075, .035, 1.30, .48, .10], [.345, 1, .165, .085, .045, 1.35, .46, .08], [.375, 1, -.012, .030, -.005, 1.40, .52, .12], [.52, 1, -.010, .025, -.005, 1.40, .52, .12], [.565, 1, -.012, .032, -.010, .95, .48, .14], [.62, 1, .085, .030, .03, 1.15, .46, .05], [.72, .80, .14, -.04, .06, 1.05, .42, 0], [.86, .28, .10, -.02, .05, .80, .36, -.04], [1, 0, .10, 0, .05, .62, .34, -.06]],
  L: [[0, 0, 0, 0, 0, 0], [.08, .30, -.09, .00, .02, .35], [.16, .92, -.09, .035, -.05, .9], [.215, 1, 0, 0, 0, 1], [.66, 1, 0, 0, 0, 1], [.76, .8, -.03, -.03, .02, .9], [.88, .25, -.05, -.03, .02, .4], [1, 0, 0, 0, 0, 0]] };
export { POSE };
export class WeaponSystem {
  constructor(game, armsGltf, loadout) {
    this.g = game; this.loadout = loadout; this.amb = Array.from({ length: 6 }, () => V3()); this.amb.sun = { value: new THREE.Vector2(0, 0) }; this.root = new THREE.Group(); this.gun = new THREE.Group(); this.root.add(this.gun); game.scene.add(this.root);
    this.arms = new Arms(armsGltf, this.amb); this.root.add(this.arms.group);
    this.grip = {}; for (const k of ['carbine', 'smg', 'shotgun', 'sniper', 'pistol', 'knife', ...NADES.map(k => 'nade_' + k)]) this.grip[k] = this.arms.grips(k, loadout.primary === k ? loadout.grip : undefined);
    this.list = {}; const put = (slot, kind, c, m) => { m.visible = false; this.gun.add(m); this.list[slot] = { key: slot, kind, c, model: m, u: m.userData, mag: c.mag ?? 0, chamber: !c.melee, spares: Array(c.spareMags ?? 0).fill(c.mag), mode: 0, heat: 0, sup: !!m.userData.sup }; if (m.userData.reticle) this._reticle(this.list[slot]); };
    const pr = buildPrimary(loadout, this.amb), ps = buildPistol(this.amb, loadout); put('rifle', 'rifle', pr.userData.conf, pr); put('pistol', 'pistol', ps.userData.conf, ps); put('knife', 'knife', W.knife, buildKnife(this.amb));
    for (const k of NADES) { put(k, 'nade', { ...N[k], melee: true, nade: true, drawTime: N.draw, modes: [] }, buildNade(k, this.amb)); this.list[k].count = N[k].count; } this.nade = 'frag'; this.nd = null; this.prev = 'rifle'; this.quick = false;
    this.cur = this.list.rifle; this.cur.model.visible = true; this.ads = 0; this.cool = 0; this.burst = 0; this.spread = 0; this.draw = 0; this.switchTo = null; this.rel = null; this.block = 0; this.fastK = 0; this.t = 0; this.dry = false; this.shots = 0; this.atk = null; this.cut = 0; this.td = null; this.trig = 0; this.reach = null; this.fidget = rand(4, 9);
    this.sYaw = new Spring(HN.lagStiff, HN.lagDamp); this.sPitch = new Spring(HN.lagStiff, HN.lagDamp); this.sRoll = new Spring(120, 13); this.kz = new Spring(420, 27); this.ky = new Spring(300, 24); this.kr = new Spring(260, 19); this.kp = new Spring(330, 21); this.px = new Spring(90, 12); this.el = new Spring(70, 9); this.ez = new Spring(60, 9);
    this.clip = null; this.fade = null; this.bump = new Bump(); this.ctx = { bp: V3(), bq: Q4(), sp: V3(), sq: Q4(), gp: V3(), gq: Q4(), mp: V3(), mq: Q4(), np: V3(), nq: Q4(), home: V3(), pull: 0 }; this.vm = VMK;
    this.climbP = this.climbY = 0; this.muzzle = V3(); this.dir = V3(0, 0, -1); this.lightPos = V3(); this.lastYaw = null; this.fireBlock = false;
  }
  // Прицельная марка: видна в направлении ствола независимо от положения глаза. type 0 точка, 1 кольцо с точкой, 2 сетка с шевроном
  _reticle(c) {
    const u = c.u, r = u.reticle, g = r.w ? new THREE.PlaneGeometry(r.w, r.h) : new THREE.CircleGeometry(u.sightR, 28), ret = c.ret = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, defines: { TYPE: r.type }, uniforms: { uExpT: shared.uExpT, tE: { value: null }, fwd: { value: V3() }, rgt: { value: V3() }, up: { value: V3() }, amb: { value: V3() }, col: { value: new THREE.Color(r.color ?? 0xff1208) } }, vertexShader: 'varying vec3 w; varying vec2 u; void main(){ u = uv*2.-1.; vec4 p = modelMatrix*vec4(position,1.); w = p.xyz-cameraPosition; gl_Position = projectionMatrix*viewMatrix*p; }',
      fragmentShader: HDR_DECL + `varying vec3 w; varying vec2 u; uniform vec3 fwd, rgt, up, amb, col; uniform sampler2D tE; void main(){ float ex = texture2D(tE, vec2(.5)).r; vec3 d = normalize(w); vec2 a = vec2(dot(d,rgt), dot(d,up)); float l = length(a), k = 0.; float df = step(0., dot(d,fwd));
      #if TYPE == 0
        k = smoothstep(.0048,.0034,l)*1.5 + exp(-l*l/(.0085*.0085))*.25;
      #elif TYPE == 1
        k = smoothstep(.0030,.0018,l)*1.4 + smoothstep(.0021,.0010,abs(l-.0165))*1.2; k += smoothstep(.0011,.0004,min(abs(a.x),abs(a.y)))*step(.0165,l)*step(l,.0205)*.9; k += exp(-pow((l-.0165)/.003,2.))*.10;
      #elif TYPE == 3
        float m0 = min(abs(a.x),abs(a.y)); k = smoothstep(.00026,.00012,m0) + smoothstep(.0011,.0008,m0)*step(.022,l); for(int i=1;i<6;i++){ float q = .0036*float(i); k = max(k, smoothstep(.00052,.00036,min(length(vec2(abs(a.x)-q,a.y)),length(vec2(a.x,abs(a.y)-q))))); } k = min(k, 1.)*ex; k *= df; k = clamp(k/ex, 0., 1.);
      #else
        float ch = smoothstep(.0009,.0003,abs(abs(a.x)*1.6+a.y))*step(-.0065,a.y)*step(a.y,.0002); k = ch*1.3; float ln = smoothstep(.0005,.0002,abs(a.x))*step(a.y,-.0065)*step(-.03,a.y); for(int i=1;i<5;i++){ float y=-.0065*float(i)-.001; ln = max(ln, smoothstep(.0005,.0002,abs(a.y-y))*step(abs(a.x),.0045-.0007*float(i))); } k += ln*.8;
      #endif
      float r = dot(u,u); vec3 c = col*vec3(1.05)*k*df/ex; c += vec3(.16,.10,.18)*amb*smoothstep(.75,1.,r)*.25; gl_FragColor = vec4(c, clamp(max(${(r.tint ?? .12).toFixed(2)} + .15*smoothstep(.7,1.,r), k*1.1), 0., 1.));
      #if TYPE == 3
        gl_FragColor = vec4(vec3(.002)*k, max(.05, k)); float v = smoothstep(.62,.86,r); gl_FragColor.rgb *= 1.-v; gl_FragColor.a = max(gl_FragColor.a, v);
      #elif TYPE == 2
        float v = smoothstep(.40,.66,r); gl_FragColor.rgb *= 1.-v; gl_FragColor.a = max(gl_FragColor.a, v);   // тень выходного зрачка
      #endif
      ${HDR_ENCODE} }` }));
    ret.position.copy(u.sight).add(V3(0, 0, r.z ?? -.045)); ret.renderOrder = 6; (u.slide ?? c.model).add(ret);   // у пистолета точка стоит на затворе и ходит вместе с ним
  }
  get ret() { return this.cur.ret; }
  setExposure(t) { this.expTex = t; for (const c of Object.values(this.list)) if (c.ret) c.ret.material.uniforms.tE.value = t; }
  get name() { return this.cur.c.name; }
  get melee() { return !!this.cur.c.melee; }
  get busy() { return !!this.rel || this.draw > .02 || !!this.switchTo || !!this.td || !!this.task || !!this.rack || !!this.mc || !!this.bs; }
  begin(task) { if (this.task || this.td || this.nd || this.switchTo) { task.end(); return false; } this.rel = this._cancelReload(); this._cancelHands(); this.atk = null; this.quick = false; this.task = task; return true; }
  get armed() { return !!this.nd; }   // чека выдернута или граната в замахе: руки заняты
  get zoom() { return this.melee ? 1 : lerp(1, this.cur.c.zoom ?? CONFIG.camera.adsZoom, smooth(0, 1, this.ads)); }
  select(k) { if (this.td || this.nd || this.cur.key === k || this.switchTo === k || this.list[k].count === 0) return; if (!this.cur.c.nade) this.prev = this.cur.key; if (!this.list[k].c.nade) this.quick = false; else this.nade = k; this.rel = this._cancelReload(); this._cancelHands(); this.switchTo = k; this.atk = null; this.g.audio.play('cloth', null, .8); }
  // Смена оружия посреди проверки магазина, осечки или замены батареи: магазин возвращается на место, осечка остаётся неснятой
  _cancelHands() { if (this.mc || this.rack || this.bs) this.stop(.2); this.mc = this.rack = this.bs = null; }
  _cancelReload() { const r = this.rel; if (r) { const c = this.cur; this.stop(.2); c.u.mag.visible = r.stage < 1 || r.stage >= 2; if (r.stage === 1) c.noMag = true; } return null; }
  reload() {
    const c = this.cur; if (c.c.melee || this.busy || !c.spares.length || (c.mag >= c.c.mag && !c.noMag)) return; const best = c.spares.reduce((b, v, i, a) => v > a[b] ? i : b, 0); if (c.spares[best] <= 0) return;
    const empty = !c.chamber, D = CLIPS[c.u.kind], def = c.noMag ? D.reloadNoMag?.(c, empty) ?? D.reloadEmpty(c, true) : empty ? D.reloadEmpty(c) : D.reload(c), dur = (c.noMag ? def.T : empty ? c.c.reloadEmpty : c.c.reload) * (1 + this.g.player.arm * CONFIG.damage.arm.reload), clip = this.play(def); clip.rate = def.T / dur; if (c.noMag) c.u.mag.visible = false; this.rel = { t: 0, T: dur, k: 0, empty, stage: c.noMag ? 1 : 0, best, clip }; this.g.onPlayerNoise('reload');
  }
  cycleMode() { const c = this.cur; if ((c.c.modes?.length ?? 0) < 2) return; c.mode = (c.mode + 1) % c.c.modes.length; this.g.audio.play('selector', null, 1); this.selK = 1; }
  toggleLight() { this.g.lights.on = !this.g.lights.on; this.g.audio.play('click', null, 1); }
  toggleLaser() { if (!this.cur.u.laser) return; this.laserOff = !this.laserOff; this.g.audio.play('click', null, .8); }

  update(dt, input, player) {
    this.t += dt; this.dtLast = dt; if (this.task) { this.task.update(dt, player.alive ? input : null); if (this.task.done) this.task = null; } const P = player, c = this.cur, C = c.c, alive = P.alive, G = this.g, act = alive && input && !this.td && !P.climb && !this.task;
    if (act) { if (input.hit('Digit1')) this.select('rifle'); if (input.hit('Digit2')) this.select('pistol'); if (input.hit('Digit3')) this.select('knife'); if (input.hit('Digit4')) this.nextNade(); if (input.hit('KeyG') && !this.cur.c.nade && !this.switchTo) { if (!this.list[this.nade].count) this.nade = NADES.find(k => this.list[k].count) ?? this.nade; if (this.list[this.nade].count) { this.quick = true; this.select(this.nade); } } this._rkey(input, dt); this._wantReload(dt); if (input.hit('KeyH') && !this.task && !this.td) this.wantH = .8; if (this.wantH > 0) { this.wantH -= dt; if (this.task || this.td) this.wantH = 0; else if (!this.busy) { this.wantH = 0; this.g.heal(); } } if (input.hit('KeyB')) this.cycleMode(); this._tkey(input, dt); if (input.hit('KeyL') && !this.g.range?.lKey) this.toggleLaser(); }
    // смена оружия
    const hide = !!P.climb && !P.climb.weapon || !!this.task; if (this.switchTo) { this.draw = Math.min(1, this.draw + dt / .24); if (this.draw >= 1) { this.cur.model.visible = false; this.cur = this.list[this.switchTo]; this.cur.model.visible = true; this.switchTo = null; if (this.cur.c.nade) this._fresh(this.cur); G.audio.play(this.cur.c.nade ? 'pouch' : this.cur.c.melee ? 'knife_draw' : 'draw', null, 1); this.burst = 0; this.boltK = 0; } } else if (hide) this.draw = Math.min(1, this.draw + dt / .25); else if (this.draw > 0) this.draw = Math.max(0, this.draw - dt / this.cur.c.drawTime); const dc = this._drawClip(hide);
    this._reload(dt); this._rack(dt); this._check(dt); this._idle(dt, act ? input : null, P, G);
    const want = act && !C.melee && !!input?.mouse[2] && !this.rel && !P.fast && this.draw < .3 && this.block < .35; this.ads = clamp(this.ads + (want ? 1 : -1) * dt / (C.adsTime ?? .2), 0, 1); const ads = smooth(0, 1, this.ads); if (c.u.tube) c.u.tube.visible = ads < .92;
    this.fastK = damp(this.fastK, P.fast ? 1 : 0, 9, dt);
    // отставание от камеры
    if (this.lastYaw !== null && dt > 0) { const ry = clamp((P.sYaw - this.lastYaw) / dt, -20, 20), rp = clamp((P.sPitch - this.lastPitch) / dt, -20, 20), m = HN.lagMax * DEG, k = lerp(1, .5, ads); this.sYaw.t = clamp(-ry * HN.lagYaw, -m, m) * k; this.sPitch.t = clamp(-rp * HN.lagPitch, -m, m) * k; this.sRoll.t = clamp(ry * .02, -.09, .09) * k; this.px.t = clamp(-(P.vel.x * P.right.x + P.vel.z * P.right.z) * .0045, -.02, .02); this.el.t = clamp(ry * .16 - this.px.t * 9, -.5, .5); this.ez.t = clamp(-rp * .12, -.35, .35); } this.lastYaw = P.sYaw; this.lastPitch = P.sPitch;
    const ly = this.sYaw.update(dt), lp = this.sPitch.update(dt), lr = this.sRoll.update(dt), kz = this.kz.update(dt), ky = this.ky.update(dt), kr = this.kr.update(dt), kp = this.kp.update(dt), sx = this.px.update(dt); this.el.update(dt); this.ez.update(dt);
    // возврат ствола после отдачи
    const R = C.recoil; if (R) { const rec = Math.exp(-R.recover * (this.cool > 0 ? .28 : 1) * dt); this.climbP *= rec; this.climbY *= rec; this.spread = Math.max(0, this.spread - C.spread.recover * dt); } else { this.climbP = this.climbY = 0; } const rc = R?.camera ?? 0; P.recP = this.climbP * rc; P.recY = this.climbY * rc; this.cool -= dt; if (this.cool < -.12) this.burst = Math.max(0, this.burst - dt * 16);
    // дыхание и шаг
    const AD = CONFIG.damage.arm, SU = CONFIG.suppress, st = (1 + P.stress * .9 + P.wound * 3.2 + P.arm * AD.sway + P.suppress * SU.sway) * lerp(1, HN.restSway, this._rest(dt, P, ads)) * this._breath(dt, act ? input : null, P, ads), br = HN.breathAmp * DEG * lerp(1, HN.adsBreathMul, ads) * st * (P.crouch > .5 ? .7 : 1), w = this.t * HN.breathRate * Math.PI * 2 * (1 + P.stress * .5 + P.wound * .7), bx = Math.sin(w * .5 + .4) * br + Math.sin(w * 1.31) * br * .3, by = Math.sin(w) * br + Math.sin(w * 2.3 + 1) * br * .25, sp = clamp(P.speed / 2.2, 0, 1.7), ph = P.stepPhase, ws = HN.walkSway * sp * lerp(1, .42, ads);
    const wob = P.wound * P.wound * DEG, wx = (Math.sin(this.t * 7.3) + Math.sin(this.t * 11.1 + 2)) * wob * .5, wy = (Math.sin(this.t * 6.1 + 1) + Math.sin(this.t * 9.7)) * wob * .5;
    // упор в стену
    const eye = P.eye, d = P.dir, h = G.physics.ray(eye.x, eye.y - .06, eye.z, d.x, d.y, d.z, HN.wallCheck + .3, q => q.mat === 'glass'), reach = (C.length ?? .1) + (c.u.extra ?? 0) + REACH[c.kind], need = h && !C.melee ? clamp((reach - h.t) / .5, 0, 1) : 0; this.block = damp(this.block, need, 15, dt); const bk = this.block; this.fireBlock = bk > .42;
    // итоговая поза
    const Q = POSE[c.u.kind] ?? POSE[c.kind], s = c.u.sight ?? V3(), p = this._p ??= V3(), e = this._e ??= new THREE.Euler(0, 0, 0, 'YXZ'); p.copy(Q.hip); (this._a ??= V3()).set(-s.x, -s.y, (c.u.ads ?? Q.ads) - s.z); p.lerp(this._a, ads); let rx = lerp(Q.hipR[0], 0, ads), ry = lerp(Q.hipR[1], 0, ads), rz = lerp(Q.hipR[2], 0, ads);
    const fk = this.fastK * (1 - ads); p.lerp(Q.fast, fk); rx += Q.fastR[0] * fk; ry += Q.fastR[1] * fk; rz += Q.fastR[2] * fk; const p0 = (this._p0 ??= V3()).copy(p), r0 = [rx, ry, rz];
    p.x += sx + Math.sin(ph) * .0085 * ws + bx * .06 + ly * .06; p.y += -Math.abs(Math.cos(ph)) * .009 * ws + by * .05 + P.jolt.x * .06 + ky + lp * .05; p.z += kz + Math.sin(ph * 2) * .003 * ws; rx += lp + by + wx + kp + this.climbP * (1 - rc) * DEG + Math.sin(ph * 2) * .006 * ws; ry += ly + bx + wy + this.climbY * (1 - rc) * DEG + Math.sin(ph) * .009 * ws; rz += lr + kr + Math.sin(ph) * .012 * ws + P.lean * .05;
    // бег: оружие поперёк груди ходит вслед за плечами. Шаг левой и правой отличается, на каждом приземлении короткая просадка
    if (fk > .01 && !C.melee) { const s1 = Math.sin(ph), c1 = Math.cos(ph), s2 = Math.sin(ph * 2 + .5), dip = Math.pow(Math.abs(c1), 3), k = fk * clamp(P.speed / 3.4, .3, 1.1); p.x += (s1 * .020 + s2 * .003) * k; p.y += (-dip * .020 + .010) * k; p.z += (c1 * .010 - dip * .006) * k; rx += (s2 * .035 - dip * .045) * k; ry += (s1 * .085 + s2 * .012) * k; rz += (s1 * .075 - c1 * .030) * k; }
    // перелезает с оружием в правой руке: ствол вверх и в сторону; в полёте и при ударе о землю оружие отстаёт от тела
    if (P.climb?.weapon) { const q = P.climb.w; p.x += .055 * q; p.y -= .035 * q; p.z += .05 * q; if (!C.melee) { rx += .55 * q; ry -= .25 * q; rz -= .40 * q; } } const av = this.av = damp(this.av ?? 0, P.air ? clamp(-(P.vy1 ?? 0) * .011, -.03, .045) : 0, 14, dt); p.y += av; rx -= av * 1.6;
    const X = this.ctx; X.sp.copy(p).sub(p0).multiplyScalar(.7); X.sq.setFromEuler(e.set((rx - r0[0]) * .7, (ry - r0[1]) * .7, (rz - r0[2]) * .7));   // качание, дыхание и отставание: их получают и позы клипа
    // высокая готовность у стены
    { const q = this.reach, w = q && !C.melee ? smooth(0, .30, q.t) * (1 - smooth(.66, 1, q.t)) : 0; if (w) { const l = c.kind === 'rifle' ? 1 : .6; p.x += w * .055 * l; p.y -= w * .040 * l; p.z += w * .030; rx -= w * .05; ry += w * .10; rz -= w * .22 * l; } }   // рука ушла к двери: оружие держит одна правая, ствол уводит вправо и вниз
    if (c.kind === 'rifle') { p.x += bk * .030; p.y -= bk * .135; p.z += bk * .020; rx += bk * 1.08; ry += bk * .20; rz += bk * -.26; } else { p.x += bk * -.035; p.y += bk * .035; p.z += bk * .13; rx += bk * .95; ry += bk * .22; rz += bk * -.12; }   // у стены ствол вверх, приклад под плечо: обзор остаётся открытым
    const dr = dc ? 0 : smooth(0, 1, this.draw); p.y -= dr * (hide ? .62 : .3); p.x += dr * .03; if (C.melee && !hide) { p.x += dr * dr * .12; p.z += dr * .14; } if (!C.melee) { rx -= dr * .95; ry += dr * .25; rz += dr * .3; } if (this.selK > 0) { this.selK -= dt * 5; rz += Math.sin(this.selK * 3.1) * .03; }
    if (!alive) { p.y -= Math.min(.6, P.deathT * 1.6); rx -= Math.min(1, P.deathT * 2); }
    this.gun.quaternion.setFromEuler(e.set(rx, ry, rz)); if (C.nade) this._nade(dt, act ? input : null, P, p, this.gun.quaternion, dr); else if (C.melee) this._melee(dt, act ? input : null, P, p, this.gun.quaternion, dr);
    if (!C.melee) this._clip(c, dt, P, p, this.gun.quaternion); this.bump.update(dt); this.bump.apply(p, this.gun.quaternion); this.vm = 1 + (VMK - 1) * (1 - ads) * (1 - (this.near = damp(this.near ?? 0, this.task && this.task.world !== false || this.td || P.climb && !P.climb.weapon ? 1 : 0, 10, dt)));
    this.gun.position.copy(p); this.root.position.copy(eye); this.root.quaternion.copy(P.quat); this.root.scale.set(1, 1, 1 / this.vm); this._hands(c, dt, act ? input : null, ads); this.root.updateMatrixWorld(true);
    // затвор
    if (c.u.bolt) { const bo = c.u.bolt; this.boltK = Math.max(0, (this.boltK ?? 0) - dt / .055); const open = c.u.boltOpen ?? (c.kind === 'pistol' ? .034 : .055); bo.position.z = (this.boltK > .5 ? (1 - this.boltK) * 2 : this.boltK * 2) * open; if (!c.chamber && (c.mag === 0 || this.rel?.empty) && !(this.rel && this.rel.stage >= 3)) bo.position.z = open * .9; if (this.pull > 0) bo.position.z = Math.max(bo.position.z, this.pull * open); if (c.u.handle) c.u.handle.position.z = this.pull * .055; }
    // ствол в мире
    const mw = c.model.matrixWorld; if (c.u.muzzle) { this.muzzle.copy(c.u.muzzle).applyMatrix4(mw); this.dir.set(0, c.u.rise ?? (c.kind === 'rifle' ? .0038 : .0012), -1).normalize().applyQuaternion(this.gun.quaternion).applyQuaternion(this.root.quaternion); } if (c.ret) { const u = c.ret.material.uniforms; u.fwd.value.set(0, 0, -1).transformDirection(mw); u.rgt.value.set(1, 0, 0).transformDirection(mw); u.up.value.set(0, 1, 0).transformDirection(mw); u.amb.value.copy(this.amb[2]); }
    if (c.u.light && !(hide && this.draw > .5)) { this.lightPos.copy(c.u.light).applyMatrix4(mw); this.lightDir = (this.lightDir ??= V3()).set(0, -.004, -1).normalize().transformDirection(mw); } else { this.lightPos.copy(eye).addScaledVector(P.right, .04).addScaledVector(d, .05); this.lightPos.y += .19; (this.lightDir ??= V3()).copy(d).y -= .06; this.lightDir.normalize(); if (this.task?.lamp) this.lightDir.lerp((this._ld ??= V3()).copy(this.task.lamp).applyMatrix4(this.root.matrixWorld).sub(this.lightPos).normalize(), this.task.lampK ?? 1).normalize(); }  // с ножом светит фонарь на каске; занят руками: голова с фонарём смотрит на них
    // фонарь не должен оказаться за стеной
    if (G.physics.ray(eye.x, eye.y, eye.z, ...(() => { const q = this._q ??= V3(); q.copy(this.lightPos).sub(eye); const l = q.length(); q.divideScalar(l); this._ll = l; return [q.x, q.y, q.z]; })(), this._ll, q => q.mat === 'glass')) this.lightPos.copy(eye).addScaledVector(d, .05);
    // огонь
    if (act && !C.melee) { const auto = C.modes[c.mode] === 'auto', trig = auto ? input.mouse[0] : input.clicked[0]; if (input.clicked[0] && !c.chamber && !this.busy) { G.audio.play('dry', null, 1); this.dry = true; if (this.unracked) this.clearJam(); } if (trig && c.chamber && this.cool <= 0 && !this.busy && !this.fireBlock && this.fastK < .35) { if (c.jam) { if (input.clicked[0]) { G.audio.play('dry', null, 1); if (!c.said) { c.said = true; G.say('jam'); } } } else { if (this.clip?.idle) { this.stop(.05); this.dir.set(0, c.u.rise ?? 0, -1).normalize().applyQuaternion(this.ctx.bq).applyQuaternion(this.root.quaternion); } this._fire(P, ads); if (c.chamber && Math.random() < HN.jam + c.heat * HN.jamHeat) { c.jam = true; c.said = false; } } } }
    if (c.heat > 0) { c.heat = Math.max(0, c.heat - dt * 1.5); if (c.heat > 2.2 && Math.random() < dt * 22) G.particles.wisp(this.muzzle); }
  }
  _fire(P, ads) {
    const c = this.cur, C = c.c, R = C.recoil, S = C.spread, kr = c.u.recoilMul ?? 1; this.cool = 60 / C.rpm + Math.max(this.cool, -.004); c.chamber = c.mag > 0; if (c.mag > 0) c.mag--; this.shots++; c.heat = Math.min(9, c.heat + (c.sup ? 1.6 : 1)); this.boltK = 1; this.trig = 1;
    const grow = Math.min(R.growthMax, 1 + this.burst * R.growth) * (this.burst < .5 ? R.firstShotMul : 1), hold = lerp(1, .8, P.crouch) * lerp(1.12, .92, ads) * (1 + P.wound * .7 + P.arm * CONFIG.damage.arm.recoil) * lerp(1, HN.restRecoil, this.rest ?? 0) * kr; this.burst++;
    this.climbP += R.pitch * grow * hold * rand(.85, 1.15); this.climbY += R.yaw * rand(-1, 1) * hold + (Math.sin(this.shots * .7) * R.yaw * .35); this.kz.kick(R.kickBack * 21 * kr); this.ky.kick(R.rise * 9); this.kr.kick(rand(-1, 1) * .5); this.kp.kick(R.pitch * .034 * 6 * rand(.8, 1.2) * kr); this.el.kick(rand(-1, 1) * 1.6); this.ez.kick(1.8 * R.pitch); P.rollS.kick(rand(-1, 1) * .16); P.kickP.kick(1.4 * R.camera * 3 * kr); const J = JOLT[c.u.kind]; if (J) { const m = kr * lerp(1, .55, ads); this.bump.hit([rand(-.3, .3) * J[0], J[0] * m, J[1] * m], [0, 0, rand(-1, 1) * J[2] * m]); }
    const move = clamp(P.speed / 2.2, 0, 1.6) * S.move, hip = c.u.hipMul ?? 1, sp = Math.min(S.max, (lerp(S.base * hip, S.ads, ads) + move * lerp(1, .55, ads) * hip + this.spread) * lerp(1, S.crouchMul, P.crouch) + P.wound * .6 + P.arm * CONFIG.damage.arm.spread + P.suppress * CONFIG.suppress.spread); this.spread = Math.min(S.max, this.spread + S.perShot);
    // если дульный срез за препятствием, пуля идёт от камеры
    const o = this.muzzle.clone(), t = o.clone().sub(P.eye), l = t.length(); t.divideScalar(l); if (this.g.physics.ray(P.eye.x, P.eye.y, P.eye.z, t.x, t.y, t.z, l, q => q.mat === 'glass')) o.copy(P.eye); const u = V3().crossVectors(this.dir, P.right).normalize(), v = V3().crossVectors(this.dir, u), n = C.pellets ?? 1, dirs = [];
    for (let i = 0; i < n; i++) { const a = rand(6.283), r = Math.sqrt(Math.random()) * (sp + (n > 1 ? C.choke : 0)) * DEG; dirs.push(this.dir.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r).normalize()); }
    this.g.onPlayerShot(o, dirs, c);
    const e = V3().copy(c.u.eject).applyMatrix4(c.model.matrixWorld), ev = P.right.clone().multiplyScalar(rand(1.5, 2.5)).addScaledVector(P.dir, rand(-.5, .1)); ev.y += rand(1.0, 1.9); ev.add(P.vel); this.g.particles.casing(e, ev, c.kind === 'pistol');
  }
  /* ---------- нож ---------- */
  _melee(dt, input, P, p, q, dr) {
    if (input && !this.atk && !this.busy && this.cool <= 0) { const heavy = input.clicked[2]; if (input.clicked[0] || heavy) { const v = this.g.takedownTarget(); if (v) { this._startTakedown(v); return; } this.cut ^= 1; this.atk = { ...CUT[heavy ? 2 : this.cut], t: 0, heavy, done: false }; this.g.audio.play('knife_swing', null, heavy ? .9 : 1, { rate: heavy ? .85 : 1 }); P.rollS.kick(CUT[heavy ? 2 : this.cut].roll * .5); } }
    const a = this.atk; let o = null; if (a) { const t0 = a.t; a.t += dt / a.T; if (t0 < .24 && a.t >= .24) { P.kickY.kick(-a.roll * 7); P.kickP.kick(a.heavy ? 6 : -2.5); P.jolt.kick(-.12); } o = spline(a.K, a.t, this._so ??= []); p.x += o[0]; p.y += o[1]; p.z += o[2]; if (!a.done && a.t >= a.hit) { a.done = true; this.g.onPlayerMelee(a.heavy); } if (a.t >= 1) { this.atk = null; this.cool = .05; } }
    let tip = null, w = 0; const T = this.td; if (T) { T.t += dt / TD.T; this.g.updateTakedown(T, TD, dt); if (this.td) { const r = spline(TD.R, T.t, this._so ??= []), n = T.neck; o = r.slice(1); if (n) { w = Math.min(1, Math.max(0, r[0])); tip = (this._tp ??= V3()).set(n.x + r[1], n.y + r[2], n.z + r[3]); } if (T.t >= 1) { this.td = null; this.g.endTakedown(T.e); } } }
    const fk = this.fastK, h = o ? o.slice(3) : [KN.h[0] - fk * .25 + Math.sin(P.stepPhase) * .05 * clamp(P.speed / 2.2, 0, 1.6), KN.h[1] - fk * .2, KN.h[2] + dr * .5]; this._blade(p, q, h, tip, w);
  }
  // Кулак в точке p (или остриё в точке tip с весом w): находит разворот ножа, при котором кисть продолжает предплечье. q на входе: качание, на выходе: поворот ножа
  _blade(p, q, h, tip, w) {
    const A = this.arms, G = this.grip[this.cur.u.kind], gi = (this._gi ??= Q4()).copy(G.Right.q).invert(), sway = (this._sw ??= Q4()).copy(q), k = (this._kq ??= Q4()), W = this._bw ??= V3(), F = this._bf ??= V3(), T = this._bt ??= V3(), Y = this._by ??= V3(), p0 = (this._b0 ??= V3()).copy(p), M = this._bm ??= new THREE.Matrix4(), e = this._be ??= new THREE.Euler(0, 0, 0, 'YXZ'), H = this._bh ??= Q4(), t = this._bi ??= V3();
    for (let i = 0; i < 4; i++) {
      if (tip) p.copy(p0).lerp(t.copy(TIP).applyQuaternion(k).negate().add(tip), w); W.copy(G.Right.p).applyQuaternion(k).add(p); F.copy(W).sub(A.elbow('Right', W)).normalize();
      T.set(0, 1, 0).addScaledVector(F, -F.y).normalize().applyAxisAngle(F, -h[0]); T.negate(); F.negate(); Y.crossVectors(F, T); H.setFromRotationMatrix(M.makeBasis(T, Y, F)).multiply(k.setFromEuler(e.set(-h[2], -h[1], 0))); k.copy(H).multiply(gi);
    }
    q.copy(sway).multiply(k);
  }
  /* ---------- гранаты ---------- */
  // 4: взять гранату, ещё раз 4: следующий вид. Кончились: рука находит пустой подсумок
  nextNade() {
    if (this.nd) return; const have = NADES.filter(k => this.list[k].count > 0); if (!have.length) { this.g.audio.play('cloth', null, 1); return; } const now = this.switchTo && this.list[this.switchTo].c.nade ? this.switchTo : this.cur.c.nade ? this.cur.key : null; if (!now) { this.quick = false; this.select(have.includes(this.nade) ? this.nade : have[0]); return; }
    for (let i = 1; i <= 3; i++) { const k = NADES[(NADES.indexOf(now) + i) % 3]; if (have.includes(k)) { this.select(k); return; } }
  }
  _fresh(c) { const u = c.u; c.model.visible = true; if (u.pin.parent !== c.model) { c.model.add(u.pin); u.pin.position.set(0, 0, 0); u.pin.quaternion.identity(); } u.pin.visible = u.lever.visible = true; }
  _nade(dt, input, P, p, q, dr) {
    const c = this.cur, n0 = this.nd, G = this.g; let o = null;
    if (!n0) { if (input && !this.busy && c.count > 0 && !P.air) { const hit = input.clicked[0] || input.clicked[2] || input.hit('KeyG') || this.quick; if (hit) { this.nd = { ph: 'pull', t: 0, soft: input.clicked[2] && !input.clicked[0] }; this.quick = false; G.audio.play('cloth', null, .7); } } }
    const n = this.nd; if (n) {
      const L = c.u; if (n.ph === 'pull') { n.t += dt / N.pull; o = spline(NADE.pull, n.t, this._so ??= []); if (n.t > .54 && !n.out) { n.out = true; G.audio.play('pin', null, 1); G.onPlayerNoise('casing'); const m = L.pin, h = this.arms.hands.Left.obj; h.attach(m); } if (n.t >= 1) { n.ph = 'hold'; n.t = 0; n.low = n.soft ? 0 : 0; this._dropPin(L); } }
      if (n.ph === 'hold') { const down = input && (input.mouse[0] || input.mouse[2] || input.down('KeyG')); if (input?.clicked[2]) n.soft = true; if (input?.clicked[0]) n.soft = false; n.k = damp(n.k ?? 0, n.soft ? 1 : 0, 11, dt); n.t += dt; o = spline(NADE.low, n.k, this._so ??= []); o[1] += Math.sin(this.t * 1.9) * .004; if (input && !down && (!n.soft || n.k > .75)) { n.ph = 'toss'; n.t = 0; n.K = n.soft ? NADE.under : NADE.over; G.audio.play('throw', null, n.soft ? .5 : 1); if (!n.soft) { P.kickP.kick(4); P.rollS.kick(-.35); } } }
      if (n.ph === 'toss') { n.t += dt / (N.toss * (n.soft ? .95 : 1)); o = spline(n.K.K, n.t, this._so ??= []); if (n.t >= n.K.rel && !n.gone) { n.gone = true; this._release(P, n.soft); if (!n.soft) { P.kickP.kick(-7); P.rollS.kick(.5); } } if (n.t >= 1) { this.nd = null; const e = this.list[this.prev]; this.switchTo = e.key; this.draw = Math.max(this.draw, .55); } }
    }
    if (o) { p.x += o[0]; p.y += o[1]; p.z += o[2]; } const fk = this.fastK, h = o ? o.slice(3, 6) : [NH[0] - fk * .2 + Math.sin(P.stepPhase) * .05 * clamp(P.speed / 2.2, 0, 1.6), NH[1] - fk * .1, NH[2] + dr * .4]; this._blade(p, q, h, null, 0);
  }
  _dropPin(L) { const m = L.pin; if (!m.visible) return; const q = m.clone(), a = V3(), b = Q4(); m.getWorldPosition(a); m.getWorldQuaternion(b); m.visible = false; this.g.particles.drop(q, a, b, V3(rand(-.8, -.3), .4, rand(-.2, .2)).applyQuaternion(this.root.quaternion).add(this.g.player.vel), V3(rand(-9, 9), rand(-9, 9), rand(-9, 9)), { h: .004, sound: t => this.g.audio.play('casing', t, .5) }); }
  // Граната вышла из руки: скоба отлетает, замедлитель горит
  _release(P, soft) {
    const c = this.cur, G = this.g, o = V3(), q = Q4(); c.model.getWorldPosition(o); c.model.getWorldQuaternion(q); const t = o.clone().sub(P.eye), l = t.length(); t.divideScalar(l); if (G.physics.ray(P.eye.x, P.eye.y, P.eye.z, t.x, t.y, t.z, l + .06)) o.copy(P.eye).addScaledVector(P.dir, .05);
    const v = P.dir.clone(); v.y += soft ? N.lob * .6 : N.lob; v.normalize().multiplyScalar((soft ? N.soft : N.speed) * (P.alive ? 1 - P.arm * .25 : .08) * rand(.97, 1.03)).addScaledVector(P.vel, .8); c.model.visible = false; if (!G.range) c.count--; this._dropPin(c.u); G.nades.throw(c.key, o, q, v, 'player');
  }
  _startTakedown(e) { this.td = { t: 0, e }; this.atk = null; this.g.beginTakedown(e); }
  /* ---------- клипы: оружие, магазин, обе руки ---------- */
  // Запустить клип поверх стойки. Предыдущий плавно уступает
  play(def, G = this.grip[this.cur.u.kind]) { if (this.cur.u.mag) rounds(this.cur.u.mag, this.cur.mag > 0); this._fadeFrom(.14); this.clip = new Clip(def, G, (n, s) => this._pose(n, s, G)); this.clip.fresh = true; return this.clip; }
  stop(t = .2) { if (!this.clip) return; this._fadeFrom(t); this.clip = null; const c = this.cur, m = c.u.mag; if (m) { m.position.copy(c.u.magHome); m.quaternion.identity(); } if (this.spare) this.spare.visible = false; this.pullK = 0; }
  // Откуда уходим: поза оружия относительно стойки и кисти относительно камеры
  _fadeFrom(T) { const f = this.fade = { t: 0, T, p: V3(), q: Q4(), lp: V3(), lq: Q4(), rp: V3(), rq: Q4() }, X = this.ctx; f.q.copy(X.bq).invert().multiply(this.gun.quaternion); f.p.copy(this.gun.position).sub(X.bp); f.lp.copy(this._lp ?? f.lp); f.lq.copy(this._lq ?? f.lq); f.rp.copy(this._tr ?? f.rp); f.rq.copy(this._qr ?? f.rq); }
  // Доставание и убирание: клип идёт ровно по шкале draw, поэтому смена оружия занимает столько же, сколько раньше
  _drawClip(hide) {
    const c = this.cur, n = this.switchTo ? 'holster' : this.draw > 0 && !hide ? 'draw' : null, D = CLIPS[c.u.kind]?.[n], K = this.clip; if (!D) { if (K?.name) this.clip = null; return false; }
    if (!K || K.name !== n || K.c !== c) { if (K && !K.name) return false; const G = this.grip[c.u.kind]; this.clip = new Clip(D(c), G, (q, s) => this._pose(q, s, G)); this.clip.name = n; this.clip.c = c; } const k = this.clip; k.step(((n === 'draw' ? 1 - this.draw : this.draw) * k.T - k.t) / k.rate, (e, ...a) => this._event(e, ...a)); return true;
  }
  _pose(n, side, G) { return side === 'Right' ? { grip: G.safe, ready: G.pose.Right, press: G.press, relaxR: G.easy ??= mix(G.safe, FREE.reach, .30) }[n] ?? G[n] ?? FREE[n] : { guard: G.pose.Left, grab: G.grab, slap: G.slapPose, rack: G.rackPose, open: G.open }[n] ?? G[n] ?? FREE[n]; }
  _clip(c, dt, P, p, q) {
    const X = this.ctx, K = this.clip, u = c.u; X.bp.copy(p); X.bq.copy(q); X.home.copy(u.magHome ?? X.home); X.G = this.grip[u.kind]; { const N = P.nod, o = K && K.def.cam ? K.row('cam', this._cr ??= [0, 0, 0]) : ZERO, a = 1 - Math.exp(-dt * (K ? 26 : 11)); for (let i = 0; i < 3; i++) N[i] += (o[i] - N[i]) * a; }
    if (K) { K.fresh = false; K.gun.at(K.t, X, p, q); X.gp.copy(p); X.gq.copy(q); const pl = K.def.pull ? K.row('pull', this._pl ??= [0])[0] : 0; this.pullK = pl; X.pull = pl * (c.kind === 'pistol' ? .034 : .055); }
    const f = this.fade; if (f) { f.t += dt; const w = 1 - smooth(0, 1, f.t / f.T); if (w <= 0) this.fade = null; else { p.lerp((this._fa ??= V3()).copy(X.bp).add(f.p), w); q.slerp((this._fq ??= Q4()).copy(X.bq).multiply(f.q), w); } f.w = w; }
    X.gp.copy(p); X.gq.copy(q); if (!K || !u.mag) return; const m = u.mag; if (K.def.mag2) { const s = this._spare(c); (K.m2 ??= magTrack(K.def.mag2)).at(K.t, X, X.np, X.nq); this._local(s, X.np, X.nq); } if (K.mag) { K.mag.at(K.t, X, X.mp, X.mq); this._local(m, X.mp, X.mq); } else { X.mp.copy(X.home).applyQuaternion(q).add(p); X.mq.copy(q); }
  }
  // Предмет в осях камеры становится деталью оружия
  _local(m, p, q) { const X = this.ctx, i = (this._li ??= Q4()).copy(X.gq).invert(); m.position.copy(p).sub(X.gp).applyQuaternion(i); m.quaternion.copy(i).multiply(q); }
  // Второй магазин: видно и старый, и новый
  _spare(c) { if (c.spareMesh) return this.spare = c.spareMesh; const m = c.spareMesh = buildMagMesh(c.u.magKind, this.amb, c.u.magPaint); m.visible = false; c.model.add(m); return this.spare = m; }
  // События клипа
  _event(n, ...a) {
    const c = this.cur, G = this.g, P = G.player, A = G.audio, r = this.rel, rifle = c.kind === 'rifle';
    if (n === 'snd') A.play(a[0], null, a[1] ?? 1, a[2]); else if (n === 'imp') this.bump.hit(a[0], a[1]); else if (n === 'cam') { P.kickP.kick(a[0]); P.kickY.kick(a[1] ?? 0); P.rollS.kick(a[2] ?? 0); if (a[3]) P.jolt.kick(a[3]); } else if (n === 'magout') A.play(rifle ? 'magout' : 'pmagout', null, 1); else if (n === 'magin') A.play(rifle ? 'magin' : 'pmagin', null, 1); else if (n === 'bolt') A.play(rifle ? 'bolt' : 'slide', null, 1);
    else if (n === 'show') { const m = a[0] === 'mag2' ? this._spare(c) : c.u.mag; m.visible = true; rounds(m, true); } else if (n === 'hide') (a[0] === 'mag2' ? this._spare(c) : c.u.mag).visible = false;
    else if (n === 'free') { this._dropMag(c, a[0], a[1]); this._oldMag(c); } else if (n === 'stow') this._oldMag(c); else if (n === 'seat') this._seat(c); else if (n === 'chamber') { if (!c.chamber && c.mag > 0) { c.chamber = true; c.mag--; this.boltK = .5; } if (r) r.stage = 3; } else this.onClip?.(n, ...a);
  }
  // Старый магазин больше не в оружии: неполный возвращается в подсумок
  _oldMag(c) { const r = this.rel; if (!r || r.stage >= 1) return; if (!this.clip?.def.mag2) rounds(c.u.mag, true); r.stage = 1; if (c.mag > 0) c.spares.push(c.mag); c.mag = 0; c.noMag = true; }
  _seat(c) { const r = this.rel; if (!r || r.stage >= 2) return; r.stage = 2; const i = c.spares.reduce((x, v, j, a) => v > a[x] ? j : x, 0); c.mag = c.spares.splice(i, 1)[0] ?? 0; c.spares = c.spares.filter(v => v > 0); c.noMag = false; }
  // Магазин падает сам. v: скорость в осях камеры, w: вращение
  _dropMag(c, v = [-.4, -.6, 0], w = [2, 1, 2]) {
    const m = buildMagMesh(c.u.magKind, null, c.u.magPaint), amb = Array.from({ length: 6 }, () => V3()), X = this.ctx, R = this.root; m.traverse(o => { if (o.material) amb.forEach((v, i) => o.material.userData.amb[i] = v); }); const p = X.mp.clone(); p.z /= this.vm; p.applyQuaternion(R.quaternion).add(R.position); const q = R.quaternion.clone().multiply(X.mq); rounds(m, c.mag > 0); c.u.mag.visible = false;
    this.g.particles.drop(m, p, q, V3(...v).applyQuaternion(R.quaternion).add(this.g.player.vel), V3(...w), { h: .014, flat: true, amb, sound: p2 => this.g.audio.play('magdrop', p2, 1) });
  }
  // Покой: раз в несколько секунд боец перехватывает цевьё, поправляет приклад, косится на оружие. Любое действие это прерывает
  _idle(dt, input, P, G) {
    const K = this.clip, c = this.cur, L = CLIPS[c.u.kind]?.idle, ok = L && input && !this.busy && this.ads === 0 && P.speed < .35 && !P.air && !input.mouse[0] && !input.mouse[2] && this.cool < -1.2; if (K?.idle) { if (!ok) this.stop(.14); else if (K.step(dt, (n, ...a) => this._event(n, ...a))) this.stop(.10); return; }
    if (!ok || K) { this.idT = rand(5, 9); return; } this.idT = (this.idT ?? 6) - dt * (1 - .7 * (G.danger ?? 0)); if (this.idT < 0) { let i = Math.floor(rand(L.length)); if (i === this.idI) i = (i + 1) % L.length; this.idI = i; this.play(L[i](c)).idle = true; this.idT = rand(7, 14); }
  }
  _reload(dt) {
    const r = this.rel, c = this.cur, P = this.g.player; if (r) { const K = this.clip; r.t += dt; r.k = r.t / r.T; if (K !== r.clip) { this.rel = null; } else if (K.step(dt, (n, ...a) => this._event(n, ...a))) { c.u.mag.visible = true; if (r.empty && !c.chamber && c.mag > 0) { c.chamber = true; c.mag--; } this.rel = null; this.stop(.12); } }
  }
  /* ---------- R и T: коротко и с удержанием ---------- */
  _rkey(input, dt) { if (input.hit('KeyR')) this.rT = 0; if (!(this.rT >= 0)) return; if (input.down('KeyR')) { this.rT += dt; if (this.rT > .34) { this.rT = -1; this.checkMag(); } } else { this.rT = -1; if (!this.rel && !this.rack) this.wantR = .8; } }
  // Короткое R, нажатое, пока оружие поднимается, не пропадает
  _wantReload(dt) { if (!(this.wantR > 0)) return; this.wantR -= dt; if (this.task || this.td || this.rel || this.rack) { this.wantR = 0; return; } if (this.busy) return; this.wantR = 0; if (this.cur.jam || this.unracked) this.clearJam(); else this.reload(); }
  _tkey(input, dt) { const L = this.g.lights; if (input.hit('KeyT')) { this.toggleLight(); this.tT = 0; } if (!(this.tT >= 0)) return; if (!input.down('KeyT')) { this.tT = -1; return; } this.tT += dt; if (this.tT > .5) { this.tT = -1; if (!this.busy && L.swap(this.g)) { this.bs = { t: 0, clip: this.play(CLIPS[this.cur.u.kind ?? 'melee'].battery(this.cur)) }; } else if (L.batt > .9) this.toggleLight(); else this.g.audio.play('pouch', null, .7); } }
  // Осечка: передёрнуть затвор, патрон вылетает
  // Магазин на месте, а патрон не дослан: перезарядку прервали перед затвором
  get unracked() { const c = this.cur; return !c.c.melee && !c.chamber && c.mag > 0 && !c.noMag; }
  clearJam() { const c = this.cur; if (this.busy || !(c.jam || this.unracked)) return; const def = CLIPS[c.u.kind].rack(c); this.rack = { t: 0, clip: this.play(def) }; this.g.onPlayerNoise('reload'); }
  _rack(dt) { const r = this.rack; if (!r) return; if (this.clip !== r.clip) { this.rack = null; return; } r.t = r.clip.t / r.clip.T; if (r.clip.step(dt, (n, ...a) => n === 'eject' ? this._eject() : this._event(n, ...a))) { if (!r.hit) this._eject(); this.rack = null; this.stop(.12); } }
  _eject() {
    const r = this.rack, c = this.cur, live = c.jam || c.chamber; if (!r || r.hit) return; r.hit = true; c.jam = false; if (live) { const e = V3().copy(c.u.eject).applyMatrix4(c.model.matrixWorld), v = this.g.player.right.clone().multiplyScalar(1.3); v.y += 1.2; this.g.particles.casing(e, v, c.kind !== 'rifle'); } c.chamber = c.mag > 0; if (c.mag > 0) c.mag--;
  }
  // Проверить магазин: вынуть на палец, взвесить, посмотреть. Точного числа боец не знает
  checkMag() { const c = this.cur; if (c.c.melee || this.busy || c.noMag) return; this.mc = { t: 0, clip: this.play(CLIPS[c.u.kind].check(c)) }; this.g.audio.play('cloth', null, .8); }
  _check(dt) {
    const b = this.bs; if (b) { if (this.clip !== b.clip) this.bs = null; else { b.t = b.clip.t / b.clip.T; if (b.clip.step(dt, (n, ...a) => this._event(n, ...a))) { this.bs = null; this.stop(.12); } } }
    const m = this.mc, c = this.cur; if (!m) return; if (this.clip !== m.clip) { this.mc = null; return; } m.t = m.clip.t / m.clip.T; if (m.clip.step(dt, (n, ...a) => { if (n === 'tell') { const k = (c.mag + (c.chamber ? 1 : 0)) / c.c.mag; this.g.say(c.mag === 0 ? 'magempty' : k > .93 ? 'magfull' : k > .62 ? 'magmost' : k > .36 ? 'maghalf' : 'maglow'); } else this._event(n, ...a); })) { this.mc = null; this.stop(.12); }
  }
  // Упор: рядом со стволом подоконник, стол или угол стены
  _rest(dt, P, ads) {
    this.restT = (this.restT ?? 0) - dt; if (this.restT < 0) { this.restT = .12; let ok = false; if (ads > .5 && P.speed < .35 && !P.air && !this.melee) { const W = this.g.physics, d = P.dir, e = P.eye, hl = Math.hypot(d.x, d.z) || 1, sk = c => c.mat === 'glass' || c.body || c.target; for (const l of [.42, .62]) { const x = e.x + d.x * l, y = e.y + d.y * l - .05, z = e.z + d.z * l; if (W.ray(x, y, z, 0, -1, 0, .24, sk) || W.ray(x, y, z, -d.z / hl, 0, d.x / hl, .20, sk) || W.ray(x, y, z, d.z / hl, 0, -d.x / hl, .20, sk)) { ok = true; break; } } } if (ok && !this.resting) this.g.audio.play('palm', null, .28, { lp: 1200 }); this.resting = ok; } return this.rest = damp(this.rest ?? 0, this.resting ? 1 : 0, 7, dt);
  }
  // Shift в прицеле: задержать дыхание. Долго не выйдет
  _breath(dt, input, P, ads) { const h = this.air ??= { left: HN.hold, on: false, k: 1 }, want = !!input && ads > .7 && input.down('ShiftLeft', 'ShiftRight') && P.speed < .5 && !(h.out > 0); if (want !== h.on) { h.on = want; this.g.audio.play(want ? 'hinhale' : 'hexhale', null, .7, { lp: 2600 }); } if (want) { h.left -= dt; if (h.left <= 0) { h.out = 3.2; h.on = false; this.g.audio.play('hexhale', null, 1); } } else { h.left = Math.min(HN.hold, h.left + dt * .7); h.out = Math.max(0, (h.out ?? 0) - dt); } h.k = damp(h.k, h.on ? HN.holdMul : h.out > 0 ? 1.8 : 1, h.on ? 6 : 3, dt); this.holding = h.on; return h.k; }
  /* ---------- кисти: где держат, чем заняты ---------- */
  // Левая рука тянется к точке мира (дверь, рама окна): t0 время, T длительность
  reachTo(point, T = .74) { if (this.rel || this.td || this.cur.c.melee && this.atk) return; this.reach = { p: point.clone(), t: 0, T }; }
  // Запястье у магазина. Вставленный магазин пистолета скрыт рукоятью: ладонь держит его за дно
  _onMag(c, G, o) { o.copy(G.mag.p).add(c.u.mag.position); if (c.kind === 'pistol') o.y -= .052 * (1 - smooth(.01, .075, c.u.magHome.y - c.u.mag.position.y)); return o; }
  _hands(c, dt, input, ads) {
    const A = this.arms, G = this.grip[c.u.kind ?? c.kind] ??= A.grips(c.u.kind ?? c.kind), gq = this.gun.quaternion, gp = this.gun.position, P = this.g.player, tR = (this._tr ??= V3()).copy(G.Right.p).applyQuaternion(gq).add(gp), qR = (this._qr ??= Q4()).copy(gq).multiply(G.Right.q);
    const lp = (this._lp ??= V3()), lq = (this._lq ??= Q4()), r = this.rel; let poseL = G.pose.Left, rate = 15, local = false; const world = () => { if (!local) { lp.applyQuaternion(gq).add(gp); lq.premultiply(gq); local = true; } };
    const nd = this.nd; if (c.c.nade) { // левая рука выдёргивает чеку, потом держит равновесие
      const sp = clamp(P.speed / 2.2, 0, 1.6); lp.set(-.142, -.208 + Math.sin(P.stepPhase) * .012 * sp + Math.sin(this.t * 1.3) * .004, -.320 + Math.cos(P.stepPhase) * .015 * sp); lp.y -= smooth(0, 1, this.draw) * .22; lq.copy(GUARDQ); local = true;
      if (nd?.ph === 'pull') { const w = smooth(.02, .34, nd.t) * (1 - smooth(.62, .98, nd.t)), out = smooth(.50, .66, nd.t), a = (this._na ??= V3()).copy(G.pull.p).applyQuaternion(gq).add(gp), b = (this._nb ??= Q4()).copy(gq).multiply(G.pull.q); a.x -= out * .115; a.y -= out * .035; a.z += out * .03; lp.lerp(a, w); lq.slerp(b, w); if (nd.t > .12) poseL = G.hook; rate = 20; }
      if (nd?.ph === 'toss') lp.y -= .126 * smooth(.66, 1, nd.t);   // к концу броска рука уже там, откуда начнётся смена оружия
      if (nd?.ph === 'toss' && !nd.soft) { const w = Math.sin(clamp(nd.t * 1.3, 0, 1) * Math.PI); lp.x += .02 * w; lp.y += .09 * w; lp.z -= .10 * w; }
    } else if (c.c.melee) { // свободная рука впереди корпуса, готова схватить
      const a = this.atk ? Math.sin(Math.min(1, this.atk.t) * Math.PI) : 0, sp = clamp(P.speed / 2.2, 0, 1.6), idle = Math.sin(this.t * 1.3) * .004; lp.set(-.135 + a * .035, -.190 - smooth(0, 1, this.draw) * .22 + Math.sin(P.stepPhase) * .012 * sp + a * .05 + idle, -.335 + Math.cos(P.stepPhase) * .015 * sp + a * .08); lq.copy(GUARDQ); if (a > .05) poseL = this.atk.heavy ? G.palm : G.fist; local = true;
    } else {
      lp.copy(G.Left.p); lq.copy(G.Left.q); if (this.fidget < .35) poseL = this._fl ??= mix(G.pose.Left, G.open, .35);
      const K = this.clip; if (K?.L) { K.L.at(K.t, this.ctx, lp, lq); local = true; rate = 55; poseL = K.fl ? K.fl.at(K.t) : poseL; } if (K?.R) { K.R.at(K.t, this.ctx, tR, qR); }
      const f = this.fade; if (f?.w > 0) { world(); lp.lerp(f.lp, f.w); lq.slerp(f.lq, f.w); tR.lerp(f.rp, f.w); qR.slerp(f.rq, f.w); }
    }
    this.pull = this.clip ? this.pullK ?? 0 : 0;
    // дотянуться до двери
    const q = this.reach; if (q) { q.t += dt / q.T; const w = smooth(0, .36, q.t) * (1 - smooth(.60, 1, q.t)), ps = smooth(.34, .60, q.t), tp = (this._rp ??= V3()).copy(q.p).sub(this.root.position).applyQuaternion((this._ri ??= Q4()).copy(this.root.quaternion).invert()); tp.z *= this.vm; if (tp.length() > .64) tp.setLength(.64); tp.y -= .07; tp.z += .03; tp.x = Math.min(tp.x, -.045); tp.z -= ps * .075; tp.x -= ps * .02; const arc = Math.sin(Math.PI * clamp(q.t / .36, 0, 1)) * (q.t < .36 ? 1 : 0), bk2 = Math.sin(Math.PI * clamp((q.t - .60) / .40, 0, 1)); world(); lp.lerp(tp, w); lp.x -= arc * .035 + bk2 * .03; lp.y -= arc * .015 + bk2 * .035; lp.z += arc * .02; lq.slerp((this._pq ??= Q4()).copy(PUSHQ).multiply((this._pe ??= Q4()).setFromEuler((this._pu ??= new THREE.Euler()).set(.16 - ps * .30, .10, -.16 - ps * .10, 'YXZ'))), w); if (w > .2) poseL = q.t < .30 ? FREE.reach ?? A.hand.flat.Left : A.hand.flat.Left; if (q.t >= 1) this.reach = null; }
    if (this.td) { const o = spline(TD.L, this.td.t, this._lo ??= []), m = this.td.mouth ?? lp; world(); lp.set(lerp(lp.x, m.x, o[0]) + o[1], lerp(lp.y, m.y, o[0]) + o[2], lerp(lp.z, m.z, o[0]) + o[3]); lq.slerp(this.td.mq ?? MOUTHQ, o[4]); poseL = this.td.t > .175 && this.td.t < .72 ? G.palm : G.open; rate = 20; }
    if (this.task) { world(); this.task.hands(this, tR, qR, lp, lq); }
    const cl = P.climb; if (cl?.hands) { const inv = (this._ri ??= Q4()).copy(this.root.quaternion).invert(); world(); cl.hands(this, tR, qR, lp, lq, inv); }
    this.fidget -= dt; if (this.fidget < 0) this.fidget = rand(6, 14);
    // палец ложится на спуск, только когда боец целится или стреляет
    this.trig = Math.max(0, this.trig - dt * 9); const ready = !c.c.melee && input && (ads > .35 || input.mouse[0] || this.cool > -.7) && !this.rel; let poseR = ready ? (this.trig > .3 || input?.mouse[0] && c.chamber ? G.press : G.pose.Right) : G.safe; if (c.c.melee && (this.atk || this.td)) poseR = G.squeeze; if (nd?.gone) poseR = G.free; if (cl) { poseR = cl.fingers(A, 'Right') ?? poseR; poseL = cl.fingers(A, 'Left') ?? poseL; }
    if (this.task) { poseR = this.task.fingers(A, 'Right') ?? poseR; poseL = this.task.fingers(A, 'Left') ?? poseL; } A.toPose('Right', poseR, dt, ready ? 26 : 12); A.toPose('Left', poseL, dt, rate);
    // локти и плечи живут своей жизнью: отстают на поворотах, подают назад при отдаче
    const ex = this.el.x, ez = this.ez.x, kz = this.kz.x, bob = Math.sin(P.stepPhase) * .05 * clamp(P.speed / 2.2, 0, 1.5); A.po.Left.set(ex * .9 + bob, ez * .4, ez * .5); A.po.Right.set(ex * .9 + bob, ez * .5, -ez * .4); A.sh.Right.set(0, kz * .25, kz * .75 + ez * .015); A.sh.Left.set(0, 0, kz * .35); if (this.td) { const q = smooth(.05, .22, this.td.t) * (1 - smooth(.74, .95, this.td.t)); A.sh.Left.set(-.04 * q, -.10 * q, -.04 * q); A.po.Left.set(-.7 * q, -.2 * q, -.3 * q); A.sh.Right.set(.10 * q, .09 * q, -.06 * q); A.po.Right.set(.5 * q, 1.35 * q, -.25 * q); } if (cl?.body) cl.body(A);
    world(); A.solve('Right', tR, qR); A.solve('Left', lp, lq); this.task?.after?.(this); A.blood.value = P.bloody;
  }
}
// Поле зрения оружия уже, чем у мира: у рук и приклада нет искажений широкого угла
const VMK = Math.tan(CONFIG.camera.fov * DEG / 2) / Math.tan(CONFIG.camera.gunFov * DEG / 2);
// Свободные позы пальцев: [отведение, сгиб, сгиб, сгиб]
const FREE = {
  spread: { thumb: [-.30, .05, .05, .05], index: [.16, .10, .16, .10], middle: [.03, .06, .14, .10], ring: [-.10, .12, .20, .14], pinky: [-.26, .20, .24, .16] },
  reach: { thumb: [-.18, .25, .10, .10], index: [.08, .18, .28, .18], middle: [.01, .24, .34, .22], ring: [-.06, .34, .42, .28], pinky: [-.16, .44, .48, .30] },
  claw: { thumb: [-.32, .55, .20, .25], index: [.08, .42, .52, .34], middle: [.0, .46, .58, .38], ring: [-.05, .52, .62, .42], pinky: [-.12, .56, .66, .44] },
  loose: { thumb: [-.05, .30, .22, .20], index: [.05, .36, .46, .28], middle: [0, .50, .62, .38], ring: [-.04, .62, .72, .44], pinky: [-.10, .70, .78, .48] },
  flat: { thumb: [-.10, .10, .05, .05], index: [.03, .04, .08, .06], middle: [0, .03, .07, .06], ring: [-.03, .05, .09, .07], pinky: [-.08, .09, .12, .08] },
  pinch: { thumb: [-.05, .85, .35, .45], index: [.04, .72, .80, .50], middle: [0, .78, .86, .54], ring: [-.04, .62, .80, .50], pinky: [-.10, .58, .74, .46] },
  fist: { thumb: [.10, .75, .70, .60], index: [.02, 1.20, 1.45, .95], middle: [0, 1.28, 1.50, 1.0], ring: [-.02, 1.34, 1.52, 1.0], pinky: [-.05, 1.38, 1.54, 1.0] },
};
const ZERO = [0, 0, 0], TIP = V3(0, .205, 0), GUARDQ = orient(V3(.18, .62, -.76), V3(.80, -.45, -.35)), PUSHQ = orient(V3(.05, .93, -.36), V3(.12, -.34, -.93)), MOUTHQ = orient(V3(.97, .12, .02), V3(0, -.05, 1));
