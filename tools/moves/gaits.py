# Из записей CMU вырезает средний шаг: 32 фазы таза, груди, головы, рук и стоп. Фаза 0: левая стопа коснулась пола, правая около 0.5
import sys, numpy as np
from bvh import parse, fk
N = 32
def smooth(x, k):
    w = np.hanning(2 * k + 3)[1:-1]; w /= w.sum(); pad = np.pad(x, [(k, k)] + [(0, 0)] * (x.ndim - 1), mode='edge'); return np.apply_along_axis(lambda c: np.convolve(c, w, 'valid'), 0, pad)
def ypr(M):   # поворот тела: рыскание, наклон вперёд (+), крен (+ к левому плечу вниз); M = Y(yaw) X(pitch) Z(roll)
    return np.stack([np.arctan2(M[:, 0, 2], M[:, 2, 2]), np.arcsin(np.clip(-M[:, 1, 2], -1, 1)), np.arctan2(M[:, 1, 0], M[:, 1, 1])], 1)
def Y(a): c, s, z, o = np.cos(a), np.sin(a), np.zeros_like(a), np.ones_like(a); return np.moveaxis(np.array([[c, z, s], [z, o, z], [-s, z, c]]), -1, 0)
def peaks(x, d):
    r = []; n = len(x)
    for i in range(1, n - 1):
        a, b = max(0, i - d), min(n, i + d + 1)
        if x[i] >= x[a:b].max() and (not r or i - r[-1] > d // 2): r.append(i)
    return r
def load(path, rate=1):
    J, D, dt = parse(path); D = D[1:]; P, R = fk(J, D); dt *= rate; k = max(1, int(.02 / dt)); U = {q: P[q] for q in P}
    leg = np.median(np.linalg.norm(P['LeftUpLeg'] - P['LeftLeg'], axis=1) + np.linalg.norm(P['LeftLeg'] - P['LeftFoot'], axis=1)); return U, R, dt, leg
def frames(P, R, dt, leg):
    hip = P['Hips'] / leg; yaw = np.unwrap(ypr(R['Hips'])[:, 0]); head = smooth(yaw, int(.6 / dt)); return hip, head
def extract(path, want=None, rate=1, vmin=.2, vmax=9, turn=.35, mirror=False):
    P, R, dt, leg = load(path, rate); hip, head = frames(P, R, dt, leg); n = len(hip); C = smooth(hip[:, [0, 2]], int(.35 / dt)); V = np.gradient(C, dt, axis=0); sp = np.linalg.norm(V, axis=1); inv = Y(-head)
    loc = lambda v: np.einsum('nij,nj->ni', inv, v); vl = loc(np.stack([V[:, 0], 0 * sp, V[:, 1]], 1)); direc = np.arctan2(vl[:, 0], vl[:, 2])   # 0 вперёд, + влево
    c3 = np.stack([C[:, 0], 0 * sp, C[:, 1]], 1); f = {s: loc(P[s + 'Foot'] / leg - c3) for s in ('Left', 'Right')}; t = {s: loc(P[s + 'ToeBase'] / leg - c3) for s in ('Left', 'Right')}
    ud = np.stack([np.sin(direc), np.cos(direc)], 1); al = {s: smooth(f[s][:, 0] * ud[:, 0] + f[s][:, 2] * ud[:, 1], max(1, int(.02 / dt))) for s in f}; d = int(.28 / dt); on = {s: peaks(al[s], d) for s in f}; off = {s: peaks(-al[s], d) for s in f}
    fast = np.median(sp[sp > vmin]) > 2.4 if (sp > vmin).any() else False
    if fast:   # бег: опора короче, чем вынос ноги, поэтому касание и отрыв ищем по высоте носка
        for s in ('Left', 'Right'):
            h = smooth(P[s + 'ToeBase'][:, 1:2] / leg, max(1, int(.012 / dt)))[:, 0]; g = np.percentile(h, 3) + .06; low = h < g; a = [i for i in range(1, n) if low[i] and not low[i - 1]]; b = [i for i in range(1, n) if not low[i] and low[i - 1]]; on[s] = a; off[s] = b
    rel = lambda b: ypr(np.einsum('nij,njk->nik', inv, R[b])); pelv, chest, hd, lf, rf = rel('Hips'), rel('Spine1'), rel('Head'), rel('LeftFoot'), rel('RightFoot'); lt, rt = rel('LeftToeBase'), rel('RightToeBase')
    ch = Y(-ypr(R['Spine1'])[:, 0]); arm = []
    for s in ('Left', 'Right'):
        for a, b in ((s + 'Arm', s + 'ForeArm'), (s + 'ForeArm', s + 'Hand')): q = P[b] - P[a]; q = np.einsum('nij,nj->ni', ch, q); arm.append(q / np.linalg.norm(q, axis=1, keepdims=True))
    X = np.concatenate([hip[:, :1] * 0 + loc(np.stack([hip[:, 0] - C[:, 0], 0 * sp, hip[:, 2] - C[:, 1]], 1))[:, [0]], hip[:, 1:2], loc(np.stack([hip[:, 0] - C[:, 0], 0 * sp, hip[:, 2] - C[:, 1]], 1))[:, [2]], pelv, chest, hd, f['Left'], lf, lt[:, 1:2], f['Right'], rf, rt[:, 1:2]] + arm, 1)
    cyc, info = [], []
    for a, b in zip(on['Left'][:-1], on['Left'][1:]):
        T = (b - a) * dt; v = sp[a:b].mean() 
        if not .4 < T < 2.2 or not vmin < v < vmax or abs(head[b] - head[a]) > turn or np.ptp(sp[a:b]) > .5 * v + .15: continue
        dr = np.arctan2(np.sin(direc[a:b]).mean(), np.cos(direc[a:b]).mean())
        if want is not None and abs(np.arctan2(np.sin(dr - want), np.cos(dr - want))) > .5: continue
        r = [q for q in on['Right'] if a < q < b]; lo = [q for q in off['Left'] if a < q < b]; ro = [q for q in off['Right'] if a - .3 / dt < q < b]
        if len(r) != 1 or len(lo) != 1: continue
        ro = [q for q in ro if q < r[0]]; 
        if not ro: continue
        ph = np.linspace(a, b, N + 1)[:-1]; cyc.append(np.stack([np.interp(ph, np.arange(n), X[:, c]) for c in range(X.shape[1])], 1)); info.append([T, v, dr, (r[0] - a) / (b - a), (lo[0] - a) / (b - a), 1 - (r[0] - ro[-1]) / (b - a)])
    return np.array(cyc), np.array(info)
if __name__ == '__main__':
    import glob, os
    S = '/home/claude/lab/bo/cmu/'
    for f in sys.argv[1:]:
        r = 2 if f[:3] in ('141', '143') else 1; c, i = extract(S + f + '.bvh', rate=r)
        if not len(c): print(f, 'нет'); continue
        q = np.degrees(i[:, 2]); print(f, 'циклов', len(c), 'T %.2f' % np.median(i[:, 0]), 'v/ног %.2f' % np.median(i[:, 1]), 'v м/с %.2f' % (np.median(i[:, 1]) * .86), 'шаг %.2f' % (np.median(i[:, 0] * i[:, 1]) * .43), 'направл', np.round(np.sort(q)[[0, len(q) // 2, -1]]), 'пр %.2f' % np.median(i[:, 3]), 'опора %.2f %.2f' % (np.median(i[:, 4]), np.median(i[:, 5])), 'разброс', np.round(c.std(0).mean(0)[[1, 3, 4, 5, 8, 12, 13]], 3))
