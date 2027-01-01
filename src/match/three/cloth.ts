/** What the eye wants to see in a shirt up close: threads, and creases that pull one way or the other as he turns. */
import * as T from 'three';

let made: { crease: T.DataTexture; weave: T.DataTexture } | null = null;
/**
 * Long soft creases, and the weave. Blue is how high each spot stands, and red
 * and green which way it leans, half being level: one look at the picture gives
 * both. Worked out on screen instead, the lean comes in blocks.
 */
export function cloth(): { crease: T.DataTexture; weave: T.DataTexture } {
  if (made) return made;
  const S = 256, d = new Uint8Array(S * S * 2), rnd = (x: number, y: number, n: number): number => { const v = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (x: number, y: number, fx: number, fy: number, n: number): number => {
    const X = x * fx, Y = y * fy, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), at = (p: number, q: number): number => rnd(((p % fx) + fx) % fx, ((q % fy) + fy) % fy, n);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  const ridge = (v: number): number => 1 - Math.abs(v * 2 - 1);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, wu = u + (noise(u, v, 3, 3, 1) - 0.5) * 0.16, wv = v + (noise(u, v, 3, 4, 2) - 0.5) * 0.14, w = (k: number): number => k - Math.floor(k);
    const long = ridge(noise(w(wu), w(wv), 2, 7, 3)) ** 2 * 0.62 + ridge(noise(w(wu), w(wv), 4, 15, 4)) ** 2 * 0.24 + noise(u, v, 6, 9, 5) * 0.14;
    const thread = 0.5 + 0.25 * Math.sin(u * Math.PI * 2 * 32) * Math.sin(v * Math.PI * 2 * 32) + 0.25 * Math.cos((u + v) * Math.PI * 2 * 32);
    d.set([long * 255, thread * 255], (y * S + x) * 2);
  }
  const at = (x: number, y: number, c: number): number => d[(((y + S) % S) * S + ((x + S) % S)) * 2 + c]!, pack = (v: number): number => Math.max(0, Math.min(255, 127.5 + v));
  const draw = (c: number, k: number): T.DataTexture => {
    const o = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) o.set([pack((at(x + 1, y, c) - at(x - 1, y, c)) * k), pack((at(x, y + 1, c) - at(x, y - 1, c)) * k), at(x, y, c), 255], (y * S + x) * 4);
    const t = new T.DataTexture(o, S, S, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 2; t.needsUpdate = true; return t;
  };
  return (made = { crease: draw(0, 3), weave: draw(1, 1) });
}
let dust: T.DataTexture | null = null;
/** Soft random blotches, 32 across, which a shader reads with GRAIN. Working them out for every dot instead is many times the work, and from far off they have to fade by themselves, which a picture does. */
export function grain(): T.DataTexture {
  if (dust) return dust;
  const S = 128, N = 32, d = new Uint8Array(S * S * 4), rnd = (x: number, y: number): number => { const v = Math.sin((x % N) * 127.1 + (y % N) * 311.7) * 43758.5453; return v - Math.floor(v); };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const X = (x / S) * N, Y = (y / S) * N, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    d.fill(255 * ((rnd(i, j) * (1 - a) + rnd(i + 1, j) * a) * (1 - b) + (rnd(i, j + 1) * (1 - a) + rnd(i + 1, j + 1) * a) * b), (y * S + x) * 4, (y * S + x) * 4 + 4);
  }
  dust = new T.DataTexture(d, S, S, T.RGBAFormat); dust.wrapS = dust.wrapT = T.RepeatWrapping; dust.generateMipmaps = true; dust.minFilter = T.LinearMipmapLinearFilter; dust.magFilter = T.LinearFilter; dust.needsUpdate = true; return dust;
}
export const GRAIN = 'uniform sampler2D grain; float cloud(vec2 p){ return texture2D(grain, p / 32.).r; }';
/** Tips a normal by how a height changes from one dot to the next. */
export const BUMP = `vec3 tipped(vec3 at, vec3 n, vec2 dh){ vec3 sx = dFdx(at), sy = dFdy(at), r1 = cross(sy, n), r2 = cross(n, sx); float d = dot(sx, r1); return normalize(abs(d) * n - sign(d) * (dh.x * r1 + dh.y * r2)); }`;
