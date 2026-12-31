# Пятна на полу: рыжая клякса становится бурым засохшим потёком, чёрная получает край, как у высохшей лужи.
# python3 tools/stains.py assets/tex/dirt.webp   (правит клетки 5 и 7 атласа 4x4, повторный запуск ничего не меняет)
import sys, numpy as np
from PIL import Image
import cv2
f = sys.argv[1]; a = np.asarray(Image.open(f).convert('RGBA')).astype(np.float32); s = a.shape[0] // 4; rng = np.random.default_rng(5)
def noise(n, oct=5):
    o = np.zeros((n, n), np.float32); k = 1.
    for i in range(oct): m = 4 << i; o += cv2.resize(rng.random((m, m)).astype(np.float32), (n, n), interpolation=cv2.INTER_CUBIC) * k; k *= .55
    o -= o.min(); return o / o.max()
c = a[s:2 * s, s:2 * s]
if c[..., 0][c[..., 3] > 60].mean() > 95:   # ещё рыжая
    al = c[..., 3] / 255; al = cv2.GaussianBlur(al, (0, 0), s / 170); n = noise(s); c[..., :3] = np.array([58, 42, 32], np.float32) * (.75 + .5 * n[..., None]); c[..., 3] = 255 * np.clip(al * (.35 + .55 * n), 0, .8)
    d = a[s:2 * s, 3 * s:4 * s]; m = (d[..., 3] > 110).astype(np.uint8); dt = cv2.distanceTransform(m, cv2.DIST_L2, 5) / s; n, n2 = noise(s), noise(s); rim = np.exp(-((dt - .004) / (.006 + .016 * n2)) ** 2) * (.25 + .75 * n2); body = np.clip(dt / .03, 0, 1) * np.clip(.10 + .85 * n - .55 * np.clip(dt / .2, 0, 1) * n2, .10, .75)
    d[..., :3] = np.array([40, 33, 28], np.float32) * (.8 + .4 * n[..., None]); d[..., 3] = 255 * np.clip(cv2.GaussianBlur((body + .30 * rim) * m, (0, 0), s / 200), 0, .92)
    Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA').save(f, quality=90, method=6); print('готово')
else: print('уже исправлено')
