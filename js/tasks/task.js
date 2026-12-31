// Общее для действий двумя руками: оружие убрано, предметы живут в осях камеры.
import * as THREE from 'three';
import { freeGpu } from '../util.js';
import { orient } from '../weapons/hands.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
export class Task {
  constructor(game) { this.g = game; this.P = game.player; this.t = 0; this.w = 0; this.done = false; this.props = new THREE.Group(); game.weapon.root.add(this.props); this.v = { a: V(), b: V(), qa: Q(), qb: Q(), i: Q(), t: V() }; }
  end() { this.done = true; this.P.lock = null; this.g.weapon.root.remove(this.props); freeGpu(this.props); }
  // Кисть: точка между пальцами в p (в системе камеры), направление пальцев и ладони
  _at(p, dir, palm, o, q) { q.copy(orient(dir, palm)); o.copy(p).addScaledVector(this.v.t.set(0, 0, -1).applyQuaternion(q), -.095).addScaledVector(this.v.t.set(0, -1, 0).applyQuaternion(q), -.030); }
  toCam(p, out = V()) { const r = this.g.weapon.root; return out.copy(p).sub(r.position).applyQuaternion(this.v.i.copy(r.quaternion).invert()); }
  hands() { }
  fingers() { return null; }
}
