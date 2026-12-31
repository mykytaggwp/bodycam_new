// УРОВЕНЬ: собирает меши из данных билдера, загружает запечённый свет, управляет лампами и пробами освещённости.
import * as THREE from 'three';
import { assembleLevel, PROBE, CHANNELS } from './assemble.js';
import { ROOMS, LAMPS, MOON, F2, W, D, EXT, roomAt } from './layout.js';
import { material, tile, shared, loadTex, patch } from '../materials.js';
import { clamp } from '../util.js';
import { file, json } from '../files.js';
import { Outskirts } from './outskirts.js';
import { scatter } from './debris.js';
import { Shafts } from '../effects/shafts.js';

const ZONES = [...ROOMS.map(r => r.id), 'out'];
export function zoneOf(x, y, z) { // комната или улица; толща наружных стен относится к комнате
  if (x < -EXT - .15 || x > W + EXT + .15 || z < -EXT - .15 || z > D + EXT + .15 || y > F2 + 3.1) return 'out';
  return roomAt(clamp(x, .01, W - .01), y < 3.05 ? .5 : F2 + .5, clamp(z, .01, D - .01))?.id ?? 'out';
}
export const MISSION = { id: 'mission', dir: 'level/', assemble: assembleLevel, LAMPS, MOON, PROBE, zoneOf, outskirts: true };
export class Level {
  constructor(def = MISSION) { this.def = def; this.group = new THREE.Group(); this.zones = {}; this.lampState = def.LAMPS.map(l => ({ ...l, on: true, k: 1, t: Math.random() * 10, base: new THREE.Color(l.color) })); this.moon = new THREE.Color(def.MOON.color); }
  async load() {
    const b = this.data = this.def.assemble(), B = this.def.dir;
    const [info, vb, pb, l0, l1, l2, l3] = await Promise.all([json(B + 'light.json'), file(B + 'verts.bin'), file(B + 'probes.bin'), ...[0, 1, 2, 3].map(k => loadTex(`${B}light${k}.webp`, false, false, false, true))]);
    if (info.quads !== (b.quadCount ?? b.quads.length) || info.w !== b.lmW || info.h !== b.lmH) console.warn('Карта света не соответствует геометрии: запустите npm run bake');
    this.scale = info.scale; this.probes = new Uint8Array(pb); this.lm = [l0, l1, l2, l3];
    for (const t of [l0, l1, l2, l3]) t.channel = 0; if (this.def.outskirts) this.activate();
    this._quads(b, info); this._props(b, new Uint8Array(vb)); this._glass(b); if (this.def.outskirts) { this.updateLamps(0, 0); this.outskirts = new Outskirts(this.zone('out'), this); this.shafts = new Shafts(b, this.group); this.debris = scatter(this); }
    this.vl = new Uint8Array(vb); this.def.after?.(this); this.lampPos = this.def.LAMPS.map(l => { const p = b.lamps[l.id] ?? l; return { ...l, x: p.x, y: p.y, z: p.z, r: p.r ?? .15 }; });
    return this;
  }
  // Карты света одни на все материалы: показывается всегда один уровень
  activate() { [shared.uLM0.value, shared.uLM1.value, shared.uLM2.value, shared.uLM3.value] = this.lm; for (const v of shared.uLamp.value) v.set(0, 0, 0); this.updateLamps(0, 0); }
  zone(id) { if (!this.zones[id]) { const g = this.zones[id] = new THREE.Group(); g.name = 'zone_' + id; this.group.add(g); } return this.zones[id]; }
  _add(zone, mat, pos, nor, uv, idx, extra, mode) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    for (const [k, v] of Object.entries(extra)) g.setAttribute(k, v); g.setIndex(idx); g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, material(mat, mode, false, this.def.fx?.(zone))); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = mat; this.zone(zone).add(m); return m;
  }
  _quads(b) {
    const sets = {};
    for (const q of b.quads) {
      const c = [0, 1, 2].map(i => (q.p[0][i] + q.p[2][i]) / 2); c[q.ax] += q.sg * .08; if (q.ax === 1 && q.sg < 0) c[1] -= .2;
      const zn = q.mat.startsWith('x_') ? 'out' : this.def.zoneOf(...c), s = sets[zn + '|' + q.mat] ??= { p: [], n: [], u: [], l: [], i: [], zn, mat: q.mat }, base = s.p.length / 3, T = tile(q.mat);
      q.p.forEach((p, k) => { s.p.push(...p); const n = [0, 0, 0]; n[q.ax] = q.sg; s.n.push(...n); const u = q.ax === 0 ? [p[2], p[1]] : q.ax === 1 ? [p[0], p[2]] : [p[0], p[1]]; s.u.push(u[0] / T, u[1] / T); s.l.push(...q.uv1[k]); });
      const flip = (q.ax === 2 ? 1 : -1) * q.sg < 0; flip ? s.i.push(base, base + 2, base + 1, base, base + 3, base + 2) : s.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    for (const s of Object.values(sets)) { const m = this._add(s.zn, s.mat, s.p, s.n, s.u, s.i, { lmuv: new THREE.BufferAttribute(new Float32Array(s.l), 2) }, 'lm'); if (s.mat === 'x_ground') { m.castShadow = false; (this.ground ??= []).push(m); } }
  }
  _props(b, vl) {
    let off = 0;
    for (const [mat, m] of Object.entries(b.meshes)) {
      const sets = {}, T = tile(mat);
      for (let i = 0; i < m.i.length; i += 3) {
        const [A, B, C] = [m.i[i], m.i[i + 1], m.i[i + 2]], P = k => (m.p[A * 3 + k] + m.p[B * 3 + k] + m.p[C * 3 + k]) / 3, x = P(0), y = P(1), z = P(2), zoneOf = this.def.zoneOf, own = zoneOf(x, y, z);
        // косяки и пороги стоят в толще стены: они нужны обеим комнатам, иначе при закрытой двери в проёме появляются дыры
        for (const zn of new Set([own, ...(own === 'out' ? [] : [zoneOf(x + .125, y, z), zoneOf(x - .125, y, z), zoneOf(x, y, z + .125), zoneOf(x, y, z - .125)].filter(q => q !== 'out'))])) {
        const s = sets[zn] ??= { map: new Map(), p: [], n: [], u: [], v: [[], [], []], w: [], i: [] };
        for (const k of [A, B, C]) { let j = s.map.get(k); if (j === undefined) { j = s.p.length / 3; s.map.set(k, j); s.p.push(m.p[k * 3], m.p[k * 3 + 1], m.p[k * 3 + 2]); s.n.push(m.n[k * 3], m.n[k * 3 + 1], m.n[k * 3 + 2]); s.u.push(m.uv[k * 2] / T, m.uv[k * 2 + 1] / T); const o = (off + k) * CHANNELS; for (let q = 0; q < 3; q++) s.v[q].push(vl[o + q * 3], vl[o + q * 3 + 1], vl[o + q * 3 + 2]); s.w.push(vl[o + 9]); } s.i.push(j); } }
      }
      for (const [zn, s] of Object.entries(sets)) { const ex = {}; s.v.forEach((a, q) => ex['vl' + q] = new THREE.BufferAttribute(new Uint8Array(a), 3, true)); ex.vl3 = new THREE.BufferAttribute(new Uint8Array(s.w), 1, true); const me = this._add(zn, mat, s.p, s.n, s.u, s.i, ex, 'vl'); if (mat.startsWith('glow')) me.castShadow = false; }
      off += m.count;
    }
  }
  _glass(b) { // грязные стёкла окон
    this.glassMeshes = []; const G = this.def.glass, mat = patch(new THREE.MeshStandardMaterial({ color: G?.color ?? 0x1a2320, roughness: .12, metalness: 0, transparent: true, opacity: G?.opacity ?? .34, side: THREE.DoubleSide, depthWrite: false }), 'amb');
    b.glass.forEach((g, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(g.w, g.h), mat), M = g.m; m.matrixAutoUpdate = false; m.matrix.set(M[0], M[1], M[2], M[9], M[3], M[4], M[5], M[10], M[6], M[7], M[8], M[11], 0, 0, 0, 1).multiply(new THREE.Matrix4().makeTranslation(g.x ?? 0, g.y, g.z)); m.renderOrder = 2; const p = new THREE.Vector3().setFromMatrixPosition(m.matrix); this.zone(g.zone ?? 'out').add(m); m.userData.pos = p; m.userData.noSun = true; this.glassMeshes.push(m); });
  }
  /* --- лампы: мерцание, отключение выстрелом --- */
  updateLamps(dt, time) {
    const L = shared.uLamp.value, E = this.env; if (E) { L[0].set(...E.sun).multiplyScalar(this.scale[0]); L[9].set(...E.sky).multiplyScalar(this.scale[9]); } else { L[0].set(this.moon.r, this.moon.g, this.moon.b).multiplyScalar(this.scale[0]); L[9].set(this.moon.r, this.moon.g, this.moon.b).multiplyScalar(this.scale[9]); }
    const act = this.activeFloor ?? 0; if (this.def.perFloor) for (const c of this.def.perFloor) L[c].set(0, 0, 0);
    const acc = this._acc ??= new Map(); acc.clear();   // несколько ламп на канале: среднее по горящим (погасили одну — канал тускнеет)
    for (const l of this.lampState) { if (l.fl !== undefined && l.fl !== act) continue;
      let k = l.on ? 1 : 0; l.t += dt;
      if (l.on) switch (l.flicker) {
        case 'tube': l.next ??= 3; l.next -= dt; if (l.next < 0) { l.burst = .25 + Math.random() * .6; l.next = 4 + Math.random() * 11; } if (l.burst > 0) { l.burst -= dt; k = Math.random() < .5 ? .12 : 1; } else k = .97 + .03 * Math.sin(time * 71); break;
        case 'dying': l.next ??= 1; l.next -= dt; if (l.next < 0) { l.lit = !l.lit; l.next = l.lit ? .06 + Math.random() * Math.random() * 3.2 : .05 + Math.random() * 1.1; } k = l.lit ? 1 : .015; break;
        case 'gas': k = .88 + .08 * Math.sin(time * 9.1) + .05 * Math.sin(time * 23.7); break;
        case 'tv': l.tk ??= .7; l.next ??= 0; l.next -= dt; if (l.next < 0) { l.tk = .35 + Math.random() * .75; l.next = .05 + Math.random() * .28; } k = l.k2 = (l.k2 ?? .6) + (l.tk - (l.k2 ?? .6)) * Math.min(1, dt * 24); break;
        case 'beacon': k = (time + (l.ph ?? 0)) % 1.6 < .32 ? 1 : .015; break;   // заградительный огонь на мачте
        case 'bulb': k = .94 + .04 * Math.sin(time * 3.1) + (Math.random() < .004 ? -.5 : 0); break;
      }
      l.k = k; if (this.def.perFloor) { const q = acc.get(l.ch) ?? { k: 0, n: 0, l }; q.k += k; q.n++; acc.set(l.ch, q); continue; }
      L[l.ch].set(l.base.r, l.base.g, l.base.b).multiplyScalar(k * this.scale[l.ch] * (this.def.gain ?? 1));
    }
    for (const [ch, q] of acc) L[ch].set(q.l.base.r, q.l.base.g, q.l.base.b).multiplyScalar(q.k / q.n * this.scale[ch] * (this.def.gain ?? 1));
  }
  // Время суток и погода: цвет солнца и неба, трава и улица за забором пересчитываются
  setEnv(env) { this.env = env; this.updateLamps(0, 0); this.outskirts?.setEnv(env, this); }
  breakLamp(id) { const l = this.lampState.find(q => q.id === id); if (l && l.on) { l.on = false; return true; } return false; }
  /* --- освещённость в точке: куб из 6 направлений. out: 6 Vector3 --- */
  ambient(x, y, z, out) {
    const P = this.def.PROBE, zoneOf = this.def.zoneOf, fx = clamp((x - P.x0) / P.d, 0, P.nx - 1.001), fy = clamp((y - P.y0) / P.dy, 0, P.ny - 1.001), fz = clamp((z - P.z0) / P.d, 0, P.nz - 1.001), ix = fx | 0, iy = fy | 0, iz = fz | 0, zn = zoneOf(x, y, z), L = shared.uLamp.value, n = P.nx * P.ny * P.nz;
    for (const v of out) v.set(0, 0, 0); let sum = 0;
    for (let c = 0; c < 8; c++) {
      const a = c & 1, b = c >> 1 & 1, d = c >> 2, i = ix + a + (iy + b) * P.nx + (iz + d) * P.nx * P.ny; if (!this.probes[n * 60 + i]) continue;
      if (zoneOf(P.x0 + (ix + a) * P.d, P.y0 + (iy + b) * P.dy, P.z0 + (iz + d) * P.d) !== zn) continue;
      const w = (a ? fx - ix : 1 - fx + ix) * (b ? fy - iy : 1 - fy + iy) * (d ? fz - iz : 1 - fz + iz) + 1e-3; sum += w;
      for (let f = 0; f < 6; f++) { let r = 0, g = 0, bl = 0; const o = (i * 6 + f) * 10; for (let k = 0; k < 10; k++) { const e = this.probes[o + k] / 255, q = e * e * w; r += q * L[k].x; g += q * L[k].y; bl += q * L[k].z; } out[f].x += r; out[f].y += g; out[f].z += bl; }
    }
    if (sum > 0) for (const v of out) v.multiplyScalar(1 / sum); return out;
  }
  // Десять каналов света, падающего сверху, в сжатом виде (корень): для мелких предметов на полу
  channels(x, y, z, out) {
    const P = this.def.PROBE, fx = clamp((x - P.x0) / P.d, 0, P.nx - 1.001), fy = clamp((y - P.y0) / P.dy, 0, P.ny - 1.001), fz = clamp((z - P.z0) / P.d, 0, P.nz - 1.001), ix = fx | 0, iy = fy | 0, iz = fz | 0, zn = this.def.zoneOf(x, y, z), n = P.nx * P.ny * P.nz; out.fill(0); let sum = 0;
    for (let c = 0; c < 8; c++) { const a = c & 1, b = c >> 1 & 1, d = c >> 2, i = ix + a + (iy + b) * P.nx + (iz + d) * P.nx * P.ny; if (!this.probes[n * 60 + i] || this.def.zoneOf(P.x0 + (ix + a) * P.d, P.y0 + (iy + b) * P.dy, P.z0 + (iz + d) * P.d) !== zn) continue; const w = (a ? fx - ix : 1 - fx + ix) * (b ? fy - iy : 1 - fy + iy) * (d ? fz - iz : 1 - fz + iz) + 1e-3; sum += w; for (let k = 0; k < 10; k++) { const e = this.probes[(i * 6 + 2) * 10 + k]; out[k] += e * e * w; } }
    if (sum > 0) for (let k = 0; k < 10; k++) out[k] = Math.sqrt(out[k] / sum); return out;
  }
  luminance(x, y, z) { const t = this._t ??= Array.from({ length: 6 }, () => new THREE.Vector3()); this.ambient(x, y, z, t); let s = 0; for (const v of t) s += v.x * .3 + v.y * .59 + v.z * .11; return s / 6; }
}
