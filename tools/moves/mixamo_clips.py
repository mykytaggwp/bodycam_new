# Упаковывает записи Mixamo в assets/chars/clips.bin: по кадрам повороты костей относительно T-позы и положение таза. Запуск: python3 -I mixamo_clips.py <папка json> <куда>
import sys, json, struct, numpy as np
JD, OUT = sys.argv[1], sys.argv[2]
B = 'Hips Spine Spine1 Spine2 LeftUpLeg LeftLeg LeftFoot LeftToeBase RightUpLeg RightLeg RightFoot RightToeBase'.split()
C = {'walk': ('Rifle_Walk', True), 'aim': ('Walk_With_Rifle', True), 'run': ('Rifle_Run', True), 'crouch': ('Rifle_Crouch_Walk', True), 'back': ('Backwards_Rifle_Walk', True), 'hit': ('Hit_Reaction', False), 'hit2': ('Hit_Reaction1', False)}
def qm(a, b):
    x1, y1, z1, w1 = a.T; x2, y2, z2, w2 = b.T
    return np.stack([w1*x2+x1*w2+y1*z2-z1*y2, w1*y2-x1*z2+y1*w2+z1*x2, w1*z2+x1*y2-y1*x2+z1*w2, w1*w2-x1*x2-y1*y2-z1*z2], 1)
head = {'bones': B, 'clips': {}}; blob = []; pos = 0
for name, (rec, loop) in C.items():
    d = json.load(open(f'{JD}/out_{rec}.json')); P = {k: np.array(v)[::4] for k, v in d['P'].items()}; dq = d['def']
    Q = []
    for k in B:
        q = np.array(d['Q'][k])[::4]; inv = np.array(dq[k]['q']) * [-1, -1, -1, 1]; r = qm(q, np.broadcast_to(inv, q.shape))
        for i in range(1, len(r)):
            if np.dot(r[i], r[i-1]) < 0: r[i] = -r[i]
        Q.append(r)
    n = len(P['Hips']); ln = lambda p: np.linalg.norm(p)
    leg = ln(np.array(dq['LeftUpLeg']['p']) - dq['LeftLeg']['p']) + ln(np.array(dq['LeftLeg']['p']) - dq['LeftFoot']['p'])
    ankle = dq['LeftFoot']['p'][1]; h = P['Hips'].copy(); step = h[-1] - h[0]; step[1] = 0
    t = np.linspace(0, 1, n)[:, None]; rel = h - step * t
    rel[:, [0, 2]] -= rel[:, [0, 2]].mean(0) if loop else rel[0, [0, 2]]
    off = np.stack([rel[:, 0] / leg, (rel[:, 1] - ankle) / leg, rel[:, 2] / leg], 1)
    stride = float(ln(step) / leg); dur = (n - 1) / 30
    # начало цикла: левая стопа дальше всего впереди по ходу
    ph = 0.0
    if loop:
        u = step / (ln(step) or 1); ph = float(np.argmax(((P['LeftFoot'] - P['Hips']) @ u)[:-1]) / (n - 1))
    Q = np.stack(Q, 1)   # кадр, кость, 4
    head['clips'][name] = {'n': n, 'dur': dur, 'stride': stride, 'phase': ph, 'loop': loop, 'at': pos}
    a = np.concatenate([Q.reshape(n, -1), off], 1); blob.append(np.round(a * 16000).astype('<i2').tobytes()); pos += a.size
    print(f'{name:7s} {rec:22s} кадров {n:3d} {dur:.2f} с, скорость {ln(step)/100/dur if dur else 0:.2f} м/с, таз {off[:,1].min():.2f}..{off[:,1].max():.2f}, начало {ph:.2f}')
j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(OUT, 'wb').write(struct.pack('<I', len(j)) + j + b''.join(blob)); print('байт', 4 + len(j) + pos * 2)
