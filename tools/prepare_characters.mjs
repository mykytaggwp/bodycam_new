// Оптимизирует персонажей (ara3d, данные MakeHuman CC0) для игры: чистит, упрощает, сжимает текстуры и геометрию.
// Запуск: node prepare_characters.mjs <папка с glb из ara3d> <папка assets/chars>
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, dedup, weld, simplifyPrimitive, resample, quantize, reorder, textureCompress, compactPrimitive, joinPrimitives } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
const [,, SRC, OUT] = process.argv;
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const tris = d => d.getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0);
async function finish(doc, name, tex = 1024) {
  await doc.transform(prune({ keepLeaves: true, propertyTypes: undefined }), dedup());
  if (doc.getRoot().listTextures().length) await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 80 }));
  await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeWeight: 8 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(`${OUT}/${name}.glb`, doc);
  console.log(name, Math.round(tris(doc)), 'треугольников', doc.getRoot().listAnimations().length, 'клипов');
}
function simplify(doc, rules, def) {
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const n = p.getMaterial()?.getName() ?? '';
    const rule = Object.entries(rules).find(([k]) => n.includes(k));
    const r = rule ? rule[1] : def;
    if (r === 0) { m.removePrimitive(p); continue; }
    compactPrimitive(p);
    if (r < 1) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: r, error: /Beard|cut/.test(n) ? .5 : .01, lockBorder: false });
  }
}
// Жилет подогнан по телу, а не по одежде: отодвигаем его наружу, иначе рубашка просвечивает на спине
function inflate(doc, re, d) {
  const done = new Set(); for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { if (!re.test(p.getMaterial()?.getName() ?? '')) continue; const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'); if (done.has(P)) continue; done.add(P); const a = [0, 0, 0], n = [0, 0, 0]; for (let i = 0; i < P.getCount(); i++) { P.getElement(i, a); N.getElement(i, n); P.setElement(i, [a[0] + n[0] * d, a[1] + n[1] * d, a[2] + n[2] * d]); } }
}
// Меньше вызовов отрисовки: части с одинаковым материалом сливаются, одноцветные мелочи получают цвет в вершинах
function join(doc) {
  const plain = doc.createMaterial('Details').setRoughnessFactor(.6).setMetallicFactor(0), sig = m => [m.getName(), m.getBaseColorFactor().map(v => v.toFixed(3)), m.getRoughnessFactor().toFixed(2), m.getAlphaMode()].join();
  for (const mesh of doc.getRoot().listMeshes()) {
    const groups = new Map(); for (const p of mesh.listPrimitives()) {
      let m = p.getMaterial(); if (!m) continue;
      if (!m.getBaseColorTexture() && !m.getNormalTexture() && m.getAlphaMode() === 'OPAQUE') { const n = p.getAttribute('POSITION').getCount(), f = m.getBaseColorFactor(), C = new Float32Array(n * 4); for (let i = 0; i < n; i++) C.set([f[0], f[1], f[2], 1], i * 4); p.setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(C).setBuffer(doc.getRoot().listBuffers()[0])); p.getAttribute('TEXCOORD_0') && p.setAttribute('TEXCOORD_0', null); p.setMaterial(plain); m = plain; }
      const k = (m === plain ? 'plain' : sig(m)) + p.listSemantics().sort().map(s => s + p.getAttribute(s).getComponentType()).join(); (groups.get(k) ?? groups.set(k, []).get(k)).push(p);
    }
    for (const g of groups.values()) if (g.length > 1) { const m = g[0].getMaterial(); for (const p of g) p.setMaterial(m); const j = joinPrimitives(g); for (const p of g) { mesh.removePrimitive(p); p.dispose(); } mesh.addPrimitive(j); }
  }
}
const only = process.argv[4]?.split(',');
const want = n => !only || only.includes(n);
for (const n of ['enemy_a', 'enemy_b', 'enemy_c', 'enemy_d']) if (want(n)) {
  const doc = await io.read(`${SRC}/${n}.glb`);
  await doc.transform(weld());
  simplify(doc, { Eyelashes: 0, Eyebrows: 0, Mouth: 0, balaclava: .33, Gloves: .4, Eyes: .4, Shoes: .4, vest: 1, Outfit: 1 }, .6); inflate(doc, /vest/i, n === 'enemy_a' ? .034 : .014); if (n !== 'enemy_b') join(doc);
  if (n === 'enemy_b') for (const t of doc.getRoot().listTextures()) if (/outfit_male_casualsuit05(\.|$)/.test(t.getName())) t.setImage(await sharp(Buffer.from(t.getImage())).modulate({ saturation: .4, brightness: .62 }).jpeg({ quality: 92 }).toBuffer()).setMimeType('image/jpeg');
  await finish(doc, n, 1024);
}
// разные облики: командир, наёмник в каске, бандит в кепке, громила, разведчик, пожилой в рабочей одежде
for (const n of ['enemy_e', 'enemy_f', 'enemy_g', 'enemy_h', 'enemy_i', 'enemy_j']) if (want(n)) {
  const doc = await io.read(`${SRC}/${n}.glb`); for (const a of doc.getRoot().listAnimations()) a.dispose(); await doc.transform(weld()); const T = tris(doc), k = Math.min(1, 24000 / T);
  simplify(doc, { Eyelashes: 0, Mouth: 0, Eyes: .4, balaclava: .33, Beard: .2, 'Buzz cut': .3, Skin: .55, 'Skin details': .4 }, Math.max(.2, k)); inflate(doc, /vest/i, .014); join(doc); console.log(n, Math.round(T), '->', Math.round(tris(doc)), doc.getRoot().listMaterials().map(m => m.getName()).join(', ')); await finish(doc, n, 1024);
}
for (const n of ['hostage_m', 'hostage_f']) if (want(n)) {
  const doc = await io.read(`${SRC}/${n}.glb`);
  await doc.transform(weld());
  simplify(doc, { Mouth: 0, Shoes: .4, Eyes: .5, Hair: .8, Outfit: 1, Skin: .8 }, .6);
  for (const a of doc.getRoot().listAnimations()) if (!/Sit idle/.test(a.getName())) a.dispose();
  await doc.transform(resample());
  await finish(doc, n, 1024);
}
if (want('clips')) {
  const doc = await io.read(`${SRC}/clips.glb`);
  for (const n of doc.getRoot().listNodes()) n.setMesh(null);
  for (const m of doc.getRoot().listMeshes()) m.dispose();
  for (const a of doc.getRoot().listAnimations()) for (const c of a.listChannels()) { const t = c.getTargetNode()?.getName() ?? ''; if (/Eye|Jaw|_End|Toe_End|4$/.test(t) || c.getTargetPath() === 'weights') c.dispose(); }
  await doc.transform(resample({ tolerance: 2e-4 }));
  await finish(doc, 'clips');
}
if (want('swat')) {
  const doc = await io.read(`${SRC}/swat.glb`);
  const joints = doc.getRoot().listSkins()[0].listJoints().map(j => j.getName());
  const arm = joints.map(j => /(Left|Right)(Arm|ForeArm|Hand)/.test(j) ? 1 : 0);
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const n = p.getMaterial()?.getName() ?? '';
    if (!/shirt|Gloves|atch/.test(n)) { m.removePrimitive(p); continue; }
    const J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), I = p.getIndices(), keep = [];
    const w = i => { const j = J.getElement(i, []), k = W.getElement(i, []); return j.reduce((s, x, q) => s + arm[x] * k[q], 0); };
    for (let i = 0; i < I.getCount(); i += 3) { const t = [0, 1, 2].map(k => I.getScalar(i + k)); if (t.every(v => w(v) > .55)) keep.push(...t); }
    if (!keep.length) { m.removePrimitive(p); continue; }
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(keep)).setBuffer(doc.getRoot().listBuffers()[0]));
    for (const t of p.listTargets()) p.removeTarget(t);
    compactPrimitive(p); console.log('  руки:', n, keep.length / 3);
  }
  await finish(doc, 'swat', 1024);
}
