// СОЛДАТ: общий облик противников. Одна модель (assets/chars/soldier.glb, сборка описана в tools/soldier), три уровня детализации,
// разные камуфляж, снаряжение, лицо и щетина без новых моделей и материалов.
import * as THREE from 'three';
import { rand } from '../util.js';
// Камуфляж: основа, три цвета пятен, шарф (sRGB). Снаряжение: цвет и насколько он вытесняет запечённый
export const CAMO = [
  { n: 'лес', c: [0x75714f, 0x37452a, 0x54412c, 0xa8996c, 0x7c6e4d], gear: [[0x7a6848, 0], [0x7a6848, 0], [0x4b5134, .85]] },
  { n: 'степь', c: [0x8a7a58, 0x5a5238, 0x453823, 0xa09068, 0x6f6245], gear: [[0x8f7a55, .55], [0x7a6848, 0], [0x4a4d38, .85]] },
  { n: 'город', c: [0x6a7073, 0x3a4147, 0x24272a, 0x8d9395, 0x4c5256], gear: [[0x26282a, .92], [0x474c50, .88]] },
  { n: 'тёмный', c: [0x3f4431, 0x222a1b, 0x2f2419, 0x646147, 0x35352b], gear: [[0x292b27, .92], [0x5b5138, .6]] },
];
const VEIL = [0x17181a, 0x2e2c22, 0x3b382c, 0x24272a], K = .47, pick = a => a[Math.floor(Math.random() * a.length)], col = (h, k = K) => new THREE.Color(h).multiplyScalar(k);
// Один раз при загрузке: упрощённые сетки вынимаются из сцены и ждут своей очереди
export function soldier(asset) {
  const G = asset.gltf, L = {}, drop = []; G.scene.updateMatrixWorld(true); G.scene.traverse(o => { if (!o.isSkinnedMesh) return; let p = o, k = 0; while (p) { const m = /lod(\d)$/.exec(p.name); if (m) { k = +m[1]; break; } p = p.parent; } (L[o.material.name] ??= [])[k] = o.geometry; if (k) drop.push(o); });
  for (const o of drop) { const p = o.parent; o.removeFromParent(); if (p && !p.children.length && p !== G.scene) p.removeFromParent(); } G.lods = L;
  const E = new THREE.Vector3(), p = new THREE.Vector3(), P = L.Eyes[0].attributes.position; let z = -1e9; for (let i = 0; i < P.count; i++) { E.add(p.fromBufferAttribute(P, i)); z = Math.max(z, p.z); } E.divideScalar(P.count); G.face = { E: [0, E.y, z], U: 1.08, stubble: .9, seed: .3, relief: 1 }; G.mask = null;
}
// Свой вид каждому: камуфляж общий на отряд, остальное вразнобой
export function outfit(squad) {
  const s = squad?.c ? squad : pick(CAMO), g = pick(s.gear), f = Math.random();
  return { camo: s.c.map(h => col(h)), gear: col(g[0], 1), gearK: g[1], seed: Math.random() * 9, dirt: rand(.35, .9), wear: rand(.86, 1.10), veil: f < .36 ? 0 : f < .68 ? 1 : 2, veilC: col(pick(VEIL), .55), stubble: rand(.25, 1.7), tone: rand(.86, 1.08) };
}
