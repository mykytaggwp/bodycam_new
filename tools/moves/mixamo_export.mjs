import fs from 'fs';
globalThis.window = globalThis; globalThis.self = globalThis;
const THREE = await import('/home/claude/ext/tool/node_modules/three/build/three.module.js');
const { FBXLoader } = await import('/home/claude/ext/tool/node_modules/three/examples/jsm/loaders/FBXLoader.js');
const J = 'Hips Spine Spine1 Spine2 Neck Head LeftShoulder LeftArm LeftForeArm LeftHand RightShoulder RightArm RightForeArm RightHand LeftUpLeg LeftLeg LeftFoot LeftToeBase RightUpLeg RightLeg RightFoot RightToeBase'.split(' ');
for (const f of fs.readdirSync('in')) {
  const b = fs.readFileSync('in/' + f); const o = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  const bone = {}; o.traverse(x => { const n = x.name.replace('mixamorig', ''); if (J.includes(n) && !bone[n]) bone[n] = x; });
  o.updateMatrixWorld(true); const p = new THREE.Vector3(), q = new THREE.Quaternion();
  const def = {}; for (const n of J) def[n] = { p: bone[n].getWorldPosition(p).toArray(), q: bone[n].getWorldQuaternion(q).toArray() };
  const clip = o.animations.reduce((a, c) => c.duration > a.duration ? c : a); const mix = new THREE.AnimationMixer(o); mix.clipAction(clip).play();
  const n = Math.round(clip.duration * 120) + 1, P = {}, Q = {}; for (const k of J) { P[k] = []; Q[k] = []; }
  for (let i = 0; i < n; i++) { mix.setTime(Math.min(i / 120, clip.duration - 1e-4)); o.updateMatrixWorld(true); for (const k of J) { P[k].push(bone[k].getWorldPosition(p).toArray()); Q[k].push(bone[k].getWorldQuaternion(q).toArray()); } }
  fs.writeFileSync('out_' + f.replace('.fbx', '').replace(/ /g, '_') + '.json', JSON.stringify({ n, def, P, Q }));
  const d = def; console.log(f, n, 'def hands', d.LeftHand.p.map(v => v | 0), d.RightHand.p.map(v => v | 0), 'arm', d.LeftArm.p.map(v => v | 0), 'hips', d.Hips.p.map(v => v | 0), 'move', P.Hips[n - 1].map((v, i) => Math.round(v - P.Hips[0][i])));
}
