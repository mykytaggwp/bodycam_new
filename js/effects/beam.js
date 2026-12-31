// ПЯТНО ФОНАРЯ: одна формула для лампы, пыли в луче, дыма, частиц и двора за забором. t: тангенс угла от оси, 1 = 40 градусов
export const CONE = 52 * Math.PI / 180, TN = Math.tan(40 * Math.PI / 180), EDGE = Math.tan(CONE) / TN, COSC = Math.cos(CONE) + .002;
const K = [.52, 24, .36, 3.8, .24];   // ядро, его узость, широкое пятно, его узость, засветка до края
export const beam = t => K[0] * Math.exp(-t * t * K[1]) + K[2] * Math.exp(-t * t * K[3]) + K[4] * Math.max(0, 1 - t / EDGE) ** 1.5;
const f = v => v.toFixed(4);
export const BEAM_GLSL = `float beamK(float t){ return ${f(K[0])}*exp(-t*t*${f(K[1])}) + ${f(K[2])}*exp(-t*t*${f(K[3])}) + ${f(K[4])}*pow(max(0., 1.-t/${f(EDGE)}), 1.5); }\n`;
