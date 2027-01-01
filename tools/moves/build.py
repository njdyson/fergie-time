"""Makes src/match/three/moves.ts from recorded movement.
   python tools/moves/build.py <folder of BVH files>      (see README.md)
Each recording becomes a short list of moments. A moment is what a body needs to know to stand like that:
where his hips, ankles and hands are and which way things point, in his own axes [forwards, up, to his right]."""
import base64, json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bvh import load
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/match/three/moves.ts')
unit = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)
SIDES = ('Left', 'Right')

def moments(a, head, root):
    """head: which way is forwards, one unit [x, z] a frame; root: the spot he is at, [x, z]"""
    f = np.stack([head[:, 0], 0 * head[:, 0], head[:, 1]], 1); r = np.cross(f, [0, 1, 0]); o = np.stack([root[:, 0], 0 * root[:, 0], root[:, 1]], 1)
    vec = lambda v: np.stack([(v * f).sum(1), v[:, 1], (v * r).sum(1)], 1); loc = lambda p: vec(p - o)
    hl, hr = a['LeftUpLeg'], a['RightUpLeg']; hips = loc((hl + hr) / 2) + [0, .03, 0]; neck = loc(a['Neck']); U = unit(neck - hips)
    side = vec(a['RightArm'] - a['LeftArm']); R = unit(side - (side * U).sum(1, keepdims=True) * U); F = np.cross(U, R); pel = vec(hr - hl)
    out = [hips, U, np.arctan2(F[:, 2], F[:, 0])[:, None], np.arctan2(-pel[:, 0], pel[:, 2])[:, None]]
    feet, toes, knees, hands, elbows = [], [], [], [], []
    for s, H in zip(SIDES, (hl, hr)):
        an, kn = loc(a[s + 'Foot']), loc(a[s + 'Leg']); feet.append(an); t = vec(a[s + 'ToeBase'] - a[s + 'Foot']); p = np.arctan2(t[:, 1], np.hypot(t[:, 0], t[:, 2]))
        flat = an[:, 1] < np.percentile(an[:, 1], 25) + .02; toes.append((p - np.median(p[flat]))[:, None]); knees.append(unit(kn - (loc(H) + an) / 2))
        sh, el, ha = loc(a[s + 'Arm']), loc(a[s + 'ForeArm']), loc(a[s + 'Hand']); k = .56 / np.median(np.linalg.norm(el - sh, axis=1) + np.linalg.norm(ha - el, axis=1))
        chest = lambda v: np.stack([(v * F).sum(1), (v * U).sum(1), (v * R).sum(1)], 1); hands.append(chest(ha - sh) * k); elbows.append(chest(unit(el - (sh + ha) / 2)))
    return np.concatenate(out + feet + toes + knees + hands + elbows, 1)
FEET, TOES, SOLE = (8, 11), (14, 15), .077   # height of the ankle when he stands on that foot
def level(c):
    for k in FEET: c[:, k + 1] += SOLE - np.percentile(c[:, k + 1], 8)
    return c
def at(m, t): i = np.clip(t, 0, len(m) - 1.001); k = i.astype(int); w = (i - k)[:, None]; return m[k] * (1 - w) + m[k + 1] * w

def gait(name, n=32):
    """one stride, from left foot down to left foot down, as if he never sped up or slowed"""
    a, hz = load(f'{SRC}/{name}.bvh'); h = ((a['LeftUpLeg'] + a['RightUpLeg']) / 2)[:, [0, 2]]; N = len(h); d = unit((h[-1] - h[0])[None])[0]
    L, Rr = a['LeftFoot'], a['RightFoot']; x = ((L - Rr)[:, [0, 2]] @ d); best = None
    for T in range(int(.5 * hz), min(int(1.4 * hz), N - 4)):
        for s in range(4, N - T - 1, 3):
            e = sum(np.linalg.norm((a[j][s + T] - a['Hips'][s + T]) - (a[j][s] - a['Hips'][s])) for j in ('LeftFoot', 'RightFoot', 'LeftHand', 'RightHand', 'LeftLeg', 'RightLeg')) + .0006 * abs(s + T / 2 - N / 2)
            if x[s:s + T].max() > .2 and x[s:s + T].min() < -.2 and (best is None or e < best[0]): best = (e, s, T)
    e, s, T = best; v = (h[s + T] - h[s]) / T; d = unit(v[None])[0]; t = np.arange(N); root = h[s:s + T].mean(0) + (t[:, None] - s - (T - 1) / 2) * v
    m = moments(a, np.tile(d, (N, 1)), root); c = at(m, s + np.arange(128) / 128 * T); close = at(m, np.array([s + T - 1e-3])) - at(m, np.array([float(s)])); c = c - (np.arange(128) / 128 - .5)[:, None] * close
    D = np.linalg.norm(v) * T   # metres a stride
    down = []
    for q, k in enumerate(FEET):
        y = c[:, k + 1]; sp = np.gradient(np.r_[c[-1:, k], c[:, k], c[:1, k]])[1:-1] * 128 / D; on = (np.abs(sp + 1) < .28) & (y < y.min() + .075)
        # the longest spell on the ground
        o = np.r_[on, on]; runs, i = [], 0
        while i < 256:
            if o[i]:
                j = i
                while j < 256 and o[j]: j += 1
                runs.append((j - i, i)); i = j
            i += 1
        ln, st = max(runs); ln = min(ln, 127); idx = (st + np.arange(ln)) % 128; u = np.arange(ln) / 128; off = (c[idx, k] + u * D).mean(); edge = np.clip(np.minimum(np.arange(ln) + 1, ln - np.arange(ln)) / 6, 0, 1)
        c[idx, k] += (off - u * D - c[idx, k]) * edge; c[idx, k + 2] += (c[idx, k + 2].mean() - c[idx, k + 2]) * edge; down.append((st % 128, ln / 128)); c[:, k + 1] += SOLE - np.median(c[idx, k + 1])
    c = np.roll(c, -down[0][0], 0); print(name, 'v %.2f T %.2f stride %.2f' % (np.linalg.norm(v) * hz, T / hz, D), 'down', [(round(((a_ - down[0][0]) % 128) / 128, 2), round(b_, 2)) for a_, b_ in down], 'gap %.2f' % e, 'hip %.2f foot %.3f' % (c[:, 1].mean(), c[:, 9].min()))
    return c[::128 // n], dict(v=float(np.linalg.norm(v) * hz), T=T / hz, D=float(D))

def heading(a, i, j): p = (a['RightUpLeg'] - a['LeftUpLeg'])[i:j].mean(0); return unit(np.array([[p[2], -p[0]]]))[0]   # square to his hips
def still(name, t0, secs, fps=10):
    a, hz = load(f'{SRC}/{name}.bvh'); i, j = int(t0 * hz), int((t0 + secs + 1) * hz); N = len(a['Hips']); d = heading(a, i, j); root = ((a['LeftFoot'] + a['RightFoot']) / 2)[i:j, [0, 2]].mean(0)
    m = moments(a, np.tile(d, (N, 1)), np.tile(root, (N, 1))); n = int(secs * fps); c = at(m, i + np.arange(n) * hz / fps); tail = at(m, i + (n + np.arange(fps)) * hz / fps); w = ((np.arange(fps) + .5) / fps)[:, None]; c[:fps] = tail * (1 - w) + c[:fps] * w
    return level(c), dict(fps=fps)
def strike(name, before=.55, after=.75, fps=30):
    """a kick, timed from the moment of contact, measured from under his hips"""
    a, hz = load(f'{SRC}/{name}.bvh'); k = a['RightFoot']; v = np.gradient(k[:, [0, 2]], axis=0) * hz; sp = np.linalg.norm(v, axis=1); c = int(np.argmax(np.where(k[:, 1] < .28, sp, 0))); d = unit(v[c][None])[0]; N = len(k)
    h = ((a['LeftUpLeg'] + a['RightUpLeg']) / 2)[:, [0, 2]]; m = moments(a, np.tile(d, (N, 1)), h); n = int((before + after) * fps) + 1; print(name, 'contact %.2fs foot %.1f m/s height %.2f' % (c / hz, sp[c], k[c, 1]), 'hips', np.round((h[c] - h[max(0, c - 20)]) @ d * hz / 20, 1))
    return level(at(m, c + (np.arange(n) / fps - before) * hz)), dict(fps=fps, at=before)
def leap(name, before=.6, after=.7, fps=30):
    a, hz = load(f'{SRC}/{name}.bvh'); y = a['Hips'][:, 1]; c = int(np.argmax(y)); N = len(y); d = heading(a, c - 5, c + 5); h = ((a['LeftUpLeg'] + a['RightUpLeg']) / 2)[:, [0, 2]]; m = moments(a, np.tile(d, (N, 1)), h); n = int((before + after) * fps) + 1; print(name, 'top %.2fs' % (c / hz), y[c].round(2))
    return level(at(m, c + (np.arange(n) / fps - before) * hz)), dict(fps=fps, at=before)

# slowest first; then ways of standing, kicks with the right foot, and a jump
GAITS = ['16_15', '16_21', '16_35', '35_22', '16_45']
STILL = [('77_02', 0, 6), ('40_10', 0, 7), ('40_10', 17.5, 6), ('77_03', 2.6, 4.4)]
KICKS = ['10_03', '10_05', '10_06', '11_01']
JUMPS = ['16_03']
clips, blob = {}, []
def put(kind, c, info):
    clips.setdefault(kind, []).append(dict(from_=sum(len(b) for b in blob), n=len(c), **{k: round(v, 4) for k, v in info.items()})); blob.append(c)
for n in GAITS: put('gaits', *gait(n))
for n, t, l in STILL: put('still', *still(n, t, l))
for n in KICKS: put('kicks', *strike(n))
for n in JUMPS: put('jumps', *leap(n))
d = np.concatenate(blob); assert np.abs(d).max() < 3.2, np.abs(d).max()
b = base64.b64encode(np.round(d * 10000).astype('<i2').tobytes()).decode()
js = json.dumps(clips).replace('"from_"', 'from').replace('"', '')
open(OUT, 'w').write(f"""/**
 * Real people moving, made by tools/moves. Do not edit by hand.
 * The data used in this project was obtained from mocap.cs.cmu.edu.
 * The database was created with funding from NSF EIA-0196217.
 */
export interface Clip {{ from: number; n: number; fps?: number; /** seconds in, of the thing that matters */ at?: number; /** metres a second, seconds a stride, metres a stride */ v?: number; T?: number; D?: number }}
export const WIDE = {d.shape[1]};
export const CLIPS: Record<'gaits' | 'still' | 'kicks' | 'jumps', Clip[]> = {js};
export const DATA = '{b}';
""")
print(d.shape, len(b))
