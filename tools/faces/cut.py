"""Cut a sheet into faces. The shirt becomes a see-through layer of shading, so any colour put behind it is the shirt."""
import numpy as np
from PIL import Image
from scipy.ndimage import label
def cells(path, cols, rows):
    im = Image.open(path).convert('RGB'); W, H = im.size
    for r in range(rows):
        for c in range(cols): yield r, c, im.crop((round(c*W/cols), round(r*H/rows), round((c+1)*W/cols), round((r+1)*H/rows)))
def smooth(x, a, b): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
TOP, LOW = np.array([30, 41, 84.]), np.array([66, 84, 138.])
def cut(cell, out=(200, 240), trim=5):
    a = np.asarray(cell).astype(float)[trim+2:-trim, trim:-trim]; h, w, _ = a.shape
    ww = int(h*out[0]/out[1]); x0 = (w-ww)//2; a = a[:, x0:x0+ww]; w = ww
    edge = np.concatenate([a[:int(h*.12), :6].reshape(-1, 3), a[:int(h*.12), -6:].reshape(-1, 3)]); bg = np.median(edge, 0)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; mx = np.maximum(r, b); yy = np.linspace(0, 1, h)[:, None]
    s = smooth((g-mx)/np.maximum(g, 1), .12, .42) * smooth(g, 25, 70) * smooth(yy, .62, .72)
    # backdrop: how much of this pixel is studio wall
    d = np.sqrt((((a-bg)*[1, 1, 1.1])**2).sum(-1)); wall = (1-smooth(d, 9, 46)) * (1-s)
    # only the wall that reaches the edge of the picture, so grey-blue eyes stay as they are
    parts, _ = label(wall > .25); rim = np.concatenate([parts[0], parts[:int(h*.8), 0], parts[:int(h*.8), -1]]); seen = np.isin(parts, np.unique(rim[rim > 0]))
    near = seen.copy()
    for _ in range(3): near[1:] |= near[:-1]; near[:-1] |= near[1:]; near[:, 1:] |= near[:, :-1]; near[:, :-1] |= near[:, 1:]
    wall = np.where(near, wall, 0)[..., None]
    new = TOP + (LOW-TOP)*yy[..., None]
    rgb = np.clip(a + wall*(new-bg), 0, 255)
    # take green spill off skin close to the collar
    spill = smooth(yy, .55, .7)*np.clip(g-np.maximum((r+b)/2, r*.86), 0, 255); rgb[..., 1] -= spill*(1-s)*(1-wall[..., 0])
    # nor is anybody's hair green
    hair = smooth(-yy, -.3, -.2)*np.clip(rgb[..., 1]-np.maximum(rgb[..., 0], rgb[..., 2]), 0, 255); rgb[..., 1] -= hair*(1-wall[..., 0])
    gref = np.percentile(g[s > .95], 80) if (s > .95).any() else 200
    shade = np.clip(g/gref, 0, 1.25); dark = np.clip(1-shade, 0, 1)*1.05; light = np.clip(shade-1, 0, .25)*1.2
    cover = np.clip(dark+light, 0, 1); A = (1-s) + s*cover
    pre = rgb*(1-s)[..., None] + 255*(s*light)[..., None]
    col = pre/np.maximum(A, 1e-3)[..., None]
    im = Image.fromarray(np.dstack([np.clip(col, 0, 255), A*255]).round().astype('uint8'), 'RGBA')
    return im.resize(out, Image.LANCZOS)
