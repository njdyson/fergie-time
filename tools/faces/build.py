"""Cut the finished portraits and write them into the game.
python build.py <folder> <public/faces> <src/world/faces.data.ts> [men to leave out, comma separated]
Saved careers remember a man by his number, so once a library is live only ever add to the end of it."""
import sys, os, json, numpy as np
from multiprocessing import Pool
from PIL import Image
from look import cell
from shape import bend
from cut import cut
def tidy(pic):
    """Some sheets bleed a green line from the shirt in the row above. Paint it out before anything is bent."""
    a = np.asarray(pic).copy(); top = a[:14].astype(int); g = (top[..., 1] > top[..., 0]*1.18) & (top[..., 1] > top[..., 2]*1.02)
    rows = np.where(g.mean(1) > .12)[0]
    if len(rows): n = min(rows.max()+3, 16); a[:n] = a[n:2*n][::-1]
    return Image.fromarray(a)
GROUPS = ['north', 'south', 'black', 'mixed', 'maghreb', 'asia', 'desi']
def one(a):
    folder, out, n, b = a; im = Image.open(f"{folder}/{b['file']}").convert('RGB'); size = 0
    for st in range(b['first'], 3):
        f = f'{out}/{n}-{st}.webp'; q = b['ages'][st]; cut(Image.fromarray(bend(tidy(cell(im, b['drawn'], b['i'], q)), np.array(b['marks'][q]), b['bones']))).save(f, quality=80, method=4); size += os.path.getsize(f)
    return size
if __name__ == '__main__':
    folder, out, data = sys.argv[1:4]; skip = set(map(int, sys.argv[4].split(','))) if len(sys.argv) > 4 and sys.argv[4] else set(); os.makedirs(out, exist_ok=True)
    men = [b for m, b in enumerate(json.load(open(f'{folder}/bones.json'))) if m not in skip]
    with Pool(4) as p: size = sum(p.imap_unordered(one, [(folder, out, n, b) for n, b in enumerate(men)], chunksize=8))
    open(data, 'w').write("/** Made by tools/faces/build.py. One letter per man: his group, and the youngest age he was drawn at. Saves count on the order: only ever add to the end. */\nexport const LIBRARY = '" + ''.join(chr(65 + GROUPS.index(b['group'])*3 + b['first']) for b in men) + "';\n")
    # nothing green may be left above the collar
    left = []
    for n, b in enumerate(men):
        for st in range(b['first'], 3):
            f = np.asarray(Image.open(f'{out}/{n}-{st}.webp').convert('RGB')).astype(int)[:130]
            if ((f[..., 1] > f[..., 0]*1.35) & (f[..., 1] > f[..., 2]*1.35) & (f[..., 1] > 90)).mean() > .002: left.append(f'{n}-{st}')
    print('green left on', len(left), left[:20])
    print(len(men), 'men,', sum(3-b['first'] for b in men), 'portraits,', round(size/1e6, 1), 'MB')
