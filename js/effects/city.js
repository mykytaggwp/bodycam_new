// ГОРОД ЗА ПАРАПЕТОМ: ночное небо в тучах, кольца плоских силуэтов с горящими окнами, коробки ближних домов, улицы внизу,
// соседняя башня в 300 м (на её крыше позже будет снайпер) и нижние этажи нашей башни. Всё вымышленное, без вывесок и марок.
// Город далеко, поэтому глубина у него сжата в самый конец буфера: он всегда позади здания и не спорит с ним за точность.
import * as THREE from 'three';
import { HDR_ENCODE, HDR_DECL, shared } from '../materials.js';
import { X0, X1, Z0, Z1, ROOF } from '../level/tower_layout.js';
export const CX = (X0 + X1) / 2, CZ = (Z0 + Z1) / 2, STREET = Math.round(ROOF - 231.6), GX = CX - 50, GZ = CZ - 50;   // центр башни; улица на 231.6 м ниже крыши; сетка кварталов так, что башня в середине своего
const N1 = { x: 215, z: 311, w: 44, d: 40, top: ROOF + 16 };   // соседняя башня напротив, крыша на 16 м выше нашей: оттуда видно нашу крышу
const T = v => ({ value: v });
const GL = `
  uniform float uT, uRaw, uFlash, uWinK; uniform vec3 uHaze, uGlow, uCam;
  float h1(float n){ return fract(sin(n*127.1 + 1.7)*43758.5453); }
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
  // фасад: p — метры вдоль стены и вверх от улицы, s — номер дома, fw — размер пикселя в метрах
  vec3 facade(vec2 p, float s, vec2 fw, float glassy){
    float fh = 3.3 + h1(s*3.1)*.9, cw = mix(1.3 + h1(s*5.7)*1.9, 1.5, glassy); vec2 c = vec2(cw, fh), id = floor(p/c), f = fract(p/c);
    float plit = (.05 + .26*h1(s*9.3))*(.35 + 1.2*step(.6, h2(vec2(id.y*.37, floor(id.x/5.) + s)))), rowOff = step(.82, h2(vec2(id.y, s*1.3)));
    float lit = step(h2(id + s*13.1), plit)*(1. - rowOff), gw = mix(.5 + .36*h1(s*2.3), .93, glassy), gh = mix(.46 + .32*h1(s*4.4), .78, glassy);
    vec2 g = abs(f - .5)*2.; float win = step(g.x, gw)*step(g.y, gh);
    vec3 warm = vec3(1., .58, .27), cool = vec3(.66, .80, 1.), lc = mix(warm, cool, step(.7, h2(id*1.7 + s)))*(.25 + pow(h2(id*3.1 + s), 2.)*1.2);
    vec3 wall = mix(vec3(.0045, .005, .006), vec3(.003, .004, .006), glassy), dark = vec3(.005, .007, .011) + uGlow*.05*(1. + glassy);
    vec3 sharp = mix(wall, mix(dark, lc*uWinK, lit), win), avg = mix(wall, mix(dark, mix(warm, cool, .45)*.30*uWinK, plit*.7), gw*gh);
    return mix(sharp, avg, smoothstep(.22, .65, max(fw.x/c.x, fw.y/c.y)));
  }
  vec3 haze(vec3 c, vec3 w){ float d = length(w - uCam), k = 1. - exp(-d*.0011), lo = smoothstep(-60., -200., w.y); vec3 hc = uHaze + uGlow*(.15 + .85*lo)*.55; return mix(c, hc*(1. + uFlash*1.6), k); }
  vec3 redlight(vec2 q, float r, float s){ float on = mix(1., step(.5, fract(uT*.55 + s)), step(.5, h1(s*7.7))); return vec3(1., .07, .03)*smoothstep(r, r*.25, length(q))*on*5.; }
`;
const VS = `uniform float uBack; varying vec3 vW, vN; varying vec4 vA; attribute vec4 aSeed;
  void main(){ vec4 w = modelMatrix*vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vA = aSeed; vec4 mv = viewMatrix*w; gl_Position = projectionMatrix*mv;
    if (uBack > .5) { float d = length(mv.xyz), dn = .9996 + .00039*clamp(log(d/45.)/log(120.), 0., 1.); gl_Position.z = (dn*2. - 1.)*gl_Position.w; } }`;
const enc = `if (uRaw < .5) ${HDR_ENCODE}`;
function mat(fs, o = {}) {
  return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: HDR_DECL + GL + `varying vec3 vW, vN; varying vec4 vA;\n` + fs, side: o.side ?? THREE.FrontSide, depthWrite: o.depthWrite ?? true, fog: false });
}
// коробка с номером дома в атрибуте: стены с окнами, крыша тёмная с красными огнями по углам
function boxGeo(list) {
  const P = [], N = [], A = [], I = []; for (const b of list) {
    const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2, y0 = b.y0, y1 = b.y1, base = () => P.length / 3;
    const quad = (p, n, seg) => { for (let j = 0; j <= seg; j++) for (let i = 0; i <= 1; i++) { const u = i, v = j / seg; const q = [0, 1, 2].map(k => p[0][k] + (p[1][k] - p[0][k]) * u + (p[3][k] - p[0][k]) * v); P.push(...q); N.push(...n); A.push(b.s, b.w, b.d, b.kind ?? 0); } const o = base() - (seg + 1) * 2; for (let j = 0; j < seg; j++) { const a = o + j * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); } };
    const seg = Math.max(1, Math.ceil((y1 - y0) / 40));
    quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], seg); quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], seg);
    quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], seg); quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], seg);
    if (!b.noTop) quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); return g;
}
const rnd = (() => { let s = 99173; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
export class City {
  constructor(scene, env) {
    this.root = new THREE.Group(); this.root.name = 'city'; scene.add(this.root); this.mats = [];
    this.u = { uExpT: shared.uExpT, uT: T(0), uRaw: T(0), uFlash: T(0), uWinK: T(.24), uHaze: T(new THREE.Vector3(.011, .015, .024)), uGlow: T(new THREE.Vector3(.052, .024, .009)), uCam: T(new THREE.Vector3()), uBack: T(1) };
    const add = (geo, m, order) => { m.uniforms = this.u; const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.renderOrder = order; o.matrixAutoUpdate = false; o.userData.noSun = true; this.root.add(o); this.mats.push(m); return o; };
    // небо: тучи подсвечены городом снизу, вспышки молний
    add(new THREE.SphereGeometry(4500, 40, 20), mat(`
      void main(){ vec3 v = normalize(vW - uCam); float y = v.y; vec2 p = v.xz/(max(y, .02) + .35)*1.6 + uT*vec2(.0035, .0012); float n = h2(floor(p*3.)) *.5 + h2(floor(p*7.1))*.3 + h2(floor(p*15.3))*.2;
        float cl = .5 + .5*sin(p.x*2.3 + sin(p.y*1.7 + uT*.01)*2.)*sin(p.y*1.9 + cos(p.x*1.3)*1.6); cl = mix(cl, n, .35);
        vec3 zen = vec3(.0035, .0055, .011), hor = vec3(.012, .017, .028) + uGlow*.22; vec3 c = mix(hor, zen, smoothstep(-.02, .55, y)); c += (uGlow*.35 + vec3(.004, .006, .011))*cl*smoothstep(.7, .02, y)*smoothstep(-.15, .05, y);
        c *= 1. + uFlash*(2.5 + 5.*cl*smoothstep(.05, .6, y)); c = mix(c, uHaze + uGlow*.5, smoothstep(.02, -.12, y));
        gl_FragColor = vec4(c, 1.); ${enc} }`, { side: THREE.BackSide }), 30).userData.sky = true;
    // кольца силуэтов: чем дальше, тем ниже и туманнее
    const bands = [[680, 0, 70, 150], [1250, 1, 50, 120]];
    for (const [R, i, hmin, hrange] of bands) {
      const g = new THREE.CylinderGeometry(R, R, 520, 320, 1, true); g.translate(CX, STREET + 260, CZ);
      add(g, mat(`
        void main(){ vec2 q = vW.xz - vec2(${CX}., ${CZ}.); float a = atan(q.y, q.x), u = (a + 3.14159)*${R}.; float y = vW.y - ${STREET}.;
          float best = -1., sid = 0., l = 0., r = 0.; for (int k = 0; k < 2; k++) { float sz = k == 0 ? 34. : 57., o = float(k)*17. + ${i}.*7.; float id = floor((u + o)/sz), f = fract((u + o)/sz), gap = .06 + .18*h1(id*3.3 + sz);
            if (f < gap || f > 1. - gap*.5) continue; float hh = ${hmin}. + pow(h1(id*1.37 + sz + ${i}.), 2.2)*${hrange}. * (1. + 1.6*step(.93, h1(id*9.1 + sz))); if (hh > best) { best = hh; sid = id + sz*100.; l = (id + gap)*sz - o; r = (id + 1. - gap*.5)*sz - o; } }
          float spire = step(.88, h1(sid*4.4))*step(110., best), sx = abs(u - (l + r)*.5); if (y > best && !(spire > .5 && sx < 1.2 && y < best + 22.)) discard;
          vec2 fw = vec2(fwidth(u), fwidth(y)); vec3 c = y > best ? vec3(.008) : facade(vec2(u - l, y), sid, fw, step(.7, h1(sid*2.9)))*.6;
          c += redlight(vec2(min(u - l, r - u) - 1.2, y - best - .6), 1.4 + fw.x*1.2, sid)*.6; c += redlight(vec2(sx, y - best - 22.), 1.4 + fw.x*1.2, sid + .3)*spire*.6;
          gl_FragColor = vec4(haze(c, vW), 1.); ${enc} }`, { side: THREE.DoubleSide }), 25 - i);
    }
    // улицы внизу: кварталы 100 м, проезжая часть 20 м с разметкой и переходами, тротуары, фонари со световыми пятнами, машины с фарами
    { const g2 = new THREE.RingGeometry(1, 1500, 128, 64); g2.rotateX(-Math.PI / 2); const p2 = g2.attributes.position; for (let i = 0; i < p2.count; i++) { const x = p2.getX(i), z = p2.getZ(i), r = Math.hypot(x, z), k = Math.pow(r / 1500, 2.0) * 1500 / r; p2.setX(i, CX + x * k); p2.setZ(i, CZ + z * k); p2.setY(i, STREET); }
      add(g2, mat(`
        void main(){ vec2 p = vW.xz - vec2(${GX}., ${GZ}.), fw = vec2(fwidth(p.x), fwidth(p.y)); float fp = max(fw.x, fw.y); vec2 id = floor(p/100.), b = p - id*100.;
          // расстояния до осей улиц: вдоль x (улица по z) и вдоль z
          float ax = min(b.x, 100. - b.x), az = min(b.y, 100. - b.y); float road = max(step(ax, 10.), step(az, 10.)), walk = max(step(ax, 14.), step(az, 14.))*(1. - road), inter = step(ax, 10.)*step(az, 10.);
          float n = h2(floor(p*1.7))*.5 + h2(floor(p*.37))*.5; vec3 c = vec3(.0028, .0029, .0032)*(.8 + .4*n);
          c = mix(c, vec3(.0075, .0074, .0072)*(.85 + .3*n), walk); c += vec3(.010)*walk*smoothstep(.25 + fp, 0., abs(min(ax, az) - 10.15));   // бордюр
          // разметка: двойная жёлтая по оси, белый пунктир, зебры у перекрёстков
          float alongZ = step(ax, 10.)*(1. - inter), alongX = step(az, 10.)*(1. - inter); float mw = .14 + fp*.6;
          float yel = alongZ*smoothstep(mw, 0., abs(abs(ax) - .2)) + alongX*smoothstep(mw, 0., abs(abs(az) - .2));
          float dash = alongZ*smoothstep(mw, 0., abs(ax - 5.))*step(.5, fract(b.y/6.)) + alongX*smoothstep(mw, 0., abs(az - 5.))*step(.5, fract(b.x/6.));
          float zebra = step(ax, 10.)*step(az, 13.5)*step(10.5, az)*step(.5, fract(b.x*.9)) + step(az, 10.)*step(ax, 13.5)*step(10.5, ax)*step(.5, fract(b.y*.9));
          float fade = smoothstep(2.5, .6, fp); c += (vec3(.020, .015, .004)*yel + vec3(.016)*dash + vec3(.012)*zebra*(1. - inter))*fade;
          // фонари: столбы у бордюра через 30 м, пятна света на мокром асфальте
          vec3 sod = vec3(1., .5, .19); float pool = 0., head = 0.; for (int k = 0; k < 2; k++) { vec2 q = k == 0 ? vec2(ax - 11.5, mod(b.y + 15., 30.) - 15.) : vec2(az - 11.5, mod(b.x + 15., 30.) - 15.); float d = length(q); pool += exp(-d*d/60.)*(k == 0 ? step(az, 100.) : 1.); head += smoothstep(.6 + fp, 0., d); }
          c += sod*pool*.010*(road + walk*1.3) + sod*head*.45*smoothstep(4., .8, fp);
          // машины по полосам: тёмный кузов, белые фары в одну сторону, красные огни в другую
          vec3 car = vec3(0.); { float t = uT; for (int k = 0; k < 2; k++) { float lane = k == 0 ? 2.6 : 7.4, dir = k == 0 ? 1. : -1., sp = 9. + 4.*h1(id.x + float(k)), off = h1(id.x*3. + float(k)*7.)*40.;
              float s = mod(b.y + dir*t*sp + off, 40.) - 20.; vec2 q = vec2(ax - lane, s); float body = step(abs(q.x), .9)*step(abs(q.y), 2.3)*alongZ; c = mix(c, vec3(.004), body*fade);
              float lx = min(abs(q.x - .65), abs(q.x + .65)); car += (dir > 0. ? vec3(1., .92, .78)*1.2 : vec3(1., .05, .02)*.8)*smoothstep(.35 + fp, 0., length(vec2(lx, q.y - 2.3*dir)))*alongZ;
              float s2 = mod(b.x - dir*t*sp*1.1 + off*1.3, 46.) - 23.; vec2 q2 = vec2(az - lane, s2); float body2 = step(abs(q2.x), .9)*step(abs(q2.y), 2.3)*alongX; c = mix(c, vec3(.004), body2*fade);
              float lx2 = min(abs(q2.x - .65), abs(q2.x + .65)); car += (dir > 0. ? vec3(1., .05, .02)*.8 : vec3(1., .92, .78)*1.2)*smoothstep(.35 + fp, 0., length(vec2(lx2, q2.y + 2.3*dir)))*alongX; } }
          c += car*smoothstep(3., .7, fp) + car*.0*fp;
          // кварталы без домов: тёмные дворы и крыши низких зданий
          float blk = (1. - walk)*(1. - road); c = mix(c, vec3(.0045, .0046, .005)*(.7 + .6*h2(floor(p/7.))) + vec3(1., .7, .4)*step(.993, h2(floor(p/5.)))*.05, blk);
          gl_FragColor = vec4(haze(c, vW), 1.); ${enc} }`), 20);
    }
    // ближние дома стоят по кварталам: в каждом от одного до четырёх зданий с отступами, на крышах техника
    const boxes = [], top = []; for (let bx = -6; bx <= 6; bx++) for (let bz = -6; bz <= 6; bz++) {
      const cx = GX + bx * 100 + 50, cz = GZ + bz * 100 + 50, r = Math.hypot(cx - CX, cz - CZ); if (r > 640 || (bx === 0 && bz === 0) || (bx === 0 && bz === 3)) continue;
      const lots = rnd() < .35 ? [[0, 0, 74, 74]] : rnd() < .5 ? [[-19, 0, 36, 74], [19, 0, 36, 74]] : [[-19, -19, 36, 36], [19, -19, 36, 36], [-19, 19, 36, 36], [19, 19, 36, 36]];
      for (const [ox, oz, lw, ld] of lots) { if (rnd() < .12) continue; const w = lw - 2 - rnd() * 10, d = ld - 2 - rnd() * 10, down = Math.max(.25, 1 - r / 700), hgt = 18 + Math.pow(rnd(), 1.8) * 250 * down + rnd() * 20, s = boxes.length * 1.37 + .5, x = cx + ox, z = cz + oz;
        boxes.push({ x, z, w, d, y0: STREET, y1: STREET + hgt, s, kind: rnd() < .35 ? 1 : 0 });
        if (hgt > 90 && rnd() < .55) { const k = .55 + rnd() * .25, h2_ = 8 + rnd() * 40; boxes.push({ x, z, w: w * k, d: d * k, y0: STREET + hgt, y1: STREET + hgt + h2_, s: s + .2, kind: 1 }); }
        top.push({ x, z, w: w + .8, d: d + .8, y0: STREET + hgt - .4, y1: STREET + hgt + 1.0, s: 3 });   // парапет
        for (let k = 0; k < 1 + (rnd() * 3 | 0); k++) top.push({ x: x + (rnd() - .5) * w * .6, z: z + (rnd() - .5) * d * .6, w: 3 + rnd() * 7, d: 3 + rnd() * 6, y0: STREET + hgt, y1: STREET + hgt + 1.5 + rnd() * 4, s: 4 });
      }
    }
    const facadeFS = (glassy, top) => `
      void main(){ vec3 n = normalize(vN); vec2 fw; float s = vA.x; vec3 c;
        if (n.y > .5) { c = vec3(.006, .006, .007) + uGlow*.04; ${top} }
        else { float u = abs(n.x) > .5 ? vW.z*sign(n.x) : -vW.x*sign(n.z); vec2 p = vec2(u, vW.y - ${STREET}.); fw = vec2(fwidth(p.x), fwidth(p.y)); c = facade(p, s, fw, max(${glassy}, vA.w)); float lob = step(p.y, 6.)*step(.4, h1(s*5.1)); c = mix(c, vec3(1., .72, .45)*.08*uWinK*3., lob*.6); }
        gl_FragColor = vec4(haze(c, vW), 1.); ${enc} }`;
    const boxMat = mat(facadeFS('0.', ''), { side: THREE.FrontSide }); add(boxGeo(boxes), boxMat, 18);
    add(boxGeo(top), mat(`void main(){ vec3 n = normalize(vN); float l = .006 + .006*max(n.y, 0.); vec3 c = vec3(l, l*1.03, l*1.1) + uGlow*.03; gl_FragColor = vec4(haze(c, vW), 1.); ${enc} }`), 18);
    // огни на крышах высоких коробок: маленькие красные точки
    { const pts = []; for (const b of boxes) if (b.y1 > STREET + 120) for (const [sx, sz] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) pts.push(b.x + sx * (b.w / 2 - .5), b.y1 + .8, b.z + sz * (b.d / 2 - .5), b.s);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((v, i) => i % 4 === 3 ? [] : [v]), 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(pts.flatMap((v, i) => i % 4 === 3 ? [v, 0, 0, 0] : []), 4));
      const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: `uniform float uBack; attribute vec4 aSeed; varying float vS; varying vec3 vW; void main(){ vS = aSeed.x; vW = position; vec4 mv = viewMatrix*vec4(position, 1.); gl_Position = projectionMatrix*mv; float d = length(mv.xyz); gl_PointSize = clamp(2600./d, 2., 7.); float dn = .9996 + .00039*clamp(log(d/45.)/log(120.), 0., 1.) - .000002; gl_Position.z = (dn*2. - 1.)*gl_Position.w; }`,
        fragmentShader: HDR_DECL + GL + `varying float vS; varying vec3 vW; void main(){ vec2 q = gl_PointCoord - .5; float on = mix(1., step(.5, fract(uT*.5 + vS)), step(.5, h1(vS*3.))); float k = smoothstep(.5, .1, length(q))*on; if (k < .01) discard; gl_FragColor = vec4(vec3(1., .08, .03)*5.*k, 1.); ${enc} }`, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending });
      const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 19; this.root.add(o); this.mats.push(m); }
    // соседняя башня: стекло с полосами этажей, наверху техэтаж, парапет, будка, бак и мачта
    const nb = [{ x: N1.x, z: N1.z, w: N1.w, d: N1.d, y0: STREET, y1: N1.top - 4.2, s: 777.7, kind: 1 }, { x: N1.x, z: N1.z, w: N1.w, d: N1.d, y0: N1.top - 4.2, y1: N1.top, s: 778.1, kind: 2, noTop: true }];
    const ntop = [{ x: N1.x - 6, z: N1.z + 4, w: 8, d: 6, y0: N1.top - .3, y1: N1.top + 3.4, s: 779 }, { x: N1.x + 9, z: N1.z - 7, w: 10, d: 4, y0: N1.top - .3, y1: N1.top + 2.2, s: 780 }];
    for (const [sx, sz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) ntop.push(sz ? { x: N1.x, z: N1.z + sz * (N1.d / 2 - .2), w: N1.w, d: .4, y0: N1.top - .3, y1: N1.top + 1.25, s: 781 } : { x: N1.x + sx * (N1.w / 2 - .2), z: N1.z, w: .4, d: N1.d, y0: N1.top - .3, y1: N1.top + 1.25, s: 781 });
    add(boxGeo(nb), mat(`
      void main(){ vec3 n = normalize(vN); float u = abs(n.x) > .5 ? vW.z*sign(n.x) : -vW.x*sign(n.z), y = vW.y - ${STREET}.; vec2 p = vec2(u, y), fw = vec2(fwidth(p.x), fwidth(p.y)); vec3 c;
        if (vA.w > 1.5) { float lv = step(.5, fract(y/.35)); c = mix(vec3(.010, .011, .013), vec3(.02, .022, .025) + uGlow*.1, lv); }
        else { c = facade(p, vA.x, fw, 1.); float band = step(fract(y/3.8), .16); c = mix(c, vec3(.008, .009, .011) + uGlow*.04, band); }
        gl_FragColor = vec4(haze(c, vW), 1.); ${enc} }`), 17);
    const tops = ntop.concat([{ x: N1.x, z: N1.z, w: N1.w - .8, d: N1.d - .8, y0: N1.top - .5, y1: N1.top - .3, s: 782 }]);
    add(boxGeo(tops), mat(`void main(){ vec3 n = normalize(vN); float l = .010 + .008*max(n.y, 0.); vec3 c = vec3(l, l*1.03, l*1.12) + uGlow*.05*(1. - n.y); gl_FragColor = vec4(haze(c, vW), 1.); ${enc} }`), 16);
    { const g = new THREE.CylinderGeometry(2.2, 2.2, 4, 16); g.translate(N1.x + 9, N1.top + 4.3, N1.z + 8); const g2 = new THREE.CylinderGeometry(.12, .2, 16, 6); g2.translate(N1.x - 12, N1.top + 8, N1.z - 10);
      for (const q of [g, g2]) { const n = q.attributes.position.count; q.setAttribute('aSeed', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4)); add(q, mat(`void main(){ vec3 c = vec3(.011, .012, .014) + uGlow*.06; gl_FragColor = vec4(haze(c, vW), 1.); ${enc} }`), 16); }
      this.nbLight = new THREE.Vector3(N1.x - 12, N1.top + 16.2, N1.z - 10); }
    // наша башня ниже шести этажей: те же пролёты 1.5 м и этажи 3.6 м
    { const own = [{ x: (X0 + X1) / 2, z: (Z0 + Z1) / 2, w: X1 - X0, d: Z1 - Z0, y0: STREET, y1: -.05, s: 515.5, kind: 1, noTop: true }];
      add(boxGeo(own), mat(`
        void main(){ vec3 n = normalize(vN); float u = abs(n.x) > .5 ? vW.z : vW.x, y = vW.y; vec2 c = vec2(1.5, 3.6), f = fract(vec2(u, y)/c), id = floor(vec2(u, y)/c); float mull = step(f.x, .04), sp = step(.79, f.y);
          float lit = step(h2(id*vec2(.31, 1.) + 5.), .14)*step(.4, h2(vec2(id.y, 3.))); vec3 g = vec3(.010, .014, .020) + uGlow*.12 + vec3(1., .78, .55)*lit*.25; vec3 col = mix(g, vec3(.020, .022, .025), max(mull, sp));
          vec2 fw = vec2(fwidth(u), fwidth(y)); col = mix(col, vec3(.014, .017, .022) + uGlow*.08, smoothstep(.3, .8, fw.y/3.6)); gl_FragColor = vec4(haze(col, vW), 1.); ${enc} }`), 15); }
    // кожа фасада шести этажей снаружи: видна, когда смотришь вниз через парапет. Изнутри её нет (повёрнута наружу)
    { const own = [{ x: (X0 + X1) / 2, z: (Z0 + Z1) / 2, w: X1 - X0 + .04, d: Z1 - Z0 + .04, y0: 0, y1: ROOF - .02, s: 516, noTop: true }]; const m = mat(`
        void main(){ vec3 n = normalize(vN); float u = abs(n.x) > .5 ? vW.z : vW.x, y = vW.y; vec2 c = vec2(1.5, 3.6), f = fract(vec2(u, y)/c); float mull = step(f.x, .04), sp = step(.79, f.y); vec3 v = normalize(vW - cameraPosition), r = reflect(v, n);
          vec3 g = vec3(.008, .011, .016) + uGlow*.18*smoothstep(.2, -.4, r.y) + vec3(.02, .025, .035)*smoothstep(-.1, .6, r.y); vec3 col = mix(g, vec3(.018, .020, .023), max(mull, sp)); gl_FragColor = vec4(col, 1.); ${enc} }`);
      const o = add(boxGeo(own), m, 1); m.uniforms = { ...this.u, uBack: T(0) }; this.skin = o; }
    this.flashT = 25 + rnd() * 30; this.flash = 0; this.env = env; this.baseSky = env.sky.slice();
  }
  enter(game) { this.game = game; if (!this.cube) this.capture(game.post.r ?? game.post.renderer ?? null); }
  // куб-карта для луж: один раз, только небо и город, в линейных значениях без экспозиции
  capture(renderer) {
    renderer ??= this.game?.post?.renderer; if (!renderer) return; const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.CubeCamera(1, 6000, rt);
    cam.position.set(CX, ROOF + .3, CZ); const sc = new THREE.Scene(), kids = [...this.root.children]; for (const k of kids) if (k !== this.skin) sc.add(k); this.u.uRaw.value = 1; this.u.uCam.value.copy(cam.position);
    const was = renderer.getRenderTarget(); cam.update(renderer, sc); renderer.setRenderTarget(was); this.u.uRaw.value = 0; for (const k of kids) this.root.add(k);
    this.cube = rt.texture; shared.uCube.value = this.cube; shared.uCubeP.value.set(1, ROOF - .05, 2.6, 0);
  }
  update(dt, game) {
    const u = this.u; u.uT.value = (u.uT.value + dt) % 3600; u.uCam.value.copy(game.player.eye); shared.uCubeP.value.x = this.cube ? 1 : 0;
    // молния: вспышка неба, свет в окна через канал неба, гром с задержкой
    this.flashT -= dt; if (this.flashT < 0) { this.flashT = 18 + rnd() * 45; this.flash = 1; this.fk = .6 + rnd() * .6; game.audio.play('thunder', null, .55 + rnd() * .45, { lp: game.inside ? 900 : 9000, exact: true, keep: true, delay: .6 + rnd() * 2.2 }); }
    const f = this.flash > 0 ? Math.max(0, this.flash) * (Math.sin(this.flash * 40) > -.2 ? 1 : .25) * this.fk : 0; this.flash -= dt * 2.2; u.uFlash.value = f;
    const s = this.env.sky; for (let i = 0; i < 3; i++) s[i] = this.baseSky[i] * (1 + f * 9);
  }
}
