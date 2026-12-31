"""Choose each new man's bones so that nobody looks like anybody else, whether new or already in the game.
python pick.py <folder> [too_close]     Reads what look.py measured, writes <folder>/bones.json, measured.npz and pairs.png
Men are numbered as they are in the game: those already there first, then the new ones."""
import sys, os, json, numpy as np
from multiprocessing import Pool
from PIL import Image, ImageDraw
import look
from shape import bend, LIMIT
MORE = 14
def again(a):
    """Extra tries for a man who is still too close to somebody."""
    folder, s, i, marks, name = a; im = Image.open(f"{folder}/{s['file']}").convert('RGB'); bones = look.options(name, MORE, 1)[1:]; V = np.full((3, MORE, 128), np.nan, 'float32')
    import dlib
    for st in range(s['first'], 3):
        pic = look.cell(im, s['first'], i, st); p = np.ascontiguousarray(np.asarray(pic)); d = look.find(p, 0) or look.find(p, 1); V[st] = look.measure(pic, look.shape(p, d[0] if len(d) else dlib.rectangle(70, 60, 186, 176)), marks[st], bones)
    return V, bones
if __name__ == '__main__':
    folder = sys.argv[1]; CLOSE = float(sys.argv[2]) if len(sys.argv) > 2 else .27; plan = look.fresh(folder); men, V, marks, odd = [], [], [], []
    for s in plan:
        f = f"{folder}/{s['file'][:-4]}.npz"
        if not os.path.exists(f): continue
        z = np.load(f); V += list(z['V']); marks += list(z['marks']); odd += [(len(men)+i, st, x) for i, st, x in json.loads(str(z['odd']))]; men += [(s, i, f"{s['file']}{i:02d}") for i in range(len(s['men']))]
    old = look.shipped('bones.json'); L = len(old); lib = np.load(look.LIBRARY + 'measured.npz')['V'].astype('float32') if L else np.zeros((0, 3, 128), 'float32'); there = ~np.isnan(lib[..., 0]); lib = np.nan_to_num(lib)
    n = len(men); drift = {(m, a): (f, k, h) for m, a, f, k, h in json.load(open(f'{folder}/drift.json'))}; other = lambda m, a: (m, a) in drift and (lambda f, k, h: f > .5 or k > 11.5 or (f > .43 and (k > 8 or h > 10)))(*drift[m, a])
    ages = []   # which picture he shows at each of the three ages
    for m, (s, i, _) in enumerate(men):
        t = [st if st >= s['first'] else None for st in range(3)]
        if other(m, 0): t[0] = None          # the boy is somebody else: he joins the library at twenty-five
        if other(m, 1): t[2] = 1             # the veteran is somebody else: he keeps the face he had
        ages.append(t)
    print('men whose boyhood picture was dropped', sum(other(m, 0) for m in range(n)), '; who keep their face past thirty', sum(other(m, 1) for m in range(n)))
    bones = [look.options(x[2]) for x in men]; ok = np.array([[t[st] == st for st in range(3)] for t in ages]); now = np.nan_to_num(np.stack([v[:, 0] for v in V])).astype('float32'); chosen = np.zeros(n, int); seen = np.concatenate([there, ok]).reshape(-1)
    def to_all(m, W):
        """Distance from man m, wearing each option, to every other man at whatever two ages they look most alike."""
        A = np.nan_to_num(W[ok[m]]); B = np.concatenate([lib, now]).reshape(-1, 128); d = np.sqrt(np.maximum((A**2).sum(-1)[..., None] + (B**2).sum(-1) - 2*A@B.T, 0)); d[..., ~seen] = 9; d = d.reshape(*d.shape[:2], L+n, 3).min((0, 3)); d[:, L+m] = 9; return d
    def nearest(): return np.stack([to_all(m, now[m][:, None])[0] for m in range(n)])
    def settle(who, turns=3):
        for t in range(turns):
            for m in np.random.default_rng(t).permutation(who):
                d = np.partition(to_all(m, V[m]), 4, axis=1); d.partition(1, axis=1); score = d[:, 0] + .25*d[:, 1:4].mean(1); o = int(np.argmax(score)); chosen[m] = o; now[m] = np.nan_to_num(V[m][:, o])
    def tell(name):
        D = nearest(); b = D.min(1); own = np.array([min([np.linalg.norm(now[m, a]-now[m, c]) for a in range(3) for c in range(a) if ok[m, a] and ok[m, c]] or [np.nan]) for m in range(n)]); k = ~np.isnan(own); under = lambda x: (D[:, L:] < x).sum()//2 + (D[:, :L] < x).sum()
        print(f'{name}: {n} men; closest pair {b.min():.2f}; pairs under .22 {under(.22)}, .25 {under(.25)}, .27 {under(.27)}, .30 {under(.30)}; nearest other man, typical {np.median(b):.2f}; more like himself than anyone {100*(own < b)[k].mean():.0f}%', flush=True); return D
    tell('as drawn'); settle(np.arange(n)); D = tell('reshaped')
    worst = [m for m in range(n) if D[m].min() < CLOSE + .02]
    with Pool(4, look.start) as p: R = p.map(again, [(folder, men[m][0], men[m][1], marks[m], men[m][2]) for m in worst], chunksize=1)
    for m, (v, b) in zip(worst, R): V[m] = np.concatenate([V[m], v], 1); bones[m] = np.vstack([bones[m], b])
    settle(np.array(worst), 4); D = tell(f'and {len(worst)} tried again'); group = lambda m: old[m]['group'] if m < L else men[m-L][0]['men'][men[m-L][1]]['group']
    np.savez_compressed(f'{folder}/measured.npz', V=np.where(np.concatenate([there, ok])[..., None], np.concatenate([lib, now]), np.nan).astype('float16'))
    json.dump(old + [{'file': s['file'], 'i': i, 'first': next(k for k in range(3) if ages[m][k] is not None), 'drawn': s['first'], 'ages': ages[m], 'group': s['men'][i]['group'], 'near': round(float(D[m].min()), 3), 'to': int(D[m].argmin()), 'marks': marks[m].tolist(), 'bones': bones[m][chosen[m]].round(4).tolist()} for m, (s, i, _) in enumerate(men)], open(f'{folder}/bones.json', 'w'))
    print('faults:', len(odd)); [print('  man', L+m, 'age', look.AGES[st], x) for m, st, x in odd[:40]]; json.dump([[L+m, st, x] for m, st, x in odd], open(f'{folder}/odd.json', 'w'))
    def face(m, st):
        if m < L: p = Image.open(f'{look.LIBRARY}../../../public/faces/{m}-{st}.webp').convert('RGBA'); return Image.alpha_composite(Image.new('RGBA', p.size, '#7a8fb0'), p).convert('RGB')
        m -= L; s, i, _ = men[m]; return Image.fromarray(bend(look.cell(Image.open(f"{folder}/{s['file']}").convert('RGB'), s['first'], i, st), marks[m][st], bones[m][chosen[m]]))
    a, b = np.where(D < 9); a, b = a[(b < L) | (b > a+L)], b[(b < L) | (b > a+L)]; top = sorted(zip(D[a, b], a+L, b))[:24]; every, sure = np.concatenate([lib, now]), np.concatenate([there, ok]); W = Image.new('RGB', (6*360, 4*200), 'white'); pen = ImageDraw.Draw(W); print('closest pairs by group:', {g: sum(group(x[1]) == g for x in top) for g in {group(x[1]) for x in top}})
    for k, (x, m, o) in enumerate(top):
        d = np.where(sure[m][:, None] & sure[o][None], np.linalg.norm(every[m][:, None]-every[o][None], axis=2), 9); s, t = np.unravel_index(d.argmin(), (3, 3)); X, Y = (k % 6)*360, (k//6)*200
        W.paste(face(m, s).resize((176, 176)), (X, Y+20)); W.paste(face(o, t).resize((176, 176)), (X+178, Y+20)); pen.text((X+4, Y+5), f'{x:.2f}  {m} aged {look.AGES[s]}, {o} aged {look.AGES[t]}', fill='black')
    W.save(f'{folder}/pairs.png')
