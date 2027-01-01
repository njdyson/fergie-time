"""Makes src/match/three/player.bin: a footballer, dressed, ready to be moved about.
   python tools/body/build.py <MPFB2 src/mpfb/data folder>      (see README.md)
The shirt and shorts are cut from the space around the body, then dropped onto it as cloth so that the creases are real."""
import json, os, struct, sys
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
import trimesh, fast_simplification
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import human

V, TRI, J, W = human.load(sys.argv[1])
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/match/three/player.bin')
rng = np.random.default_rng(4)

# ── Bones ───────────────────────────────────────────────────────────────────
BONES = ['pelvis', 'chest', 'neck', 'head', 'upL', 'upR', 'foL', 'foR', 'haL', 'haR', 'thL', 'thR', 'shL', 'shR', 'ftL', 'ftR', 'toL', 'toR']
B = {b: i for i, b in enumerate(BONES)}
def to(name):
    s = 'L' if name.endswith('_l') else 'R'; n = name[:-2]
    if name in ('pelvis', 'Root'): return [('pelvis', 1)]
    if name == 'spine_01': return [('pelvis', .5), ('chest', .5)]
    if name in ('spine_02', 'spine_03') or n == 'clavicle': return [('chest', 1)]
    if name == 'neck_01': return [('neck', 1)]
    if name == 'head': return [('head', 1)]
    return [({'upperarm': 'up', 'lowerarm': 'fo', 'thigh': 'th', 'calf': 'sh', 'foot': 'ft', 'ball': 'to'}.get(n, 'ha') + s, 1)]
SK = np.zeros((len(V), len(BONES)))
for name, ws in W.items():
    if ws:
        a = np.array(ws); i = a[:, 0].astype(int)
        for b, k in to(name): SK[i, B[b]] += a[:, 1] * k
s = SK.sum(1, keepdims=True); SK = np.divide(SK, s, out=np.zeros_like(SK), where=s > 0); SK[s[:, 0] == 0, B['head']] = 1

# fingers a little closed, as they are when nobody is thinking about them
def turn(p, o, axis, a):
    axis = axis / np.linalg.norm(axis); q = p - o; c, s = np.cos(a), np.sin(a)
    return o + q * c + np.cross(axis, q) * s + np.outer(q @ axis, axis) * (1 - c)
for S, side in (('l', -1), ('r', 1)):
    across = J[f'{S}-finger-5-1'] - J[f'{S}-finger-2-1']
    palm = np.cross(across, J[f'{S}-finger-3-3'] - J[f'{S}-finger-3-1']) * 1.0
    for f, nm in ((2, 'index'), (3, 'middle'), (4, 'ring'), (5, 'pinky')):
        for k in (3, 2, 1):
            m = np.zeros(len(V))
            for kk in range(k, 4):
                a = np.array(W[f'{nm}_0{kk}_{S}']); m[a[:, 0].astype(int)] += a[:, 1]
            V += (turn(V, J[f'{S}-finger-{f}-{k}'], across, side * (.30 + .05 * f)) - V) * np.clip(m, 0, 1)[:, None]

body = trimesh.Trimesh(V, TRI['body'], process=False); N0 = body.vertex_normals
used = np.unique(TRI['body']); tree = cKDTree(V[used]); dom = SK.argmax(1)

# ── The space he takes up, in little cubes ──────────────────────────────────
H = .005; LO = np.array([-.32, -.03, -.68]); SH = np.array([130, 318, 272])
ax = [LO[i] + (np.arange(SH[i]) + .5) * H for i in range(3)]
yy, zz = np.meshgrid(ax[1], ax[2], indexing='ij'); o = np.stack([np.full(yy.size, -1.), yy.ravel() + 1e-5, zz.ravel() + 1e-5], 1)
hit, ray, _ = body.ray.intersects_location(o, np.tile([1., 0, 0], (len(o), 1)), multiple_hits=True)
occ = np.zeros(SH, bool)
order = np.lexsort((hit[:, 0], ray)); hit, ray = hit[order], ray[order]
start = np.searchsorted(ray, np.arange(len(o))); end = np.searchsorted(ray, np.arange(len(o)), 'right')
for r in np.nonzero(end - start > 1)[0]:
    xs = hit[start[r]:end[r], 0]; j, k = divmod(r, SH[2])
    for a, b in zip(xs[::2], xs[1::2]): occ[np.clip(int(np.ceil((a - LO[0]) / H - .5)), 0, SH[0]):np.clip(int(np.floor((b - LO[0]) / H - .5)) + 1, 0, SH[0]), j, k] = True
occ = nd.binary_closing(occ, iterations=2)
cells = np.argwhere(occ); near = used[tree.query(LO + (cells + .5) * H)[1]]; whose = np.full(SH, -1, np.int8); whose[tuple(cells.T)] = dom[near]
part = lambda *n: np.isin(whose, [B[x] for x in n])
Y = ax[1][None, :, None]; Z = ax[2][None, None, :]; X = ax[0][:, None, None]
dist = lambda m: (nd.distance_transform_edt(~m) - nd.distance_transform_edt(m)) * H if m.any() else np.full(SH, 9.)
flat = lambda m: np.stack([(nd.distance_transform_edt(~m[:, j]) - nd.distance_transform_edt(m[:, j])) * H if m[:, j].any() else np.full((SH[0], SH[2]), 9.) for j in range(SH[1])], 1)
def hang(f, taper):
    f = f.copy()
    for j in range(SH[1] - 2, -1, -1): f[:, j] = np.minimum(f[:, j], f[:, j + 1] + taper * H)
    return f
smin = lambda a, b, k: -k * np.log(np.exp(-np.clip(a / k, -40, 40)) + np.exp(-np.clip(b / k, -40, 40)))
def skin(f, level=0.):
    v, t, *_ = marching_cubes(nd.gaussian_filter(f, 1.3), level); m = trimesh.Trimesh(LO + (v + .5) * H, t, process=True)
    return max(m.split(only_watertight=False), key=lambda q: len(q.faces))
SOLID = nd.gaussian_filter(dist(occ), .8)

# ── Cloth ───────────────────────────────────────────────────────────────────
def even(m, n):
    v, f = fast_simplification.simplify(m.vertices.astype(np.float32), m.faces, target_count=n); m = trimesh.Trimesh(v, f, process=True); trimesh.smoothing.filter_taubin(m, iterations=6); return m
def drop(m, hold, slack, steps=110, gap=lambda y: .006, stiff=.25):
    """Falls under its own weight on to him, with a bit more cloth than there is room for."""
    x = m.vertices.copy(); e = m.edges_unique; rest = np.linalg.norm(x[e[:, 0]] - x[e[:, 1]], axis=1) * slack
    # across each pair of triangles, so that it folds rather than crumples
    fa = m.face_adjacency_unshared; far = np.linalg.norm(x[fa[:, 0]] - x[fa[:, 1]], axis=1) * slack
    con = np.vstack([e, fa]); L = np.r_[rest, far]; k = np.r_[np.full(len(e), .9), np.full(len(fa), stiff)]; cnt = np.bincount(con.ravel(), minlength=len(x))[:, None]
    grad = np.stack(np.gradient(SOLID, H), 0); was = x.copy(); home = x.copy(); x = x + rng.normal(0, .0008, x.shape)
    for _ in range(steps):
        v = (x - was) * .9; was = x.copy(); x = x + v + np.array([0, -1.1, 0]) * (1 / 90) ** 2
        for _ in range(14):
            d = x[con[:, 1]] - x[con[:, 0]]; l = np.linalg.norm(d, axis=1) + 1e-9; c = (d * ((l - L) / l * .5 * k)[:, None]); mv = np.zeros_like(x); np.add.at(mv, con[:, 0], c); np.add.at(mv, con[:, 1], -c); x += mv / cnt * 1.7
            x += (home - x) * hold[:, None]
        q = ((x - LO) / H - .5).T; s = nd.map_coordinates(SOLID, q, order=1, mode='nearest'); g = np.stack([nd.map_coordinates(grad[a], q, order=1, mode='nearest') for a in range(3)], 1); g /= np.linalg.norm(g, axis=1, keepdims=True) + 1e-9
        push = np.maximum(0, gap(x[:, 1]) - s)[:, None] * g; x += push; was += push * .6
    m = m.copy(); m.vertices = x; return m

def cut(m, o, n): return m.slice_plane(o, n, cap=False)
def cuff(m, o, n, where):
    c = m.triangles_center; w = where(c); a = m.submesh([np.nonzero(w)[0]], append=True); b = m.submesh([np.nonzero(~w)[0]], append=True); r = trimesh.util.concatenate([cut(a, o, n), b]); r.merge_vertices(); return r

OVER = .03; EDGE = {}   # cloth is left a little long, and every corner knows how far inside the hem it is: the game cuts it there, cleanly
legs = []
for S, s, n in (('l', -1, 'thL'), ('r', 1, 'thR')):
    slope = (J[f'{S}-knee'][2] - J[f'{S}-upper-leg'][2]) / (J[f'{S}-knee'][1] - J[f'{S}-upper-leg'][1]); q = flat(part(n) & (Y < .9) & (Y > .55)); sh = np.round(slope * (ax[1] - .9) / H).astype(int)
    for j in range(SH[1]): q[:, j] = np.roll(q[:, j], -sh[j], 1)
    q = hang(q, -.07)
    for j in range(SH[1]): q[:, j] = np.roll(q[:, j], sh[j], 1)
    legs.append(np.maximum(q - .016, (.006 - Z * s) * .8 + np.maximum(0, Y - .80) * -2))
hips = flat(part('pelvis', 'thL', 'thR', 'chest') & (Y > .84)) - .007; hips = np.maximum(hips, .842 - Y)
fs = smin(np.minimum(*legs), hips, .008); shorts = skin(fs); shorts = cut(cut(even(shorts, 8000), [0, .955, 0], [0, -1, 0]), [0, .605 - OVER, 0], [0, 1, 0]); v = shorts.vertices; EDGE['shorts'] = v[:, 1] - .605
shorts = drop(shorts, np.clip((v[:, 1] - .93) / .04, 0, 1) * .5, 1.03, steps=90); shorts.vertices = shorts.vertices - shorts.vertex_normals * .015 * np.clip((shorts.vertices[:, 1] - .85) / .03, 0, 1)[:, None]   # tucked in under the shirt

BARE = SOLID; SOLID = np.where(Y > .80, np.minimum(SOLID, nd.gaussian_filter(fs, 1.) - .003), SOLID)

torso = part('pelvis', 'chest', 'neck') & (Y > .9) & (Y < 1.56); arms = part('upL', 'upR')
f = hang(flat(torso | (part('thL', 'thR') & (Y > .9))), .13) - .009
d = dist(arms); g = d.copy()
for k in range(1, 9): g = np.minimum(g, np.roll(d, -k, 1) + k * H * .35)
for S, s in (('l', -1), ('r', 1)):
    a, b = J[f'{S}-shoulder'], J[f'{S}-elbow']; u = (b - a) / np.linalg.norm(b - a); along = (X - a[0]) * u[0] + (Y - a[1]) * u[1] + (Z - a[2]) * u[2]
    g = np.where(Z * s > 0, g - .008 - .035 * np.clip(along, 0, .25), g)
f = smin(f - .009 * np.clip((1.0 - Y) / .06, 0, 1), g, .010)
def ring(p): return np.minimum(np.hypot((p[:, 0] - .024) / .082, p[:, 2] / .086), 1 + (1.535 - .32 * p[:, 0] - p[:, 1]) / .083)   # round his neck
cuffs = [(s, a + (b - a) * .80, (a - b) / np.linalg.norm(a - b)) for s, a, b in ((-1, J['l-shoulder'], J['l-elbow']), (1, J['r-shoulder'], J['r-elbow']))]
shirt = cut(even(skin(f), 10000), [0, .885 - OVER, 0], [0, 1, 0])
for s, o, n in cuffs: shirt = cuff(shirt, o - n * OVER, n, lambda c: (c[:, 2] * s > .2) & (c[:, 1] > 1.13))
shirt.update_faces(~((shirt.triangles_center[:, 1] > 1.42) & (ring(shirt.triangles_center) < .66))); shirt.remove_unreferenced_vertices()
v = shirt.vertices; e = v[:, 1] - .885; e = np.where(v[:, 1] > 1.40, np.minimum(e, (ring(v) - 1) * .083), e)
for s, o, n in cuffs: e = np.where((v[:, 2] * s > .2) & (v[:, 1] > 1.13), np.minimum(e, (v - o) @ n), e)
EDGE['shirt'] = e; collar = np.clip(1.5 - ring(v), 0, .5) * 2 * (v[:, 1] > 1.4)
shirt = drop(shirt, np.clip(collar, 0, 1) * .5, 1.04, gap=lambda y: .007); SOLID = BARE

def shell(m, level, lo, hi, n, sm=1.3):
    v, t, *_ = marching_cubes(nd.gaussian_filter(dist(m), sm), level); q = trimesh.Trimesh(LO + (v + .5) * H, t, process=True)
    return cut(cut(even(q, n), [0, lo, 0], [0, 1, 0]), [0, hi, 0], [0, -1, 0])
leg = part('shL', 'shR', 'ftL', 'ftR', 'thL', 'thR') & (Y < .62)
sock = shell(leg, .0065, .06, .468 + OVER, 3600); EDGE['sock'] = .468 - sock.vertices[:, 1]
foot = part('ftL', 'ftR', 'toL', 'toR', 'shL', 'shR') & (Y < .2); foot = nd.binary_closing(np.pad(foot, 8), iterations=5)[8:-8, 8:-8, 8:-8]
boot = shell(foot, .008, -.02, .088 + OVER, 3600, 1.8); bv = boot.vertices.copy(); bv[:, 1] = np.maximum(bv[:, 1], .0); boot.vertices = bv
studs = []
for S, s in (('l', -1), ('r', 1)):
    a = J[f'{S}-ankle']
    for x, z in ((-.03, -.018), (-.03, .018), (.10, -.03), (.10, .032), (.145, -.02), (.145, .022), (.175, .0)): c = trimesh.creation.cylinder(.0055, .016, sections=6); c.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2, [1, 0, 0])); c.apply_translation([a[0] + x, -.006, a[2] + z]); studs.append(c)
boot = trimesh.util.concatenate([boot, *studs]); EDGE['boot'] = .088 + .25 * np.maximum(0, -boot.vertices[:, 0]) - boot.vertices[:, 1]

# ── What can be seen of him ─────────────────────────────────────────────────
c = body.triangles_center; fd = dom[TRI['body']][:, 0]; is_ = lambda *n: np.isin(fd, [B[x] for x in n]); headish = is_('neck', 'head') | (is_('chest') & (c[:, 1] > 1.42) & (np.abs(c[:, 2]) < .15))
def along(S): a, b = J[f'{S}-shoulder'], J[f'{S}-elbow']; u = b - a; return ((c - a) @ u) / (u @ u)
arm = is_('foL', 'foR', 'haL', 'haR') | (is_('upL') & (along('l') > .62)) | (is_('upR') & (along('r') > .62))
knee = (c[:, 1] < .70) & (c[:, 1] > .43) & is_('thL', 'thR', 'shL', 'shR')
bare = trimesh.Trimesh(V, TRI['body'][arm | knee], process=False); bare.remove_unreferenced_vertices()
head = trimesh.util.concatenate([trimesh.Trimesh(V, TRI['body'][headish], process=False), trimesh.Trimesh(V, TRI['helper-l-eye'], process=False), trimesh.Trimesh(V, TRI['helper-r-eye'], process=False)]); head.remove_unreferenced_vertices()

world = trimesh.util.concatenate([shirt, shorts, sock, boot, bare, head])
def sky(p, n, rays=64, seed=1):
    r = np.random.default_rng(seed).normal(size=(rays, 3)); r /= np.linalg.norm(r, axis=1, keepdims=True); got = np.zeros(len(p)); tot = np.zeros(len(p))
    for q in r:
        k = n @ q; d = np.where(k[:, None] < 0, -q, q); w = np.abs(k); blocked = world.ray.intersects_any(p + n * .0015 + d * .001, d); got += w * ~blocked; tot += w
    return got / np.maximum(tot, 1e-9)
def seen(m):
    """leave out the inside of his mouth and whatever else nobody will ever see"""
    k = (sky(m.triangles_center, m.face_normals, 40) > .02) | (m.triangles_center[:, 1] < 1.56); m.update_faces(k); m.remove_unreferenced_vertices(); return m
head = seen(head); head.vertices = head.vertices - head.vertex_normals * .012 * np.clip((1.49 - head.vertices[:, 1]) / .02, 0, 1)[:, None]   # well inside his collar
parts = {'shirt': shirt, 'shorts': shorts, 'sock': sock, 'boot': boot, 'bare': bare}

# ── Written down ────────────────────────────────────────────────────────────
def weights(p, allow, k=10):
    ok = used[np.isin(dom[used], [B[x] for x in allow])]; d, i = cKDTree(V[ok]).query(p, k=k); w = 1 / (d + .004) ** 2; q = (SK[ok[i]] * (w / w.sum(1, keepdims=True))[..., None]).sum(1)
    bar = [B[x] for x in BONES if x not in allow]; q[:, bar] = 0; return q / q.sum(1, keepdims=True)
def smooth(m, q, n):
    A = m.edges_unique; cnt = np.bincount(A.ravel(), minlength=len(q))[:, None] + 1e-9
    for _ in range(n): s = np.zeros_like(q); np.add.at(s, A[:, 0], q[A[:, 1]]); np.add.at(s, A[:, 1], q[A[:, 0]]); q = q * .4 + s / cnt * .6
    return q / q.sum(1, keepdims=True)
ALLOW = {'shirt': ['pelvis', 'chest', 'upL', 'upR', 'thL', 'thR'], 'shorts': ['pelvis', 'thL', 'thR'], 'sock': ['shL', 'shR', 'ftL', 'ftR'], 'boot': ['ftL', 'ftR', 'toL', 'toR', 'shL', 'shR'], 'bare': BONES, 'head': ['chest', 'neck', 'head']}
SMOOTH = {'shirt': 8, 'shorts': 8, 'sock': 2, 'boot': 2, 'bare': 0, 'head': 1}
ID = {'shirt': 0, 'shorts': 1, 'sock': 2, 'boot': 3, 'bare': 4, 'hand': 5, 'head': 6}
def simple(m, n):
    hard = 7 if n < 800 else 3
    if len(m.faces) <= n: return m
    v, f = fast_simplification.simplify(m.vertices.astype(np.float32), m.faces, target_count=n, agg=hard); q = trimesh.Trimesh(v, f, process=True); q.update_faces(q.nondegenerate_faces()); q.remove_unreferenced_vertices(); return q
def finish(name, full, n):
    m = simple(full, n); p = m.vertices
    # the creases of the full cloth, on fewer corners
    nr = full.vertex_normals[cKDTree(full.vertices).query(p, k=4)[1]].mean(1); nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-9; own = m.vertex_normals; nr = np.where((nr * own).sum(1, keepdims=True) < .3, own, nr)
    sk = smooth(m, weights(p, ALLOW[name]), SMOOTH[name]); ao = sky(p, nr); reg = np.full(len(p), ID[name])
    if name == 'bare': h = sk[:, B['haL']] + sk[:, B['haR']]; reg[h > .55] = ID['hand']
    s = nd.map_coordinates(SOLID, ((p - LO) / H - .5).T, order=1, mode='nearest'); loose = np.clip((s - .008) / .05, 0, 1) if name in ('shirt', 'shorts') else np.zeros(len(p))
    if name == 'shirt': loose = np.maximum(loose, np.clip((1.05 - p[:, 1]) / .2, 0, 1) * .8) * np.clip((1.44 - p[:, 1]) / .1, 0, 1)
    if name == 'shorts': loose = np.maximum(loose, np.clip((.80 - p[:, 1]) / .2, 0, 1) * .8) * np.clip((.92 - p[:, 1]) / .08, 0, 1)
    d, i = cKDTree(full.vertices).query(p, k=3); w = 1 / (d + 1e-5); edge = (EDGE[name][i] * w).sum(1) / w.sum(1) if name in EDGE else np.full(len(p), 9.)
    return dict(edge=edge, p=p, n=nr, f=m.faces, sk=sk, ao=ao, reg=reg, loose=loose)
def join(ps):
    o = 0; r = {k: [] for k in ('p', 'n', 'f', 'sk', 'ao', 'reg', 'loose', 'edge')}
    for q in ps:
        for k in r: r[k].append(q[k] + o if k == 'f' else q[k])
        o += len(q['p'])
    return {k: np.concatenate(v) for k, v in r.items()}
NEAR = {'shirt': 4200, 'shorts': 2200, 'sock': 1000, 'boot': 1600, 'bare': 3800}; MID = {'shirt': 1900, 'shorts': 900, 'sock': 460, 'boot': 620, 'bare': 1500}; FAR = {'shirt': 700, 'shorts': 360, 'sock': 260, 'boot': 300, 'bare': 560}
meshes = {'near': join([finish(k, m, NEAR[k]) for k, m in parts.items()]), 'mid': join([finish(k, m, MID[k]) for k, m in parts.items()]), 'far': join([finish(k, m, FAR[k]) for k, m in parts.items()]), 'head': finish('head', head, 4200), 'headfar': finish('head', head, 1100)}

blob, desc = b'', {}
def put(a):
    global blob
    while len(blob) % 4: blob += b'\0'
    at = len(blob); blob += a.tobytes(); return at
for name, m in meshes.items():
    top = np.argsort(-m['sk'], 1)[:, :4]; w = np.take_along_axis(m['sk'], top, 1); w = np.round(w / w.sum(1, keepdims=True) * 255); w[:, 0] += 255 - w.sum(1)
    desc[name] = {'count': len(m['p']), 'tris': len(m['f']), 'p': put(np.round(m['p'] * 16000).astype(np.int16)), 'n': put(np.round(m['n'] * 127).astype(np.int8)), 'b': put(top.astype(np.uint8)), 'w': put(w.astype(np.uint8)), 'm': put(np.stack([m['reg'] * 20, np.round(m['ao'] * 255), np.round(m['loose'] * 255), np.round(np.clip((m['edge'] + .02) / .12, 0, 1) * 255)], 1).astype(np.uint8)), 'f': put(m['f'].astype(np.uint16))}
    print(name, desc[name]['count'], desc[name]['tris'])
joints = {k: J[v].round(4).tolist() for k, v in {'shoulderL': 'l-shoulder', 'shoulderR': 'r-shoulder', 'elbowL': 'l-elbow', 'elbowR': 'r-elbow', 'handL': 'l-hand', 'handR': 'r-hand', 'hipL': 'l-upper-leg', 'hipR': 'r-upper-leg', 'kneeL': 'l-knee', 'kneeR': 'r-knee', 'ankleL': 'l-ankle', 'ankleR': 'r-ankle', 'fingerL': 'l-finger-3-1', 'fingerR': 'r-finger-3-1', 'toeL': 'l-toe-2-1', 'toeR': 'r-toe-2-1', 'eye': 'r-eye', 'neck': 'neck', 'head': 'head', 'crown': 'head-2'}.items()}
js = json.dumps({'joints': joints, 'meshes': desc}).encode(); js += b' ' * (-len(js) % 4)
open(OUT, 'wb').write(struct.pack('<I', len(js)) + js + blob); print('bytes', 4 + len(js) + len(blob))
