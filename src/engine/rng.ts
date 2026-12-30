/**
 * Small, fast, serialisable random generator (sfc32).
 *
 * The state is a plain array so a match can be frozen, copied and resumed
 * mid-flight and still play out identically.
 */
export type Rng = [number, number, number, number];

export function makeRng(seed: string): Rng {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < seed.length; i++) {
    const k = seed.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  const r: Rng = [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
  for (let i = 0; i < 12; i++) rand(r);
  return r;
}

/** Uniform in [0, 1). */
export function rand(r: Rng): number {
  const t = (r[0] + r[1] + r[3]) | 0;
  r[3] = (r[3] + 1) | 0;
  r[0] = r[1] ^ (r[1] >>> 9);
  r[1] = (r[2] + (r[2] << 3)) | 0;
  r[2] = (r[2] << 21) | (r[2] >>> 11);
  r[2] = (r[2] + t) | 0;
  return (t >>> 0) / 4294967296;
}

/** Roughly normal, mean 0, sd 1. Bounded, which suits football: no 9-sigma passes. */
export function gauss(r: Rng): number {
  return (rand(r) + rand(r) + rand(r) + rand(r) - 2) * 1.7320508;
}

export function chance(r: Rng, p: number): boolean {
  return rand(r) < p;
}

export function range(r: Rng, lo: number, hi: number): number {
  return lo + (hi - lo) * rand(r);
}

export function int(r: Rng, lo: number, hi: number): number {
  return lo + Math.floor(rand(r) * (hi - lo + 1));
}

export function pick<T>(r: Rng, xs: readonly T[]): T {
  return xs[Math.floor(rand(r) * xs.length)] as T;
}

export function pickWeighted<T>(r: Rng, xs: readonly T[], w: (x: T) => number): T {
  let total = 0;
  for (const x of xs) total += Math.max(0, w(x));
  let roll = rand(r) * total;
  for (const x of xs) {
    roll -= Math.max(0, w(x));
    if (roll <= 0) return x;
  }
  return xs[xs.length - 1] as T;
}
