#!/usr/bin/env python3
"""Растения: сжимает модели из conv.py и собирает слои текстур. Источник: LOLIPOP (CC BY 4.0) из пакета com.mavrodiev.asset-library; опавшие листья нарисованы здесь.
Запуск: prepare.py <папка с json из conv.py> <папка Plants> <assets/flora> <assets/tex/detail.webp>"""
import sys, json, struct, cv2, numpy as np
J, PL, OUT, DET = sys.argv[1:5]
LAYER = {'oak': 0, 'pine': 1, 'bush': 2, 'grass': 3, 'tall': 4, 'mix': 5}
# модель: файл, имя сетки, {материал: слой или 'bark'}
M = {}
for sp, f, bill in [('oak', 'Oak-Medium', (0, 0, 512)), ('pine', 'Pine-Medium', (512, 0, 512)), ('bush', 'Bush-Medium', (0, 512, 256))]:
    for l in range(4): M[f'{sp}{l}'] = (f, f'{f}_LOD{l}', lambda m, sp=sp, l=l, b=bill: ('mix', b) if l == 3 else ('bark', None) if 'ark' in m else (sp, None))
M |= {'tuft': ('Grass', 'Grass-Tuft', lambda m: ('grass', None)), 'dry': ('Grass', 'Grass-Tuft-Dry', lambda m: ('grass', None)), 'tall': ('Grass', 'Grass-Tall', lambda m: ('tall', None)), 'dandelion': ('Dandelion', 'Dandelion', lambda m: ('mix', (256, 512, 256)))}
head, blob = {}, b''
def put(a):
    global blob
    while len(blob) % 4: blob += b'\0'
    o = len(blob); blob += a.tobytes(); return [o, len(a.reshape(-1))]
for k, (f, n, lay) in M.items():
    m = next(q for q in json.load(open(f'{J}/{f}.json')) if q['name'] == n); parts = []
    for g in m['geo']:
        P, N, U, I = (np.array(g[c], np.float32) for c in 'pnui'); P = P.reshape(-1, 3); N = N.reshape(-1, 3); U = U.reshape(-1, 2).copy(); l, b = lay(g['mat'])
        if b: U = np.clip(U, 0, 1); U[:, 0] = (b[0] + U[:, 0] * b[2]) / 1024; U[:, 1] = 1 - (b[1] + (1 - U[:, 1]) * b[2]) / 1024
        lo, hi = U.min(0), U.max(0); s = np.maximum(hi - lo, 1e-6); mx = float(np.abs(P).max())
        parts.append({'l': -1 if l == 'bark' else LAYER[l], 'ps': mx, 'uo': lo.tolist(), 'us': s.tolist(), 'p': put(np.round(P / mx * 32767).astype(np.int16)), 'n': put(np.round(N * 127).astype(np.int8)), 'u': put(np.round((U - lo) / s * 65535).astype(np.uint16)), 'i': put(I.astype(np.uint16))})
    head[k] = parts; print(k, [(p['l'], p['p'][1] // 3, p['i'][1] // 3) for p in parts])
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4); open(OUT + '/flora.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob); print('flora.bin', (len(h) + len(blob)) // 1024, 'КБ')
# слои: цвет растекается под прозрачные места, иначе вокруг листьев тёмная кайма
def bleed(im):
    a = im[..., 3:].astype(np.float32) / 255; c = im[..., :3].astype(np.float32) * a; acc, w = c.copy(), a.copy()
    out, ow = c.copy(), a.copy()
    for s in (2, 4, 8, 16, 32, 64):
        k = (s * 2 + 1, s * 2 + 1); bc, bw = cv2.blur(acc, k), cv2.blur(w, k); bw = bw[..., None] if bw.ndim == 2 else bw; f = np.where(ow > .02, 0, 1) * (bw > .002); out = np.where(f > 0, bc, out); ow = np.where(f > 0, bw, ow)
    avg = c.sum((0, 1)) / a.sum(); col = np.where(ow > .002, out / np.maximum(ow, 1e-4), avg); return np.dstack([np.clip(col, 0, 255), im[..., 3]]).astype(np.uint8)
def rd(p, n):
    i = cv2.imread(f'{PL}/{p}', -1); a = i[..., 3:].astype(np.float32) / 255; pm = np.dstack([i[..., :3] * a, i[..., 3]]).astype(np.float32)   # уменьшаем с учётом прозрачности
    pm = cv2.resize(pm, (n, n), interpolation=cv2.INTER_AREA); al = pm[..., 3:] / 255; return np.dstack([np.where(al > .01, pm[..., :3] / np.maximum(al, .01), 0), pm[..., 3]]).clip(0, 255).astype(np.uint8)
def leaf(n, kind, r):
    y, x = np.mgrid[0:n * 4, 0:n * 4].astype(np.float32); x = (x + .5) / (n * 2) - 1; y = 1 - (y + .5) / (n * 2); t = np.clip((y + .82) / 1.66, 0, 1)   # черешок внизу
    if kind == 0: w = .46 * np.sin(np.pi * t ** .8) ** .8 * (1 + .30 * np.sin(t * 27 + r.uniform(0, 6)))       # дуб: лопасти
    elif kind == 1: w = .44 * np.sin(np.pi * t ** .62) ** 1.1 * (1 + .035 * np.sin(t * 95))                     # берёза: мелкие зубцы
    else: w = .33 * np.sin(np.pi * t ** .9) ** .9                                                            # ива, ясень
    bend = r.uniform(-.12, .12) * (t - .5) ** 2 * 4; X = x - bend; a = (np.abs(X) < w) & (t > .06) & (t < 1) | (np.abs(X) < .014) & (y > -.97) & (t <= .08)
    vein = np.exp(-(X / .016) ** 2) + .7 * np.exp(-((np.modf((t * 9 - np.abs(X) * 5.0) + 10)[0] - .5) / .07) ** 2) * (np.abs(X) > .02); base = np.array([[.62, .40, .13], [.55, .25, .08], [.42, .25, .12], [.66, .52, .18]][r.integers(4)]); nz = cv2.resize(r.uniform(0, 1, (12, 12)).astype(np.float32), (n * 4, n * 4), interpolation=cv2.INTER_CUBIC)
    c = base[None, None] * (.72 + .5 * nz)[..., None] * (1 + .28 * np.clip(vein, 0, 1))[..., None]; ed = np.clip((np.abs(X) / np.maximum(w, .01) - .72) / .28, 0, 1); c = c * (1 - .38 * ed * nz)[..., None]
    spot = cv2.resize(r.uniform(0, 1, (40, 40)).astype(np.float32), (n * 4, n * 4), interpolation=cv2.INTER_CUBIC) > .93; c = np.where(spot[..., None], c * .45, c); im = np.dstack([c[..., ::-1] ** (1 / 1.25) * 255, a * 255.]).clip(0, 255).astype(np.float32); al = im[..., 3:] / 255
    pm = cv2.resize(np.dstack([im[..., :3] * al, im[..., 3]]), (n, n), interpolation=cv2.INTER_AREA); A = pm[..., 3:] / 255; return np.dstack([np.where(A > .01, pm[..., :3] / np.maximum(A, .01), 0), pm[..., 3]]).astype(np.uint8)
mix = np.zeros((1024, 1024, 4), np.uint8); mix[0:512, 0:512] = rd('Oak/T_Oak-Medium-Billboard_Color.png', 512); mix[0:512, 512:] = rd('Pine/T_Pine-Medium-Billboard_Color.png', 512); mix[512:768, 0:256] = rd('Bush/T_Bush-Medium-Billboard_Color.png', 256); mix[512:768, 256:512] = rd('Dandelion/T_Dandelion_Color.png', 256)
r = np.random.default_rng(5)
for i in range(8): x, y = 512 + i % 4 * 128, 512 + i // 4 * 128; mix[y + 4:y + 124, x + 4:x + 124] = leaf(120, [0, 0, 1, 2, 0, 1, 1, 2][i], r)
L = [rd('Oak/T_Oak-Leaves_Color.png', 1024), rd('Pine/T_Pine-Needles_Color.png', 1024), rd('Bush/T_Bush-Leaves_Color.png', 1024), rd('Grass/T_Grass_Color.png', 1024), rd('Grass/T_Grass-Tall_Color.png', 1024), mix]
for i, im in enumerate(L): im = bleed(im); cv2.imwrite(f'{OUT}/f{i}.webp', im, [cv2.IMWRITE_WEBP_QUALITY, 82]); print(f'f{i}', np.round((im[..., 3] > 127).mean(), 3))
# маска двора: где земля заросла, где лужа. Та же формула, что в YARD_MAIN (js/level/ground.js). Шаг 15 см
d = cv2.imread(DET)[..., ::-1].astype(np.float32) / 255; mips = [d]
for _ in range(6): mips.append(cv2.resize(mips[-1], None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA))
mips = [cv2.flip(q, 0) for q in mips]   # v идёт снизу вверх
def tx(u, v, l=2): q = mips[l]; n = q.shape[0]; x, y = (u % 1) * n - .5, (v % 1) * n - .5; return cv2.remap(np.pad(q, ((1, 1), (1, 1), (0, 0)), mode='wrap'), (x + 1).astype(np.float32), (y + 1).astype(np.float32), cv2.INTER_LINEAR)
W, H = 248, 200; X, Z = np.meshgrid(-9.4 + (np.arange(W) + .5) * .15, -7.4 + (np.arange(H) + .5) * .15); T = lambda s, o=0, l=2: tx(X * s + o, Z * s + o, l)[..., 2]
n1, n2, n3, n4 = T(.029, .11, 3), T(.093, .3), T(.41), T(1.7, .6, 1); hx, hz = np.maximum(-.3 - X, X - 18.3), np.maximum(-.3 - Z, Z - 12.3); wall = np.maximum(np.maximum(hx, hz), 0); fence = np.maximum(np.minimum(np.minimum(X + 9.3, 27.3 - X), np.minimum(Z + 7.4, 22.4 - Z)), 0); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
path = ss(.7, 2., np.abs(X - 9.1) + (Z < 12.4) * 3.); tree = sum(np.exp(-np.hypot(X - a, Z - b) * .9) for a, b in [(-3, 17), (20.5, 21), (24, 14), (-6, 9)]); edge = np.exp(-wall * 1.7) * .55 + np.exp(-fence * .42) * 1.05 + tree * 1.1; big = n1 * .62 + n2 * .28 + n3 * .10
grs = np.clip((big - .52) * 4.2 + edge - .10 + (n4 - .5) * .5, 0, 1) * path; mud = np.clip((T(.041, .57, 3) * .6 + n2 * .4 - .49) * 5 + edge * .9 + .12 + (n4 - .5) * .4, 0, 1) * path; basin = T(.047, .19, 5) * .62 + T(.131, .7, 4) * .38 + np.exp(-wall * 2.2) * .05 + (1 - path) * .02; pud = np.clip((.474 - basin) / .02 + .5, 0, 1); inside = (hx < .0) & (hz < .0)
o = np.dstack([np.where(inside, 0, grs), np.where(inside, 0, mud), pud]); (o * 255).astype(np.uint8).tofile(OUT + '/yard.bin'); print('маска: трава', grs[~inside].mean().round(3), 'грязь', mud[~inside].mean().round(3), 'лужи в дождь', (pud[~inside] > .5).mean().round(3), 'в сухую', (basin[~inside] < .418).mean().round(3)); cv2.imwrite('/tmp/gt/mask.png', cv2.resize((o[::-1] * 255).astype(np.uint8), None, fx=4, fy=4, interpolation=0))
