import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer'; import fs from 'fs';
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const d = await io.read(process.argv[2]), r = d.getRoot(), sk = r.listSkins()[0], J = sk.listJoints(), ib = sk.getInverseBindMatrices(), out = { nodes: [], joints: J.map(j => j.getName()) };
const walk = (n, p) => { out.nodes.push({ name: n.getName(), parent: p, t: n.getTranslation(), r: n.getRotation(), s: n.getScale(), w: n.getWorldMatrix(), mesh: !!n.getMesh(), ib: J.includes(n) ? ib.getElement(J.indexOf(n), []) : null }); for (const c of n.listChildren()) walk(c, n.getName()); };
for (const n of r.listScenes()[0].listChildren()) walk(n, null); fs.writeFileSync(process.argv[3], JSON.stringify(out));
for (const m of r.listMeshes()) for (const p of m.listPrimitives()) console.log(m.getName(), p.getMaterial().getName(), p.getIndices().getCount() / 3, p.getMaterial().getBaseColorTexture()?.getSize()?.join('x'), p.listSemantics().join());
