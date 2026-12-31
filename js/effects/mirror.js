// ОТРАЖЕНИЯ В ВОДЕ. Сцена рисуется второй раз камерой, отражённой в плоскости пола, в половинном размере. Лужи (materials.js) берут из этой картинки свой цвет.
// Плоскость одна: земля и первый этаж на высоте 0, на втором этаже 3,2 м. Трава, листья, камни и оружие в отражение не попадают: их там почти не видно.
import * as THREE from 'three';
import { shared } from '../materials.js';
import { CONFIG } from '../config.js';
const V = () => new THREE.Vector3(), FLIP = new THREE.Matrix4().makeScale(1, -1, 1);
// Дальние комнаты в пятне на полу не разглядеть: в отражение идут только ближайшие
function near(zone, e) { let b = zone.userData.box; if (!b) { b = zone.userData.box = new THREE.Box3(); for (const m of zone.children) if (m.geometry) { m.geometry.boundingBox ?? m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox); } } return b.distanceToPoint(e) < 3.5; }
export class Mirror {
  constructor(renderer, scene) { this.r = renderer; this.scene = scene; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }); this.nil = new THREE.DataTexture(new Uint8Array(4), 1, 1); this.nil.needsUpdate = true; shared.uMir.value = this.nil; const c = this.cam = new THREE.PerspectiveCamera(); c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false; this.R = new THREE.Matrix4(); this.pl = new THREE.Plane(); this.n = V(); this.q = new THREE.Vector4(); this.cp = new THREE.Vector4(); this.box = new THREE.Mesh(new THREE.BoxGeometry(17.3, 6.5, 11.3), new THREE.MeshBasicMaterial({ color: 0 })); this.box.position.set(9, 3.25, 6); this.box.visible = false; this.box.userData.noSun = true; scene.add(this.box); }   // снаружи комнаты в отражение не рисуются: вместо них тёмный объём за окнами
  // game: что скрыть; w, h: размер кадра, чтобы лужа нашла свою точку в отражении
  render(game, cam, w, h) {
    const k = CONFIG.render.mirror, P = shared.uMirP.value; P.y = 0; if (!(k > 0) || game.scope?.on || game.range || (game.inside && !CONFIG.render.mirrorInside)) return; const y = cam.position.y > 3.05 ? 3.2 : 0, S = this.scene, r = this.r, a = Math.max(2, Math.round(w * k)), b = Math.max(2, Math.round(h * k)); if (this.rt.width !== a || this.rt.height !== b) this.rt.setSize(a, b);
    // смотрит вверх выше горизонта: луж в кадре нет
    this.n.set(0, 0, -1).transformDirection(cam.matrixWorld); const low = this.n.y - Math.sin(cam.fov * Math.PI / 360 * 1.45); if (low > .02) return;
    const c = this.cam; this.R.set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1); c.matrixWorld.copy(this.R).multiply(cam.matrixWorld).multiply(FLIP); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.projectionMatrix.copy(cam.projectionMatrix); c.position.setFromMatrixPosition(c.matrixWorld);
    // всё, что ниже воды, отрезается наклонной ближней плоскостью
    this.pl.setComponents(0, 1, 0, -y + .005).applyMatrix4(c.matrixWorldInverse); const p = c.projectionMatrix, q = this.q, C = this.cp.set(this.pl.normal.x, this.pl.normal.y, this.pl.normal.z, this.pl.constant), e = p.elements; q.set((Math.sign(C.x) + e[8]) / e[0], (Math.sign(C.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); C.multiplyScalar(2 / C.dot(q)); e[2] = C.x; e[6] = C.y; e[10] = C.z + 1; e[14] = C.w; c.projectionMatrixInverse.copy(p).invert();
    const hid = [], hide = o => { if (o?.visible) { o.visible = false; hid.push(o); } }; hide(game.weapon.root); for (const o of game.level.outskirts?.flora.sets ?? []) if (o.userData.yard) hide(o); for (const o of game.level.ground ?? []) hide(o); hide(game.weather?.m); hide(game.weather?.spl.m); hide(game.level.shafts?.pts); const O = game.level.outskirts; if (game.inside) { hide(O?.group); const e = cam.position; for (const [z, o] of Object.entries(game.level.zones)) if (o.visible && !near(o, e)) hide(o); } else { for (const [z, o] of Object.entries(game.level.zones)) if (z !== 'out') hide(o); this.box.visible = true; }
    const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; shared.uMir.value = this.nil; r.setRenderTarget(this.rt); r.clear(); r.render(S, c); r.setRenderTarget(null); r.shadowMap.autoUpdate = au; for (const o of hid) o.visible = true; this.box.visible = false;
    shared.uMir.value = this.rt.texture; const E = game.env; P.set(y, 1, w, h); shared.uMirF.value.set(...(E?.fog && !game.inside ? E.fogC : [0, 0, 0]), E?.fog && !game.inside ? 1 - Math.exp(-E.fog * 13) : 0);
  }
}
