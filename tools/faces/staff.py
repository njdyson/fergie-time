"""Cut the staff that staff.mjs drew, and say who looks too much like somebody else.
python staff.py <folder> <public/staff> <src/world/stafffaces.data.ts>
Saves remember a man by his number, so this only builds the first library. To add more later, keep these in place and number the new ones after them."""
import sys, os, json, numpy as np
from PIL import Image
import look
from cut import cut
# seen by eye on the sheets: who to leave out (the double of another man), and who looks younger or older than he was asked to
LEAVE_OUT, LOOKS = {68}, {7: 54, 18: 62, 81: 43, 86: 48}
GROUPS = ['north', 'south', 'black', 'mixed', 'maghreb', 'asia', 'desi']
if __name__ == '__main__':
    folder, out, data = sys.argv[1:4]; assert not os.path.exists(data), 'the staff library is already built, and saves count on its order'
    os.makedirs(out, exist_ok=True); look.start(); men = json.load(open(f'{folder}/staff.json')); V, who, size = [], [], 0
    for n, m in enumerate(men):
        if n in LEAVE_OUT: continue
        pic = look.cell(Image.open(f'{folder}/staff_{n//24}.png').convert('RGB'), 2, n % 24, 2); p = np.ascontiguousarray(np.asarray(pic)); d = look.find(p, 0) or look.find(p, 1)
        for x in look.faults(p, d): print('look at', n, 'on the sheets,', len(who), 'in the game:', x)
        if len(d): V.append(np.array(look.embed.compute_face_descriptor(p, look.shape(p, d[0]), 1)))
        else: V.append(np.full(128, 9.))
        f = f'{out}/{len(who)}.webp'; cut(pic).save(f, quality=80, method=4); size += os.path.getsize(f); who.append((m['group'], LOOKS.get(n, m['age'])))
    V = np.array(V); D = np.linalg.norm(V[:, None]-V[None], axis=2) + 9*np.eye(len(V)); print('closest staff', sorted((round(float(D[a, b]), 2), a, b) for a in range(len(V)) for b in range(a) if D[a, b] < .33)[:12])
    P = np.nan_to_num(np.load(look.LIBRARY + 'measured.npz')['V'].astype(float), nan=9).reshape(-1, 128); E = np.sqrt(np.maximum((V**2).sum(1)[:, None] + (P**2).sum(1) - 2*V@P.T, 0)); print('closest to a player', [(round(float(E[i].min()), 2), int(i), int(E[i].argmin())//3) for i in np.argsort(E.min(1))[:8]])
    open(data, 'w').write("/** Made by tools/faces/staff.py. For each man: a letter for his group, and the age he looks. Saves count on the order: only ever add to the end. */\nexport const STAFF_LIBRARY = '" + ' '.join(f'{chr(65 + GROUPS.index(g))}{a}' for g, a in who) + "';\n")
    print(len(who), 'men,', round(size/1e6, 2), 'MB')
