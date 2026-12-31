"""Look at every drawn sheet once: find the faces, note faults, and measure each man with several sets of bones.
python look.py <folder> [seconds]     Results are kept beside each sheet, so it can be stopped and started again."""
import sys, os, json, time, importlib.util, numpy as np
from multiprocessing import Pool
from PIL import Image
from shape import bend, LIMIT
TRIES, SPAN = 5, (3, 2, 1)
AGES = (18, 25, 33)
LIBRARY = os.path.dirname(os.path.abspath(__file__)) + '/library/'
def shipped(name): return json.load(open(LIBRARY + name)) if os.path.exists(LIBRARY + name) else []
def fresh(folder):
    """The sheets in this folder whose men are not in the game yet."""
    old = {s['file'] for s in shipped('plan.json')}; return [s for s in json.load(open(f'{folder}/plan.json')) if s['file'] not in old]
def start():
    global find, shape, embed
    import dlib
    M = importlib.util.find_spec('face_recognition_models').submodule_search_locations[0] + '/models/'
    find, shape, embed = dlib.get_frontal_face_detector(), dlib.shape_predictor(M + 'shape_predictor_5_face_landmarks.dat'), dlib.face_recognition_model_v1(M + 'dlib_face_recognition_resnet_model_v1.dat')
def options(name, tries=TRIES, salt=0):
    """The first option is always: leave him as drawn."""
    r = np.random.default_rng([int(''.join(c for c in name if c.isdigit())), salt])
    return np.vstack([np.zeros(len(LIMIT)), r.choice([-1, 1], (tries, len(LIMIT)))*r.uniform(.45, 1, (tries, len(LIMIT)))*LIMIT])
def spot(first, i, stage):
    """Row and column of man i at a stage (0, 1, 2) on a sheet whose youngest stage is `first`."""
    n = i*SPAN[first] + stage - first; return n//6, n % 6
def cell(im, first, i, stage): r, c = spot(first, i, stage); return im.crop((c*256, r*256, (c+1)*256, (r+1)*256))
def measure(pic, sh, P, bones):
    a = np.ascontiguousarray(np.asarray(pic)); return np.array([np.array(embed.compute_face_descriptor(np.ascontiguousarray(bend(a, P, k)) if np.any(k) else a, sh, 1)) for k in bones])
def faults(a, d):
    f = a.astype(float); odd = []; green = (f[..., 1] > f[..., 0]*1.5) & (f[..., 1] > f[..., 2]*1.4)
    if green[218:].mean() < .2: odd.append(f'shirt hidden {green[218:].mean():.2f}')
    if green[8:150].mean() > .02: odd.append('green on the face')
    edge = np.median(f[25:150, [5, 250]].reshape(-1, 3), 0)
    if np.linalg.norm(edge - [102, 119, 154]) > 45: odd.append(f'backdrop {edge.round().tolist()}')
    if len(d) != 1: odd.append(f'{len(d)} faces')
    if len(d):
        x, y, s = d[0].center().x/256, d[0].center().y/256, d[0].width()/256
        if abs(x-.5) > .08 or not .36 < y < .62 or not .3 < s < .66: odd.append(f'framing {x:.2f} {y:.2f} {s:.2f}')
    return odd
def sheet(a):
    import dlib
    folder, s, until = a; out = f"{folder}/{s['file'][:-4]}.npz"
    if time.time() > until or not os.path.exists(f"{folder}/{s['file']}"): return 0
    im = Image.open(f"{folder}/{s['file']}").convert('RGB'); n, first = len(s['men']), s['first']
    V, marks, odd = np.full((n, 3, TRIES+1, 128), np.nan), np.zeros((n, 3, 5, 2)), []
    for i in range(n):
        bones = options(f"{s['file']}{i:02d}")
        for st in range(first, 3):
            pic = cell(im, first, i, st); p = np.ascontiguousarray(np.asarray(pic)); d = find(p, 0) or find(p, 1); sh = shape(p, d[0] if len(d) else dlib.rectangle(70, 60, 186, 176))
            marks[i, st] = [[sh.part(k).x, sh.part(k).y] for k in range(5)]; V[i, st] = measure(pic, sh, marks[i, st], bones); odd += [[i, st, x] for x in faults(p, d)]
    np.savez(out + '.part.npz', V=V.astype('float32'), marks=marks, odd=json.dumps(odd)); os.replace(out + '.part.npz', out); return 1
if __name__ == '__main__':
    folder = sys.argv[1]; until = time.time() + float(sys.argv[2] if len(sys.argv) > 2 else 1e9); plan = fresh(folder)
    todo = lambda: [(folder, s, until) for s in plan if os.path.exists(f"{folder}/{s['file']}") and not os.path.exists(f"{folder}/{s['file'][:-4]}.npz")]
    with Pool(4, start) as p: print('looked at', sum(p.imap_unordered(sheet, todo())), 'sheets;', len(todo()), 'waiting')
