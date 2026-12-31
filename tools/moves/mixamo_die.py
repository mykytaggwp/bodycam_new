# Запись смерти Mixamo (Dying) в assets/chars/death.bin: по кадрам повороты всех костей относительно T-позы и положение таза. Запуск: python3 -I mixamo_die.py <out_Dying.json> <куда>
import sys, json, struct, numpy as np
d = json.load(open(sys.argv[1])); dq = d['def']; B = list(dq)
def qm(a, b):
    x1, y1, z1, w1 = a.T; x2, y2, z2, w2 = b.T
    return np.stack([w1*x2+x1*w2+y1*z2-z1*y2, w1*y2-x1*z2+y1*w2+z1*x2, w1*z2+x1*y2-y1*x2+z1*w2, w1*w2-x1*x2-y1*y2-z1*z2], 1)
Q = []
for k in B:
    q = np.array(d['Q'][k])[::4]; inv = np.array(dq[k]['q']) * [-1, -1, -1, 1]; r = qm(q, np.broadcast_to(inv, q.shape))
    for i in range(1, len(r)):
        if np.dot(r[i], r[i-1]) < 0: r[i] = -r[i]
    Q.append(r)
ln = np.linalg.norm; p = lambda k: np.array(dq[k]['p'])
leg = ln(p('LeftUpLeg') - p('LeftLeg')) + ln(p('LeftLeg') - p('LeftFoot')); h = np.array(d['P']['Hips'])[::4]; n = len(h)
off = np.stack([(h[:, 0] - h[0, 0]) / leg, (h[:, 1] - dq['LeftFoot']['p'][1]) / leg, (h[:, 2] - h[0, 2]) / leg], 1)
# куда смотрят руки в T-позе записи: по этим направлениям подгоняется исходная поза модели
dirs = {a: ((p(b) - p(a)) / ln(p(b) - p(a))).round(4).tolist() for s in ('Left', 'Right') for a, b in ((s + 'Shoulder', s + 'Arm'), (s + 'Arm', s + 'ForeArm'), (s + 'ForeArm', s + 'Hand'))}
head = {'bones': B, 'dirs': dirs, 'clips': {'die': {'n': n, 'dur': (n - 1) / 30, 'at': 0}}}
a = np.concatenate([np.stack(Q, 1).reshape(n, -1), off], 1); j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(sys.argv[2], 'wb').write(struct.pack('<I', len(j)) + j + np.round(a * 16000).astype('<i2').tobytes()); print('кадров', n, 'байт', 4 + len(j) + a.size * 2)
