// ПЕРЧАТКА И РУКАВ: готовая геометрия кистей из assets/chars/glove.bin (считает tools/glove/make.py). Форма, швы, накладки, ремешок и часы: собственный раскрой.
// Файл хранит левую кисть в системе запястья, правая получается зеркалом. Часы только на левой.
import * as THREE from 'three';
import { file } from '../files.js';
let D = null, SL = null;
const TYPE = { position: [Float32Array, 3], normal: [Int16Array, 3, true], uv: [Uint16Array, 2, true], skinIndex: [Uint8Array, 4], skinWeight: [Uint8Array, 4, true], flex: [Float32Array, 3], index: [Uint16Array, 1] };
const STYPE = { p0: Int16Array, p1: Int16Array, p2: Int16Array, n0: Int8Array, n1: Int8Array, n2: Int8Array, ao: Uint8Array, uv: Float32Array, w: Uint8Array, kind: Uint8Array, seam: Uint8Array, t: Float32Array, index: Uint16Array };
async function read(name, types) { const b = await file(name), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); for (const k in types) h[k] = new (types[k][0] ?? types[k])(b, 4 + n + h[k][0], h[k][1]); return h; }
export async function loadGlove() { if (!D) [D, SL] = await Promise.all([read('chars/glove.bin', TYPE), read('chars/sleeve.bin', STYPE)]); }
export const sleeveData = () => SL;
// side: какая рука; id: имя кости -> номер в скелете этой руки
export function gloveGeo(side, id) {
  const m = side === 'Left' ? 1 : -1, g = new THREE.BufferGeometry(), map = D.bones.map(id); for (const k of ['position', 'normal', 'uv', 'skinWeight', 'flex']) { const [T, n, q] = TYPE[k], a = m < 0 && (k === 'position' || k === 'normal') ? new T(D[k]) : D[k]; if (a !== D[k]) for (let i = 0; i < a.length; i += 3) a[i] = -a[i]; g.setAttribute(k === 'flex' ? 'aFx' : k, new THREE.BufferAttribute(a, n, !!q)); }
  const si = new Uint8Array(D.skinIndex.length); for (let i = 0; i < si.length; i++) si[i] = map[D.skinIndex[i]]; g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); let I = D.index; if (m < 0) { I = I.slice(0, D.right * 3); for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } } g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
