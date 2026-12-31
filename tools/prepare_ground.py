#!/usr/bin/env python3
"""Дополнительные текстуры земли и коры (Poly Haven CC0, LOLIPOP CC BY 4.0) из пакета com.mavrodiev.asset-library.
<имя>_c.webp: цвет; <имя>_n.webp: R,G нормаль, B шероховатость; ground_h.webp: высоты R грязь, G листва с травой, B гравий.
Запуск: prepare_ground.py <папка пакета> <папка assets/tex>"""
import sys, cv2, numpy as np
SRC, OUT = sys.argv[1], sys.argv[2]
PH = SRC + '/Textures/PolyHaven/'
def save(name, col, nor, rough, size, sat=1., gain=1., q=(78, 80)):
    f = lambda im: cv2.resize(im, size, interpolation=cv2.INTER_AREA); col, nor, rough = f(col).astype(np.float32), f(nor), f(rough)
    g = col @ np.array([.114, .587, .299], np.float32); col = np.clip((g[..., None] * (1 - sat) + col * sat) * gain, 0, 255).astype(np.uint8)
    cv2.imwrite(f'{OUT}/{name}_c.webp', col, [cv2.IMWRITE_WEBP_QUALITY, q[0]]); cv2.imwrite(f'{OUT}/{name}_n.webp', np.dstack([rough, nor[..., 1], nor[..., 2]]), [cv2.IMWRITE_WEBP_QUALITY, q[1]]); print(name, [round(float(x)) for x in col.reshape(-1, 3).mean(0)[::-1]])
def ph(n): d = f'{PH}{n}/{n}_'; m = cv2.imread(d + 'mask_1k.png', -1); return cv2.imread(d + 'diff_1k.jpg'), cv2.imread(d + 'nor_gl_1k.jpg'), 255 - m[..., 3], m
H = []
for name, n, size, sat, gain in [('leafy', 'leafy_grass', 1024, .85, .82), ('gravel', 'rocky_trail', 1024, .45, .80), ('forest', 'forrest_ground_01', 512, .8, .85), ('mossy', 'mossy_rock', 512, .8, .8)]:
    c, nn, r, m = ph(n); save(name, c, nn, r, (size, size), sat, gain)
d = PH + 'concrete_pavement_02/concrete_pavement_02_'; save('pave', cv2.imread(d + 'diff_1k.jpg'), cv2.imread(d + 'nor_gl_1k.jpg'), 255 - cv2.imread(d + 'MetallicSmoothness.png', -1)[..., 3], (512, 512), .5, .85)
b = SRC + '/Plants/Oak/T_Oak-Bark_'; c = cv2.imread(b + 'Color.jpg'); save('oakbark', c, cv2.imread(b + 'Normal.jpg'), np.full(c.shape[:2], 225, np.uint8), (512, 1024), .7, 1.15)
norm = lambda x: np.clip((x.astype(np.float32) - np.percentile(x, 1)) / (np.percentile(x, 99.5) - np.percentile(x, 1)) * 255, 0, 255).astype(np.uint8)
h = [norm(ph(n)[3][..., 0]) for n in ('brown_mud_leaves_01', 'leafy_grass', 'rocky_trail')]; cv2.imwrite(OUT + '/ground_h.webp', np.dstack([h[2], h[1], h[0]]), [cv2.IMWRITE_WEBP_QUALITY, 80])
