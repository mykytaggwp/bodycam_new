# ПЕРЧАТКА, шаг 4: игровая сетка, веса, развёртка и запекание рельефа в карты. python3 make.py [размер карты]
# Выход: assets/chars/glove.bin (обе кисти: правая зеркалится при загрузке), assets/tex/glove_n|c|f.webp
import sys, os, json, struct, time, numpy as np, trimesh, cv2, numba as nb
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, distance_transform_edt
from scipy import sparse
from base import W, FG, FN, JN, D, J, S, nrm
from detail import Glove, fingers_of, g, noise, CR
from parts import Surf, guard, strap, watch, shade, KIND
from trimesh.ray.ray_pyembree import RayMeshIntersector
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/'); SZ = int(sys.argv[1]) if len(sys.argv) > 1 else 1024; NV = 7600; t0 = time.time(); log = lambda *a: print('%5.1f' % (time.time() - t0), *a, flush=True)
Z = np.load(W + 'base.npz'); v0, f0, n0 = Z['v'], Z['f'], Z['n']; fid0 = fingers_of(v0)
# ---------- высокая сетка и детали ----------
def chunks(fn, n, k=150000): return np.concatenate([fn(slice(i, min(n, i + k))) for i in range(0, n, k)])
H0 = chunks(lambda s: Glove(v0[s], n0[s], fid0[s], micro=False).h, len(v0)); v1 = v0 + n0 * H0[:, None]; sf = Surf(v0, f0, n0); PARTS = [guard(sf), *strap(sf), *watch(sf)]; log('рельеф', H0.min(), H0.max())
# ---------- игровая сетка: равномерные треугольники, на пальцах гуще ----------
import pyvista as pv, pyacvd
def smooth_h(h, it=3):  # крупная форма без рёбер и строчек
    e = np.concatenate([f0[:, [0, 1]], f0[:, [1, 2]], f0[:, [2, 0]]]); A = sparse.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (len(v0),) * 2).tocsr(); A.data[:] = 1; d = np.asarray(A.sum(1)).ravel()
    for _ in range(it): h = .4 * h + .6 * (A @ h) / d
    return h
Hs = smooth_h(H0, 5); vs = v0 + n0 * Hs[:, None]; c = pyacvd.Clustering(pv.PolyData(vs.astype(np.float64), np.c_[np.full(len(f0), 3), f0].ravel())); wt = 1.0 * np.where(v0[:, 2] > 20, .35, 1.) * np.where((fid0 >= 0), 1.45, 1.); c.cluster(NV, maxiter=120); lm = c.create_mesh(); vl = np.array(lm.points); fl = lm.faces.reshape(-1, 4)[:, 1:]; m = trimesh.Trimesh(vl, fl, process=False); n_l = m.vertex_normals
T0 = cKDTree(vs); _, j = T0.query(vl); fl = fl[:, ::-1] if (n_l * n0[j]).sum(1).mean() < 0 else fl; vl = vs[j] + (vl - vs[j]) - n0[j] * ((vl - vs[j]) * n0[j]).sum(1)[:, None]; log('сетка', len(vl), len(fl))
V, F, K, Q = [vl], [fl], [np.zeros(len(vl), int)], [np.zeros((len(vl), 3))]; o = len(vl); HQ = [np.zeros(len(vl))]
for p in PARTS: V.append(p['v']); F.append(p['f'] + o); K.append(np.full(len(p['v']), KIND[p['kind']])); Q.append(p['q']); o += len(p['v']); HQ.append(p['extra']['H'] if 'extra' in p else np.zeros(len(p['v'])))
V, F, K, Q, HQ = [np.concatenate(a) for a in (V, F, K, Q, HQ)]; V = V.astype(np.float64); fk = K[F[:, 0]]
# нормали: у твёрдых деталей рёбра острее (взвешивание углом и площадью)
N = np.array(trimesh.Trimesh(V, F, process=False).vertex_normals); jn = T0.query(vl)[1]; N[:len(vl)] = nrm(N[:len(vl)])
# ---------- веса: PIP, DIP и большой палец по длине, основание пальцев и запястье по исходной модели ----------
P0 = np.array(D['P']).reshape(-1, 3) * 1000; tm = trimesh.Trimesh(P0, np.array(D['I']).reshape(-1, 3), process=False); SI, SW = np.array(D['SI']).reshape(-1, 4), np.array(D['SW']).reshape(-1, 4); full = np.zeros((len(P0), 25)); np.add.at(full, (np.arange(len(P0))[:, None], SI), SW); full /= full.sum(1, keepdims=True)
_, _, tri = trimesh.proximity.closest_point(tm, vl); cp = trimesh.triangles.closest_point(tm.triangles[tri], vl); bc = np.clip(trimesh.triangles.points_to_barycentric(tm.triangles[tri], cp), 0, 1); bc /= bc.sum(1, keepdims=True); wf = (full[tm.faces[tri]] * bc[..., None]).sum(1)
E = np.concatenate([fl[:, [0, 1]], fl[:, [1, 2]], fl[:, [2, 0]]]); A = sparse.coo_matrix((np.ones(len(E) * 2), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (len(vl),) * 2).tocsr(); A.data[:] = 1; A = sparse.diags(1 / np.asarray(A.sum(1)).ravel()) @ A
nm = D['names']; MV = {f: sum(wf[:, i] for i, q in enumerate(nm) if q in JN[f] or (f == 'thumb' and q.startswith('thumb'))) for f in FN}
for f in FN:
    for _ in range(7): MV[f] = .5 * MV[f] + .5 * (A @ MV[f])
BN = ['wrist', 'wrist~', 'forearm']; [BN.extend([q, q + '~']) for f in FN for q in (JN[f][:3])]; B = {q: i for i, q in enumerate(BN)}; WT = np.zeros((len(V), len(BN)), np.float64); fid = fingers_of(vl); FX = np.zeros((len(V), 3), np.float32)
def split(t):  # доля следующей кости -> (кость, половинная, следующая)
    t = np.clip(t, 0, 1); return np.maximum(0, 1 - 2 * t), 1 - np.abs(2 * t - 1), np.maximum(0, 2 * t - 1)
for i, f in enumerate(FN):
    G = FG[f]; s, a, b, _ = G.loc(vl); ap = np.abs(np.arctan2(a, b)); mv = MV[f]; on = fid == i
    if i: mv = np.where(on & (s > CR[f] - 3), 1, mv)
    st, hf, nx = split(S(.02, .98, mv)); q = JN[f]; w1, w2 = (6.5, 5.) if i else (7.5, 6.5); t1 = np.where(mv > .5, np.clip((s - G.J[1]) / (2 * w1) + .5, 0, 1), 0); t2 = np.where(mv > .5, np.clip((s - G.J[2]) / (2 * w2) + .5, 0, 1), 0); a1, h1, c1 = split(t1); a2, h2, c2 = split(t2); L = slice(0, len(vl))
    WT[L, B[q[0] + '~']] += hf; WT[L, B[q[0]]] += nx * a1; WT[L, B[q[1] + '~']] += nx * h1; WT[L, B[q[1]]] += nx * c1 * a2; WT[L, B[q[2] + '~']] += nx * c1 * h2; WT[L, B[q[2]]] += nx * c1 * c2
    # какой сустав собирает ткань в этой точке, и насколько она вздувается
    k0 = i * 3; pal = S(1.2, 2.5, ap)
    for kk, (cc, ww, id_) in enumerate([(9. if i else 6, 12, k0), (G.J[1], 13, k0 + 1), (G.J[2], 9, k0 + 2)]):
        u = s - cc; r = np.where(on | ((i > 0) & (kk == 0) & (mv > .12) & (np.abs(u) < 14) & (vl[:, 1] < 0)), S(ww, ww * .55, np.abs(u)), 0); mk = r > FX[L, 1]; bul = (1.0 * np.exp(-((np.abs(u) - 4.6) / 2.4) ** 2) - 1.1 * np.exp(-(u / 1.9) ** 2)) * pal * (.7 if kk != 2 else .5) + (.5 * np.exp(-(u / 4.5) ** 2) * S(1.2, .5, ap) if kk == 1 else 0); FX[L][mk] = np.stack([np.full(len(vl), id_), r, bul * r], -1)[mk]
# перепонка большого пальца складывается, когда он прижат
web = np.sqrt((vl[:, 0] - 38) ** 2 + ((vl[:, 1] + 19) / 1.05) ** 2 + ((vl[:, 2] + 76) / 1.15) ** 2); wm = S(24, 12, web) * np.where(fid > 0, 0, 1); mk = wm > FX[:len(vl), 1]; FX[:len(vl)][mk] = np.stack([0 * wm, wm, 0 * wm], -1)[mk]
st = np.maximum(0, 1 - WT[:len(vl)].sum(1)); WT[:len(vl), 0] += st
z = V[:, 2]; hard = K > 0; zc = np.where((K == KIND['buckle']), 10., z); tw = np.clip((zc + 15) / 39, 0, 1); a_, h_, c_ = split(tw); WT[hard, 0] = 1; w0 = WT[:, 0].copy(); near = V[:, 2] > -15; WT[near, 0] = w0[near] * a_[near]; WT[near, 1] = w0[near] * h_[near]; WT[near, 2] = w0[near] * c_[near]
gd = np.where(K == KIND['guard'])[0]; WT[gd] = 0; gu, gv, gh, ui = Q[gd, 0], Q[gd, 1], HQ[gd], PARTS[0]['extra']['ui']; lip = S(-2, 1, gv / gh * 1. + .0) * .72 * np.clip(gv / gh, 0, 1); WT[gd, 0] = 1 - lip   # передняя кромка накладки гибкая: идёт за костяшками в кулаке
for i, f in enumerate(FN[1:]): WT[gd, B[JN[f][0] + '~']] += lip * np.interp(gu, ui, np.eye(4)[i])
wa = K >= KIND['case']; WT[wa] = 0; WT[wa, 2] = 1
wz = np.where((K == 0), S(-34, -14, z) * S(4, -4, z), 0); mk = wz > FX[:, 1]; FX[mk] = np.stack([0 * wz + 15, wz, 0 * wz], -1)[mk]
o4 = np.argsort(-WT, 1)[:, :4]; W4 = np.take_along_axis(WT, o4, 1); W4 /= W4.sum(1, keepdims=True); log('веса', BN)
# ---------- развёртка ----------
import xatlas
at = xatlas.Atlas(); at.add_mesh(V.astype(np.float32), F.astype(np.uint32), N.astype(np.float32)); co = xatlas.ChartOptions(); co.max_iterations = 2; co.normal_seam_weight = 0; co.max_cost = 3.2; po = xatlas.PackOptions(); po.resolution = 2048; po.padding = 6; po.bruteForce = False; po.create_image = False; at.generate(co, po); vm, FU, UV = at[0]; log('развёртка', len(vm), 'островов', at.chart_count, 'заполнение', at.utilization, at.width, at.height)
UV = UV * np.array([at.width, at.height]) / max(at.width, at.height) if abs(at.width - at.height) > 2 else UV
VX, NX, KX, QX, HX = V[vm], N[vm], K[vm], Q[vm], HQ[vm]; FU = FU.astype(np.int64)
# ---------- растр треугольников в карте ----------
@nb.njit
def raster(uv, F, sz):
    T = np.full((sz, sz), -1, np.int32); B = np.zeros((sz, sz, 2), np.float32)
    for t in range(len(F)):
        a, b, c = uv[F[t, 0]] * sz - .5, uv[F[t, 1]] * sz - .5, uv[F[t, 2]] * sz - .5; d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9: continue
        for y in range(max(0, int(min(a[1], b[1], c[1])) - 1), min(sz, int(max(a[1], b[1], c[1])) + 3)):
            for x in range(max(0, int(min(a[0], b[0], c[0])) - 1), min(sz, int(max(a[0], b[0], c[0])) + 3)):
                u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d; w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d; e = .012 if T[y, x] < 0 else 0.
                if u >= -e and w >= -e and u + w <= 1 + e: T[y, x] = t; B[y, x, 0] = u; B[y, x, 1] = w
    return T, B
TT, BB = raster(UV.astype(np.float64), FU, SZ); yy, xx = np.where(TT >= 0); tt = TT[yy, xx]; b1 = BB[yy, xx]; bw = np.stack([1 - b1.sum(1), b1[:, 0], b1[:, 1]], -1); M = len(tt); log('текселей', M)
ip = lambda A: (A[FU[tt]] * bw.reshape(M, 3, *([1] * (A.ndim - 1)))).sum(1)
PX, Nx, Kx = ip(VX), nrm(ip(NX)), KX[FU[tt][:, 0]]
e1, e2 = (VX[FU[:, 1]] - VX[FU[:, 0]]), (VX[FU[:, 2]] - VX[FU[:, 0]]); d1, d2 = (UV[FU[:, 1]] - UV[FU[:, 0]]), (UV[FU[:, 2]] - UV[FU[:, 0]])
def tbn():  # та же касательная система, что строит шейдер three.js по производным
    q0, q1, s0, s1 = e1[tt], e2[tt], d1[tt], d2[tt]; a, b = np.cross(q1, Nx), np.cross(Nx, q0); T = a * s0[:, :1] + b * s1[:, :1]; Bt = a * s0[:, 1:] + b * s1[:, 1:]; k = 1 / np.sqrt(np.maximum((T * T).sum(1), (Bt * Bt).sum(1)) + 1e-30); return T * k[:, None], Bt * k[:, None]
Tt, Bt = tbn(); log('касательные')
Nh = Nx.copy(); Nf = Nx.copy(); C = np.zeros((M, 3), np.float32); Ro = np.full(M, .8, np.float32); Kv = np.zeros(M, np.float32); EPS = .10
ax = np.where(np.abs(Nx[:, [1]]) < .9, [[0, 1., 0]], [[1., 0, 0]]); t1 = nrm(np.cross(ax, Nx)); t2 = np.cross(Nx, t1)
gi = np.where(Kx == 0)[0]
def bake(ix):
    p = PX[ix]; d, k = T0.query(p, k=4, workers=1); w = 1 / (d + .05); w /= w.sum(1, keepdims=True); nb_ = nrm((n0[k] * w[..., None]).sum(1)); pb = p - nb_ * ((p - v0[k[:, 0]]) * nb_).sum(1)[:, None]; fi = fid0[k[:, 0]]; a = nrm(np.cross(ax[ix], nb_)); b = np.cross(nb_, a); G = Glove(pb, nb_, fi); r = [G.c, G.r, G.k]; out = []
    for fx in (False, True):
        h = G.h if not fx else Glove(pb, nb_, fi, flex=True).h; ha = Glove(pb + a * EPS, nb_, fi, flex=fx).h; hb = Glove(pb + b * EPS, nb_, fi, flex=fx).h; out.append(nrm(nb_ - a * ((ha - h) / EPS)[:, None] - b * ((hb - h) / EPS)[:, None]))
    return r + out
from multiprocessing import Pool
ch = [gi[i:i + 60000] for i in range(0, len(gi), 60000)]
with Pool(2) as pool: res = pool.map(bake, ch, chunksize=1)
for ix, (c_, r_, k_, a, b) in zip(ch, res): C[ix] = c_; Ro[ix] = r_; Kv[ix] = k_; Nh[ix] = a; Nf[ix] = b
log('рельеф запечён')
qe1, qe2 = QX[FU[:, 1]] - QX[FU[:, 0]], QX[FU[:, 2]] - QX[FU[:, 0]]; names = {v: k for k, v in KIND.items()}
for kd in range(1, 9):
    ix = np.where(Kx == kd)[0]; nmk = names[kd]; q = ip(QX)[ix]; p = PX[ix]; ex = dict(ui=PARTS[0]['extra']['ui'], Hq=ip(HX)[ix]) if kd == 1 else None
    A2 = np.stack([e1[tt[ix]], e2[tt[ix]]], -1); inv = np.linalg.pinv(A2); JQ = np.einsum('ijk,ikl->ijl', np.stack([qe1[tt[ix]], qe2[tt[ix]]], -1), inv); h, c_, r_, k_ = shade(nmk, q, p, ex); gr = 0
    for tv in (t1[ix], t2[ix]): dq = np.einsum('ijk,ik->ij', JQ, tv) * EPS; gr = gr + tv * ((shade(nmk, q + dq, p + tv * EPS, ex)[0] - h) / EPS)[:, None]
    Nh[ix] = nrm(Nx[ix] - gr); Nf[ix] = Nh[ix]; C[ix] = c_; Ro[ix] = r_; Kv[ix] = k_
log('детали')
# ---------- затенение: лучи по высокой сетке вместе с деталями ----------
AS = min(SZ, 1024); st_ = SZ // AS; sel = (yy % st_ == st_ // 2) & (xx % st_ == st_ // 2); PV = [v1]; PF = [f0]; o = len(v1)
for p in PARTS[:4]: PV.append(p['v']); PF.append(p['f'] + o); o += len(p['v'])
def ao(ix, PV, PF, seed, R=26., NR=40):
    I = RayMeshIntersector(trimesh.Trimesh(np.concatenate(PV), np.concatenate(PF), process=False)); rg = np.random.default_rng(seed); acc = np.zeros(len(ix)); P_, n = PX[ix] + Nx[ix] * .45, nrm(Nx[ix] * .75 + Nh[ix] * .25); a, b = t1[ix], t2[ix]
    for s in range(NR):
        u = (s + rg.random(len(ix))) / NR; ph = rg.random(len(ix)) * 6.2832; r = np.sqrt(u); d = a * (r * np.cos(ph))[:, None] + b * (r * np.sin(ph))[:, None] + n * np.sqrt(1 - u)[:, None]; tr = I.intersects_first(P_, d); hit = tr >= 0
        if hit.any(): tc = ctr[tr[hit]]; dd = np.linalg.norm(tc - P_[hit], axis=1); acc[hit] += np.clip(1.15 - dd / R, 0, 1)
    return 1 - acc / NR
al = np.zeros((AS, AS), np.float32); wt = al.copy()
for grp in (Kx < 5, Kx >= 5):  # часы отдельно: на правой руке их нет
    ix = np.where(sel & grp)[0]; pv_, pf = list(PV), list(PF)
    if grp[ix[0]] and Kx[ix[0]] >= 5: q = len(np.concatenate(pv_)); [(pv_.append(p['v']), pf.append(p['f'] + sum(map(len, pv_[:-1])))) for p in PARTS[4:]]
    vv, ff = np.concatenate(pv_), np.concatenate(pf); ctr = vv[ff].mean(1); a = ao(ix, pv_, pf, 3); al[yy[ix] // st_, xx[ix] // st_] = a; wt[yy[ix] // st_, xx[ix] // st_] = 1
log('затенение')
def fill(img, mask):  # поля островов: ближайший тексель, чтобы мип-уровни не тащили чужой цвет
    i = distance_transform_edt(~mask, return_distances=False, return_indices=True); return img[tuple(i)]
al = fill(al, wt > 0); k = np.ones((3, 3), np.float32); bl = cv2.GaussianBlur(al, (0, 0), 1.0); AO = cv2.resize(bl, (SZ, SZ), interpolation=cv2.INTER_LINEAR) if st_ > 1 else bl
def enc(Nw):  # в касательные координаты шейдера
    A = np.stack([Tt, Bt, Nx], -1); x = np.linalg.solve(A + np.eye(3) * 1e-7, Nw[..., None])[..., 0]; x[:, 2] = np.maximum(x[:, 2], .06); x = nrm(x); return x[:, :2] * .5 + .5
mask = TT >= 0; put = lambda A: (lambda im: (im.__setitem__((yy, xx), A), fill(im, mask))[1])(np.zeros((SZ, SZ, A.shape[1]), np.float32)); en, ef = enc(Nh), enc(Nf); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
im_n = put(np.c_[en, Ro]); im_c = put(srgb(np.clip(C, 0, 1))); im_f = put(np.c_[ef, Kv * 0]); im_f[..., 2] = np.clip(AO * (1 - .35 * put(Kv[:, None])[..., 0]), 0, 1)
def save(im, name, q, size): a = np.clip(im * 255 + .5, 0, 255).astype(np.uint8)[::-1]; a = cv2.resize(a, (size, size), interpolation=cv2.INTER_AREA) if size != SZ else a; from PIL import Image; Image.fromarray(a).save(OUT + 'tex/' + name, quality=q, method=6, exact=True); log(name, os.path.getsize(OUT + 'tex/' + name) // 1024, 'КБ')
save(im_n, 'glove_n.webp', 92, SZ); save(im_c, 'glove_c.webp', 86, SZ); save(im_f, 'glove_f.webp', 88, max(1024, SZ // 2) if SZ > 1024 else SZ)
# ---------- запись ----------
order = np.argsort((KX[FU[:, 0]] >= 5).astype(int), kind='stable'); FU = FU[order]; ncut = int((KX[FU[:, 0]] < 5).sum()); n = len(vm)
hd = dict(n=n, tris=len(FU), right=ncut, bones=BN); arr = [('position', (VX / 1000).astype('<f4')), ('normal', (NX * 32767).round().astype('<i2')), ('uv', (UV * 65535).round().clip(0, 65535).astype('<u2')), ('skinIndex', o4[vm].astype('u1')), ('skinWeight', (W4[vm] * 255).round().astype('u1')), ('flex', FX[vm].astype('<f4')), ('index', FU.astype('<u2' if n < 65536 else '<u4'))]
off = 0; body = b''
for k, a in arr: b = a.tobytes(); b += b'\0' * (-len(b) % 4); hd[k] = [off, int(a.size)]; off += len(b); body += b
j = json.dumps(hd).encode(); j += b' ' * (-len(j) % 4); open(OUT + 'chars/glove.bin', 'wb').write(struct.pack('<I', len(j)) + j + body); log('готово', n, 'вершин', len(FU), 'треугольников, правая', ncut, len(body) // 1024, 'КБ')
