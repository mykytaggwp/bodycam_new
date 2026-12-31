// Ночной город за окнами офиса: три слоя домов (80, 200 и 500 м), небо с заревом и дождь у стёкол.
// Дальние слои не обрезаются камерой: глубина прижимается к дальней плоскости, расстояния остаются настоящими.
import * as THREE from 'three';

const DEPTH = 'gl_Position.z = gl_Position.w * (.9993 + .00069 * clamp(length(wp.xyz - cameraPosition) / 800., 0., 1.));';
const rnd = seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function facade(seed) { // 8×16 окон на плитку 16×32 м
  const r = rnd(seed), c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = `rgb(${20 + seed % 9},${24 + seed % 7},${32 + seed % 11})`; x.fillRect(0, 0, 256, 512);
  for (let j = 0; j < 16; j++) { const floorLit = r() < .12; for (let i = 0; i < 8; i++) { const lit = r() < (floorLit ? .75 : .2), warm = r() < .6, k = .45 + r() * .55;
    x.fillStyle = lit ? (warm ? `rgb(${255 * k | 0},${190 * k | 0},${110 * k | 0})` : `rgb(${170 * k | 0},${205 * k | 0},${255 * k | 0})`) : 'rgb(8,11,18)';
    x.fillRect(i * 32 + 6, j * 32 + 7, 20, 19); if (lit) { x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(i * 32 + 6 + r() * 12, j * 32 + 7, 3, 19); } } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
const houseMat = (map, haze) => new THREE.ShaderMaterial({ uniforms: { map: { value: map }, haze: { value: haze } },
  vertexShader: `attribute float shade; varying vec2 vUv; varying float vS, vY; void main(){ vUv = uv; vS = shade; vec4 wp = modelMatrix * vec4(position, 1.); vY = wp.y; gl_Position = projectionMatrix * viewMatrix * wp; ${DEPTH} }`,
  fragmentShader: `uniform sampler2D map; uniform float haze; varying vec2 vUv; varying float vS, vY;
    void main(){ vec3 c = texture2D(map, vUv).rgb * vS * 1.15; vec3 fog = mix(vec3(.10, .048, .022), vec3(.012, .016, .028), smoothstep(-30., 90., vY)); gl_FragColor = vec4(mix(c, fog, haze), 1.); }` });

// боковые грани и крыша коробки; uv в метрах, чтобы окна везде были одного размера
function house(g, x, z, w, d, y0, y1, turn) {
  const co = Math.cos(turn), si = Math.sin(turn), P = (u, v, y) => [x + u * co + v * si, y, z - u * si + v * co];
  const C = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], shade = [.55, 1, .8, .42], off = Math.random() * 8 | 0;
  for (let k = 0; k < 4; k++) { const a = C[k], c = C[(k + 1) % 4], len = Math.hypot(c[0] - a[0], c[1] - a[1]), n = g.p.length / 3;
    g.p.push(...P(a[0], a[1], y0), ...P(c[0], c[1], y0), ...P(c[0], c[1], y1), ...P(a[0], a[1], y1));
    const u0 = off / 8, u1 = u0 + len / 16, v = (y1 - y0) / 32; g.u.push(u0, 0, u1, 0, u1, v, u0, v); for (let q = 0; q < 4; q++) g.s.push(shade[k]); g.i.push(n, n + 2, n + 1, n, n + 3, n + 2); }
  const n = g.p.length / 3; for (const c of C) g.p.push(...P(c[0], c[1], y1)); g.u.push(0, 0, .01, 0, .01, .01, 0, .01); g.s.push(.5, .5, .5, .5); g.i.push(n, n + 2, n + 1, n, n + 3, n + 2);
}
function mesh(g, mat) { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); G.setAttribute('shade', new THREE.Float32BufferAttribute(g.s, 1)); G.setIndex(g.i); const m = new THREE.Mesh(G, mat); m.frustumCulled = false; return m; }

export function buildCity(origin, windows) { // origin — середина этажа; windows: [{x, z, nx, nz, w}] (нормаль внутрь комнаты)
  const root = new THREE.Group(); root.name = 'city'; const r = rnd(7), maps = [facade(11), facade(23), facade(37), facade(53)];
  const sky = new THREE.Mesh(new THREE.SphereGeometry(760, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 wp = modelMatrix * vec4(position, 1.); gl_Position = projectionMatrix * viewMatrix * wp; gl_Position.z = gl_Position.w * .999999; }',
    fragmentShader: 'varying vec3 d; void main(){ float e = normalize(d).y; float n = sin(d.x*.021)*sin(d.z*.017) + .5*sin(d.x*.053 + d.z*.047); vec3 top = vec3(.0022, .0032, .0075), glow = vec3(.19, .072, .02); vec3 c = mix(top, glow, pow(1. - clamp((e + .02)/.34, 0., 1.), 2.4)); c *= 1. + .25*n*smoothstep(.02, .2, e); gl_FragColor = vec4(c, 1.); }' }));
  sky.position.copy(origin); sky.frustumCulled = false; root.add(sky);
  const red = { p: [], u: [], s: [], i: [] };
  // слой: расстояние, разброс, сколько домов, высоты крыш относительно этажа, дымка
  for (const [dist, spread, count, lo, hi, haze] of [[80, 14, 46, -34, 2, .04], [200, 35, 80, -30, 26, .32], [500, 80, 110, -20, 60, .68]]) {
    const g = maps.map(() => ({ p: [], u: [], s: [], i: [] }));
    for (let k = 0; k < count; k++) {
      // дуга от севера через запад и юг до востока: всё, что видно из окон
      const a = (-.25 + 1.5 * (k + r() * .8) / count) * Math.PI, R = dist + (r() - .5) * 2 * spread, x = origin.x - Math.cos(a) * R, z = origin.z + Math.sin(a) * R;
      const w = dist * (.07 + r() * .08), d = dist * (.06 + r() * .07), tower = r() < .14, top = tower ? hi + 8 + r() * dist * .12 : lo + r() * (hi - lo), turn = a + (r() - .5) * .9;
      house(g[k % 4], x, z, tower ? w * .7 : w, tower ? d * .7 : d, -90, top, turn);
      if (!tower && r() < .5) house(g[k % 4], x, z, w * .4, d * .4, top, top + 2 + r() * 5, turn);   // надстройка на крыше
      if (tower) { const s = .35 + dist * .0032; house(g[k % 4], x, z, s * .3, s * .3, top, top + 6, 0); house(red, x, z, s, s, top + 6, top + 6 + s, 0); }
    }
    g.forEach((q, i) => root.add(mesh(q, houseMat(maps[i], haze))));
  }
  const lamp = document.createElement('canvas'); lamp.width = lamp.height = 4; const lx = lamp.getContext('2d'); lx.fillStyle = '#fff'; lx.fillRect(0, 0, 4, 4);
  root.add(mesh(red, new THREE.ShaderMaterial({ vertexShader: `void main(){ vec4 wp = modelMatrix * vec4(position, 1.); gl_Position = projectionMatrix * viewMatrix * wp; ${DEPTH} }`, fragmentShader: 'void main(){ gl_FragColor = vec4(2.6, .09, .05, 1.); }' })));
  // дождь: короткие штрихи в метре за каждым окном
  const p = [], seed = [];
  for (const q of windows) for (let k = 0; k < q.w * 90; k++) { const u = (r() - .5) * (q.w + .8), o = .08 + r() * 1.3, y = r() * 4, x = q.x + q.nz * u - q.nx * o, z = q.z + q.nx * u - q.nz * o; for (const e of [0, 1]) { p.push(x, y, z); seed.push(e); } }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('end', new THREE.Float32BufferAttribute(seed, 1));
  const rain = new THREE.ShaderMaterial({ uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float end; uniform float time; void main(){ vec3 q = position; q.y = mod(position.y - time*6.5, 4.) + end*.16; q.x += end*.012; gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }',
    fragmentShader: 'void main(){ gl_FragColor = vec4(.10, .13, .19, .55); }' });
  const lines = new THREE.LineSegments(G, rain); lines.frustumCulled = false; root.add(lines);
  return { root, update: dt => { rain.uniforms.time.value += dt; } };
}
