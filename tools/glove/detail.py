# ПЕРЧАТКА, шаг 2: выкройка и рельеф. H(p) в мм над гладкой формой: швы с двойной строчкой, рёбра на суставах, накладки, стёжка, замша, складки.
# Тот же рельеф идёт и в сетку (крупное), и в карту нормалей (всё). Материал каждой точки: цвет (линейный), шероховатость.
import numpy as np
from base import FG, FN, J, S, nrm
_R = np.random.default_rng(7); _G = _R.random((64, 64, 64), np.float32)
def noise(p, f, o=0.):
    q = p * f + o + 100.37; i = np.floor(q).astype(np.int32); t = (q - i).astype(np.float32); t = t * t * (3 - 2 * t); i &= 63; j = (i + 1) & 63; x0, y0, z0 = i.T; x1, y1, z1 = j.T; u, v, w = t.T
    a = _G[x0, y0, z0] * (1 - u) + _G[x1, y0, z0] * u; b = _G[x0, y1, z0] * (1 - u) + _G[x1, y1, z0] * u; c = _G[x0, y0, z1] * (1 - u) + _G[x1, y0, z1] * u; d = _G[x0, y1, z1] * (1 - u) + _G[x1, y1, z1] * u; return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w
fbm = lambda p, f: noise(p, f) * .55 + noise(p, f * 2.1, 7.) * .3 + noise(p, f * 4.3, 13.) * .15
g = lambda x, w: np.exp(-(x / w) ** 2)
def poly(x, y, P, r=0.):  # знаковое расстояние до многоугольника со скруглением r
    P = np.array(P, np.float32); d = np.full(x.shape, 1e9, np.float32); ins = np.zeros(x.shape, bool)
    for i in range(len(P)):
        a, b = P[i], P[(i + 1) % len(P)]; e = b - a; wx, wy = x - a[0], y - a[1]; t = np.clip((wx * e[0] + wy * e[1]) / (e @ e), 0, 1); d = np.minimum(d, (wx - e[0] * t) ** 2 + (wy - e[1] * t) ** 2); c = ((a[1] <= y) & (b[1] > y)) | ((b[1] <= y) & (a[1] > y)); xi = a[0] + (y - a[1]) / (b[1] - a[1] if abs(b[1] - a[1]) > 1e-6 else 1e-6) * e[0]; ins ^= c & (x < xi)
    d = np.sqrt(d); return np.where(ins, -d, d) - r
def line(x, y, P):  # расстояние до ломаной и длина вдоль неё
    P = np.array(P, np.float32); d = np.full(x.shape, 1e9, np.float32); l = np.zeros_like(d); L = 0
    for a, b in zip(P[:-1], P[1:]):
        e = b - a; n = np.hypot(*e); t = np.clip(((x - a[0]) * e[0] + (y - a[1]) * e[1]) / n / n, 0, 1); q = np.hypot(x - a[0] - e[0] * t, y - a[1] - e[1] * t); m = q < d; d = np.where(m, q, d); l = np.where(m, L + t * n, l); L += n
    return d, l
MCP = np.array([J[f + '-finger-phalanx-proximal'][:3, 3] * 1000 for f in FN[1:]])
SPINE = [(MCP[0, 0] + 7.5, MCP[0, 2] + 2.5), *[(q[0], q[2]) for q in MCP], (MCP[3, 0] - 5.5, MCP[3, 2] + 4)]
QUILT = [(24.5, -73), (2, -72.5), (-16, -66), (-32.5, -55), (-25, -23), (16, -23)]
HEEL = [(-30, -23), (-33, -52), (-23, -56), (-9, -38), (-8, -18), (-20, -14)]
UPPER = [(-36, -79), (-18, -92), (2, -98), (27, -97), (27, -84), (0, -81), (-19, -74), (-35, -65)]
CR = {'thumb': 27, 'index': 23, 'middle': 22, 'ring': 26, 'pinky': 22}   # где палец отходит от ладони
FAB, RIB, TPR, LEA, PAD = np.array([[.0122, .0127, .0134], [.0100, .0104, .0110], [.0080, .0082, .0087], [.0128, .0127, .0123], [.0092, .0092, .0093]], np.float32)

class Glove:
    """Накопитель рельефа: h высота, c цвет, r шероховатость, w где светлеет от износа, k впадины (грязь)"""
    def __init__(o, p, n, fid, micro=True, flex=False):
        N = len(p); o.p, o.n, o.fid, o.micro, o.flex = p.astype(np.float32), n.astype(np.float32), fid, micro, flex; o.h = np.zeros(N, np.float32); o.c = np.repeat(FAB[None], N, 0); o.r = np.full(N, .90, np.float32); o.w = np.zeros(N, np.float32); o.k = np.zeros(N, np.float32); o.run()
    def mat(o, m, c, r): m = np.clip(m, 0, 1); o.c += (c - o.c) * m[:, None]; o.r += (r - o.r) * m
    def stitch(o, d, l, m=1., L=2.05):  # строчка: утопленная нить бусинами
        if not o.micro: return
        t = (l / L) % 1; dash = S(0, .14, t) * S(.80, .66, t); a = g(d, .27) * m; o.h += a * (dash * .30 - .10); o.c += (np.array([.040, .040, .041], np.float32) - o.c) * (a * dash * .85)[:, None]; o.k += g(d, .45) * m * (1 - dash) * .5
    def panel(o, sd, l, th=.7, m=1., dbl=True, bev=.45):  # накладной слой ткани: ступенька, фаска, двойная строчка вдоль края
        o.h += th * S(bev, -bev, sd) * m; o.k += g(sd - bev, .5) * m * .9; o.w += g(sd + bev * 1.3, .35) * m * .7; o.stitch(sd + 1.55, l, m)
        if dbl: o.stitch(sd + 3.0, l + 1, m)
        o.h -= (g(sd + 1.55, .8) + (g(sd + 3.0, .8) if dbl else 0)) * .16 * m
    def seam(o, d, l, m=1., top=1.5):  # шов встык: валик с канавкой, строчка сбоку
        o.h += (.42 * g(np.abs(d) - .75, .62) - .42 * g(d, .28)) * m; o.k += g(d, .34) * m; o.w += g(np.abs(d) - .8, .3) * m * .35
        if top: o.stitch(d - top - .55, l, m); o.stitch(d - top - 1.9, l + 1, m)
    def run(o):
        p, n = o.p, o.n; x, y, z = p.T; up = S(.15, .45, n[:, 1]); dn = S(-.10, -.40, n[:, 1]); pal = o.fid < 0; mic = o.micro
        # ---- ладонь и тыл ----
        body = S(-4, -14, z)   # перед ремешком
        gl, sl = line(x, z, SPINE); sg = gl - 14.2; sq = poly(x, z, QUILT, 2.); web = np.sqrt(((x - 38) / 1.0) ** 2 + ((y + 19) / 1.05) ** 2 + ((z + 76) / 1.15) ** 2) - 19.5
        s_t, a_t, b_t, _ = FG['thumb'].loc(p); ph_t = np.arctan2(a_t, b_t); ath = np.abs(ph_t)
        nof = np.ones(len(p), np.float32); fg = o.fid >= 0
        for i, f in enumerate(FN):
            m = o.fid == i
            if m.any(): s = FG[f].loc(p[m])[0]; nof[m] = S(CR[f] + 2, CR[f] - 7, s)
        o.nof = nof; bk = up * nof; pm = dn * nof
        ny = n[:, 1]; edge = np.abs(ny - .02) * 26   # боковой шов тыл/ладонь по касательной
        lea = np.maximum(pm, S(.02, -.06, ny) * nof); o.mat(lea * S(4, -2, z), LEA, .74)
        o.seam((ny - .02) * 26, z, nof * S(0, -6, z) * S(26, 30, np.hypot(x - 42, z + 72)), top=1.4)
        o.mat(up * S(1, -1, sg) * nof, RIB, .85); o.panel(sg, sl, .7, up * S(-24, -30, z) * np.maximum(nof, .0), dbl=False)
        # стёганый тыл: ёлочка мягких валиков
        qx = x + 4 - (z + 48) * .10; q = z + np.abs(qx) * .42; t = q / 7.6; fr = t - np.floor(t); pil = np.sqrt(np.clip(1 - (2 * fr - 1) ** 2, 0, 1)); md = np.abs(qx); inq = S(.6, -1.0, sq) * bk; pil = np.minimum(pil, np.sqrt(np.clip(md / 3.2, 0, 1)) * .55 + .45)
        o.h += inq * (1.25 * pil - .25); o.k += inq * S(.45, .1, pil) * .8; o.stitch((np.minimum(fr, 1 - fr)) * 7.6 * .92, qx, inq * S(1.5, 2.6, md)); o.w += inq * S(.86, 1., pil) * .16; o.panel(sq, np.arctan2(z + 48, x + 4) * 30, .35, bk, dbl=False); o.mat(inq, FAB * .86, .88)
        # перепонка большого пальца: кожаная заплата
        wm = S(.4, -.4, web) * (1 - S(30, 36, s_t)); vis = np.where(fg & (o.fid > 1), 0, 1); wm = wm * vis; o.mat(wm, LEA * .80, .76); o.panel(web, np.arctan2(y + 19, x - 38) * 19, .55, vis * (1 - S(30, 36, s_t)) * S(.0, .0, 0. * x + 1), dbl=True)
        # ладонные накладки
        sh = poly(x, z, HEEL, 3.); o.mat(S(.4, -.4, sh) * pm, PAD, .64); o.panel(sh, np.arctan2(z + 34, x + 20) * 18, .95, pm)
        su = poly(x, z, UPPER, 2.); o.mat(S(.4, -.4, su) * pm, PAD, .66); o.panel(su, x, .85, pm, dbl=False)
        for a, b in [((14.8, -99), (12.0, -78)), ((-8.4, -97), (-8.0, -74)), ((-27.5, -88), (-24.5, -66))]: d, _ = line(x, z, [a, b]); o.h -= .75 * g(d, .75) * pm * S(1, -1, su); o.k += g(d, .7) * pm * S(1, -1, su)
        thn = np.maximum(np.abs(s_t - 14) - 15, np.maximum(np.abs(np.abs(ph_t) - 2.55) * 13 - 9.5, 0) + np.minimum(np.abs(np.abs(ph_t) - 2.55) * 13 - 9.5, 0)); tm = nof * S(2.0, 1.4, 0 * x + 1) * S(1.35, 1.7, ath) * S(16, 9, np.hypot(a_t, b_t) - 8); sth = np.hypot(np.maximum(np.abs(s_t - 14) - 10, 0), np.maximum(np.abs(ath - 2.5) * 13 - 6, 0)) - 4.; tm = np.where(ph_t < 0, 1, 1) * S(-.05, -.35, ny) * nof; o.mat(S(.4, -.4, sth) * tm, PAD, .64); o.panel(sth, s_t, .85, tm)
        # ладонные линии
        for P, w, A in [([(30, -78), (8, -70), (-12, -60), (-20, -48)], 1.3, .7), ([(24, -62), (10, -52), (2, -36), (0, -18)], 1.4, .8)]: d, _ = line(x, z, P); o.h -= A * g(d, w) * pm * (.6 + .8 * noise(p, .12)); o.k += g(d, w * .8) * pm * .4
        # ---- пальцы ----
        for i, f in enumerate(FN):
            m = np.where(o.fid == i)[0]
            if not len(m): continue
            o.finger(f, i, m)
        # ---- ткань у запястья: сборка и складки ----
        zf = S(-20, -8, z) ; cr = noise(np.stack([x * .10, y * .10, z * .55], -1), .9, 3.); o.h += zf * (np.abs(cr - .5) * 2.4 - .5) * .9
        gz = S(19, 24, z); rib = np.arctan2(y, x) * 27 / 2.6; rr = np.abs(np.sin(rib * np.pi)); o.h += gz * (.45 * rr ** .7); o.k += gz * S(.35, .05, rr) * .6; o.mat(gz, RIB * 1.15, .92)
        # мягкие заломы ткани по тылу и большому пальцу
        fd = noise(np.stack([x * .35 + z * .10, y * .3, z - x * .25], -1), .17, 5.); fd = 1 - np.abs(fd - .5) * 4; soft = np.clip(1 - S(.7, .55, o.r) , 0, 1); o.h += soft * nof * (1 - inq) * S(.35, 1., fd) * .55 * S(30, 10, np.abs(z + 20))
        big = fbm(p, .055); o.h += (big - .5) * .8 * nof
        # складки у перепонки: видны, когда большой палец прижат
        if o.flex:
            an = np.arctan2(y + 24, z + 72); wv = np.sin(an * 9 + noise(p, .06) * 3); o.h += S(16, 4, web) * vis * np.clip(1 - S(34, 40, s_t), 0, 1) * (np.abs(wv) ** .6 * 1.6 - .8)
        # ---- мелкая фактура ----
        if mic:
            le = S(.80, .70, o.r) * S(.50, .56, o.r); gr = noise(p, 1.15, 3.); g2 = noise(p, 2.3, 9.); o.h += le * (.045 * S(.3, .8, gr) + .025 * g2 - .03) ; cr = np.abs(noise(p, .42, 21.) * .6 + noise(p, .9, 4.) * .4 - .5); o.h -= le * .07 * g(cr, .025); o.k += le * g(cr, .02) * .25
            fa = S(.70, .80, o.r); u1 = x * .8 + y * .6 + z * .15; u2 = z + x * .2 - y * .25; tw = np.sin((u1 + u2) * 4.6) * np.sin((u1 - u2) * 4.6); o.h += fa * (.028 * tw + .05 * (noise(p, 1.6) - .5))
        n1 = fbm(p, .045); n2 = fbm(p + 40, .16); n3 = noise(p, .8, 2.)
        o.c *= (.80 + .28 * n2 + .22 * n3)[:, None]; o.k = np.clip(o.k, 0, 1.3); o.w = np.clip(o.w, 0, 1)
        we = o.w * S(.42, .62, n2 * .6 + n3 * .4 + .06); o.c += (np.array([.046, .045, .044], np.float32) - o.c) * (we * .55)[:, None]; o.r += (o.r * .82 - o.r) * we
        dust = S(.50, .68, n1 * .75 + n3 * .25) * .12 + np.clip(o.k, 0, 1) * S(.40, .60, n1) * .24; o.c += (np.array([.060, .054, .045], np.float32) - o.c) * dust[:, None]; o.r += (.95 - o.r) * dust * .8
        o.c *= (1 - .55 * np.clip(o.k, 0, 1))[:, None]
        pol = S(-.1, -.5, ny) * S(.48, .62, fbm(p + 9, .07)) * S(.78, .66, o.r); o.r -= .07 * pol; o.c *= (1 + .25 * pol)[:, None]   # вытертая ладонь лоснится
    def finger(o, f, i, m):
        F = FG[f]; p = o.p[m]; s, a, b, _ = F.loc(p); r = F.rad(s) + 1.; ph = np.arctan2(a, b); ap = np.abs(ph); sg = np.sign(ph); J1, J2, J3 = F.J[1], F.J[2], F.J[3]; th = f == 'thumb'; cr = CR[f]; q = Glove.__new__(Glove); q.micro = o.micro; q.h = o.h[m]; q.c = o.c[m]; q.r = o.r[m]; q.w = o.w[m]; q.k = o.k[m]; N = len(m)
        on = S(cr - 3, cr + 2, s); ds = b + .29 * r; dors = S(-.35, .35, ds); pal = 1 - dors; arc = ph * r; fk = {'thumb': 1.1, 'index': 1, 'middle': 1, 'ring': .96, 'pinky': .86}[f]
        q.mat(pal * on, LEA * .92, .70)
        # боковые швы: ладонная часть и тыльная вставка
        end = S(J3 + 5, J3 + 1, s); al = np.where(s > J3 + 4, s + arc * .5, s); q.seam(ds, al, on, top=None); q.stitch(-ds - 1.5, al, on)   # шов идёт по боку и через кончик пальца
        q.panel((ap - 1.12) * r, s, .40, on * S(J2 + 7, J2 + 4, s) * dors, dbl=False, bev=.35)
        # рёбра на суставах
        for c, w, pt, A in [(J1, 9.4 * fk, 2.55, .95), (J2, 5.2 * fk, 2.2, .75)] if not th else [(J1, 8.2, 2.5, .85), (J2, 8.4, 2.5, .95)]:
            u = s - c; wy = 1.02; sd = np.maximum(np.abs(u) - w, (ap - wy) * r); reg = S(.35, -.35, sd); t = u / pt; v = np.abs(np.sin(np.pi * t)); prof = np.sqrt(np.clip(v, 0, 1)) * A - .35 * A
            if o.flex: prof = prof * .55 + .35 * g(u, 5)
            q.h += reg * prof * S(1.02, .80, ap) + g(np.maximum(np.abs(u) - w, 0), .8) * 0; q.k += reg * S(.40, .06, v) * 1.0; q.w += reg * S(.93, 1, v) * .45; q.mat(reg, RIB, .80); e = np.abs(sd); q.h += .30 * g(sd - .55, .5) * S(1.2, 1.0, ap); q.k += g(sd, .3) * S(1.2, 1.05, ap) * .8
        # литые накладки на фалангах
        pads = ([(cr + 1.0, J1 - 10.6 * fk)] if f == 'middle' else []) + ([(J1 + 10.4 * fk, J2 - 6.0 * fk)] if not th else [(J1 + 9.6, J2 - 9.4)])
        for s0, s1 in pads:
            if s1 - s0 < 3.5: s0 = (s0 + s1) / 2 - 1.75; s1 = s0 + 3.5
            hl = (s1 - s0) / 2; u = s - (s0 + s1) / 2; hw = 6.0 * fk; rr = 2.0; dx = np.abs(arc) - hw + rr; dz = np.abs(u) - hl + min(rr, hl * .8); r0 = min(rr, hl * .8); sd = np.hypot(np.maximum(dx, 0), np.maximum(dz, 0)) + np.minimum(np.maximum(dx, dz), 0) - (rr + r0) / 2; b1 = np.clip(-sd / 1.15, 0, 1); q.h += 1.45 * np.sqrt(np.clip(1 - (1 - b1) ** 2, 0, 1)); q.k += g(sd - .3, .45); reg = S(.25, -.25, sd); q.mat(reg, TPR, .44); q.w += g(sd + .75, .4) * reg
            q.h -= .30 * g(sd + 2.3, .32); q.k += .55 * g(sd + 2.3, .3)   # врезная линия по контуру
        # кончик: кожаный напёрсток со швом поперёк
        e = J2 + (5.6 if not th else 6.) * fk + .9 * np.cos(ph) * 1.6; cap = S(-.4, .4, s - e); q.mat(cap * pal, LEA * .85, .72); q.mat(cap * dors, FAB * .72, .80); q.h += .35 * cap; q.k += g(s - e, .42) * .9; q.stitch(s - e - 1.5, arc, 1.); q.stitch(s - e - 2.9, arc + 1, 1.); q.w += cap * S(J3 + 1, J3 + 6, s) * .30
        if f in ('thumb', 'index', 'middle'):  # гладкое пятно на подушечке
            sd = np.hypot((s - J3 + 1.) / 1.25, (np.pi - ap) * r) - 5.2 * fk; reg = S(.3, -.3, sd); q.h += -.22 * reg; q.k += g(sd, .35) * .8; q.mat(reg, PAD, .60)
        # ладонная сторона: поперечные прорези на сгибах
        for c, wd in [(J1, 1.), (J2, .8)]:
            for dv in (-2.6, 0, 2.6): q.h -= .38 * g(s - c - dv * wd, .55) * pal * S(1.9, 2.3, ap); q.k += .55 * g(s - c - dv * wd, .5) * pal * S(1.9, 2.3, ap)
        if o.flex:  # согнутый палец: ткань собирается внутри сустава и расходится лучами по бокам
            nz = noise(p, .16, 11.)
            for c, w, A in [(J1, 1.0, 1.0), (J2, .8, .75)] + ([(9., 1.2, 1.)] if not th else []):
                u = (s - c) / w; inn = S(1.2, 2.5, ap); q.h += A * (-1.7 * g(u + (nz - .5) * 1.5, 1.2) + 1.15 * g(np.abs(u) - 3.6, 1.7) - .5 * g(np.abs(u) - 6.4, .9)) * inn; q.k += (g(u, 1.3) * .9 + .35 * g(np.abs(u) - 6.4, .9)) * inn
                sid = S(.95, 1.4, ap) * S(2.6, 2.0, ap); an = np.arctan2(u, (2.6 - ap) * 6.5); wv = np.abs(np.sin(an * 3.4 + nz * 1.5)); q.h += A * sid * (wv ** .6 - .6) * 1.0 * g(u, 7.5); q.k += sid * S(.35, .05, wv) * g(u, 7) * .7
        # слабые морщины в покое
        n0 = noise(np.stack([s * .9, ph * 1.2, 0 * s + i * 7], -1), .55, 2.); q.h += on * S(.0, .3, q.r - .6) * .35 * (n0 - .5) * S(J3, J3 - 6, s)
        for K in 'hcrwk': getattr(o, K)[m] = getattr(q, K)
def fingers_of(p):
    best = np.full(len(p), 2.6, np.float32); fid = np.full(len(p), -1, np.int32)
    for i, f in enumerate(FN):
        gg = FG[f]; k = np.where(np.all((p > gg.P.min(0) - 18) & (p < gg.P.max(0) + 18), 1))[0]; d = gg.dist(p[k]); s = gg.loc(p[k])[0]; ok = (d < best[k]) & (s > (CR[f] - 9 if i else 22)); fid[k[ok]] = i; best[k[ok]] = d[ok]
    return fid
