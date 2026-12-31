// Запекание: node bake.mjs [лучей на тексель] [range|tower]. Без второго слова печётся здание, со словом range полигон, tower небоскрёб. Нужен g++ и пакет sharp. Результат: assets/level/*
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
import sharp from 'sharp';
import { assembleLevel, PROBE as MP, CHANNELS } from '../../js/level/assemble.js';
import { DOORS as MD, LAMPS as ML, MOON as MM } from '../../js/level/layout.js';
import { RANGE } from '../../js/level/range_layout.js';
import { HQ } from '../../js/level/hq_layout.js';
import { TOWER } from '../../js/level/tower_layout.js';
import { buildDoor, doorBasis } from '../../js/level/door_geo.js';
import { xf } from '../../js/level/builder.js';
import { albedo, MATS } from '../../js/level/materials_def.js';
const D0 = process.argv[3] === 'hq' ? HQ : process.argv[3] === 'tower' ? TOWER : process.argv[3] === 'range' ? RANGE : { dir: 'level/', assemble: assembleLevel, LAMPS: ML, MOON: MM, PROBE: MP, DOORS: MD }, { LAMPS, MOON, PROBE, DOORS } = D0;
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, '../../assets', D0.dir), tmp = '/tmp/bake_' + D0.dir.slice(0, -1); fs.mkdirSync(tmp, { recursive: true }); fs.mkdirSync(out, { recursive: true });
const spp = +(process.argv[2] || 48);
const b = D0.assemble(), tri = [], charts = [], verts = [];
const T = (A, B, C, al) => tri.push(...A, ...B, ...C, al);
for (const q of b.quads) {
  const [A, B, C, E] = q.p, flip = (q.ax === 2 ? 1 : -1) * q.sg < 0, al = albedo(q.mat); flip ? (T(A, C, B, al), T(A, E, C, al)) : (T(A, B, C, al), T(A, C, E, al));
  const n = [0, 0, 0]; n[q.ax] = q.sg; charts.push(...A, B[0] - A[0], B[1] - A[1], B[2] - A[2], E[0] - A[0], E[1] - A[1], E[2] - A[2], ...n, ...q.lm);
}
for (const [mat, m] of Object.entries(b.meshes)) {
  for (let i = 0; i < m.count; i++) verts.push(m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2], m.n[i * 3], m.n[i * 3 + 1], m.n[i * 3 + 2]);
  if (MATS[mat].glow) continue; const al = albedo(mat), P = i => [m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]];
  for (let i = 0; i < m.i.length; i += 3) T(P(m.i[i]), P(m.i[i + 1]), P(m.i[i + 2]), al);
}
for (const d of DOORS) { const D = buildDoor(d), s = doorBasis(d), X = xf(s.x, s.y + .01, s.z, s.ry + s.sign * d.open); for (const [mat, m] of Object.entries(D.meshes)) { const al = albedo(mat), P = i => { const [x, y, z] = [m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]]; return [0, 1, 2].map(k => X[k * 3] * x + X[k * 3 + 1] * y + X[k * 3 + 2] * z + X[9 + k]); }; for (let i = 0; i < m.i.length; i += 3) T(P(m.i[i]), P(m.i[i + 1]), P(m.i[i + 2]), al); } }
const lamps = LAMPS.flatMap(l => { const p = b.lamps[l.id] ?? l; return [l.ch, p.x, p.y, p.z, l.r, ...(l.dir ?? [0, 1, 0]), l.dir ? l.cone : -1, l.power, l.len ?? 0, p.r ?? .15]; });
const head = new Int32Array(16); head.set([tri.length / 10, charts.length / 17, verts.length / 6, b.lmW, b.lmH, LAMPS.length, PROBE.nx, PROBE.ny, PROBE.nz, D0.oneFloor ? 1 : 0, Math.round((D0.floorH ?? 0) * 1000), Math.round((MOON.glow ?? 0) * 1000)]);
fs.writeFileSync(tmp + '/in.bin', Buffer.concat([head, new Float32Array([...MOON.dir, MOON.power, MOON.sky, PROBE.x0, PROBE.y0, PROBE.z0, PROBE.d, PROBE.dy]), new Float32Array(lamps), new Float32Array(tri), new Float32Array(charts), new Float32Array(verts)].map(a => Buffer.from(a.buffer))));
execFileSync('g++', ['-O3', '-march=native', '-ffast-math', '-pthread', '-o', tmp + '/bake', path.join(here, 'bake.cpp')], { stdio: 'inherit' });
execFileSync(tmp + '/bake', [tmp + '/in.bin', tmp + '/out.bin', String(spp)], { stdio: 'inherit' });
const raw = fs.readFileSync(tmp + '/out.bin'), F = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), nLM = b.lmW * b.lmH * CHANNELS, nV = verts.length / 6 * CHANNELS, nP = PROBE.nx * PROBE.ny * PROBE.nz;
// масштаб каналов: 99.9-й перцентиль, кодирование sqrt
const scale = []; for (let c = 0; c < CHANNELS; c++) { const a = []; for (let i = c; i < nLM; i += CHANNELS * 7) if (F[i] > 1e-5) a.push(F[i]); a.sort((x, y) => x - y); scale.push(+(a[Math.floor(a.length * .998)] ?? 1).toFixed(4)); }
const enc = (v, c) => Math.min(255, Math.round(Math.sqrt(Math.max(0, v) / scale[c]) * 255));
for (let k = 0; k < 4; k++) { const im = Buffer.alloc(b.lmW * b.lmH * 3); for (let i = 0; i < b.lmW * b.lmH; i++) for (let c = 0; c < 3; c++) { const q = Math.min(CHANNELS - 1, k * 3 + c); im[i * 3 + c] = enc(F[i * CHANNELS + q], q); } await sharp(im, { raw: { width: b.lmW, height: b.lmH, channels: 3 } }).webp({ quality: 92, smartSubsample: true, effort: 5 }).toFile(`${out}/light${k}.webp`); }
const vb = Buffer.alloc(nV); for (let i = 0; i < nV; i++) vb[i] = enc(F[nLM + i], i % CHANNELS); fs.writeFileSync(out + '/verts.bin', vb);
const pb = Buffer.alloc(nP * 6 * CHANNELS + nP); for (let i = 0; i < nP * 6 * CHANNELS; i++) pb[i] = enc(F[nLM + nV + i], i % CHANNELS); for (let i = 0; i < nP; i++) pb[nP * 6 * CHANNELS + i] = F[nLM + nV + nP * 6 * CHANNELS + i] > .5 ? 1 : 0; fs.writeFileSync(out + '/probes.bin', pb);
fs.writeFileSync(out + '/light.json', JSON.stringify({ w: b.lmW, h: b.lmH, scale, quads: b.quads.length, verts: verts.length / 6 }));
console.log('атлас', b.lmW, b.lmH, 'граней', b.quads.length, 'вершин', verts.length / 6, 'треугольников', tri.length / 10, 'коллайдеров', b.colliders.length, 'масштаб', scale.join(' '));
