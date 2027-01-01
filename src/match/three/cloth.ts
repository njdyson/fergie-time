/** What the eye wants to see in a shirt up close: threads, and creases that pull one way or the other as he turns. */
import * as T from 'three';

let made: T.DataTexture | null = null;
/** Heights that repeat in both directions. Red: long soft creases. Green: the weave. Blue: loose, tangled noise. */
export function folds(): T.DataTexture {
  if (made) return made;
  const S = 256, d = new Uint8Array(S * S * 4), rnd = (x: number, y: number, n: number): number => { const v = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (x: number, y: number, fx: number, fy: number, n: number): number => {
    const X = x * fx, Y = y * fy, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), at = (p: number, q: number): number => rnd(((p % fx) + fx) % fx, ((q % fy) + fy) % fy, n);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  const ridge = (v: number): number => 1 - Math.abs(v * 2 - 1);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, wu = u + (noise(u, v, 3, 3, 1) - 0.5) * 0.16, wv = v + (noise(u, v, 3, 4, 2) - 0.5) * 0.14, w = (k: number): number => k - Math.floor(k);
    const long = ridge(noise(w(wu), w(wv), 2, 7, 3)) ** 2 * 0.62 + ridge(noise(w(wu), w(wv), 4, 15, 4)) ** 2 * 0.24 + noise(u, v, 6, 9, 5) * 0.14;
    const thread = 0.5 + 0.25 * Math.sin(u * Math.PI * 2 * 32) * Math.sin(v * Math.PI * 2 * 32) + 0.25 * Math.cos((u + v) * Math.PI * 2 * 32), fuzz = noise(u, v, 16, 16, 6) * 0.6 + noise(u, v, 48, 48, 7) * 0.4;
    d.set([long * 255, thread * 255, fuzz * 255, 255], (y * S + x) * 4);
  }
  made = new T.DataTexture(d, S, S, T.RGBAFormat); made.wrapS = made.wrapT = T.RepeatWrapping; made.generateMipmaps = true; made.minFilter = T.LinearMipmapLinearFilter; made.magFilter = T.LinearFilter; made.anisotropy = 4; made.needsUpdate = true;
  return made;
}
/** Tips a normal by how a height changes from one dot to the next. */
export const BUMP = `vec3 tipped(vec3 at, vec3 n, vec2 dh){ vec3 sx = dFdx(at), sy = dFdy(at), r1 = cross(sy, n), r2 = cross(n, sx); float d = dot(sx, r1); return normalize(abs(d) * n - sign(d) * (dh.x * r1 + dh.y * r2)); }`;
