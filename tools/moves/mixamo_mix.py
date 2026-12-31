# Добавляет в moves.bin походки и покой из записей Mixamo (вооружённый боец). Остальные записи CMU остаются.
import sys, json, struct, numpy as np
sys.argv, ARGS = [sys.argv[0], '-', '-'], sys.argv[1:]
MOVES, JD, OUT, TOOLS = ARGS
sys.path.insert(0, TOOLS); import gaits
src = open(TOOLS + '/build.py').read()
cut = src.index("head = {'phases'")
ns = {}
def Rm(q):
    x, y, z, w = q[..., 0], q[..., 1], q[..., 2], q[..., 3]
    return np.stack([np.stack([1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], -1), np.stack([2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], -1), np.stack([2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)], -1)], -2)
M = np.diag([-1., 1, 1]); SW = lambda n: n.replace('Left', '#').replace('Right', 'Left').replace('#', 'Right')
def mix_load(path, rate=1):
    name, *opt = path.split('/')[-1].replace('.bvh', '').split('~')
    d = json.load(open(f'{JD}/out_{name}.json'))
    P = {k: np.array(v) for k, v in d['P'].items()}; R = {k: Rm(np.array(v)) @ Rm(np.array(d['def'][k]['q'])).T for k, v in d['Q'].items()}
    if 'mirror' in opt: P = {SW(k): v @ M for k, v in P.items()}; R = {SW(k): M @ v @ M for k, v in R.items()}
    n = d['n']; step = P['Hips'][-1] - P['Hips'][0]; step[1] = 0
    reps = 8
    P = {k: np.concatenate([v[:-1] + i * step for i in range(reps)]) for k, v in P.items()}; R = {k: np.concatenate([v[:-1]] * reps) for k, v in R.items()}
    leg = np.median(np.linalg.norm(P['LeftUpLeg'] - P['LeftLeg'], axis=1) + np.linalg.norm(P['LeftLeg'] - P['LeftFoot'], axis=1))
    return P, R, 1 / 120, leg
gaits.load = mix_load
ns.update(sys=sys, json=json, struct=struct, np=np)
body = src[:cut].replace("SRC, OUT = sys.argv[1], sys.argv[2]", "SRC, OUT = '.', None")
exec(body, ns); ns['load'] = mix_load
# старый файл: разбираем, заменяем записи
b = open(MOVES, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; H = json.loads(b[4:4+n]); D = np.frombuffer(b[4+n:], '<i2')
get = lambda a: D[a[0]:a[0]+H_len[a[0]]] * a[1]
refs = []
for g in H['gaits']: refs += g['body'] + g['foot'][0] + g['foot'][1]
for i in H['idles']: refs += i['ch']
starts = sorted(r[0] for r in refs); H_len = {s: (starts[i+1] if i+1 < len(starts) else len(D)) - s for i, s in enumerate(starts)}
G = {g['n']: ({k: g[k] for k in ('n', 'T', 'v', 'dir', 'duty', 'fx', 'fz', 'fy')}, [get(r) for r in g['body']], [[get(r) for r in f] for f in g['foot']]) for g in H['gaits']}
I = {i['n']: (i['fps'], [get(r) for r in i['ch']]) for i in H['idles']}
# игровое имя: запись Mixamo, направление, зеркально
NEW = {'Rifle_Walk': (['normal', 'relaxed', 'plain', 'steady', 'cool', 'macho', 'straight'], 0), 'Rifle_Run': (['run'], 0), 'Rifle_Crouch_Walk': (['sneak'], 0), 'Backwards_Rifle_Walk': (['back', 'back2'], np.pi), 'Rifle_Side_Step~mirror': (['side', 'side2'], 1.57)}
for rec, (names, want) in NEW.items():
    try:
        m, B, F = ns['gait'](names[0], rec, want)
    except Exception as e:
        print('НЕ ВЫШЛО', rec, repr(e)); continue
    for nm in names:
        mm = {k: (np.round(v, 4).tolist() if not isinstance(v, str) else v) for k, v in m.items()}; mm['n'] = nm
        G[nm] = (mm, [B[:, j] for j in range(B.shape[1])], [[F[s, :, j] for j in range(F.shape[2])] for s in (0, 1)])
def idle_of(rec):
    P, _, dt, _ = mix_load(rec); L = len(P['Hips']) * dt / 8
    return ns['idle'](rec, rec, 0, L, 10)
for rec, names in (('Rifle_Idle', ['wait', 'wait2', 'wait3']), ('Rifle_Aiming_Idle', ['idle'])):
    X = idle_of(rec)
    for nm in names: I[nm] = (10, [X[:, j] for j in range(X.shape[1])])
head = {'phases': H['phases'], 'swing': H['swing'], 'gaits': [], 'idles': []}; blob = []; pos = 0
def put(A):
    global pos
    A = np.asarray(A, float); s = max(1e-6, np.abs(A).max()) / 32000; blob.append(np.round(A / s).astype('<i2').tobytes()); o = pos; pos += A.size; return [o, s]
for nm, (m, B, F) in G.items(): m = dict(m); m['body'] = [put(x) for x in B]; m['foot'] = [[put(x) for x in f] for f in F]; head['gaits'].append(m)
for nm, (fps, c) in I.items(): head['idles'].append({'n': nm, 'len': len(c[0]), 'fps': fps, 'ch': [put(x) for x in c]})
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(OUT, 'wb').write(struct.pack('<I', len(h)) + h + b''.join(blob)); print('записано', 4 + len(h) + pos * 2)
