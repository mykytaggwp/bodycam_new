# Чтение BVH и прямая кинематика. Числа CMU: ось Y вверх, человек в нулевой позе смотрит в +Z, левая сторона +X
import numpy as np
def parse(path):
    t = open(path, encoding='latin-1').read().split(); i = 0; J = []; st = []; ch = []
    while t[i] != 'MOTION':
        k = t[i]
        if k in ('ROOT', 'JOINT'): J.append({'n': t[i + 1], 'p': st[-1] if st else -1}); cur = len(J) - 1; i += 2
        elif k == 'End': J.append({'n': J[cur]['n'] + '_end', 'p': cur, 'end': 1}); cur = len(J) - 1; i += 2
        elif k == '{': st.append(cur); i += 1
        elif k == '}': st.pop(); cur = st[-1] if st else -1; i += 1
        elif k == 'OFFSET': J[cur]['o'] = np.array([float(v) for v in t[i + 1:i + 4]]); i += 4
        elif k == 'CHANNELS': n = int(t[i + 1]); J[cur]['c'] = t[i + 2:i + 2 + n]; J[cur]['i'] = len(ch); ch += J[cur]['c']; i += 2 + n
        else: i += 1
    n = int(t[i + 2]); dt = float(t[i + 5]); D = np.array(t[i + 6:i + 6 + n * len(ch)], dtype=np.float64).reshape(n, len(ch)); return J, D, dt
def rot(ax, a):
    c, s = np.cos(a), np.sin(a); z, o = np.zeros_like(a), np.ones_like(a)
    M = {'X': [[o, z, z], [z, c, -s], [z, s, c]], 'Y': [[c, z, s], [z, o, z], [-s, z, c]], 'Z': [[c, -s, z], [s, c, z], [z, z, o]]}[ax]; return np.moveaxis(np.array(M), -1, 0)
def fk(J, D):
    P, R = {}, {}; n = len(D)
    for j in J:
        L = np.broadcast_to(np.eye(3), (n, 3, 3)).copy(); T = np.broadcast_to(j['o'], (n, 3)).copy()
        for k, c in enumerate(j.get('c', [])):
            v = D[:, j['i'] + k]
            if 'position' in c: T[:, 'XYZ'.index(c[0])] = v + (0 if j['p'] < 0 else j['o']['XYZ'.index(c[0])])
            else: L = L @ rot(c[0], np.radians(v))
        if j['p'] < 0: P[j['n']], R[j['n']] = T, L
        else: q = J[j['p']]['n']; R[j['n']] = R[q] @ L; P[j['n']] = P[q] + np.einsum('nij,nj->ni', R[q], T)
    return P, R
