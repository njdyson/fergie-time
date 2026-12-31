"""Choose each man's bones.   python apart.py <folder> <style> [tries]   writes <folder>/bones.json"""
import sys, glob, json, importlib.util, numpy as np
from multiprocessing import Pool
from PIL import Image, ImageDraw
from shape import bend, LIMIT, KEYS
TRIES = int(sys.argv[3]) if len(sys.argv) > 3 else 7
def start():
    global find, shape, embed
    import dlib
    M = importlib.util.find_spec('face_recognition_models').submodule_search_locations[0] + '/models/'
    find, shape, embed = dlib.get_frontal_face_detector(), dlib.shape_predictor(M + 'shape_predictor_5_face_landmarks.dat'), dlib.face_recognition_model_v1(M + 'dlib_face_recognition_resnet_model_v1.dat')
def options(man): r = np.random.default_rng(9000+man); return np.vstack([np.zeros(len(LIMIT)), r.choice([-1, 1], (TRIES, len(LIMIT)))*r.uniform(.45, 1, (TRIES, len(LIMIT)))*LIMIT])
def one(a):
    import dlib
    path, m = a; im = np.asarray(Image.open(path).convert('RGB')); r, c = (m % 8)//2, (m % 2)*3; out, marks = [], []
    for s in range(3):
        cell = np.ascontiguousarray(im[r*256:(r+1)*256, (c+s)*256:(c+s+1)*256]); d = find(cell, 0) or find(cell, 1); box = d[0] if len(d) else dlib.rectangle(70, 60, 186, 176)
        sh = shape(cell, box); P = np.array([[sh.part(i).x, sh.part(i).y] for i in range(5)], float); marks.append(P.tolist())
        out.append([np.array(embed.compute_face_descriptor(np.ascontiguousarray(bend(cell, P, k)) if i else cell, sh, 1)) for i, k in enumerate(options(m))])
    return m, np.array(out), marks
if __name__ == '__main__':
    folder, style = sys.argv[1], sys.argv[2]; files = sorted(glob.glob(f'{folder}/{style}_*.png')); men = json.load(open(f'{folder}/men.json')); files = files[:int(sys.argv[4])] if len(sys.argv) > 4 else files; n = len(files)*8
    with Pool(4, start) as p: R = sorted(p.map(one, [(files[m//8], m) for m in range(n)], chunksize=2), key=lambda x: x[0])
    V = np.array([x[1] for x in R]); pick = np.zeros(n, int); grp = np.array([men[m]['group'] for m in range(n)])   # man, age, option, 128
    def near(m, o, pick): W = V[np.arange(n), :, pick]; return np.sort(np.array([np.linalg.norm(W[:, s]-V[m, s, o], axis=1) for s in range(3)]).min(0)+(np.arange(n) == m)*9)[:4].mean()
    for turn in range(4):
        for m in np.random.default_rng(turn).permutation(n): pick[m] = 1 + int(np.argmax([near(m, o, pick) for o in range(1, TRIES+1)]))
    def tell(pick, name):
        W = V[np.arange(n), :, pick]; A = W.reshape(-1, 128); who, age = np.repeat(np.arange(n), 3), np.tile(np.arange(3), n); D = np.linalg.norm(A[:, None]-A[None], axis=2)
        own = np.array([D[i][(who == who[i]) & (np.arange(len(who)) != i)].min() for i in range(len(who))]); oth = np.array([D[i][who != who[i]].min() for i in range(len(who))]); g = grp[who]
        same_age = np.array([np.linalg.norm(W[:, None, s]-W[None, :, s], axis=2) for s in range(3)]).min(0)+9*np.eye(n); print(f'{name}: closest pair {same_age.min():.2f}, pairs under 0.25: {(same_age < .25).sum()//2}, under 0.30: {(same_age < .30).sum()//2}; closest to himself {100*(own < oth).mean():.0f}%', {k: f'{100*(own < oth)[g == k].mean():.0f}%' for k in dict.fromkeys(g)}); return same_age
    tell(pick*0, 'as drawn '); S = tell(pick, 'reshaped '); json.dump([{'bones': options(m)[pick[m]].tolist(), 'marks': R[m][2]} for m in range(n)], open(f'{folder}/bones_{style}.json', 'w'))
    top = sorted((S[a, b], a, b) for a in range(n) for b in range(a+1, n))[:12]; W = Image.new('RGB', (4*530, 3*285), 'white'); pen = ImageDraw.Draw(W); B = json.load(open(f'{folder}/bones_{style}.json'))
    def cell(m, s): r, c = (m % 8)//2, (m % 2)*3+s; return Image.fromarray(bend(Image.open(files[m//8]).convert('RGB').crop((c*256, r*256, (c+1)*256, (r+1)*256)), np.array(B[m]['marks'][s]), B[m]['bones']))
    for i, (x, a, b) in enumerate(top):
        s = int(np.argmin([np.linalg.norm(V[a, t, pick[a]]-V[b, t, pick[b]]) for t in range(3)])); ox, oy = (i % 4)*530, (i//4)*285; W.paste(cell(a, s), (ox, oy+22)); W.paste(cell(b, s), (ox+258, oy+22)); pen.text((ox+4, oy+5), f'{x:.2f}  man {a} and man {b}  ({men[a]["group"]})', fill='black')
    W.save(f'{folder}/pairs_{style}_bent.png')
    W = Image.new('RGB', (8*256, 4*256))
    for i, m in enumerate([x for x in (10, 13, 14, 60, 1, 5, 22, 80) if x < n]):
        r, c = (m % 8)//2, (m % 2)*3+1
        W.paste(Image.open(files[m//8]).convert('RGB').crop((c*256, r*256, (c+1)*256, (r+1)*256)), (i*256, 0)); [W.paste(cell(m, s), (i*256, (s+1)*256)) for s in range(3)]
    W.save(f'{folder}/bent_{style}.png')
