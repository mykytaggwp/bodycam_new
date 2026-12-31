# ПЕРЧАТКА, шаг 3: жёсткие детали отдельной геометрией: литая накладка на костяшках, ремешок с язычком и пряжкой, часы.
# Каждая деталь: v, f, q (развёрнутые координаты в мм для рельефа и строчек), kind.
import numpy as np, trimesh
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d
from base import S, nrm, J, FN
from detail import SPINE, MCP, g, noise, fbm, TPR, RIB, FAB, LEA
KIND = {'glove': 0, 'guard': 1, 'strap': 2, 'tab': 3, 'buckle': 4, 'case': 5, 'band': 6, 'glass': 7, 'clasp': 8}
def grid(nu, nv, loop=False):
    f = []
    for i in range(nu if loop else nu - 1):
        for j in range(nv - 1): a, b = i * nv + j, ((i + 1) % nu) * nv + j; f += [[a, b, b + 1], [a, b + 1, a + 1]]
    return np.array(f, np.int32)
def fix(v, f, c):  # наружу от точки c
    t = v[f]; n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); return f if ((t.mean(1) - c) * n).sum() > 0 else f[:, ::-1]
class Surf:
    def __init__(o, v, f, n):
        from trimesh.ray.ray_pyembree import RayMeshIntersector; o.v, o.f, o.n = v, f, n; o.R = RayMeshIntersector(trimesh.Trimesh(v, f, process=False))
    def hit(o, a, d):
        t, r, l = o.R.intersects_id(a, d, multiple_hits=False, return_locations=True); P = np.full((len(a), 3), np.nan); N = P.copy(); P[r] = l; b = trimesh.triangles.points_to_barycentric(o.v[o.f[t]], l); N[r] = nrm((o.n[o.f[t]] * b[..., None]).sum(1)); return P, N

def guard(sf):
    sp = np.array(SPINE, float); L = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(sp, axis=0).T))]); cs = CubicSpline(L, sp); T = L[-1]; ui = L[1:5]
    D = np.array([-J[f + '-finger-phalanx-proximal'][:3, 2][[0, 2]] for f in FN[1:]]); D = np.array([D[0], *D, D[-1]]); D = nrm(D); dc = CubicSpline(L, gaussian_filter1d(D, .6, axis=0, mode='nearest'))
    e = 1.5; ed = [0, .012, .03, .055, .085]; us = np.unique(np.concatenate([ed, np.linspace(.115, .885, 41), 1 - np.array(ed)])); vs = np.unique(np.concatenate([[0, .012, .035, .07, .115], np.linspace(.17, .83, 13), 1 - np.array([0, .012, .035, .07, .115])]))
    U, Vv = np.meshgrid(-e + us * (T + 2 * e), vs * 2 - 1, indexing='ij'); hl = np.interp(U, [0, T * .4, T], [12.8, 13.0, 10.6]); k = np.clip(np.minimum(U + e, T + e - U) / 7., 0, 1); hl = hl * (.74 + .26 * np.sqrt(1 - (1 - k) ** 2)); V = Vv * hl
    P = cs(U.ravel()); d = nrm(dc(U.ravel())); q = P + d * (V.ravel() - 0.5)[:, None]; a = np.stack([q[:, 0], np.full(len(q), 60.), q[:, 1]], -1); X, N = sf.hit(a, np.repeat([[0, -1., 0]], len(a), 0)); Ng = N.reshape(*U.shape, 3)
    for ax in (0, 1): Ng = gaussian_filter1d(Ng, 2.0, axis=ax, mode='nearest')
    N = nrm(Ng.reshape(-1, 3)); Xg = X.reshape(*U.shape, 3); Y = gaussian_filter1d(gaussian_filter1d(Xg[..., 1], 1.6, axis=0, mode='nearest'), 1.2, axis=1, mode='nearest'); Xg[..., 1] = np.maximum(Y, Xg[..., 1] * .5 + Y * .5); X = Xg.reshape(-1, 3)
    u, v = U.ravel(), V.ravel(); H = hl.ravel(); ex = np.minimum(u + e, T + e - u); ev = H - np.abs(v); sd = np.minimum(ex, ev); b = np.clip(sd / 2.3, 0, 1); h = np.where(sd < 1e-6, -4.2, -1.2) + 3.6 * np.sqrt(np.clip(1 - (1 - b) ** 2, 0, 1)); dm = np.zeros(len(u))
    for i, c in enumerate(ui): w = [7.6, 8.0, 7.6, 6.8][i]; t = ((np.abs(u - c) / w) ** 3.2 + (np.abs(v + .4) / (H * .80)) ** 3.2) ** (1 / 3.2); dm = np.maximum(dm, S(1.06, .60, t) * (3.0 - .35 * (i == 3)) * (1 - .10 * np.clip(t, 0, 1) ** 2) + 0)
    h += dm; Q = np.stack([u, v, sd], -1); vv = X + N * h[:, None]; f = grid(len(us), len(vs)); return dict(v=vv, f=fix(vv, f, vv.mean(0) - [0, 12, 0]), q=Q, kind='guard', extra=dict(ui=ui, H=H))

AX = np.array([-.8, -.2]); WA = 38   # часы повёрнуты к большому пальцу: так циферблат виден бойцу в работе
def radial(sf, th, z):  # радиус манжеты под углом th на глубине z
    d = np.stack([-np.cos(th), -np.sin(th), 0 * th], -1); a = np.stack([AX[0] + 70 * np.cos(th), AX[1] + 70 * np.sin(th), z], -1); X, N = sf.hit(a, d); return np.hypot(X[:, 0] - AX[0], X[:, 1] - AX[1])
def loop_R(sf, z0, z1, n=180):
    th = np.linspace(0, 2 * np.pi, n, endpoint=False); R = np.stack([radial(sf, th, np.full(n, z)) for z in np.linspace(z0, z1, 5)]); zz = np.linspace(z0, z1, 5); A = np.polyfit(zz - zz.mean(), R, 1); off = (R - (A[0] * (zz - zz.mean())[:, None] + A[1])).max(0); m = gaussian_filter1d(A[1] + off, 4, mode='wrap'); s = gaussian_filter1d(A[0], 6, mode='wrap'); zc = zz.mean()
    return lambda t, z: np.interp(t % (2 * np.pi), np.append(th, 2 * np.pi), np.append(m, m[0])) + np.interp(t % (2 * np.pi), np.append(th, 2 * np.pi), np.append(s, s[0])) * (z - zc)
def ring(R, zc, prof, th, loop=True, wsc=None, hsc=None):  # лента вокруг запястья: профиль [(z, высота)]
    n = len(th); pr = np.array(prof, float); Z = zc + pr[None, :, 0] * (np.ones(n) if wsc is None else wsc)[:, None]; H = pr[None, :, 1] * (np.ones(n) if hsc is None else hsc)[:, None] if hsc is not None else np.repeat(pr[None, :, 1], n, 0); t = np.repeat(th[:, None], len(pr), 1); r = R(t.ravel(), Z.ravel()).reshape(t.shape) + H; v = np.stack([AX[0] + r * np.cos(t), AX[1] + r * np.sin(t), Z], -1).reshape(-1, 3)
    f = grid(n, len(pr), loop); return v, fix(v, f, np.array([AX[0], AX[1], zc])), np.stack([t.ravel() * 27, (Z - zc).ravel(), H.ravel()], -1)
def rrect(hx, hy, r, n=6):
    p = []
    for cx, cy, a0 in [(hx - r, hy - r, 0), (-hx + r, hy - r, 90), (-hx + r, -hy + r, 180), (hx - r, -hy + r, 270)]: p += [[cx + r * np.cos(np.radians(a)), cy + r * np.sin(np.radians(a))] for a in np.linspace(a0, a0 + 90, n)]
    return np.array(p)
def at(R, th, zc, lift=0.):  # местная система на запястье: X вдоль ремешка, Y наружу, Z вдоль руки
    r = R(np.array([th]), np.array([zc]))[0] + lift; er = np.array([np.cos(th), np.sin(th), 0]); et = np.array([-np.sin(th), np.cos(th), 0]); return np.array([AX[0], AX[1], zc]) + er * r, np.stack([et, er, [0, 0, 1.]])
def loft(secs, cap=True):  # secs: [(контур Nx2, y)] снизу вверх
    n = len(secs[0][0]); v = np.concatenate([np.stack([c[:, 0], np.full(n, y) if np.isscalar(y) else y, c[:, 1]], -1) for c, y in secs]); f = []
    for i in range(len(secs) - 1):
        for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; f += [[a, a + n, b + n], [a, b + n, b]]
    if cap: v = np.concatenate([v, [[secs[-1][0][:, 0].mean(), np.mean(secs[-1][1]), secs[-1][0][:, 1].mean()]]]); c = len(v) - 1; o = (len(secs) - 1) * n; f += [[o + j, c, o + (j + 1) % n] for j in range(n)]
    return v, np.array(f, np.int32)
def strap(sf):
    R = loop_R(sf, -1, 21); out = []; zc = 10.; pr = [(-10.6, -1.0), (-10.7, .7), (-10.1, 1.45), (-8.6, 1.75), (0, 1.95), (8.6, 1.75), (10.1, 1.45), (10.7, .7), (10.6, -1.0)]
    th = np.linspace(0, 2 * np.pi, 72, endpoint=False); v, f, q = ring(R, zc, pr, th); out.append(dict(v=v, f=f, q=q, kind='strap'))
    # язычок поверх ремня: от пряжки через тыл
    a = np.radians(np.concatenate([[8, 9], np.linspace(14, 122, 24), [128, 133, 137, 140, 141.5, 142]])); w = np.interp(np.degrees(a), [8, 124, 128, 133, 137, 140, 141.5, 142], [.90, .90, .885, .82, .72, .56, .40, .30]); lift = np.interp(np.degrees(a), [8, 9, 20, 118, 132, 142], [1.2, 1.5, 1.75, 1.75, 2.5, 3.1]); pt = [(-10.3, .0), (-10.35, 1.1), (-9.7, 1.75), (-8.0, 1.95), (0, 2.1), (8.0, 1.95), (9.7, 1.75), (10.35, 1.1), (10.3, .0)]
    n = len(a); P = np.array(pt); Z = zc + P[None, :, 0] * w[:, None]; H = P[None, :, 1] + lift[:, None]; H[-1] -= .9; t = np.repeat(a[:, None], len(P), 1); r = R(t.ravel(), Z.ravel()).reshape(t.shape) + H; v = np.stack([AX[0] + r * np.cos(t), AX[1] + r * np.sin(t), Z], -1).reshape(-1, 3); f = grid(n, len(P)); q = np.stack([t.ravel() * 27, (Z - zc).ravel(), np.repeat(w * 10.4, len(P))], -1)
    e0 = np.arange(len(P)); c = len(v); v = np.concatenate([v, [v[e0].mean(0)], [v[-len(P):].mean(0)]]); q = np.concatenate([q, [q[e0].mean(0)], [q[-len(P):].mean(0)]]); m = (n - 1) * len(P); f = np.concatenate([f, [[c, i + 1, i] for i in range(len(P) - 1)], [[c + 1, m + i, m + i + 1] for i in range(len(P) - 1)]]); ff = fix(v, f[:-2 * (len(P) - 1)], np.array([AX[0], AX[1], zc])); fl = (ff[0] != f[0]).any(); f = f[:, ::-1] if fl else f; out.append(dict(v=v, f=f, q=q, kind='tab'))
    # пряжка: рамка, через которую продет ремень
    path = rrect(4.6, 13.2, 2.6, 5); nrmv = nrm(np.roll(path, -1, 0) - np.roll(path, 1, 0)); nrmv = np.stack([nrmv[:, 1], -nrmv[:, 0]], -1); cs = [(-1.35, -1.0), (-1.55, .4), (-1.0, 1.45), (0, 1.75), (1.0, 1.45), (1.55, .4), (1.35, -1.0)]; o, F = at(R, np.radians(3), zc, 1.6); v = []; q = []
    for p, nn in zip(path, nrmv):
        for c, h in cs: x = p + nn * c; v.append([x[0], h - x[0] ** 2 / 60, x[1]]); q.append([x[0], x[1], h])
    v = np.array(v) @ F + o; f = grid(len(path), len(cs), True); cen = np.repeat(np.array([[p[0], 0, p[1]] for p in path]) @ F + o, len(cs), 0); tt = v[f]; nn = np.cross(tt[:, 1] - tt[:, 0], tt[:, 2] - tt[:, 0]); f = f if ((tt.mean(1) - cen[f].mean(1)) * nn).sum() > 0 else f[:, ::-1]; out.append(dict(v=v, f=f, q=np.array(q), kind='buckle'))
    return out
def watch(sf):
    zc = 43.; R = loop_R(sf, 32, 54); out = []; th0 = np.radians(WA); o, F = at(R, th0, zc, .6)
    def put(v): return v @ F + o
    sc = lambda k, hx=20.2, hy=22.0, r=6.5: rrect(hx * k, hy * k, r * k, 6)
    v, f = loft([(sc(.90), -2.6), (sc(.965), -1.2), (sc(1.), .8), (sc(1.), 6.4), (sc(.975), 7.6), (sc(.90), 8.9), (sc(.845), 9.15), (sc(.815), 9.0), (sc(.80), 8.4)], False); q = v[:, [0, 2, 1]]; f = fix(v, f, np.array([0, 2, 0.])); vc = v.copy(); vc[:, 1] -= vc[:, 0] ** 2 / 80; out.append(dict(v=put(vc), f=fix(put(vc), f, o), q=q, kind='case'))
    v, f = loft([(sc(.815), 8.35), (sc(.70), 8.62), (sc(.45), 8.85)]); q = v[:, [0, 2, 1]]; v[:, 1] -= v[:, 0] ** 2 / 95; out.append(dict(v=put(v), f=fix(put(v), f, o - F[1] * 30), q=q, kind='glass'))
    for sx, sz in [(-7.5, 1), (7.5, 1), (0, 1), (-7.5, -1), (7.5, -1)]:  # кнопки по бокам
        big = sx == 0; v, f = loft([(rrect(3.0 if not big else 3.8, 2.0, 1.0, 3), -1.5), (rrect(3.0 if not big else 3.8, 2.0, 1.0, 3), 1.1), (rrect(2.5 if not big else 3.3, 1.55, .8, 3), 1.6)]); v = np.stack([v[:, 0] + sx, v[:, 2] + 3.4 - sx ** 2 / 95, sz * (22.0 + v[:, 1])], -1); w = put(v); out.append(dict(v=w, f=fix(w, f, w.mean(0)), q=np.stack([v[:, 0] * 0 + 90, v[:, 1], v[:, 2]], -1), kind='case'))
    # ремешок: толще у корпуса
    a = np.linspace(np.radians(WA + 34), np.radians(WA - 34 + 360), 60); dg = np.degrees(np.minimum(a - a[0], a[-1] - a)); w = np.interp(dg, [0, 8, 40], [1.10, 1.06, 1.0]); hh = np.interp(dg, [0, 6, 22], [2.15, 1.75, 1.]); pr = [(-10.9, -.7), (-11.0, 1.3), (-10.3, 2.2), (-8.4, 2.5), (-8.0, 2.2), (0, 2.25), (8.0, 2.2), (8.4, 2.5), (10.3, 2.2), (11.0, 1.3), (10.9, -.7)]
    v, f, q = ring(R, zc, pr, a, False, w, hh); q[:, 0] = np.repeat(a - a[0], len(pr)) * 27; out.append(dict(v=v, f=f, q=q, kind='band'))
    o2, F2 = at(R, np.radians(WA + 180), zc, 2.2)   # застёжка с внутренней стороны запястья
    v, f = loft([(rrect(9.0, 12.4, 1.8, 4), -1.6), (rrect(9.0, 12.4, 1.8, 4), .9), (rrect(8.3, 11.7, 1.4, 4), 1.6), (rrect(4, 6, .8, 4), 1.75)]); q = v[:, [0, 2, 1]]; v[:, 1] -= v[:, 0] ** 2 / 60; w = v @ F2 + o2; out.append(dict(v=w, f=fix(w, f, o2 - F2[1] * 20), q=q, kind='clasp')); return out

# рельеф и материал деталей: h, c, r по q
def shade(kind, q, p, extra=None):
    N = len(q); u, v, w = q.T.astype(np.float32); h = np.zeros(N, np.float32); n1 = noise(p, .9, 3.); n2 = fbm(p + 40, .16); n3 = fbm(p, .05); k = np.zeros(N, np.float32); we = np.zeros(N, np.float32); fil = lambda c, r: (np.repeat(np.array(c, np.float32)[None], N, 0), np.full(N, r, np.float32))
    if kind == 'guard':
        c, r = fil([.0085, .0088, .0095], .33); ui = extra['ui']; H = extra['Hq']
        for i in range(3): m = (ui[i] + ui[i + 1]) / 2; d = np.maximum(np.abs(u - m) - .75, np.abs(v + .3) - 5.2); h -= .9 * S(.35, -.35, d); k += S(.4, -.2, d); h -= .35 * g(np.abs(u - m) - 2.0, .35) * S(9, 7.5, np.abs(v))
        for i, cc in enumerate(ui): t = ((np.abs(u - cc) / [7.6, 8.0, 7.6, 6.8][i]) ** 3.2 + (np.abs(v + .4) / (H * .80)) ** 3.2) ** (1 / 3.2); we += g(t - .64, .06) * .9 + g(t - 1.04, .05) * .1; h -= .22 * g(t - .50, .035); k += .5 * g(t - .50, .03)
        we += g(w - 1.3, .7) * .6; k += S(.9, .1, w) * .8; gr = noise(p, 2.6, 5.); h += .012 * gr; r += .16 * S(.42, .66, n2) + .10 * (n1 - .5)
        for a, f0, s0 in [(.35, 5.0, 1.), (-.6, 6.1, 2.), (.1, 4.2, 5.), (1.2, 5.5, 8.)]: x = u * np.cos(a) + v * np.sin(a); y = -u * np.sin(a) + v * np.cos(a); sc = noise(np.stack([x * .06, y * 2.4, 0 * x + s0], -1), 1., s0); L = S(.86, .90, sc) * S(.45, .65, noise(p, .13, s0)); h -= .03 * L; c += np.array([.035, .035, .035], np.float32) * (L * .8)[:, None]; r += L * .18
    elif kind in ('strap', 'tab'):
        c, r = fil([.0170, .0175, .0182], .86); wv = np.sin(u * 2 * np.pi / 1.15); w2 = np.sin(v * 2 * np.pi / 2.3); hw = 10.7 if kind == 'strap' else np.maximum(w, 3); e = np.abs(v) - hw
        h += .10 * wv * (.6 + .4 * w2) * S(-1.6, -2.4, e); h += .15 * S(-1.4, -.8, e); d = e + 2.4; t = (u / 2.05) % 1; ds = S(0, .14, t) * S(.8, .66, t); h += g(d, .28) * (.28 * ds - .1); c += .020 * (g(d, .28) * ds)[:, None]; we += g(e + .5, .45) * .7
        if kind == 'tab':
            a = u / 27; dg = np.degrees(a); reg = S(110, 111, dg) * S(-1.6, -2.1, e); rb = np.abs(np.sin((dg - 111) / 4.2 * np.pi)); h += reg * (.75 * np.sqrt(rb) + .2); c += (np.array([.0095, .0098, .0104], np.float32) - c) * reg[:, None]; r += (.5 - r) * reg; k += reg * S(.4, .05, rb)
            for x0 in (103, 107): h += .3 * g((dg - x0) * .47, .3) * S(-2.2, -2.6, e) * ds * 0 + .0; k += g((dg - x0) * .47, .3) * S(-2, -2.6, e) * .5
    elif kind == 'buckle': c, r = fil([.0095, .0098, .0102], .40); we += g(w - 1.3, .4) * .8; h += .02 * n1
    elif kind == 'case':
        c, r = fil([.0115, .0118, .0125], .46); bz = S(8.0, 8.8, w); r -= .12 * bz; we += g(w - 8.9, .35) * .55 + g(w - 6.6, .4) * .25
        for sx in (-1, 1):
            for sy in (-1, 1): d = np.hypot(u - sx * 14.6, v - sy * 16.3); m = S(1.45, 1.25, d) * S(7.5, 8.2, w); h -= .25 * m; k += g(d - 1.4, .25) * S(7.5, 8.2, w); c += (np.array([.09, .09, .092], np.float32) - c) * (S(1.2, 1.05, d) * S(7.5, 8.2, w))[:, None]; r += (.3 - r) * S(1.2, 1.05, d) * S(7.5, 8.2, w)
        rb = S(1.2, 1.8, w) * S(6.0, 5.4, w) * (np.abs(u) < 60); sl = np.abs(np.sin(u * np.pi / 1.7)); h += rb * .35 * np.sqrt(sl) * S(19.0, 18.0, np.abs(u) * 0 + np.abs(v)) ; k += rb * S(.3, .05, sl) * .5 * S(19.0, 18.0, np.abs(v))
    elif kind == 'glass':
        c, r = fil([.0030, .0034, .0042], .07); lx, ly = np.abs(u) - 10.4, np.abs(v) - 12.4; sd = np.maximum(lx, ly); lcd = S(.25, -.25, sd); c += (np.array([.034, .038, .032], np.float32) - c) * lcd[:, None]; c += np.array([.06, .06, .058], np.float32) * (g(sd - .9, .18))[:, None]; r += .05 * S(.5, .7, n2)
    elif kind == 'band':
        c, r = fil([.0120, .0122, .0128], .62); L = u.max(); x = np.minimum(u, 400); m = S(-7.6, -8.4, np.abs(v) - 0) * 0 + S(7.8, 7.2, np.abs(v)); sg_ = np.abs(np.sin(u * np.pi / 4.4)); h += m * (.35 * S(.25, .55, sg_)); k += m * S(.35, .12, sg_) * .7; we += m * g(sg_ - .6, .12) * .3 + g(np.abs(v) - 10.4, .4) * .5; d = np.hypot((u / 8.8 % 1 - .5) * 8.8, v); hole = S(1.3, 1.0, d) * S(L * .52, L * .56, u); h -= .9 * hole; k += hole
    else: c, r = fil([.060, .061, .064], .30); h += .05 * np.sin(v * 9) * S(8, 7.4, np.abs(u)) * 0; r += .12 * S(.4, .65, n2); d = np.abs(np.abs(u) - 5.6); h -= .35 * g(d, .3); k += g(d, .35) * .8; sc = noise(np.stack([u * .15, v * 2.2, 0 * u], -1), 1., 5.); L = S(.8, .9, sc); c += .05 * L[:, None]; we += .0 * u
    k = np.clip(k, 0, 1); we = np.clip(we, 0, 1) * S(.38, .62, n2 * .6 + n1 * .4 + .05); lt = np.array([.050, .050, .050] if kind != 'clasp' else [.2, .2, .2], np.float32); c += (lt - c) * (we * .5)[:, None]; r = r + (we * .12 if kind != 'glass' else 0)
    if kind != 'glass': du = S(.52, .70, n3 * .7 + n1 * .3) * .16 + k * S(.4, .6, n3) * .3; c += (np.array([.072, .063, .050], np.float32) - c) * du[:, None]; r += (.92 - r) * du * .7
    c *= (1 - .6 * k)[:, None]; return h, c, np.clip(r, .05, 1), k
