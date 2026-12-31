# ПЕРЧАТКА, шаг 1: форма. Кисть WebXR (MIT) служит анатомией, поверх неё поле расстояний: пальцы нужной толщины, ладонь, манжета.
# Порядок: base.py, make.py 2048 (перчатка), cloth.py, sleeve.py (рукав). Нужны numpy scipy numba scikit-image opencv-python pillow trimesh embreex rtree xatlas pyacvd.
# Единицы: миллиметры, левая кисть, начало в запястье, пальцы в -Z, тыл в +Y. Радиусы пальцев взяты из RAD (js/weapons/hands.js): хваты считаются по ним.
import json, os, sys, numpy as np, trimesh
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, map_coordinates
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cache/')
FN = ['thumb', 'index', 'middle', 'ring', 'pinky']
JN = {'thumb': ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip']}
for f in FN[1:]: JN[f] = [f + '-finger-' + k for k in ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip']]
RAD = {'thumb': [13.5, 11.5, 10, 8.5], 'index': [10, 8.8, 8, 6.8], 'middle': [10.2, 9, 8.1, 6.9], 'ring': [9.8, 8.6, 7.8, 6.6], 'pinky': [8.8, 7.6, 6.9, 6.0]}
D = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hand.json')))['Left']; J = {k: np.array(v).reshape(4, 4).T for k, v in D['J'].items()}
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
nrm = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

class Finger:
    """Ось пальца: ломаная по суставам с продолжением назад и вперёд. s: мм от первого сустава, a: вбок, b: к тылу."""
    def __init__(o, f, back=14, ext=5.6):
        o.f = f; P = [J[n][:3, 3] * 1000 for n in JN[f]]; U = [J[n][:3, 1] for n in JN[f]]; d0 = nrm(P[1] - P[0]); d1 = nrm(P[-1] - P[-2])
        o.P = np.array([P[0] - d0 * back, *P, P[-1] + d1 * ext]); U = [U[0], *U[:-1], U[-2], U[-2]]
        seg = np.diff(o.P, axis=0); o.L = np.linalg.norm(seg, axis=1); o.D = seg / o.L[:, None]; o.s0 = np.concatenate([[0], np.cumsum(o.L)]) - back
        o.U = np.array([nrm(u - o.D[min(i, len(o.D) - 1)] * (u @ o.D[min(i, len(o.D) - 1)])) for i, u in enumerate(U)]); o.J = o.s0[1:-1]; o.end = o.s0[-1]
        r = np.array(RAD[f]); o.rs = np.concatenate([[o.s0[0]], o.J, [o.end]]); o.rr = np.concatenate([[r[0]], r[:-1], [r[-1] + .7, r[-1] + .7]])
    def loc(o, p):
        p = p.astype(np.float32); best = np.full(len(p), 1e9, np.float32); s = np.zeros(len(p), np.float32); a = np.zeros_like(s); b = np.zeros_like(s); o.c = np.zeros_like(s)
        for i in range(len(o.L)):
            q = p - o.P[i].astype(np.float32); t = np.clip(q @ o.D[i], 0, o.L[i]); q = q - t[:, None] * o.D[i]; d = np.einsum('ij,ij->i', q, q); m = d < best
            if not m.any(): continue
            k = (t[m] / o.L[i])[:, None]; up = nrm(o.U[i] * (1 - k) + o.U[i + 1] * k); up = nrm(up - o.D[i] * (up @ o.D[i])[:, None]); sd = np.cross(up, -o.D[i]); best[m] = d[m]; s[m] = o.s0[i] + t[m]; o.c[m] = q[m] @ o.D[i]; a[m] = np.einsum('ij,ij->i', q[m], sd); b[m] = np.einsum('ij,ij->i', q[m], up)
        return s, a, b, np.sqrt(best)
    def rad(o, s):  # гладкий профиль толщины
        k = np.linspace(o.rs[0], o.rs[-1], 200); v = np.interp(k, o.rs, o.rr); from scipy.ndimage import gaussian_filter1d as g; return np.interp(s, k, g(v, 9, mode='nearest')).astype(np.float32)
    def dist(o, p):
        s, a, b, d = o.loc(p); r = o.rad(s); th = o.f == 'thumb'
        pip = np.exp(-((s - o.J[1]) / 6.5) ** 2); dip = np.exp(-((s - o.J[2]) / 5) ** 2); tip = S(o.J[2] + 3, o.J[3] + 2, s); nail = S(o.J[2] + 2, o.J[3], s)
        wa = r * (1.09 if not th else 1.05) + .60 + .45 * pip + .25 * dip + .75 * tip; up = r * 1.05 + 1.05 + .55 * pip + .2 * dip - .8 * nail; dn = r * 1.0 + .15 + .5 * tip
        # перехваты посередине фаланг
        mid = sum(np.exp(-((s - (o.J[i] + o.J[i + 1]) / 2) / 6) ** 2) for i in range(1, 3)); wa = wa - .35 * mid; up = up - .3 * mid
        rb = np.where(b > 0, up, dn); n = 2.35 + .35 * tip; e = (np.abs(a) / wa) ** n + (np.abs(b) / rb) ** n; e = e + (np.abs(o.c) / (r * .96 + .2)) ** 2.7; e = np.maximum(e, 1e-9) ** (1 / n); return (e - 1) * np.minimum(wa, rb)

FG = {f: Finger(f) for f in FN}
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25

def build(vox=.6):
    P = np.array(D['P'], np.float64).reshape(-1, 3) * 1000; I = np.array(D['I']).reshape(-1, 3); m = trimesh.Trimesh(P, I, process=False); m.merge_vertices(merge_tex=True, merge_norm=True, digits_vertex=2)
    from trimesh.remesh import subdivide_loop; v, f = subdivide_loop(m.vertices, m.faces, 3); m = trimesh.Trimesh(v, f, process=False); vn = m.vertex_normals; tree = cKDTree(v)
    lo = np.array([-74., -72., -208.]); hi = np.array([98., 44., 84.]); c = 1.5; G = [np.arange(lo[i], hi[i] + c, c) for i in range(3)]; sh = [len(g) for g in G]; pts = np.stack(np.meshgrid(*G, indexing='ij'), -1).reshape(-1, 3)
    d, i = tree.query(pts, k=4, workers=2); q = pts[:, None] - v[i]; w = 1 / (d + .05) ** 2; w /= w.sum(1, keepdims=True); sd = (np.einsum('ijk,ijk->ij', q, vn[i]) * w).sum(1); far = d[:, 0] > 3; sd[far] = np.sign(sd[far]) * d[far, 0]
    sd = gaussian_filter(sd.reshape(sh), .55); G2 = [np.arange(lo[i], hi[i], vox) for i in range(3)]; s2 = [len(g) for g in G2]; co = np.stack(np.meshgrid(*[(g - lo[k]) / c for k, g in enumerate(G2)], indexing='ij')).reshape(3, -1).astype(np.float32); body = map_coordinates(sd, co, order=1).astype(np.float32) - 1.55
    P2 = np.stack(np.meshgrid(*G2, indexing='ij'), -1).reshape(-1, 3).astype(np.float32); x, y, z = P2.T
    # манжета: запястье не тоньше кисти, дальше уходит под рукав
    hw = np.interp(z, [-26, -8, 14, 40, 84], [23.5, 28.0, 29.6, 30.6, 32.5]).astype(np.float32); hh = np.interp(z, [-26, -8, 14, 40, 84], [14.5, 19.4, 21.4, 22.8, 25]).astype(np.float32); n = 2.25; e = ((np.abs(x + .8) / hw) ** n + (np.abs(y + .2) / hh) ** n) ** (1 / n); cuff = np.maximum((e - 1) * hh, -(z + 26))
    body = smin(body, cuff, 12.)
    act = np.where(np.abs(body) < 30)[0]; F = np.full(len(P2), 50, np.float32)
    for f in FN:
        g = FG[f]; bb0, bb1 = g.P.min(0) - 17, g.P.max(0) + 17; k = np.where(np.all((P2 > bb0) & (P2 < bb1), 1))[0]; df = g.dist(P2[k]); F[k] = smin(F[k], df, .9)
    T = smin(body, F, 5.).reshape(s2)
    T = gaussian_filter(T, .8); T[:, :, -1] = 5   # открытый край режем позже
    from skimage.measure import marching_cubes; v, f, n, _ = marching_cubes(T, 0, spacing=(vox,) * 3); v += lo; n = nrm(n); f = f[:, ::-1]
    m = trimesh.Trimesh(v, f, process=False);
    if (m.face_normals * n[f[:, 0]]).sum(1).mean() < 0: n = -n
    if m.volume < 0: f = f[:, ::-1]; n = n
    keep = v[f][:, :, 2].max(1) < 78; f = f[keep]; m = trimesh.Trimesh(v, f, process=False); cc = m.split(only_watertight=False); m = max(cc, key=lambda q: len(q.faces)); v = m.vertices
    g = np.stack(np.gradient(T, vox), -1); n = nrm(np.stack([map_coordinates(g[..., k], ((v - lo) / vox).T, order=1) for k in range(3)], -1)); print('основа', len(v), len(m.faces), 'dot', (m.vertex_normals * n).sum(1).mean()); return v.astype(np.float32), np.array(m.faces, np.int32), n.astype(np.float32)

if __name__ == '__main__':
    import time; os.makedirs(W, exist_ok=True); t = time.time(); v, f, n = build(); np.savez(W + 'base.npz', v=v, f=f, n=n); print('%.1f c' % (time.time() - t)); print(v.min(0), v.max(0))
