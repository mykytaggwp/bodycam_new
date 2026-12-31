// ТЕНИ ЛЮДЕЙ НА СОЛНЦЕ. Свет солнца запечён в канал 0, поэтому тень движущегося человека просто гасит этот канал там, куда солнце светит напрямую.
// Отбрасывают тень враги, заложники и сам игрок (у него нет тела в кадре, его тень рисует такая же фигура).
import * as THREE from 'three';
import { shared } from '../materials.js';
import { MOON } from '../level/layout.js';
import { Character } from '../ai/character.js';
import { buildAK } from '../weapons/models.js';
import { CONFIG } from '../config.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), N = 1536, H = 12, L = V(...MOON.dir).normalize();
export class SunShadow {
  constructor(renderer) {
    this.r = renderer; const s = this.s = new THREE.Scene(); s.overrideMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); s.matrixWorldAutoUpdate = false; this.rt = new THREE.WebGLRenderTarget(N, N, { depthTexture: new THREE.DepthTexture(N, N, THREE.UnsignedIntType), generateMipmaps: false }); const c = this.cam = new THREE.OrthographicCamera(-H, H, H, -H, 1, 70); c.up.set(0, 1, 0); shared.uSunT.value = this.rt.depthTexture; this.c = V(); this.m = new THREE.Matrix4();
  }
  // Фигура игрока: повторяет его стойку и шаг
  _body(g, dt) {
    const P = g.player; if (!this.b) { const b = this.b = new Character(g.assets.enemies[0].gltf, g.lib); if (g.lib.mount) { const h = new THREE.Group(); h.matrixAutoUpdate = false; h.matrix.copy(g.lib.mount); h.add(buildAK(b.amb)); b.b.RightHand.add(h); } b.play('aim', 0); }
    const b = this.b, v = Math.hypot(P.vel.x, P.vel.z), low = (P.crouch ?? 0) > .5 || !!P.sl; b.group.position.copy(P.pos); b.group.position.y = P.yVis ?? P.pos.y; b.group.rotation.y = P.yaw + Math.PI; b.play(low ? v > .25 ? 'crouchWalk' : 'crouchAim' : v > 2.7 ? 'run' : v > .25 ? 'walkF' : 'aim'); b.update(dt, v); return b.group;
  }
  _clear() { const r = this.r; r.setRenderTarget(this.rt); r.clear(true, true, false); r.setRenderTarget(null); }
  render(g, cam, dt) {
    const e = g.env, on = !!e && !g.range && Math.max(...e.sun) > 0 && CONFIG.render.sunShadows; shared.uSunOn.value = on ? 1 : 0; if (!on) return; const lit = a => a.sun.value.x > .01;
    if (this.b && !lit(g.weapon.amb) && ![...g.enemies, ...g.hostages].some(a => lit(a.ch.amb))) { if (!this.clean) { this.clean = true; this._clear(); } return; } this.clean = false; const S = this.s,   // на солнце никого нет: проход не нужен
      C = this.cam, p = this.c.set(0, 0, -5).applyQuaternion(cam.quaternion).add(cam.position), k = 2 * H / N; p.y = Math.max(0, cam.position.y - 1.2);
    shared.uSunE.value = MOON.power / g.level.scale[0]; C.position.copy(p).addScaledVector(L, 30); C.lookAt(p); C.updateMatrixWorld(); { const t = this.m.copy(C.matrixWorld).invert(), q = this.q ??= V(); q.set(0, 0, 0).applyMatrix4(t); const dx = q.x - Math.round(q.x / k) * k, dy = q.y - Math.round(q.y / k) * k; C.translateX(dx); C.translateY(dy); C.updateMatrixWorld(); }   // шаг сетки тени привязан к миру: край тени не дрожит при ходьбе
    shared.uSunM.value.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse.copy(C.matrixWorld).invert()); const A = S.children = [], hid = []; for (const Q of [g.enemies, g.hostages]) for (const a of Q) { const b = a.ch.b.Hips.matrixWorld.elements; if (Math.hypot(b[12] - p.x, b[14] - p.z) > H + 1.5 || !Number.isFinite(b[12]) || !lit(a.ch.amb)) continue; if (!a.ch.group.visible) { a.ch.group.visible = true; hid.push(a.ch.group); } A.push(a.ch.group); } { const b = this._body(g, dt); if (g.player.alive && g.state !== 'ready') A.push(b); }   // фигура создаётся ещё в меню, чтобы первый кадр боя не дёрнулся
    const r = this.r, au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt); r.clear(true, true, false); if (A.length) r.render(S, C); r.setRenderTarget(null); r.shadowMap.autoUpdate = au; for (const h of hid) h.visible = false;
  }
}
