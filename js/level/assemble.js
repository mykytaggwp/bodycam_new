// Полная сборка данных уровня (без three.js)
import { Builder } from './builder.js';
import { furnish } from './props.js';
export function assembleLevel() {
  const b = new Builder(20261224);
  b.structure(); b.faces(); b.pack(2048); furnish(b);
  b.collide(6.1, .45, 18.3, .62, .9, .62, 'metal');   // бочка с костром (fire.js): в запекании не участвует
  return b;
}
export const PROBE = { x0: -0.75, y0: 0.35, z0: -0.75, d: 0.75, dy: 0.65, nx: 27, ny: 10, nz: 26 };  // сетка проб освещённости
export const CHANNELS = 10;   // 0 солнце или луна, 1..8 лампы, 9 рассеянный свет неба
