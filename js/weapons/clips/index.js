// НАБОРЫ АНИМАЦИЙ: у каждого оружия свой. Функция получает карман оружия (c) и отдаёт описание клипа для anim.js
import * as carbine from './carbine.js';
import * as pistol from './pistol.js';
import * as smg from './smg.js';
import * as shotgun from './shotgun.js';
import * as sniper from './sniper.js';
export const CLIPS = { carbine, smg, shotgun, sniper, pistol };
