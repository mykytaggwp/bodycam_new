// ЗАГРУЗКА МОДЕЛЕЙ
import { parseClips } from './ai/mixclips.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { file } from './files.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { drape } from './ai/drape.js';
import { heads } from './ai/heads.js';
import { soldier } from './ai/soldier.js';
import { CONFIG } from './config.js';
// Противники: солдаты в форме (модель soldier.glb). Прежние террористы остались: config.js, ai.looks = 'old' или 'mix'
const SOLDIER = { n: 'soldier', vest: true, unit: true, s: 1.0 };
// Облики террористов. shade: яркость одежды, s: поправка роста, vest: держит ли жилет пули, face: лицо открыто
const OLD = [
  { n: 'enemy_a', vest: true, shade: .42 }, { n: 'enemy_b', shade: .42 }, { n: 'enemy_c', vest: true, camo: true, shade: .9 }, { n: 'enemy_d', shade: .32 },
  { n: 'enemy_e', vest: true, wear: .62, s: .97 },   // командир: берет, борода, разгрузка
  { n: 'enemy_f', vest: true, wear: .75, s: .97 },   // наёмник: каска, маска, бронежилет
  { n: 'enemy_g', wear: .62, s: 1.04 },              // бандит: кепка, кожаный жилет, джинсы
  { n: 'enemy_h', wear: .62, s: 1.07 },              // громила: майка, татуировки, штаны карго
  { n: 'enemy_i', wear: .8, s: 1.03 },               // разведчик: куртка, маска, очки на лбу
  { n: 'enemy_j', wear: .6, s: 1.03 },               // пожилой в рабочей одежде
];
const LOOKS = CONFIG.ai.looks === 'old' ? OLD : CONFIG.ai.looks === 'mix' ? [SOLDIER, ...OLD] : [SOLDIER];
export async function loadModels(tick) {
  const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), get = n => file(`chars/${n}.glb`).then(b => L.parseAsync(b, '')).then(g => (tick?.(n), g)), names = [...LOOKS.map(l => l.n), 'hostage_m', 'hostage_f', 'clips', 'swat', 'hand_l', 'hand_r'], G = Object.fromEntries((await Promise.all(names.map(get))).map((g, i) => [names[i], g])), swat = G.swat, handL = G.hand_l, handR = G.hand_r;
  G.clips.moves = await file('chars/moves.bin');   // походки и покой из записей CMU и Mixamo
  if (CONFIG.ai.anim === 'mixamo') { G.clips.mix = parseClips(await file('chars/clips.bin')); G.clips.death = parseClips(await file('chars/death.bin')); }
  const enemies = LOOKS.map(l => ({ ...l, gltf: G[l.n] })), hostages = [{ gltf: G.hostage_m, voice: 'hm' }, { gltf: G.hostage_f, voice: 'hf' }]; for (const a of [...enemies, ...hostages]) { if (a.unit) soldier(a); else { drape(a); heads(a); } await new Promise(r => setTimeout(r)); }
  return { enemies, hostages, clips: G.clips, freshArms: () => { const s = clone(swat.scene); s.traverse(o => { if (o.isSkinnedMesh) o.geometry = o.geometry.clone(); }); return { scene: s, animations: swat.animations, hands: { Left: handL, Right: handR } }; } };
}
