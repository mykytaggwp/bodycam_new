// РУКИ БОЙЦА: рукава на двухкостной IK (скелет MakeHuman, CC0; ткань tools/glove/cloth.py) и анатомические кисти (WebXR generic-hand, MIT).
import * as THREE from 'three';
import { patch } from '../materials.js';
import { sleeve } from './arms_geo.js';
import { Hand } from './hands.js';
import { grips, commonPoses } from './grips.js';
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), SIDES = ['Left', 'Right'], GEO = {};   // готовая геометрия: считается один раз, общая для всех попыток
export class Arms {
  constructor(gltf, amb) {
    this.blood = { value: 0 };
    this.root = gltf.scene; this.bones = {}; this.root.traverse(o => { if (o.isBone) this.bones[o.name] = o; }); this.meshes = []; const all = []; this.root.traverse(o => { if (o.isSkinnedMesh) all.push(o); }); const isArm = n => /^(Left|Right)(Arm|ForeArm|Hand)/.test(n);
    for (const m of all) {
      if (!/shirt/.test(m.material.name)) { m.visible = false; continue; } this.meshes.push(m); const sk = m.skeleton, L = sk.bones.indexOf(this.bones.LeftArm), R = sk.bones.indexOf(this.bones.RightArm), si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
      // влияние плеч и корпуса переносим на кость руки, чтобы срез рукава двигался вместе с ней
      for (let i = 0; i < si.count; i++) { let l = 0, r = 0; for (let k = 0; k < 4; k++) { const n = sk.bones[si.getComponent(i, k)].name, w = sw.getComponent(i, k); if (n.startsWith('Left')) l += w; if (n.startsWith('Right')) r += w; } for (let k = 0; k < 4; k++) if (!isArm(sk.bones[si.getComponent(i, k)].name)) si.setComponent(i, k, l > r ? L : R); }
      const B = {}; sk.bones.forEach((b, i) => B[b.name] = V().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert())); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true;
      if (!this.K) { this.K = {}; for (const s of SIDES) { const i = sk.bones.findIndex(b => b.name === s + 'Hand'), q = Q(); sk.boneInverses[i].decompose(V(), q, V()); const y = B[s + 'HandMiddle1'].clone().sub(B[s + 'Hand']).normalize(), a = B[s + 'HandIndex1'].clone().sub(B[s + 'HandPinky1']); a.addScaledVector(y, -a.dot(y)).normalize(); const pl = V().crossVectors(y, a); if (s === 'Right') pl.negate(); const l = v => v.clone().applyQuaternion(q), A = new THREE.Matrix4().makeBasis(l(a), l(y), l(pl)), C = new THREE.Matrix4().makeBasis(V().set(s === 'Left' ? 1 : -1, 0, 0), V().set(0, 0, -1), V().set(0, -1, 0)); this.K[s] = Q().setFromRotationMatrix(C.multiply(A.transpose())); } }
      m.material = patch(new THREE.MeshStandardMaterial({ roughness: .97, metalness: 0, color: 0xffffff }), 'amb', { arm: 'sleeve', blood: this.blood, sleeve: this.bendU = { elb: new THREE.Vector4(), tw: new THREE.Vector2(), at: [V(), V()], dir: [V(), V()] } }); for (let i = 0; i < 6; i++) m.material.userData.amb[i] = amb[i]; if (amb.sun) m.material.userData.u.uSunK = amb.sun;
    }
    this.len = {}; for (const s of SIDES) this.len[s] = [this.bones[s + 'ForeArm'].position.length(), this.bones[s + 'Hand'].position.length()];
    this._learn(gltf.animations); for (const m of this.meshes) { const g = m.geometry = GEO.sleeve ??= sleeve(m.skeleton, m.bindMatrix, this.len, this.roll, frame); for (const i of [0, 1]) { this.bendU.at[i].copy(g.userData.A[i]); this.bendU.dir[i].copy(g.userData.D[i]); } }
    this.sh = { Left: V(), Right: V() }; this.po = { Left: V(), Right: V() }; this.group = new THREE.Group(); this.group.add(this.root); for (const s of SIDES) this.root.add(this.bones[s + 'Arm']);   // кости рук живут прямо в пространстве группы
    this.hands = {}; for (const s of SIDES) { this.hands[s] = new Hand(gltf.hands[s], s, amb, this.blood); this.group.add(this.hands[s].obj); } this.gl = gltf.hands; this.hand = commonPoses(gltf.hands);
    this.shoulder = { Left: new THREE.Vector3(-.19, -.1, .1), Right: new THREE.Vector3(.2, -.1, .13) }; this.pole = { Left: new THREE.Vector3(-.75, -1, .25), Right: new THREE.Vector3(1, -.85, .35) };
  }
  grips(kind, fore) { return grips(kind, this.gl, fore); }
  // Крен костей рукава относительно плоскости локтя: из эталонной позы прицеливания
  _learn(anims) {
    const mix = new THREE.AnimationMixer(this.root), B = this.bones, clip = anims.find(a => a.name.startsWith('Rifle aim idle')); mix.clipAction(clip).play(); mix.setTime(.05); this.root.updateMatrixWorld(true); this.roll = {};
    for (const s of SIDES) { const S = V().setFromMatrixPosition(B[s + 'Arm'].matrixWorld), E = V().setFromMatrixPosition(B[s + 'ForeArm'].matrixWorld), H = V().setFromMatrixPosition(B[s + 'Hand'].matrixWorld), n = E.clone().sub(S).cross(H.clone().sub(E)).normalize(); this.roll[s] = [[S, E, 'Arm'], [E, H, 'ForeArm']].map(([a, b, k]) => frame(b.clone().sub(a).normalize(), n).invert().multiply(Q().setFromRotationMatrix(B[s + k].matrixWorld))); }
    mix.stopAllAction(); mix.uncacheRoot(this.root);
  }
  toPose(side, pose, dt, rate = 16) { this.hands[side].to(pose, dt, rate); }
  // Где локоть, если запястье в точке target: плечо при нехватке длины подаётся вперёд
  elbow(side, target, s = V()) {
    const S = V().copy(this.shoulder[side]).add(this.sh[side]), [l1, l2] = this.len[side], d = V().copy(target).sub(S); let D = d.length(); s.copy(S);
    if (D > (l1 + l2) * .995) { const over = D - (l1 + l2) * .995; s.addScaledVector(d, over / D); d.copy(target).sub(s); D = d.length(); }
    d.divideScalar(D); const a = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D)))), pole = V().copy(this.pole[side]).add(this.po[side]), perp = pole.addScaledVector(d, -pole.dot(d)).normalize();
    return V().copy(s).addScaledVector(d, Math.cos(a) * l1).addScaledVector(perp, Math.sin(a) * l1);
  }
  // Запястье к цели (в пространстве группы), кисть в заданной ориентации. Запястье не гнётся сильнее, чем у живого человека: лишнее забирает локоть
  solve(side, target, quat) {
    const s = V(), E = this.elbow(side, target, s), l1 = this.len[side][0], l2 = this.len[side][1], u2 = V().copy(target).sub(E).normalize(), h0 = V().set(0, 0, -1).applyQuaternion(quat), bend = Math.acos(Math.min(1, Math.max(-1, u2.dot(h0)))); this.bend = (this.bend ?? {}); this.bend[side] = bend;
    if (bend > WRIST) { const ax = V().copy(h0).cross(u2).normalize(); u2.copy(h0).applyAxisAngle(ax, WRIST); E.copy(target).addScaledVector(u2, -l2); }
    const u1 = V().copy(E).sub(s).normalize(), n = V().copy(u1).cross(u2).normalize(); s.copy(E).addScaledVector(u1, -l1);
    const A = this.bones[side + 'Arm'], F = this.bones[side + 'ForeArm'], H = this.bones[side + 'Hand'], qa = frame(u1, n).multiply(this.roll[side][0]), qf = frame(u2, n).multiply(this.roll[side][1]);
    A.position.copy(s); A.quaternion.copy(qa); F.quaternion.copy(qa).invert().multiply(qf); H.quaternion.copy(qf).invert().multiply(quat).multiply(this.K[side]); const h = this.hands[side].obj; h.matrix.compose(target, quat, ONE); h.matrixWorldNeedsUpdate = true; const fd = V().copy(u2).negate().applyQuaternion(Q().copy(quat).invert()); this.hands[side].fore(fd);
    // складки идут за сгибом локтя, рукав закручивается вслед за кистью: у локтя нисколько, у манжеты полностью
    const l = side === 'Left', e = Math.acos(Math.min(1, Math.max(-1, u1.dot(u2)))) * 57.29578, w2 = Math.min(1, Math.max(0, (e - 50) / 45)), w1 = Math.min(1, Math.max(0, (e - 10) / 40)) - w2, U = this.bendU, hd = V().set(0, 1, 0).applyQuaternion(Q().copy(quat).multiply(Q().setFromUnitVectors(V().set(0, 0, 1), fd))); let tw = Math.atan2(hd.dot(n), hd.dot(V().copy(u2).cross(n))) + (l ? .96 : -.96); if (tw > Math.PI) tw -= 2 * Math.PI; if (tw < -Math.PI) tw += 2 * Math.PI;
    if (l) { U.elb.x = w1; U.elb.y = w2; U.tw.x = -tw; } else { U.elb.z = w1; U.elb.w = w2; U.tw.y = -tw; }
  }
}
const WRIST = .80;   // предел изгиба запястья, рад
const ONE = new THREE.Vector3(1, 1, 1);
function frame(y, n) { const z = V().copy(n).addScaledVector(y, -n.dot(y)).normalize(), x = V().copy(y).cross(z); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
