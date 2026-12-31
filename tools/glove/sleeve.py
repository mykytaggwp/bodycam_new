# РУКАВ, шаг 2: из посчитанной ткани в игровую сетку: 65 продольных рядов, гуще от локтя к запястью, манжета с подгибом, хлястик на липучке, затенение для каждой позы.
# Выход: assets/chars/sleeve.bin. Правая рука; левая зеркалится по Z при загрузке.
import numpy as np, json, struct, os, trimesh
from scipy.interpolate import CubicSpline
from trimesh.ray.ray_pyembree import RayMeshIntersector
from cloth import W, L1, L2, END, T, S, ANG, NA, NL, faces
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/chars/sleeve.bin'); Z = np.load(W + 'cloth.npz'); P, tj, Rs = Z['P'], Z['tj'], Z['Rs']; F = faces(); NC = 60
def norm(Q): N = np.array(trimesh.Trimesh(Q, F, process=False).vertex_normals); r = Q.reshape(NL, NA, 3); o = (Q - np.repeat(r.mean(1), NA, 0)); return N if (o * N).sum() > 0 else -N
def shade(Q, N, k=96):  # сколько неба видит точка: ткань и рука закрывают
    I = RayMeshIntersector(trimesh.Trimesh(Q, F, process=False)); rg = np.random.default_rng(1); a = np.zeros(len(Q)); t = np.cross(N, [.3, .5, .8]); t /= np.linalg.norm(t, axis=1, keepdims=True); b = np.cross(N, t)
    for s in range(k): u = (s + rg.random(len(Q))) / k; p = rg.random(len(Q)) * 6.2832; r = np.sqrt(u); d = t * (r * np.cos(p))[:, None] + b * (r * np.sin(p))[:, None] + N * np.sqrt(1 - u)[:, None]; tr = I.intersects_first(Q + N * .8, d); h = tr >= 0; dd = np.linalg.norm(Q[F[tr[h], 0]] - Q[h], axis=1); a[h] += np.clip(1.2 - dd / 75, 0, 1)
    return 1 - a / k
Nn = [norm(q) for q in P]; AO = [shade(q, n) for q, n in zip(P, Nn)]
Tc = T - 47; rows = np.concatenate([np.linspace(20, L1 - 70, 11)[:-1], np.linspace(L1 - 70, L1 - 40, 5)[:-1], np.linspace(L1 - 40, Tc - 2.5, 47)]); cuff = [(Tc - .5, .1), (Tc - .1, 1.5), (Tc + 1.2, 2.3), (Tc + 12, 2.5), (T - 12, 2.5), (T - 1.6, 2.4), (T - .2, 1.6), (T, .6), (T - .5, -.6), (T - 3.5, -1.5), (T - 9, -99)]
tt = np.concatenate([rows, [c[0] for c in cuff]]); off = np.concatenate([rows * 0, [c[1] for c in cuff]]); NR = len(tt); ph = np.linspace(0, 1, NC + 1)
def samp(A):  # по кругу и вдоль, гладко
    A = A.reshape(NL, NA, -1); A = np.concatenate([A, A[:, :1]], 1); q = CubicSpline(np.linspace(0, 1, NA + 1), A, axis=1, bc_type='periodic')(ph); return CubicSpline(tj, q, axis=0)(np.clip(tt, tj[0], tj[-1])).reshape(NR * (NC + 1), -1)
f = []; st = NC + 1
for j in range(NR - 1):
    for i in range(NC): a, b = j * st + i, j * st + i + 1; f += [[a, b, b + st], [a, b + st, a + st]]
f = np.array(f); R = np.interp(tt, tj, Rs); seam = np.tile(np.abs(ph - .5) * 2, NR); uv = np.stack([np.tile(ph, NR) * 2 * np.pi * np.repeat(np.maximum(R, 42), st), np.repeat(tt, st)], -1); w = np.repeat(S(L1 + 8, Tc, tt), st); cf = np.repeat(np.where(tt > Tc - .3, 1., 0), st); QP, QN, QA = [], [], []
for k in range(3):
    q = samp(P[k]); n = samp(Nn[k]); n /= np.linalg.norm(n, axis=1, keepdims=True); a = np.clip(samp(AO[k][:, None])[:, 0], 0, 1); q = q + n * np.repeat(np.where(off < -90, -1.6, off), st)[:, None]; e9 = np.repeat(off < -90, st); q[e9] = q[e9] * [.74, 1, .74];   # подкладка сходится к перчатке, просвета нет
    nn = np.array(trimesh.Trimesh(q, f, process=False).vertex_normals); nn = nn if (nn * n).sum() > 0 else -nn; g = nn.reshape(NR, st, 3); m = g[:, 0] + g[:, -1]; g[:, 0] = g[:, -1] = m / np.linalg.norm(m, axis=1, keepdims=True); nn = g.reshape(-1, 3); c = np.repeat(np.arange(NR) >= len(rows), st); n[c] = nn[c]; n[~c] = n[~c] * .35 + nn[~c] * .65; n /= np.linalg.norm(n, axis=1, keepdims=True); a[np.repeat(off < -1, st)] *= .18; e = np.repeat(np.exp(-np.abs(tt - Tc + .8) / 1.6), st) * ~c; a *= 1 - .5 * e; QP.append(q); QN.append(n); QA.append(a)
v = QP[0]; t = v[f]; fl = (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]) * QN[0][f[:, 0]]).sum(1).mean() < 0; f = f[:, ::-1] if fl else f; kind = np.zeros(len(v)); kind[cf > 0] = 1
# хлястик: язычок с липучкой поверх манжеты, у всех поз один
cR = CubicSpline(np.linspace(0, 1, NA + 1), np.concatenate([P[0].reshape(NL, NA, 3)[-6], P[0].reshape(NL, NA, 3)[-6][:1]]), axis=0, bc_type='periodic'); u0, u1 = .10, .44; us = np.concatenate([[u0, u0 + .002], np.linspace(u0 + .008, u1 - .05, 17), u1 - np.array([.034, .02, .011, .005, .0015])]); prof = [(-15.5, -.4), (-15.6, .9), (-14.9, 1.6), (-12.5, 1.8), (0, 1.9), (12.5, 1.8), (14.9, 1.6), (15.6, .9), (15.5, -.4)]; V2, U2 = [], []
for u in us:
    c = cR(u % 1); nx = c - np.array([0, c[1], 0]); nx /= np.linalg.norm(nx); ww = 1 if u < u1 - .04 else .55 + .45 * np.sqrt(max(0, 1 - ((u - u1 + .04) / .04) ** 2)); lift = 2.4 - (1.2 if u == u0 else 0) - (.9 if u > u1 - .002 else 0) + 1.4 * S(u1 - .06, u1, u)
    for y, h in prof: V2.append([c[0], T - 24 - L1 + y * ww, c[2]] + nx * (h + lift)); U2.append([(u - u0) * 262, y * ww + 100 * 0])
V2, U2 = np.array(V2), np.array(U2); g = []; k = len(prof)
for i in range(len(us) - 1):
    for j in range(k - 1): a, b = i * k + j, (i + 1) * k + j; g += [[a, b, b + 1], [a, b + 1, a + 1]]
c0, c1 = len(V2), len(V2) + 1; V2 = np.concatenate([V2, [V2[:k].mean(0), V2[-k:].mean(0)]]); U2 = np.concatenate([U2, [U2[:k].mean(0), U2[-k:].mean(0)]]); m = (len(us) - 1) * k; g += [[c0, j + 1, j] for j in range(k - 1)] + [[c1, m + j, m + j + 1] for j in range(k - 1)]; g = np.array(g); tm = V2[g]; nn = np.cross(tm[:, 1] - tm[:, 0], tm[:, 2] - tm[:, 0]); ctr = tm.mean(1) * [1, 0, 1]; g = g[:, ::-1] if (nn * ctr).sum() < 0 else g; n2 = np.array(trimesh.Trimesh(V2, g, process=False).vertex_normals)
o = len(v); f = np.concatenate([f, g + o]); QP = [np.concatenate([q, V2]) for q in QP]; QN = [np.concatenate([n, n2]) for n in QN]; QA = [np.concatenate([a, np.full(len(V2), .9)]) for a in QA]; uv = np.concatenate([uv, U2]); w = np.concatenate([w, np.ones(len(V2))]); kind = np.concatenate([kind, np.full(len(V2), 2.)]); tt_ = np.concatenate([np.repeat(tt, st), np.full(len(V2), T - 24)]); n = len(kind)
hd = dict(n=n, tris=len(f), ang=ANG, L1=L1 / 1000, scale=.6 / 32767); arr = [('p%d' % k, np.round(QP[k] / 1000 / .6 * 32767).astype('<i2')) for k in range(3)] + [('n%d' % k, np.round(QN[k] * 127).astype('i1')) for k in range(3)] + [('ao', np.round(np.stack(QA, -1) * 255).astype('u1')), ('uv', (uv / 1000).astype('<f4')), ('w', np.round(w * 255).astype('u1')), ('kind', kind.astype('u1')), ('seam', np.round(np.concatenate([seam, V2[:, 0] * 0]) * 255).astype('u1')), ('t', (tt_ / 1000).astype('<f4')), ('index', f.astype('<u2'))]
off = 0; body = b''
for k, a in arr: b = a.tobytes(); b += b'\0' * (-len(b) % 4); hd[k] = [off, int(a.size)]; off += len(b); body += b
j = json.dumps(hd).encode(); j += b' ' * (-len(j) % 4); open(OUT, 'wb').write(struct.pack('<I', len(j)) + j + body); print(n, 'вершин', len(f), 'треугольников', len(body) // 1024, 'КБ', 'затенение', [round(float(a.min()), 2) for a in QA])
