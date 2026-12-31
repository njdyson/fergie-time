"""Are they all different men, and did they all come out right?   python check.py <folder> <style>"""
import sys, glob, json, importlib.util, numpy as np
from multiprocessing import Pool
from PIL import Image, ImageDraw
AGES = (18, 25, 33); MODELS = None
def start():
    global find, shape, embed
    import dlib
    M = importlib.util.find_spec('face_recognition_models').submodule_search_locations[0] + '/models/'
    find, shape, embed = dlib.get_frontal_face_detector(), dlib.shape_predictor(M + 'shape_predictor_5_face_landmarks.dat'), dlib.face_recognition_model_v1(M + 'dlib_face_recognition_resnet_model_v1.dat')
def sheet(a):
    import dlib
    k, path = a; im = np.asarray(Image.open(path).convert('RGB')); H, W, _ = im.shape; ch, cw = H//4, W//6; out, odd = [], []
    for r in range(4):
        for c in range(6):
            m, s = k*8 + r*2 + c//3, c % 3; cell = np.ascontiguousarray(im[r*ch:(r+1)*ch, c*cw:(c+1)*cw]); name = f'man {m} age {AGES[s]}'; f = cell.astype(float)
            green = (f[..., 1] > f[..., 0]*1.5) & (f[..., 1] > f[..., 2]*1.4)
            if green[int(ch*.85):].mean() < .2: odd.append(f'{name}: shirt missing or hidden ({green[int(ch*.85):].mean():.2f})')
            if green[:int(ch*.6)].mean() > .02: odd.append(f'{name}: green where it should not be')
            edge = f[int(ch*.1):int(ch*.6), [3, cw-4]].reshape(-1, 3)
            if np.linalg.norm(np.median(edge, 0) - [102, 119, 154]) > 45: odd.append(f'{name}: backdrop off, {np.median(edge, 0).round()}')
            d = find(cell, 0) or find(cell, 1)
            if len(d) != 1: odd.append(f'{name}: {len(d)} faces found')
            box = d[0] if len(d) else dlib.rectangle(int(cw*.27), int(ch*.2), int(cw*.73), int(ch*.75)); x, y, size = box.center().x/cw, box.center().y/ch, box.width()/cw
            if abs(x-.5) > .08 or not .36 < y < .62 or not .3 < size < .66: odd.append(f'{name}: framing x {x:.2f} y {y:.2f} size {size:.2f}')
            out.append((m, s, np.array(embed.compute_face_descriptor(cell, shape(cell, box), 1))))
    return out, odd
if __name__ == '__main__':
    folder, style = sys.argv[1], sys.argv[2]; men = json.load(open(f'{folder}/men.json')); files = sorted(glob.glob(f'{folder}/{style}_*.png'))
    with Pool(4, start) as pool: R = pool.map(sheet, list(enumerate(files)))
    rows = [x for o, _ in R for x in o]; odd = [x for _, o in R for x in o]
    who, age, V = np.array([x[0] for x in rows]), np.array([x[1] for x in rows]), np.array([x[2] for x in rows]); D = np.linalg.norm(V[:, None]-V[None], axis=2); n = len(V)
    iu = np.triu_indices(n, 1); same = who[iu[0]] == who[iu[1]]; d = D[iu]; grp = np.array([men[m]['group'] for m in who]); q = lambda x: ' '.join(f'{v:.2f}' for v in np.percentile(x, [1, 10, 50, 90, 99]))
    print(f'== {folder} {style}: {len(set(who))} men, {n} pictures'); print('same man, other age     ', q(d[same])); print('different men, same group', q(d[(grp[iu[0]] == grp[iu[1]]) & ~same]))
    own = np.array([D[i][(who == who[i]) & (np.arange(n) != i)].min() for i in range(n)]); best = np.array([D[i][who != who[i]].min() for i in range(n)])
    print(f'closest to himself rather than to another man: {100*(own < best).mean():.0f}%', {g: f'{100*(own < best)[grp == g].mean():.0f}%' for g in dict.fromkeys(grp)})
    P = sorted((D[i, j], who[i], who[j], age[i]) for i in range(n) for j in range(i+1, n) if age[i] == age[j]); seen, top = set(), []
    for x, a, b, s in P:
        if (a, b) not in seen: seen.add((a, b)); top.append((x, a, b, s))
        if len(top) == 12: break
    print('twelve closest pairs:', ', '.join(f'{x:.2f} {men[a]["group"]}' for x, a, b, s in top)); print('odd:', len(odd)); [print('  ', o) for o in odd[:14]]
    def cell(m, s): r, c = (m % 8)//2, (m % 2)*3 + s; return Image.open(files[m//8]).convert('RGB').crop((c*256, r*256, (c+1)*256, (r+1)*256))
    W = Image.new('RGB', (4*530, 3*285), 'white'); pen = ImageDraw.Draw(W)
    for i, (x, a, b, s) in enumerate(top): ox, oy = (i % 4)*530, (i//4)*285; W.paste(cell(a, s), (ox, oy+22)); W.paste(cell(b, s), (ox+258, oy+22)); pen.text((ox+4, oy+5), f'{x:.2f}  man {a} and man {b}, age {AGES[s]}  ({men[a]["group"]})', fill='black')
    W.save(f'{folder}/pairs_{style}.png'); np.savez(f'{folder}/{style}.npz', V=V, who=who, age=age)
