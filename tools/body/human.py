"""Reads the CC0 MakeHuman body, and gives it back as an athlete in our own axes: [forwards, up, to his right], in metres, feet on the ground."""
import gzip, json, os
import numpy as np

MIX = [('caucasian-male-young', .34), ('african-male-young', .33), ('asian-male-young', .33),
       ('universal-male-young-maxmuscle-averageweight', .66), ('universal-male-young-averagemuscle-averageweight', .14), ('universal-male-young-averagemuscle-minweight', .20)]

def load(data):
    v, g, groups = [], None, {}
    for l in open(os.path.join(data, '3dobjs/base.obj')):
        p = l.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'g': g = p[1]
        elif p[0] == 'f':
            q = [int(x.split('/')[0]) - 1 for x in p[1:]]; groups.setdefault(g, []).append(q)
    v = np.array(v)
    for name, k in MIX:
        with gzip.open(os.path.join(data, f'targets/macrodetails/{name}.target.gz'), 'rt') as h:
            for l in h:
                p = l.split()
                if len(p) == 4 and p[0].isdigit(): v[int(p[0])] += k * np.array([float(x) for x in p[1:]])
    body = np.unique(np.array([i for q in groups['body'] for i in q]))
    lo, hi = v[body, 1].min(), v[body, 1].max(); s = 1.8 / (hi - lo)
    out = np.stack([v[:, 2], v[:, 1] - lo, -v[:, 0]], 1) * s
    joint = {k[6:]: out[np.unique([i for q in f for i in q])].mean(0) for k, f in groups.items() if k.startswith('joint-')}
    tri = {k: np.array([t for q in f for t in ([q[:3], [q[0], q[2], q[3]]] if len(q) == 4 else [q])]) for k, f in groups.items() if not k.startswith('joint-')}
    w = json.load(open(os.path.join(data, 'rigs/standard/weights.game_engine.json')))['weights']
    return out, tri, joint, w

def target(data, name):
    """How far a shape or an expression moves each corner at full strength, in the same axes, in metres."""
    with gzip.open(os.path.join(data, f'targets/{name}.target.gz'), 'rt') as h: rows = [l.split() for l in h if l[:1].isdigit()]
    at = np.array([int(r[0]) for r in rows]); d = np.array([[float(x) for x in r[1:4]] for r in rows])
    return at, np.stack([d[:, 2], d[:, 1], -d[:, 0]], 1) * .1
