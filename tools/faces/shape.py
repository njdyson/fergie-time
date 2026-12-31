"""Gives every man his own bones. A gentle bend of the picture, the same at every age, picked to take him away from whoever he looks like."""
import numpy as np
from scipy.ndimage import map_coordinates
KEYS = ('wide', 'jaw', 'long', 'nose_w', 'nose_l', 'eyes_apart', 'eyes_big', 'mouth_w', 'brow', 'cheek')
LIMIT = np.array([.10, .13, .10, .20, .16, .055, .12, .14, .05, .08])
def bend(img, marks, k):
    """`marks` are dlib's five points. `k` is one number per key, already scaled."""
    a = np.asarray(img).astype(float); h, w, _ = a.shape; Y, X = np.mgrid[0:h, 0:w].astype(float); sx, sy = X.copy(), Y.copy()
    L, R, N = (marks[2]+marks[3])/2, (marks[0]+marks[1])/2, marks[4]; E = (L+R)/2; u = np.linalg.norm(R-L); drop = max(N[1]-E[1], u*.45)
    G = lambda cx, cy, rx, ry: np.exp(-(((X-cx)/rx)**2+((Y-cy)/ry)**2)); mouth = np.array([N[0], N[1]+drop*.62]); chin = np.array([N[0], N[1]+drop*1.6])
    k = dict(zip(KEYS, k))
    sx -= (X-E[0])*k['wide']*G(E[0], N[1], u*1.5, u*1.7)
    sx -= (X-chin[0])*k['jaw']*G(chin[0], chin[1]-drop*.3, u*1.25, drop*1.0)
    sx -= (X-N[0])*k['cheek']*G(N[0], N[1], u*1.1, drop*.55)
    sy -= k['long']*u*1.6*G(chin[0], chin[1], u*1.9, drop*1.5)
    q = G(N[0], N[1]-drop*.12, u*.30, drop*.42); sx -= (X-N[0])*k['nose_w']*q; sy -= k['nose_l']*drop*.55*G(N[0], N[1], u*.34, drop*.5)
    for P, s in ((L, -1), (R, 1)):
        g = G(P[0], P[1], u*.36, u*.30); sx -= s*k['eyes_apart']*u*g + (X-P[0])*k['eyes_big']*g; sy -= (Y-P[1])*k['eyes_big']*g; sy += k['brow']*u*G(P[0], P[1]-u*.30, u*.42, u*.16)
    sx -= (X-mouth[0])*k['mouth_w']*G(mouth[0], mouth[1], u*.48, drop*.36)
    return np.dstack([map_coordinates(a[..., c], [sy, sx], order=1, mode='nearest') for c in range(3)]).clip(0, 255).astype('uint8')
