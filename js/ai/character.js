// ПЕРСОНАЖ: клон скелетной модели, смешивание анимаций, доводка прицеливания, зоны попаданий, рэгдолл.
import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { patch } from '../materials.js';
import { clamp, damp, wrapAngle as wrap, dampAngle as dampA } from '../util.js';
import { Face, lids } from './face.js';
import { parseMoves } from './moves.js';
import { Body } from './body.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0);
// Походки: v родная скорость клипа (м/с), o сдвиг фазы, чтобы левая стопа опиралась одновременно во всех клипах
const LOCO = { walkF: { v: 1.6, o: 0 }, walkB: { v: 1.6, o: -.58 }, patrol: { v: 1.6, o: 0 }, strafeL: { v: .5, o: .15, max: 2 }, strafeR: { v: .5, o: -.43, max: 2 }, run: { v: 3.3, o: -.02, max: 1.4 }, crouchWalk: { v: .42, o: -.5, max: 2.4 } };
const LEG = /^(Hips|.*(UpLeg|Leg|Foot|ToeBase))\./;
// Позы пальцев: f сгибы трёх фаланг, fan насколько мизинец согнут сильнее, t направления фаланг большого пальца (вдоль ладони, вбок, из ладони)
const HAND = { guard: { f: [.80, 1.22, .85], fan: .04, spread: .02, t: [[.62, .62, .42], [.74, .16, .66], [.82, -.12, .56]] }, relax: { f: [.30, .52, .34], fan: .06, spread: .05, t: [[.66, .66, .20], [.84, .42, .28], [.90, .22, .34]] } };
export class ClipLib { // общая библиотека клипов: ноги от одного, верх от другого
  constructor(gltf) {
    const by = n => gltf.animations.find(a => a.name.startsWith(n)); this.c = { lowIdle: by('Rifle idle'), aim: by('Rifle aim idle'), reload: by('Rifle reload'), walkF: by('Rifle walk (aiming)'), walkB: by('Rifle walk back'), strafeL: by('Rifle strafe left'), strafeR: by('Rifle strafe right'), run: by('Rifle run'), crouchAim: by('Crouch aim idle'), crouchWalk: by('Crouch walk'), coverIdle: by('Cover idle'), hitF: by('Rifle hit from front'), hitB: by('Rifle hit from back'), crouch: by('Crouch idle'), idle: by('Idle'), sit: by('Sit idle') };
    this.mix = gltf.mix; this.death = gltf.death; if (gltf.moves) this.moves = gltf.moves.gait ? gltf.moves : gltf.moves = parseMoves(gltf.moves);
    const walk = by('Walk'); this.c.patrol = this._mix('patrol', walk, this.c.lowIdle); this.c.lookIdle = this._mix('lookIdle', by('Look around'), this.c.lowIdle, /^(Neck|Head)\./); for (const [k, c] of Object.entries(this.c)) if (!c) console.warn('нет клипа', k); for (const c of Object.values(this.c)) if (c) c.tracks = c.tracks.filter(t => !/^Phone/.test(t.name));
  }
  _mix(name, legs, upper, extra) { const T = [...legs.tracks.filter(t => LEG.test(t.name) || extra?.test(t.name))], u = upper.tracks.filter(t => !LEG.test(t.name) && !extra?.test(t.name)).map(t => { const c = t.clone(), k = legs.duration / upper.duration; c.times = c.times.map(v => v * k); return c; }); return new THREE.AnimationClip(name, legs.duration, [...T, ...u]); }
}
// Кто в балаклаве, у того рот и шея закрыты той же тканью: в прорезях видны только глаза
function maskZone(root) {
  let eyes = null, mask = false, sk = null; root.traverse(m => { if (!m.isMesh) return; if (/balaclava/i.test(m.material.name)) mask = true; if (/^Eyes/.test(m.material.name)) eyes = m; if (m.isSkinnedMesh) sk ??= m.skeleton; }); if (!mask || !eyes || !sk) return false;
  const P = eyes.geometry.attributes.position, v = V(); let y = 0; for (let i = 0; i < P.count; i++) y += v.fromBufferAttribute(P, i).y; y /= P.count; const i = sk.bones.findIndex(b => b.name === 'Neck'), n = V().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert()); return [n.y - .13, y - .026, .15];
}
export class Character {
  constructor(gltf, lib, o = {}) {
    this.gltf = gltf; this.root = skClone(gltf.scene); this.group = new THREE.Group(); this.group.add(this.root); this.b = {}; this.amb = Array.from({ length: 6 }, () => V()); this.amb.sun = { value: new THREE.Vector2(0, 1) }; this.meshes = []; const cache = new Map(), mk = gltf.mask ??= maskZone(gltf.scene), ld = gltf.lids === undefined ? gltf.lids = lids(gltf) : gltf.lids; this.blink = { value: 0 }; this.rest = {}; this.root.traverse(b => { if (b.isBone && /Hand(Index|Middle|Ring|Pinky|Thumb)/.test(b.name)) this.rest[b.name] = b.quaternion.clone(); });
    this.root.traverse(m => { if (m.isBone) this.b[m.name] = m; if (m.isMesh) { this.meshes.push(m); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; let c = cache.get(m.material); if (!c) { c = m.material.clone(); c.userData = {}; c.envMapIntensity = 0; const U = o.look; if (U && /^Unit/.test(c.name)) { c.normalScale.set(1, 1); c.color.set(0xffffff); patch(c, 'amb', { packed: true, unit: { kind: c.name === 'UnitCloth' ? 1 : 2, look: U } }); for (let i = 0; i < 6; i++) c.userData.amb[i] = this.amb[i]; c.userData.u.uSunK = this.amb.sun; cache.set(m.material, c); m.material = c; return; } if (U && c.name === 'Skin') c.color.multiplyScalar(U.tone); if (c.roughness < .5 && !/Eye/.test(c.name)) c.roughness = .7; if (/Outfit|vest|balaclava|Glove/i.test(c.name)) c.roughness = 1; if (/Outfit|tee$|Tank|balaclava/i.test(c.name)) c.side = THREE.DoubleSide; const cloth = o.cloth && /Outfit/i.test(c.name); if (cloth) c.color.multiply(o.tint); else if (o.tint && /vest/i.test(c.name)) c.color.set(o.cloth.vest); else if (/balaclava/i.test(c.name)) c.color.multiplyScalar(.55); if (o.wear && !/Skin|Eye|Hair|Beard|brow/i.test(c.name)) { c.color.multiplyScalar(o.wear); c.roughness = Math.max(c.roughness, .82); if (/leather|biker/i.test(c.name)) c.roughness = .55; else if (/jeans/i.test(c.name)) c.color.multiplyScalar(.34); } if (/Skin$/.test(c.name)) c.color.multiplyScalar(.52); if (/Eye/.test(c.name)) c.color.multiplyScalar(.5); const wear = !cloth && o.cloth && /pants|tee|jeans|Tank/i.test(c.name) ? { seed: o.cloth.seed, dirt: o.cloth.dirt * .8 } : null; patch(c, 'amb', cloth ? { cloth: o.cloth } : { ...(wear ? { cloth: wear } : {}), ...(mk && /Skin/.test(c.name) ? { mask: mk } : {}), ...(gltf.face && /^Skin$/.test(c.name) ? { skin: U ? { ...gltf.face, stubble: U.stubble, seed: U.seed / 9 } : gltf.face, ...(U ? { veil: U } : {}) } : {}), ...(/Beard|Buzz/i.test(c.name) ? { hair: 1 } : /Hair/i.test(c.name) ? { hair: 2 } : {}), ...(gltf.knit && /balaclava/i.test(c.name) ? { knit: gltf.knit } : {}), ...(gltf.face && /^Eyes/.test(c.name) ? { eye: gltf.face } : {}), ...(ld && /^(Skin|Eyelashes)$/.test(c.name) ? { lids: { u: this.blink, ...ld } } : {}) }); if (gltf.knit && /balaclava/i.test(c.name)) { c.normalMap = null; c.roughnessMap = null; c.color.set(0xffffff); c.roughness = 1; } if (/Hair|Beard|Buzz/i.test(c.name)) { c.alphaToCoverage = true; c.alphaTest = /Hair/i.test(c.name) ? .42 : .32; c.roughness = /Hair/i.test(c.name) ? .52 : .62; } for (let i = 0; i < 6; i++) c.userData.amb[i] = this.amb[i]; c.userData.u.uSunK = this.amb.sun; cache.set(m.material, c); } m.material = c; } });
    this.root.scale.multiplyScalar(o.scale ?? 1); this.scale = o.scale ?? 1; this.lib = lib; if (o.body) this.body = new Body(this, lib); else this._mixer(); this.spine = ['Spine', 'Spine1', 'Spine2'].map(n => this.b[n]); 
    this.clean = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'].filter(n => this.b[n]).map(n => ({ b: this.b[n], q: this.b[n].quaternion.clone(), p: n === 'Hips' ? this.b[n].position.clone() : null })); this.head = V(); this._z = null; this.face = ld && this.b.Jaw && this.b.LeftEye ? new Face(this) : null;
  }
  // Уровень детализации по расстоянию: d уже поделено на увеличение прицела
  lod(d) { const L = this.gltf.lods; if (!L) return; const k = this.lk ?? 0, n = d < (k > 0 ? 6.4 : 7.4) ? 0 : d < (k > 1 ? 14.5 : 16.5) ? 1 : 2; if (n === this.lk) return; this.lk = n; for (const m of this.meshes) { const g = L[m.material.name]; if (g) m.geometry = g[n] ?? g[0]; } }
  _mixer() { const lib = this.lib; this.mix = new THREE.AnimationMixer(this.root); this.act = {}; for (const [k, c] of Object.entries(lib.c)) if (c) { const a = this.act[k] = this.mix.clipAction(c); a.setEffectiveWeight(0); } this.cur = null; this.st = {}; for (const k in this.act) { this.act[k].setEffectiveTimeScale(0); this.st[k] = { w: 0, s: 0, t: 0, on: false }; } this.phase = Math.random(); this.fade = .2; }
  /* ---------- смешивание клипов: веса и время ведём сами, поэтому поза никогда не прыгает ---------- */
  play(k, fade = .22) { if (!this.act[k]) return; this.fade = fade; if (this.cur === k) return; this.cur = k; const st = this.st[k]; if (st.w <= 0) { st.t = LOCO[k] ? 0 : Math.random() * this.act[k].getClip().duration; } if (fade <= 0) for (const q of Object.values(this.st)) q.w = q === st ? 1 : 0; }
  // v: реальная скорость тела. Фаза шага общая для всех походок, частота шага следует из скорости
  update(dt, v = 0) {
    const back = v < 0 ? -1 : 1; v *= back;
    for (const c of this.clean) { c.b.quaternion.copy(c.q); if (c.p) c.b.position.copy(c.p); }       // снимаем вчерашнюю доводку, иначе она накапливается
    let sum = 0, cad = 0, cw = 0; const rate = dt / Math.max(.001, this.fade ?? .2); for (const [k, q] of Object.entries(this.st)) { q.w = k === this.cur ? Math.min(1, q.w + rate) : Math.max(0, q.w - rate); q.s = q.w * q.w * (3 - 2 * q.w); sum += q.s; const L = LOCO[k]; if (L && q.s) { cad += q.s * clamp(v / (L.v * this.scale), .35, L.max ?? 1.8) / this.act[k].getClip().duration; cw += q.s; } }
    if (cw > 0) this.phase = (this.phase + back * cad / cw * dt + 1) % 1;
    for (const [k, q] of Object.entries(this.st)) { const a = this.act[k]; if (q.w <= 0) { if (q.on) { a.stop(); q.on = false; } continue; } if (!q.on) { a.reset(); a.setLoop(THREE.LoopRepeat); a.play(); q.on = true; } const D = a.getClip().duration, L = LOCO[k]; q.t = L ? ((this.phase + L.o + 2) % 1) * D : (q.t + dt) % D; a.time = q.t; a.setEffectiveWeight(q.s / sum); }
    this.mix.update(0); for (const c of this.clean) { c.q.copy(c.b.quaternion); if (c.p) c.p.copy(c.b.position); } this.group.updateMatrixWorld(true);
  }
  // Развернуть корпус: yaw и pitch в радианах, делятся на три позвонка. right: горизонтальная ось наклона
  twist(yaw, pitch, right, roll = 0) {
    const q = this._bq ??= Q(), w = this._bw ??= Q(), i = this._bi ??= Q(), f = this._bf ??= V(); if (Math.abs(yaw) + Math.abs(pitch) + Math.abs(roll) < 1e-4) return;
    for (const b of this.spine) { q.setFromAxisAngle(right, pitch / 3).multiply(i.setFromAxisAngle(UP, yaw / 3)); if (roll) q.multiply(i.setFromAxisAngle(f.crossVectors(right, UP), roll / 3)); this.spin(b, q); }
  }
  // Довернуть кость мировым поворотом q
  spin(b, q) { const w = this._sw ??= Q(), i = this._si ??= Q(); b.parent.matrixWorld.decompose(this._sp ??= V(), w, this._ss ??= V()); i.copy(w).invert(); b.quaternion.premultiply(i.multiply(q).multiply(w)); b.updateMatrixWorld(true); }
  // Голова смотрит в сторону относительно корпуса
  headTurn(yaw, pitch, right) { const q = Q(), i = Q(); for (const n of ['Neck', 'Head']) { q.setFromAxisAngle(right, pitch / 2).multiply(i.setFromAxisAngle(UP, yaw / 2)); this.spin(this.b[n], q); } }
  /* ---------- ноги: опорная стопа стоит на полу, на месте персонаж переступает, на лестнице ступни ложатся на ступени ---------- */
  feet(dt, ground, moving, yaw, dip = 0) {
    const g = this.group.position; this.ft ??= ['Left', 'Right'].map(s => ({ s, off: V(), p: V(), yaw: 0, lock: false, step: -1, from: V(), gy: 0, A: V(), T: V(), q: Q() })); const F = this.ft; let drop = 0; const L = this._leg ??= this.bonePos('LeftUpLeg').distanceTo(this.bonePos('LeftLeg')) + this.bonePos('LeftLeg').distanceTo(this.bonePos('LeftFoot'));
    for (const f of F) {
      const A = this.bonePos(f.s + 'Foot', f.A), toe = this._toe ??= V(); this.bonePos(f.s + 'ToeBase', toe); this.b[f.s + 'Foot'].matrixWorld.decompose(this._sp ??= V(), f.q, this._ss ??= V()); const contact = toe.y - g.y < .1 * this.scale, other = f === F[0] ? F[1] : F[0]; let lift = 0;
      if (this._fresh !== false) { f.off.set(0, 0, 0); f.lock = false; f.yaw = yaw; }
      if (moving) { f.step = -1; if (!contact) { f.lock = false; f.late = false; } else if (f.lock && Math.hypot(A.x - f.p.x, A.z - f.p.z) > .3) { f.lock = false; f.late = true; } else if (!f.lock && !f.late) { f.lock = true; f.p.set(A.x + f.off.x, 0, A.z + f.off.z); f.yaw = yaw; } if (f.lock) f.off.set(f.p.x - A.x, 0, f.p.z - A.z); else { f.off.multiplyScalar(Math.exp(-11 * dt)); f.yaw = dampA(f.yaw, yaw, 12, dt); } }
      else {
        if (!f.lock) { f.lock = true; f.p.set(A.x + f.off.x, 0, A.z + f.off.z); f.step = 0; f.from.copy(f.p); f.yaw0 = f.yaw; }
        const far = Math.hypot(A.x - f.p.x, A.z - f.p.z), dy = Math.abs(wrap(yaw - f.yaw)); if (f.step < 0 && other.step < 0 && (far > .13 || dy > .42)) { f.step = 0; f.from.copy(f.p); f.yaw0 = f.yaw; }
        if (f.step >= 0) { f.step += dt / .27; const k = Math.min(1, f.step), t = k * k * (3 - 2 * k); f.p.x = f.from.x + (A.x - f.from.x) * t; f.p.z = f.from.z + (A.z - f.from.z) * t; f.yaw = f.yaw0 + wrap(yaw - f.yaw0) * t; lift = Math.sin(k * Math.PI) * .055; if (k >= 1) f.step = -1; } f.off.set(f.p.x - A.x, 0, f.p.z - A.z);
      }
      const x = A.x + f.off.x, z = A.z + f.off.z; f.gy = damp(f.gy, clamp(ground(x, z, g.y) - g.y, -.32, .32), 16, dt); f.T.set(x, A.y + f.gy + lift, z); f.toYaw = wrap(f.yaw - yaw);
    }
    // таз опускается, если нижняя нога не достаёт
    for (const f of F) { const h = this.bonePos(f.s + 'UpLeg', this._hp ??= V()), dx = f.T.x - h.x, dz = f.T.z - h.z, r = Math.sqrt(Math.max(.01, (L * .985) ** 2 - dx * dx - dz * dz)); drop = Math.min(drop, f.T.y + r - h.y); } this.drop = damp(this.drop ?? 0, Math.max(-.3, drop), 14, dt); this._fresh = false; const low = this.drop - dip;
    if (low < -.002) { const H = this.b.Hips, w = this._hw ??= V(); this.bonePos('Hips', w); w.y += low; H.parent.worldToLocal(w); H.position.copy(w); H.updateMatrixWorld(true); }
    for (const f of F) this._ik(f);
  }
  _ik(f) {
    const a = this.bonePos(f.s + 'UpLeg', this._ia ??= V()), b = this.bonePos(f.s + 'Leg', this._ib ??= V()), c = this.bonePos(f.s + 'Foot', this._ic ??= V()), la = a.distanceTo(b), lb = b.distanceTo(c), n = (this._in ??= V()).copy(f.T).sub(a); let d = n.length(); n.divideScalar(d); d = clamp(d, .12, (la + lb) * .9985);
    const pole = (this._ip ??= V()).copy(b).sub(a); pole.addScaledVector(n, -pole.dot(n)); if (pole.length() < .015) { const y = this.group.rotation.y; pole.set(Math.sin(y), 0, Math.cos(y)); pole.addScaledVector(n, -pole.dot(n)); } pole.normalize(); const ca = clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1), sa = Math.sqrt(1 - ca * ca), k = (this._ik2 ??= V()).copy(a).addScaledVector(n, la * ca).addScaledVector(pole, la * sa);
    this.point(f.s + 'UpLeg', (this._d1 ??= V()).copy(k).sub(a).normalize()); this.point(f.s + 'Leg', (this._d2 ??= V()).copy(f.T).sub(k).normalize()); const foot = this.b[f.s + 'Foot'], w = this._fw ??= Q(), t = (this._ft2 ??= Q()).setFromAxisAngle(UP, f.toYaw).multiply(f.q); foot.parent.matrixWorld.decompose(this._sp, w, this._ss); foot.quaternion.copy(w.invert().multiply(t)); foot.updateMatrixWorld(true);
  }
  // Повернуть кость так, чтобы её ось Y смотрела в мировом направлении
  point(name, dir, k = 1) { const b = this.b[name], w = this._pw ??= Q(), y = this._py ??= V(), q = this._pq ??= Q(); b.getWorldQuaternion(w); y.set(0, 1, 0).applyQuaternion(w); q.setFromUnitVectors(y, dir); const t = q.multiply(w); b.parent.getWorldQuaternion(w); const l = w.invert().multiply(t); b.quaternion.slerp(l, k); b.updateMatrixWorld(true); }
  dir(x, y, z) { const a = this.group.rotation.y, c = Math.cos(a), s = Math.sin(a); return V(x * c + z * s, y, -x * s + z * c).normalize(); }   // локальное направление -> мир (модель смотрит в +Z)
  handsUp(k) { for (const [s, g] of [['Left', 1], ['Right', -1]]) { this.point(s + 'Arm', this.dir(g * .86, -.12, .3), k); this.point(s + 'ForeArm', this.dir(g * -.2, 1, .12), k); } }
  handsBack(k = 1) { for (const [s, g] of [['Left', 1], ['Right', -1]]) { this.point(s + 'Arm', this.dir(g * .22, -.85, -.5), k); this.point(s + 'ForeArm', this.dir(g * -.62, -.55, -.5), k); } }
  // Связанные за спиной руки: запястья вплотную, ладони друг к другу. back, up: где они относительно таза
  tied(k, back, up) {
    if (k < .01) return; const M = this.bonePos('Hips'), f = this.dir(0, 0, 1), l = this.dir(1, 0, 0); M.addScaledVector(f, -back); M.y += up; for (const [s, g] of [['Left', 1], ['Right', -1]]) { const T = M.clone().addScaledVector(l, g * .033), pole = [.80, -.10, -.60]; this.reach(s, T, k, pole); const h = this.bonePos(s + 'Hand').sub(this.bonePos(s + 'ForeArm')).normalize().multiplyScalar(1.5).add(V(0, -.93, 0)).addScaledVector(f, -.20).addScaledVector(l, -g * .16).normalize(), n = l.clone().multiplyScalar(-g); n.addScaledVector(h, -n.dot(h)).normalize(); this.place(s, T, h, n, k, pole); this.fingers(s, 'relax', k); }
  }
  bonePos(n, out = V()) { return out.setFromMatrixPosition(this.b[n].matrixWorld); }
  hitZones() {
    const z = this._z ??= [['head', .118, 'Head', 'HeadTop_End'], ['torso', .175, 'Hips', 'Spine1'], ['torso', .2, 'Spine1', 'Neck'], ['limb', .068, 'LeftArm', 'LeftForeArm'], ['limb', .058, 'LeftForeArm', 'LeftHand'], ['limb', .068, 'RightArm', 'RightForeArm'], ['limb', .058, 'RightForeArm', 'RightHand'], ['limb', .098, 'LeftUpLeg', 'LeftLeg'], ['limb', .078, 'LeftLeg', 'LeftFoot'], ['limb', .098, 'RightUpLeg', 'RightLeg'], ['limb', .078, 'RightLeg', 'RightFoot']].map(([zone, r, a, b]) => ({ zone, r: r * this.scale, na: a, nb: b, a: V(), b: V() })); for (const q of z) { this.bonePos(q.na, q.a); this.bonePos(q.nb, q.b); } return z;
  }
  // Рука тянется к точке мира (двухкостная IK), локоть вниз и наружу
  reach(side, T, k = 1, pole = null) {
    if (k < .01) return; const g = side === 'Left' ? 1 : -1, a = this.bonePos(side + 'Arm', this._ra ??= V()), b = this.bonePos(side + 'ForeArm', this._rb ??= V()), c = this.bonePos(side + 'Hand', this._rc ??= V()), la = a.distanceTo(b), lb = b.distanceTo(c), n = (this._rn ??= V()).copy(T).sub(a); let d = n.length(); n.divideScalar(d); d = clamp(d, .1, (la + lb) * .995);
    const p = pole?.isVector3 ? pole.clone() : pole ? this.dir(g * pole[0], pole[1], pole[2]) : this.dir(g * .55, -.8, -.25); p.addScaledVector(n, -p.dot(n)).normalize(); const ca = clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1), e = (this._re ??= V()).copy(a).addScaledVector(n, la * ca).addScaledVector(p, la * Math.sqrt(1 - ca * ca)); this.point(side + 'Arm', e.clone().sub(a).normalize(), k); const f = this.bonePos(side + 'ForeArm', b), t = a.addScaledVector(n, d); this.point(side + 'ForeArm', t.sub(f).normalize(), k);
  }
  /* ---------- кисть: обхват предмета и расслабленные пальцы. Поза пальцев считается один раз в осях ладони ---------- */
  _palm(side) { const P = this._pl ??= {}; if (P[side]) return P[side]; const b = n => this.b[side + 'Hand' + n], h = b('Middle1').position.clone().normalize(), l = b('Index1').position.clone().sub(b('Pinky1').position); l.addScaledVector(h, -l.dot(h)).normalize(); const c = V().crossVectors(h, l), n = c.clone().multiplyScalar(side === 'Left' ? 1 : -1); return P[side] = { h, l, n, m: new THREE.Matrix4().makeBasis(h, l, c) }; }   // h к пальцам, l к большому пальцу, n из ладони
  fingers(side, name, k = 1) {
    if (k < .01 || !this.b[side + 'HandIndex1']) return; const S = this._fp ??= {}, key = side + name; let L = S[key];
    if (!L) { L = S[key] = []; const { h, l, n } = this._palm(side), A = HAND[name], d = V(), y = V(), q = Q(); for (const [fi, F] of ['Index', 'Middle', 'Ring', 'Pinky'].entries()) { const p = Q(); let a = 0; for (let j = 1; j <= 3; j++) { const b = this.b[`${side}Hand${F}${j}`]; if (!b) break; a += A.f[j - 1] + fi * (A.fan ?? 0); d.copy(h).multiplyScalar(Math.cos(a)).addScaledVector(n, Math.sin(a)).addScaledVector(l, (1.5 - fi) * (A.spread ?? .05)).normalize(); const w = p.clone().multiply(this.rest[b.name]); y.set(0, 1, 0).applyQuaternion(w); w.premultiply(q.setFromUnitVectors(y, d)); L.push([b, p.clone().invert().multiply(w)]); p.copy(w); } }
      { const p = Q(); for (let j = 1; j <= 3; j++) { const b = this.b[`${side}HandThumb${j}`]; if (!b) break; const [x, z, u] = A.t[j - 1]; d.set(0, 0, 0).addScaledVector(h, x).addScaledVector(l, z).addScaledVector(n, u).normalize(); const w = p.clone().multiply(this.rest[b.name]); y.set(0, 1, 0).applyQuaternion(w); w.premultiply(q.setFromUnitVectors(y, d)); L.push([b, p.clone().invert().multiply(w)]); p.copy(w); } } }
    for (const [b, q] of L) b.quaternion.slerp(q, k); this.b[side + 'Hand'].updateMatrixWorld(true);
  }
  // Кисть встаёт в точку T: пальцы вдоль h, ладонь смотрит по n (мировые оси)
  place(side, T, h, n, k = 1, pole = null) {
    if (k < .01) return; this.reach(side, T, k, pole); const H = this.b[side + 'Hand'], P = this._palm(side), l = (this._pv ??= V()), M = this._pm ??= new THREE.Matrix4(), q = this._pq1 ??= Q(), w = this._pq2 ??= Q(); if (side === 'Left') l.crossVectors(n, h); else l.crossVectors(h, n); M.makeBasis(h, l, (this._pc ??= V()).crossVectors(h, l)); q.setFromRotationMatrix(M).multiply(w.setFromRotationMatrix(P.m).invert()); H.parent.getWorldQuaternion(w); H.quaternion.slerp(w.invert().multiply(q), k); H.updateMatrixWorld(true);
  }
  /* ---------- рэгдолл: верле-точки, жёсткие связи, пределы суставов, угасающий тонус мышц, коллизии с уровнем ---------- */
  // o: tone время угасания тонуса спины, legs тонус ног, plant сколько секунд стопы стоят на месте, agony сила движений лёжа, clutch какая рука зажимает рану, wall сползание по стене
  startRagdoll(physics, impulse, at, vel, o = {}) {
    this.face?.die();
    this.group.updateMatrixWorld(true); const names = { hips: 'Hips', chest: 'Spine2', neck: 'Neck', head: 'HeadTop_End', ls: 'LeftArm', le: 'LeftForeArm', lh: 'LeftHand', rs: 'RightArm', re: 'RightForeArm', rh: 'RightHand', lp: 'LeftUpLeg', lk: 'LeftLeg', lf: 'LeftFoot', rp: 'RightUpLeg', rk: 'RightLeg', rf: 'RightFoot' }, P = {}, R = { hips: .13, chest: .14, neck: .08, head: .1, ls: .08, rs: .08, le: .05, re: .05, lh: .045, rh: .045, lp: .1, rp: .1, lk: .065, rk: .065, lf: .055, rf: .055 };
    for (const [k, n] of Object.entries(names)) { const p = this.bonePos(n); P[k] = { k, p, o: p.clone(), r: R[k] * this.scale }; } const im = impulse.clone(), mass = { hips: 3, chest: 3 };
    for (const k in P) { const q = P[k], d = at ? q.p.distanceTo(at) : 1, w = Math.exp(-d * d * 7) / (mass[k] ?? 1); q.o.addScaledVector(vel, -1 / 60).addScaledVector(im, -w / 60); q.o.y += (Math.random() - .5) * .004; q.o.x += (Math.random() - .5) * .006; }
    if (o.push) for (const [k, w] of [['chest', .8], ['neck', 1], ['head', 1.1], ['ls', .9], ['rs', .9], ['le', .7], ['re', .7], ['hips', .25]]) P[k].o.addScaledVector(o.push, -w / 60);   // корпус заваливается, таз отстаёт
    const L = (a, b, k = 1) => ({ a: P[a], b: P[b], l: P[a].p.distanceTo(P[b].p), k }), min = (a, b, f, base) => ({ a: P[a], b: P[b], l: base * f, min: true }), M = (a, b, k, leg) => ({ a: P[a], b: P[b], l: P[a].p.distanceTo(P[b].p), k, leg });
    const len = (a, b) => P[a].p.distanceTo(P[b].p); this.con = [L('hips', 'chest'), L('chest', 'neck'), L('neck', 'head'), L('chest', 'ls'), L('chest', 'rs'), L('neck', 'ls'), L('neck', 'rs'), L('ls', 'rs'), L('ls', 'hips', .7), L('rs', 'hips', .7), L('lp', 'rp'), L('lp', 'hips'), L('rp', 'hips'), L('lp', 'chest', .6), L('rp', 'chest', .6), L('ls', 'rp', .4), L('rs', 'lp', .4), L('ls', 'le'), L('le', 'lh'), L('rs', 're'), L('re', 'rh'), L('lp', 'lk'), L('lk', 'lf'), L('rp', 'rk'), L('rk', 'rf'),
      min('head', 'chest', .82, len('head', 'neck') + len('neck', 'chest')), min('lp', 'lf', .5, len('lp', 'lk') + len('lk', 'lf')), min('rp', 'rf', .5, len('rp', 'rk') + len('rk', 'rf')), min('ls', 'lh', .4, len('ls', 'le') + len('le', 'lh')), min('rs', 'rh', .4, len('rs', 're') + len('re', 'rh')), min('lk', 'rk', 1, .16), min('lf', 'rf', 1, .13), min('lh', 'hips', 1, .17), min('rh', 'hips', 1, .17), min('head', 'ls', 1, .2), min('head', 'rs', 1, .2), min('lk', 'chest', 1, .34), min('rk', 'chest', 1, .34)];
    // мышцы: удерживают позу, с которой началось падение, и быстро слабеют
    this.mus = [M('hips', 'lf', .55, 1), M('hips', 'rf', .55, 1), M('chest', 'lk', .22, 1), M('chest', 'rk', .22, 1), M('ls', 'lh', .30), M('rs', 'rh', .30), M('hips', 'lh', .10), M('hips', 'rh', .10), M('hips', 'le', .16), M('hips', 're', .16), M('hips', 'head', .5), M('neck', 'lp', .3), M('neck', 'rp', .3)];
    this.ro = { tone: .3, legs: .14, plant: .25, agony: 0, ...o }; if (!o.still) { this.ro.tone = Math.max(.55, this.ro.tone * 2.2); this.ro.legs = Math.max(.22, this.ro.legs * 1.7); } this.L1 = len('lp', 'lk') + len('hips', 'chest'); this.ph0 = Math.random() * 6.28; this.pin = ['lf', 'rf'].map(k => ({ q: P[k], x: P[k].p.x, z: P[k].p.z, on: P[k].p.y - physics.ground(P[k].p.x, P[k].p.z, P[k].p.y + .3) < .16 })); this.legL = { l: len('lp', 'lk') + len('lk', 'lf'), r: len('rp', 'rk') + len('rk', 'rf') };
    // смещения костей относительно базисов в момент смерти
    this.drv = [['Hips', 'hips', 'chest', 'lp', 'rp'], ['Spine', 'hips', 'chest', 'lp', 'rp'], ['Spine1', 'hips', 'chest', 'ls', 'rs'], ['Spine2', 'hips', 'neck', 'ls', 'rs'], ['Neck', 'chest', 'neck', 'ls', 'rs'], ['Head', 'neck', 'head', 'ls', 'rs'], ['LeftArm', 'ls', 'le', 'ls', 'rs'], ['LeftForeArm', 'le', 'lh', 'ls', 'rs'], ['RightArm', 'rs', 're', 'ls', 'rs'], ['RightForeArm', 're', 'rh', 'ls', 'rs'], ['LeftUpLeg', 'lp', 'lk', 'lp', 'rp'], ['LeftLeg', 'lk', 'lf', 'lp', 'rp'], ['RightUpLeg', 'rp', 'rk', 'lp', 'rp'], ['RightLeg', 'rk', 'rf', 'lp', 'rp']].map(([n, a, b, l, r]) => { const d = { bone: this.b[n], a: P[a], b: P[b], l: P[l], r: P[r], x: V() }; d.off = this._basis(d).clone().invert().multiply(this.b[n].getWorldQuaternion(Q())); return d; });
    this.P = Object.values(P); this.rp = P; this.ph = physics; this.rt = 0; this.rag = true; this.hipOff = P.hips.p.clone(); this.sleep = 0; this.acc = 0; this.touch = null;
  }
  _basis(d) { const y = (this._y ??= V()).copy(d.b.p).sub(d.a.p).normalize(), x = (this._x ??= V()).copy(d.l.p).sub(d.r.p); let k = x.dot(y); x.addScaledVector(y, -k); if (x.lengthSq() < 1e-3) x.copy(d.x).addScaledVector(y, -d.x.dot(y)); if (x.lengthSq() < 1e-6) x.set(1, 0, 0).addScaledVector(y, -y.x); x.normalize(); d.x.copy(x); const z = (this._zz ??= V()).crossVectors(x, y); return (this._qq ??= Q()).setFromRotationMatrix((this._mm ??= new THREE.Matrix4()).makeBasis(x, y, z)); }
  shove(at, imp) { if (!this.rag) return; this.sleep = 0; this.rt = Math.min(this.rt, 2); for (const q of this.P) { const d = q.p.distanceTo(at); q.o.addScaledVector(imp, -Math.exp(-d * d * 12) / 60); } }
  // Стянуть или растянуть пару точек к длине l с силой k
  _pull(a, b, l, k) { const t = this._pv ??= V(); t.copy(b.p).sub(a.p); const L = t.length() || 1e-4; t.multiplyScalar((L - l) / L * .5 * k); a.p.add(t); b.p.sub(t); }
  // Колено сгибается только вперёд, бедро почти не уходит назад
  _hinge(R, f, hip, knee, foot) {
    const ax = this._ha ??= V(), v = this._hv ??= V(), g = this._hg ??= V(); ax.copy(foot.p).sub(hip.p); const l = ax.length() || 1e-4; ax.divideScalar(l); g.copy(f).addScaledVector(ax, -f.dot(ax)); const gl = g.length(); if (gl > .25) { g.divideScalar(gl); v.copy(knee.p).sub(hip.p); const s = v.dot(g); if (s < .012) { const d = (.012 - s) * .5; knee.p.addScaledVector(g, d); hip.p.addScaledVector(g, -d * .5); foot.p.addScaledVector(g, -d * .5); } }
    v.copy(knee.p).sub(hip.p); const m = v.length() || 1e-4, b = v.dot(f); if (b < -.38 * m) { const d = (-.38 * m - b) * .3; knee.p.addScaledVector(f, d); hip.p.addScaledVector(f, -d * .6); R.hips.p.addScaledVector(f, -d * .4); }
  }
  updateRagdoll(dt) {
    if (this.sleep > .6) return false; this.rt += dt; this.acc += Math.min(dt, .05); const h = 1 / 60, t = this._t ??= V(), cp = { x: 0, y: 0, z: 0 }, O = this.ro, R = this.rp, f = this._rf ??= V(), u = this._ru ??= V(); let mv = 0;
    while (this.acc >= h) {
      this.acc -= h; mv = 0; const tone = Math.exp(-this.rt / O.tone), legs = Math.exp(-this.rt / O.legs), live = O.agony * Math.exp(-this.rt / 3.2) * (this.rt > .5 ? 1 : 0);
      for (const q of this.P) { t.copy(q.p).sub(q.o); const l = t.length(); mv = Math.max(mv, l); if (l > .16) t.multiplyScalar(.16 / l); q.o.copy(q.p); if (q.w && O.wall) { t.x *= .5; t.z *= .5; t.y *= .955; } q.p.addScaledVector(t, q.g ? (q.k === 'lf' || q.k === 'rf' ? .6 : .68) : .975); q.p.y -= 9.8 * h * h; }
      for (let it = 0; it < 9; it++) {
        if (tone > .02 || legs > .02) for (const c of this.mus) { const k = c.k * (c.leg ? legs : tone); if (k > .01) this._pull(c.a, c.b, c.l, k); }
        for (const c of this.con) { t.copy(c.b.p).sub(c.a.p); const l = t.length() || 1e-4; if (c.min && l >= c.l) continue; t.multiplyScalar((l - c.l) / l * .5 * (c.k ?? 1)); c.a.p.add(t); c.b.p.sub(t); }
        f.copy(R.lp.p).sub(R.rp.p); u.copy(R.chest.p).sub(R.hips.p); f.cross(u); if (f.lengthSq() > 1e-6) { f.normalize(); this._hinge(R, f, R.lp, R.lk, R.lf); this._hinge(R, f, R.rp, R.rk, R.rf); }
        if (this.rt < O.plant) for (const n of this.pin) if (n.on) { const s = n.q === R.lf ? 'l' : 'r'; if (R[s + 'p'].p.distanceTo(n.q.p) > this.legL[s] * 1.03) { n.on = false; continue; } n.q.p.x += (n.x - n.q.p.x) * .8; n.q.p.z += (n.z - n.q.p.z) * .8; }
        if (it % 3 === 2) for (const q of this.P) { const g = this.ph.ground(q.p.x, q.p.z, q.p.y + .35) + q.r; q.g = q.p.y <= g + .004; if (q.p.y < g) { q.p.y = g; } }
      }
      // раненый ещё шевелится: подтягивает ногу, зажимает рану, силы уходят
      if (O.clutch && this.rt < 5) { const s = O.clutch, k = .05 * Math.exp(-this.rt / 2.4); this._pull(R[s + 'h'], R.chest, .2, k); this._pull(R[s + 'h'], R.hips, .3, k); }
      if (!O.still && this.rt > .5 && this.rt < 2.6) { const k = .012 * (this.rt < 1 ? (this.rt - .5) * 2 : 1); this._pull(R.hips, R.lf, this.legL.l * .86, k); this._pull(R.hips, R.rf, this.legL.r * .74, k); }   // ноги распрямляются, тело не остаётся комком
      if (live > .02) { const w = this.rt * 2.1 + this.ph0, a = Math.max(0, Math.sin(w)) ** 2, b = Math.max(0, Math.sin(w * .83 + 2.2)) ** 2; this._pull(R.lk, R.chest, .5, live * .016 * a); this._pull(R.rk, R.chest, .5, live * .012 * b); this._pull(R.head, R.chest, .36, live * .010 * b); t.copy(R.chest.p).sub(R.hips.p); this._pull(R.rh, R.head, .4, live * .008 * a); }
      for (const q of this.P) { cp.x = q.p.x; cp.y = q.p.y - .35; cp.z = q.p.z; q.w = false; if (this.ph.resolve(cp, q.r * .9, .4)) { q.w = true; if (q === R.chest) { this.touch = { x: cp.x - q.p.x, z: cp.z - q.p.z }; } q.p.x = cp.x; q.p.z = cp.z; q.o.x += (q.p.x - q.o.x) * .35; q.o.z += (q.p.z - q.o.z) * .35; } }
    }
    if (this.rt > 1.2 && mv < .0016 && O.agony * Math.exp(-this.rt / 3.2) < .15) this.sleep += dt; if (this.rt > 9) this.sleep = 1; this._applyRag(); return true;
  }
  _applyRag() {
    const w = this._rw ??= Q(), hips = this.b.Hips, t = this._t2 ??= V(); const wq = new Map(); hips.parent.updateMatrixWorld(true);
    for (const d of this.drv) { const target = this._basis(d).clone().multiply(d.off), par = d.bone.parent; if (d.bone === hips) { t.copy(this.rp.hips.p); hips.parent.worldToLocal(t); hips.position.copy(t); hips.parent.getWorldQuaternion(w); } else { let p = par; const st = []; while (p && !wq.has(p)) { st.push(p); p = p.parent; } w.copy(wq.get(p)); while (st.length) w.multiply(st.pop().quaternion); } d.bone.quaternion.copy(w.clone().invert().multiply(target)); wq.set(d.bone, target); }
    this.group.updateMatrixWorld(true);
  }
}
