# Собирает assets/chars/moves.bin: походки и покой из записей CMU (http://mocap.cs.cmu.edu, проект финансировался NSF EIA-0196217)
# Запуск: python3 build.py <папка с bvh> <куда писать>. Файлы BVH: https://github.com/una-dinosauria/cmu-mocap, data/<номер человека>/<номер>_<запись>.bvh
import sys, json, struct, numpy as np
from gaits import extract, load, frames, ypr, Y, smooth, N
SRC, OUT = sys.argv[1], sys.argv[2]; K = 12
# имя: запись, направление, пределы скорости (длин ноги в секунду)
G = {'normal': ('91_31', 0), 'relaxed': ('142_13', 0), 'cool': ('142_04', 0), 'plain': ('143_32', 0), 'steady': ('139_28', 0), 'macho': ('91_33', 0), 'straight': ('91_02', 0), 'quick': ('91_17', 0), 'rushed': ('142_14', 0), 'sneak': ('139_29', 0), 'run': ('143_01', 0), 'back': ('141_31', np.pi), 'back2': ('143_39', np.pi), 'side': ('141_32', 1.0), 'side2': ('143_40', 1.85), 'gut': ('91_26', 0), 'limp': ('91_24', 0)}
IDLE = {'wait': ('40_10', 4, 28), 'wait2': ('40_11', 6, 30), 'wait3': ('40_10', 28, 50), 'idle': ('140_06', 1, 27), 'shift': ('139_02', .3, 7.4), 'stand': ('140_07', .5, 9.8), 'pause': ('141_20', .5, 12.2), 'look': ('139_01', .5, 8.8)}
R = lambda a: np.concatenate([a, a[:1]])
def fit(c, on, k):   # ось времени цикла: правая стопа касается ровно в 0.5
    x = np.linspace(0, 1, N + 1)[:-1]; src = np.where(x < .5, x / .5 * on, on + (x - .5) / .5 * (1 - on)); t = np.linspace(0, 1, N + 1); return np.stack([np.interp(src, t, R(c[:, j])) for j in range(c.shape[1])], 1)
def at(c, p): p = np.asarray(p) % 1; return np.interp(p, np.linspace(0, 1, N + 1), R(c))
def gait(name, rec, want):
    rate = 2 if rec[:3] in ('141', '143') else 1; c, info = extract(f'{SRC}/{rec}.bvh', want=want, rate=rate, turn=.5); m = np.median(info[:, 1]); q = np.abs(info[:, 1] - m) < .35 * m; c, info = c[q], info[q]
    T, v, _, on, d0, d1 = np.median(info, 0); dr = np.arctan2(np.sin(info[:, 2]).mean(), np.cos(info[:, 2]).mean()); c = np.mean([fit(x, i[3], N) for x, i in zip(c, info)], 0); duty = (d0 + d1) / 2; st = v * T; u = np.array([np.sin(dr), np.cos(dr)]); foot = []; ph = np.linspace(0, 1, N + 1)[:-1]
    for s, b, p0 in ((1, 12, 0), (-1, 19, .5)):
        X, H, Z, yaw, pit, rol = (c[:, b + i] for i in range(6)); mid = p0 + duty * .42; x0, z0, h0, y0, r0 = at(X, mid), at(Z, mid), at(H, mid), at(yaw, mid), at(pit, mid)
        wx = lambda p: at(X, p) + u[0] * (p - mid) * st - x0; wz = lambda p: at(Z, p) + u[1] * (p - mid) * st - z0; al = lambda p: wx(p) * u[0] + wz(p) * u[1]; sd = lambda p: wx(p) * u[1] - wz(p) * u[0]
        w = p0 + np.linspace(0, duty, K); g = p0 + duty + np.linspace(0, 1 - duty, K); k = np.linspace(0, 1, K); lin = lambda f: f(g) - (f(g[0]) * (1 - k) + f(g[-1]) * k); s_ = (al(g) - al(g[0])) / (al(g[-1]) - al(g[0]))
        foot.append({'x': x0, 'z': z0 - at(Z, mid) + z0 * 0 + (z0 if abs(np.cos(dr)) < .8 else 0), 'yaw': y0, 'h0': h0, 'tab': np.stack([at(pit, w) - r0, np.clip(np.maximum.accumulate(s_), 0, 1), lin(lambda p: at(H, p)), lin(sd), at(pit, g) - r0, at(yaw, g) - y0], 1)})
    B = np.concatenate([c[:, 0:12], c[:, 26:38]], 1); drop = DROP(rec, rate); B[:, 1] -= drop + (foot[0]['h0'] + foot[1]['h0']) / 2; B[:, 0] -= B[:, 0].mean(); B[:, 2] -= B[:, 2].mean()
    if want == 0:   # прямая ходьба: убираем случайный перекос записи
        for j in (3, 5, 6, 8, 9, 11): B[:, j] -= B[:, j].mean()
    for j, m0 in ((4, .13), (7, .22)): B[:, j] -= max(0, B[:, j].mean() - m0)   # слишком сгорбленные записи распрямляем, движение остаётся
    print(f'{name:9s} {rec:7s} циклов {len(info):2d} T {T:.2f} v {v:.2f} напр {np.degrees(dr):.0f} опора {duty:.2f} | таз: выс {B[:,1].mean():.3f}±{np.ptp(B[:,1])/2:.3f} качание {np.ptp(B[:,0])/2:.3f} повороты {np.round(np.degrees(np.ptp(B[:,3:6],axis=0))/2,1)} грудь {np.round(np.degrees(np.ptp(B[:,6:9],axis=0))/2,1)} накл {np.degrees(B[:,7].mean()):.0f} голова накл {np.degrees(B[:,10].mean()):.0f} | стопа x {foot[0]["x"]:.2f} {foot[1]["x"]:.2f} носки {np.degrees(foot[0]["yaw"]):.0f} {np.degrees(foot[1]["yaw"]):.0f} подъём {foot[0]["tab"][:,2].max():.3f} тангаж {np.degrees(foot[0]["tab"][:,0].min()):.0f}..{np.degrees(foot[0]["tab"][:,0].max()):.0f}')
    return {'n': name, 'T': T, 'v': v, 'dir': dr, 'duty': duty, 'fx': [foot[0]['x'], foot[1]['x']], 'fz': [foot[0]['z'], foot[1]['z']], 'fy': [foot[0]['yaw'], foot[1]['yaw']]}, B, np.stack([f['tab'] for f in foot])
_d = {}
def DROP(rec, rate):
    if rec not in _d: P, _, _, leg = load(f'{SRC}/{rec}.bvh', rate); _d[rec] = np.median((P['Hips'] - (P['LeftUpLeg'] + P['RightUpLeg']) / 2)[:, 1]) / leg
    return _d[rec]
def idle(name, rec, a, b, fps=10):   # покой в осях стоп: переступания и повороты остаются, медленный увод убран
    rate = 2 if rec[:3] in ('141', '143') else 1; P, Rr, dt, leg = load(f'{SRC}/{rec}.bvh', rate); n = len(P['Hips']); s = slice(int(a / dt), min(n, int(b / dt))); fy = [np.unwrap(ypr(Rr[q + 'Foot'])[:, 0]) for q in ('Left', 'Right')]; fy[1] += np.round((fy[0].mean() - fy[1].mean()) / 2 / np.pi) * 2 * np.pi
    h0 = smooth((fy[0] + fy[1]) / 2, int(.9 / dt)); inv = Y(-h0); loc = lambda v: np.einsum('nij,nj->ni', inv, v); fc = smooth((P['LeftFoot'] + P['RightFoot']) / 2 / leg, int(.7 / dt)); k = int(.06 / dt)
    f = {q: loc(P[q + 'Foot'] / leg - fc * [1, 0, 1]) for q in ('Left', 'Right')}; h = loc(P['Hips'] / leg - fc * [1, 0, 1]); rel = lambda B: ypr(np.einsum('nij,njk->nik', inv, Rr[B])); hf = np.percentile(np.concatenate([f['Left'][s][:, 1], f['Right'][s][:, 1]]), 20); drop = np.median((P['Hips'] - (P['LeftUpLeg'] + P['RightUpLeg']) / 2)[:, 1]) / leg; h[:, 1] -= drop + hf
    ch = Y(-ypr(Rr['Spine1'])[:, 0]); arm = []
    for q in ('Left', 'Right'):
        for A, B in ((q + 'Arm', q + 'ForeArm'), (q + 'ForeArm', q + 'Hand')): w = np.einsum('nij,nj->ni', ch, P[B] - P[A]); arm.append(w / np.linalg.norm(w, axis=1, keepdims=True))
    X = np.concatenate([h, rel('Hips'), rel('Spine1'), rel('Head')] + arm + [f['Left'][:, [0, 2]], rel('LeftFoot')[:, :1], f['Right'][:, [0, 2]], rel('RightFoot')[:, :1]], 1); X = smooth(X, k)[s]
    t = np.arange(0, len(X) * dt - .01, 1 / fps); X = np.stack([np.interp(t, np.arange(len(X)) * dt, X[:, j]) for j in range(X.shape[1])], 1); X[:, [3, 6, 9]] -= X[:, [3]].mean()
    print(f'{name:9s} {rec:7s} {len(t)/fps:.1f} c таз выс {X[:,1].mean():.3f}..{X[:,1].min():.3f} качание x {np.ptp(X[:,0])/2:.3f} z {np.ptp(X[:,2])/2:.3f} повороты {np.round(np.degrees(X[:,3:12].std(0)),1)} средние {np.round(np.degrees(X[:,3:12].mean(0)),0)} стопы {np.round(X[:,24:].mean(0),2)} размах {np.round(np.ptp(X[:,24:],axis=0),2)}'); return X
head = {'phases': N, 'swing': K, 'gaits': [], 'idles': []}; blob = []; pos = 0
def put(A):
    global pos
    A = np.asarray(A, dtype=np.float64); s = max(1e-6, np.abs(A).max()) / 32000; blob.append(np.round(A / s).astype('<i2').tobytes()); o = pos; pos += A.size; return [o, s]
for n, (rec, w) in G.items():
    m, B, F = gait(n, rec, w); m = {k: (np.round(v, 4).tolist() if not isinstance(v, str) else v) for k, v in m.items()}; m['body'] = [put(B[:, j]) for j in range(B.shape[1])]; m['foot'] = [[put(F[s, :, j]) for j in range(F.shape[2])] for s in (0, 1)]; head['gaits'].append(m)
for n, (rec, a, b) in IDLE.items(): X = idle(n, rec, a, b); head['idles'].append({'n': n, 'len': len(X), 'fps': 10, 'ch': [put(X[:, j]) for j in range(X.shape[1])]})
H = json.dumps(head, separators=(',', ':')).encode(); H += b' ' * (-len(H) % 4); open(OUT, 'wb').write(struct.pack('<I', len(H)) + H + b''.join(blob)); print('записано', OUT, 4 + len(H) + pos * 2, 'байт')
