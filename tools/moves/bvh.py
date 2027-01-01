"""Reads a BVH recording into joint positions, in metres for a man 1.8 m tall: [x, up, z], with the feet near zero."""
import numpy as np

def rot(axis, a):
    c, s, o, i = np.cos(a), np.sin(a), np.zeros_like(a), np.ones_like(a)
    m = {'X': [i, o, o, o, c, -s, o, s, c], 'Y': [c, o, s, o, i, o, -s, o, c], 'Z': [c, -s, o, s, c, o, o, o, i]}[axis]
    return np.stack(m, -1).reshape(-1, 3, 3)

def load(path):
    names, parent, offset, chans, stack = [], [], [], [], []
    lines = open(path).read().split('\n'); i = 0
    while not lines[i].startswith('MOTION'):
        p = lines[i].split(); i += 1
        if not p: continue
        if p[0] in ('ROOT', 'JOINT', 'End'): names.append(p[1] if p[0] != 'End' else names[-1] + '_end'); parent.append(stack[-1] if stack else -1); offset.append([0, 0, 0]); chans.append([])
        elif p[0] == '{': stack.append(len(names) - 1)
        elif p[0] == '}': stack.pop()
        elif p[0] == 'OFFSET': offset[stack[-1]] = [float(x) for x in p[1:4]]
        elif p[0] == 'CHANNELS': chans[stack[-1]] = p[2:]
    dt = float(lines[i + 2].split()[2]); d = np.array([[float(x) for x in l.split()] for l in lines[i + 3:] if l.strip()])
    d = d[1:]   # the first frame is a T-pose
    at, R, P, k = {}, [], [], 0
    for j, n in enumerate(names):
        r = np.tile(np.eye(3), (len(d), 1, 1)); t = np.tile(np.array(offset[j], float), (len(d), 1))
        for c in chans[j]:
            v = d[:, k]; k += 1
            if c.endswith('position'): t[:, 'XYZ'.index(c[0])] = v + (0 if j else 0)
            else: r = r @ rot(c[0], np.radians(v))
        if parent[j] >= 0: t = P[parent[j]] + np.einsum('nij,nj->ni', R[parent[j]], t); r = R[parent[j]] @ r
        P.append(t); R.append(r); at[n] = t
    leg = np.linalg.norm(at['LeftUpLeg'][0] - at['LeftLeg'][0]) + np.linalg.norm(at['LeftLeg'][0] - at['LeftFoot'][0]); s = .88 / leg
    at = {n: p * s for n, p in at.items()}; low = np.percentile(np.minimum(at['LeftFoot'][:, 1], at['RightFoot'][:, 1]), 5)
    for p in at.values(): p[:, 1] -= low - .075
    return at, 1 / dt
