"""Is he still the same man seven years on?   python same.py <folder>   writes <folder>/drift.json: skin and hair of every man at every age."""
import sys, os, json, numpy as np
from multiprocessing import Pool
from PIL import Image
from look import cell
def lab(rgb):
    c = np.asarray(rgb, float)/255; c = np.where(c > .04045, ((c+.055)/1.055)**2.4, c/12.92)@np.array([[.4124, .2126, .0193], [.3576, .7152, .1192], [.1805, .0722, .9505]])/[.9505, 1, 1.089]
    f = np.where(c > .008856, np.cbrt(c), 7.787*c+16/116); return np.stack([116*f[..., 1]-16, 500*(f[..., 0]-f[..., 1]), 200*(f[..., 1]-f[..., 2])], -1)
def tones(pic, P):
    """Median colour of the cheeks, and of whatever is on top of his head that is neither skin nor studio wall."""
    a = lab(np.asarray(pic)); R, L, N = (P[0]+P[1])/2, (P[2]+P[3])/2, P[4]; u = np.linalg.norm(L-R); Y, X = np.mgrid[0:256, 0:256]; E = (L+R)/2
    cheek = (np.hypot(X-(E[0]-.62*u), Y-(N[1]-.05*u)) < .2*u) | (np.hypot(X-(E[0]+.62*u), Y-(N[1]-.05*u)) < .2*u); skin = np.median(a[cheek], 0)
    wall = np.median(a[8:120, [6, 7, 248, 249]].reshape(-1, 3), 0); top = (abs(X-E[0]) < 1.15*u) & (Y < E[1]-.75*u) & (Y > 6); h = a[top]; h = h[np.linalg.norm(h-wall, axis=1) > 22]
    far = h[np.linalg.norm((h-skin)*[1, .8, .8], axis=1) > 17] if len(h) else h; share = len(far)/max(1, top.sum())
    return skin.tolist(), (np.median(far, 0).tolist() if share > .22 else None)
def sheet(a):
    folder, s = a; z = np.load(f"{folder}/{s['file'][:-4]}.npz"); im = Image.open(f"{folder}/{s['file']}").convert('RGB')
    return [[tones(cell(im, s['first'], i, st), z['marks'][i, st]) if st >= s['first'] else None for st in range(3)] for i in range(len(s['men']))]
if __name__ == '__main__':
    folder = sys.argv[1]; plan = [s for s in json.load(open(f'{folder}/plan.json')) if os.path.exists(f"{folder}/{s['file'][:-4]}.npz")]
    with Pool(4) as p: T = [x for r in p.map(sheet, [(folder, s) for s in plan]) for x in r]
    json.dump(T, open(f'{folder}/tones.json', 'w')); V = np.concatenate([np.load(f"{folder}/{s['file'][:-4]}.npz")['V'][:, :, 0] for s in plan]); out = []
    for m, t in enumerate(T):
        for a in range(2):
            if t[a] is None or t[a+1] is None: continue
            skin = float(np.linalg.norm((np.array(t[a][0])-t[a+1][0])*[.7, 1, 1])); hair = float(np.linalg.norm((np.array(t[a][1])-t[a+1][1])*[.6, 1, 1])) if t[a][1] and t[a+1][1] else 0.; out.append([m, a, round(float(np.linalg.norm(V[m, a]-V[m, a+1])), 3), round(skin, 1), round(hair, 1)])
    json.dump(out, open(f'{folder}/drift.json', 'w')); q = np.array([x[2:] for x in out]); print(len(T), 'men;', len(out), 'steps'); [print(n, np.percentile(q[:, k], [10, 50, 75, 90, 95, 99]).round(2)) for k, n in enumerate(('face', 'skin', 'hair'))]
