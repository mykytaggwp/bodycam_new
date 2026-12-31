// ТЕНИ ОТ СОЛНЦА И ЛУНЫ. Направление света у всех времён суток одно, дом и деревья неподвижны, поэтому карта теней считается один раз при загрузке:
// ближняя накрывает двор и дом (шаг около сантиметра), дальняя улицу за забором. Запечённый свет даёт отражённую часть, эти карты дают чёткий край.
import * as THREE from 'three';
import { shared } from '../materials.js';
import { MOON } from '../level/layout.js';
import { CONFIG } from '../config.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), L = V(...MOON.dir).normalize();
const BOX = { near: [V(-9.8, -.1, -7.9), V(27.8, 7.6, 24.5)], far: [V(-74, -.2, -60), V(92, 30, 84)] };
export class SunMap {
  constructor(renderer) { this.r = renderer; const M = CONFIG.render.sunMap; this.near = this._map(BOX.near, M.near); this.far = this._map(BOX.far, M.far); shared.uSunN.value = this.near.rt.depthTexture; shared.uSunF.value = this.far.rt.depthTexture; shared.uSunNM.value = this.near.m; shared.uSunFM.value = this.far.m; shared.uSunPx.value.set(this.near.px, this.far.px); this.over = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); }
  _map([a, b], n) {
    const c = new THREE.OrthographicCamera(), o = V(), B = new THREE.Box3(); c.position.copy(L).multiplyScalar(90).add(o.addVectors(a, b).multiplyScalar(.5)); c.lookAt(o); c.updateMatrixWorld(); const w = c.matrixWorld.clone().invert(); for (let i = 0; i < 8; i++) B.expandByPoint(V(i & 1 ? b.x : a.x, i & 2 ? b.y : a.y, i & 4 ? b.z : a.z).applyMatrix4(w));
    c.left = B.min.x; c.right = B.max.x; c.bottom = B.min.y; c.top = B.max.y; c.near = Math.max(.5, -B.max.z - 45); c.far = -B.min.z + 2; c.updateProjectionMatrix(); const W = B.max.x - B.min.x, H = B.max.y - B.min.y, k = n / Math.max(W, H);
    const d = new THREE.DepthTexture(Math.ceil(W * k / 4) * 4, Math.ceil(H * k / 4) * 4, THREE.UnsignedShortType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; const rt = new THREE.WebGLRenderTarget(d.image.width, d.image.height, { depthTexture: d, generateMipmaps: false, format: THREE.RedFormat });
    // сразу в долях текстуры: 0..1 по всем осям
    return { c, rt, px: 1 / k, m: new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(w) };
  }
  use(level) { shared.uSunS.value = level === this.level ? 1 : 0; }   // на полигоне солнца нет
  // level: дом и двор; кроны и трава рисуются своими материалами, чтобы в тени были просветы между листьями
  build(level) {
    const r = this.r, S = new THREE.Scene(), O = level.outskirts, solid = [], leafy = [], hid = [], sm = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; S.matrixWorldAutoUpdate = false; level.group.updateMatrixWorld(true);
    for (const g of Object.values(level.zones)) g.traverse(o => { if (!o.isMesh || o.userData.noSun) return; (o.userData.sunMat ? leafy : solid).push(o); });
    const pass = (list, over, cam, rt) => { S.overrideMaterial = over; S.children = list; r.render(S, cam); };
    for (const [k, q] of [['near', this.near], ['far', this.far]]) { r.setRenderTarget(q.rt); r.clear(true, true, false); r.autoClear = false; const A = solid.filter(o => k === 'far' || !o.userData.farOnly), B = leafy.filter(o => k === 'far' || !o.userData.farOnly); const vis = [...A, ...B].map(o => { const v = [o, o.visible, o.frustumCulled, o.material]; o.visible = true; o.frustumCulled = false; return v; }); pass(A, this.over, q.c); for (const o of B) o.material = o.userData.sunMat; pass(B, null, q.c); for (const [o, v, f, m] of vis) { o.visible = v; o.frustumCulled = f; o.material = m; } r.autoClear = true; }
    S.children = []; r.setRenderTarget(null); r.shadowMap.autoUpdate = sm; this.level = level; this.use(level);
  }
}
