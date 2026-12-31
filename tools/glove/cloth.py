# РУКАВ: ткань, посчитанная физикой (XPBD, сетка из нитей с изгибом, столкновения с рукой и сама с собой) при трёх углах локтя.
# Система предплечья: начало в локте, Y к запястью, Z нормаль плоскости локтя, X наружу. Миллиметры. Результат: три формы одной сетки.
import numpy as np, numba as nb, os, sys, time, trimesh
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cache/'); L1, L2 = 253.65, 266.35; NA, NL = 100, 148; END = 50.; ANG = [10, 50, 95]
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
T = L1 + L2 - END; tj = np.linspace(20, T, NL)   # путь вдоль руки от плеча
Rs = np.interp(tj, [0, 120, 200, L1, L1 + 60, L1 + 130, T - 62, T - 48, T], [58, 56.5, 55.5, 54, 53, 49.5, 43.5, 35.6, 34.6]); EXC = np.interp(tj, [0, 150, L1 - 40, L1 + 60, T - 60, T - 45, T], [1.03, 1.05, 1.10, 1.10, 1.11, 1.0, 1.0])
arm_y = np.array([0, 25, 70, 130, 190, 230, 270.]); arm_r = np.array([39, 41, 41.5, 38, 32, 28.5, 28.]); up_y = np.array([0, 60, 140, 200, 254.]); up_r = np.array([47, 46, 44, 41, 39.])
@nb.njit(fastmath=True)
def pair(P, IM, i, j, L, a, lo):  # расстояние между точками; lo: держать только от сжатия
    d0 = P[i, 0] - P[j, 0]; d1 = P[i, 1] - P[j, 1]; d2 = P[i, 2] - P[j, 2]; l = np.sqrt(d0 * d0 + d1 * d1 + d2 * d2) + 1e-9; C = l - L
    if lo and C > 0: return
    w = IM[i] + IM[j]
    if w == 0: return
    s = C / (w + a) / l; a1 = s * IM[i]; a2 = s * IM[j]; P[i, 0] -= d0 * a1; P[i, 1] -= d1 * a1; P[i, 2] -= d2 * a1; P[j, 0] += d0 * a2; P[j, 1] += d1 * a2; P[j, 2] += d2 * a2
@nb.njit(fastmath=True)
def solve(P, IM, NA, NL, La, Ll, Ld, B2a, B2l, B5l, ks, kb, kb5, kl, it):
    for _ in range(it):
        for j in range(NL):
            for i in range(NA):
                k = j * NA + i; r = j * NA + (i + 1) % NA; pair(P, IM, k, r, La[j], .02, False)
                if j < NL - 1: pair(P, IM, k, k + NA, Ll[j], .02, False); q = (j + 1) * NA + (i + 1) % NA; pair(P, IM, k, q, Ld[j], ks, False); pair(P, IM, r, k + NA, Ld[j], ks, False)
        for j in range(NL):
            for i in range(NA):
                k = j * NA + i; pair(P, IM, k, j * NA + (i + 2) % NA, B2a[j], kb, False); pair(P, IM, k, j * NA + (i + 5) % NA, B2a[j] * 2.42, kb5 * 2, False)
                if j < NL - 2: pair(P, IM, k, k + 2 * NA, B2l[j], kl, False)
                if j < NL - 5: pair(P, IM, k, k + 5 * NA, B5l[j], kb5, False)
@nb.njit(fastmath=True)
def collide(P, X, IM, ca, sa, L1, ay, ar, uy, ur, NA, fr):  # рука: предплечье по Y, плечо повёрнуто; к запястью сечение овальное
    for k in range(len(P)):
        if IM[k] == 0: continue
        x, y, z = P[k]; e = min(max((y - 150) / 80, 0), 1); c, s = .574, .819; u = x * c + z * s; w = -x * s + z * c   # u: тыл кисти, w: поперёк
        if y > -5:
            r = np.interp(y, ay, ar) + 1.5; ku = 1 + .22 * e; kw = 1 + .02 * e; d = np.sqrt((u * ku) ** 2 + (w * kw) ** 2)
            if d < r and d > 1e-6: f = r / d; u *= f; w *= f; P[k, 0] = u * c - w * s; P[k, 2] = u * s + w * c; [_f(P, X, k, q, fr) for q in range(3)]
        x, y, z = P[k]; t = -(x * sa + y * ca); px = x + t * sa; py = y + t * ca   # вдоль плеча от локтя назад
        if t > -5:
            r = np.interp(L1 - t, uy, ur) + 1.5; d = np.sqrt(px * px + py * py + z * z)
            if d < r and d > 1e-6: f = r / d - 1; P[k, 0] += px * f; P[k, 1] += py * f; P[k, 2] += z * f; [_f(P, X, k, q, fr) for q in range(3)]
        x, y, z = P[k]; d = np.sqrt(x * x + y * y + z * z); r = 39.
        if d < r: f = r / d; P[k, 0] *= f; P[k, 1] *= f; P[k, 2] *= f
@nb.njit(fastmath=True)
def _f(P, X, k, q, fr): X[k, q] += (P[k, q] - X[k, q]) * fr; return 0
@nb.njit(fastmath=True)
def selfc(P, IM, NA, NL, D):  # ткань не проходит сквозь себя: сетка клеток
    lo = np.array([P[:, 0].min(), P[:, 1].min(), P[:, 2].min()]); n0 = int((P[:, 0].max() - lo[0]) / D) + 2; n1 = int((P[:, 1].max() - lo[1]) / D) + 2; n2 = int((P[:, 2].max() - lo[2]) / D) + 2; H = np.full(n0 * n1 * n2, -1, np.int32); nx = np.full(len(P), -1, np.int32); c = np.zeros((len(P), 3), np.int32)
    for k in range(len(P)): c[k, 0] = int((P[k, 0] - lo[0]) / D); c[k, 1] = int((P[k, 1] - lo[1]) / D); c[k, 2] = int((P[k, 2] - lo[2]) / D); h = (c[k, 0] * n1 + c[k, 1]) * n2 + c[k, 2]; nx[k] = H[h]; H[h] = k
    for k in range(len(P)):
        i, j = k % NA, k // NA
        for a in range(max(0, c[k, 0] - 1), min(n0, c[k, 0] + 2)):
            for b in range(max(0, c[k, 1] - 1), min(n1, c[k, 1] + 2)):
                for d in range(max(0, c[k, 2] - 1), min(n2, c[k, 2] + 2)):
                    q = H[(a * n1 + b) * n2 + d]
                    while q >= 0:
                        if q > k:
                            di = abs(q % NA - i); di = min(di, NA - di); dj = abs(q // NA - j)
                            if di > 1 or dj > 1:
                                x = P[k] - P[q]; l = np.sqrt(x[0] ** 2 + x[1] ** 2 + x[2] ** 2) + 1e-9
                                if l < D: w = IM[k] + IM[q]; s = (D - l) / l / (w + 1e-9) * .8; P[k] += x * s * IM[k]; P[q] -= x * s * IM[q]
                        q = nx[q]
def run(seed=3, twist=16., out='cloth', kb=1.6, kl=1.6, kb5=6., ks=1.2):
    rg = np.random.default_rng(seed); ph = np.arange(NA) / NA * 2 * np.pi; dt = np.diff(tj); La = 2 * np.pi * Rs / NA; Ll = dt * (EXC[1:] + EXC[:-1]) / 2; dR = np.diff(Rs); Ld = np.sqrt(((La[1:] + La[:-1]) / 2) ** 2 + Ll ** 2); B2a = 2 * Rs * np.sin(2 * np.pi / NA); B2l = Ll[:-1] + Ll[1:]; B5l = np.array([Ll[j:j + 5].sum() for j in range(NL - 5)]); IM = np.ones(NL * NA)
    th = np.radians(ANG[0]); ts = np.clip((tj - (L1 - 45)) / (T - 48 - L1 + 45), 0, 1)
    def rest(th):  # закреплённые кольца: плечо и манжета
        out = {}; sa, ca = np.sin(th), np.cos(th); u1 = np.array([sa, ca, 0]); x1 = np.array([ca, -sa, 0])   # x1 = u1 × n
        out['top'] = (-u1 * (L1 - tj[0]))[None] + Rs[0] * (np.cos(ph)[:, None] * x1 + np.sin(ph)[:, None] * np.array([0, 0, 1.])); return out, u1, x1
    r, u1, x1 = rest(th); P = np.zeros((NL * NA, 3))
    for j in range(NL):
        t = tj[j]; dirs = np.cos(ph)[:, None], np.sin(ph)[:, None]; o, x = ((-u1 * (L1 - t)), x1) if t < L1 else (np.array([0, t - L1, 0]), np.array([1., 0, 0])); P[j * NA:(j + 1) * NA] = o + Rs[j] * (dirs[0] * x + dirs[1] * np.array([0, 0, 1.]))
    # манжета: овал запястья, повёрнутый на twist, как тянет рукав кисть
    c, s = .574, .819; pin = np.where(tj >= T - 47)[0]; 
    for j in pin:
        a = ph + np.radians(twist) - np.radians(55); k = 1; ru, rw = Rs[j] * .88, Rs[j] * 1.07; u, w = ru * np.cos(a), rw * np.sin(a); P[j * NA:(j + 1) * NA] = np.stack([u * c - w * s, np.full(NA, tj[j] - L1), u * s + w * c], -1); IM[j * NA:(j + 1) * NA] = 0
    IM[:NA] = 0; fr = P.copy(); nz = rg.normal(size=(NL, NA)); from scipy.ndimage import gaussian_filter; nz = gaussian_filter(nz, 3.5, mode=('nearest', 'wrap')); nz /= nz.std(); free = np.repeat(np.arange(NL), NA); ctr = np.zeros_like(P)
    for j in range(NL): ctr[j * NA:(j + 1) * NA] = P[j * NA:(j + 1) * NA].mean(0)
    n = P - ctr; n /= np.linalg.norm(n, axis=1, keepdims=True); P += n * (nz.ravel() * 2.2 * IM)[:, None]; X = P.copy(); res = []; t0 = time.time()
    def step(P, X, th, damp, it, fr_):
        V = (P - X) * damp; vm = np.linalg.norm(V, axis=1).max(); V *= min(1, 3 / max(vm, 1e-9)); X[:] = P; P = P + V * IM[:, None]
        solve(P, IM, NA, NL, La, Ll, Ld, B2a, B2l, B5l, ks, kb, kb5, kl, it); collide(P, X, IM, np.cos(th), np.sin(th), L1, arm_y, arm_r, up_y, up_r, NA, fr_); selfc(P, IM, NA, NL, 3.3); return P
    for ai, ang in enumerate(ANG):
        th1 = np.radians(ang); n_ = 0 if ai == 0 else 260; a0 = th
        for q in range(n_):
            nt = a0 + (th1 - a0) * (q + 1) / n_; d = nt - th; th = nt; w = S(L1 + 32, L1 - 32, tj)[free] * -d; cs, sn = np.cos(w), np.sin(w); x, y = P[:, 0].copy(), P[:, 1].copy(); P[:, 0] = x * cs - y * sn; P[:, 1] = x * sn + y * cs; x, y = X[:, 0].copy(), X[:, 1].copy(); X[:, 0] = x * cs - y * sn; X[:, 1] = x * sn + y * cs; r, _, _ = rest(th); P[:NA] = r['top']; X[:NA] = r['top']; P = step(P, X, th, .6, 12, .35)
        for q in range(420 if ai == 0 else 240): P = step(P, X, th, .80 if q < 120 else .5, 14, .25)
        res.append(P.copy()); print(ang, '%.1f c' % (time.time() - t0), np.isnan(P).sum(), flush=True)
    np.savez(W + out + '.npz', P=np.array(res), tj=tj, Rs=Rs, ph=ph, La=La, Ll=Ll); return res
def faces():
    f = []
    for j in range(NL - 1):
        for i in range(NA): a, b = j * NA + i, j * NA + (i + 1) % NA; f += [[a, b, b + NA], [a, b + NA, a + NA]]
    return np.array(f)
if __name__ == '__main__': os.makedirs(W, exist_ok=True); run()
