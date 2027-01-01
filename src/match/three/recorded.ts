/**
 * Real people walking, running, standing, kicking and jumping, and how to ask
 * for a moment of it. The recordings are in moves.ts; tools/moves made them.
 *
 * A moment is a row of numbers, in the same terms `pose` thinks in: where his
 * hips, ankles and hands are, in [forwards, up, to his right].
 */
import { clamp } from '../../engine/pitch.ts';
import { CLIPS, DATA, WIDE, type Clip } from './moves.ts';

/** What is where in a moment. Two of something means left, then right. */
export const AT = { hips: 0, spine: 3, chest: 6, pelvis: 7, feet: [8, 11], toes: [14, 15], knees: [16, 19], hands: [22, 25], elbows: [28, 31] } as const;
/** How high an ankle is when he stands on that foot. */
export const SOLE = 0.077;
export type Moment = Float32Array;
export const moment = (): Moment => new Float32Array(WIDE);

let rows: Float32Array | null = null;
function table(): Float32Array {
  if (rows) return rows;
  const s = atob(DATA), n = s.length >> 1; rows = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = s.charCodeAt(i * 2) | (s.charCodeAt(i * 2 + 1) << 8); rows[i] = (v > 32767 ? v - 65536 : v) / 10000; }
  return rows;
}
/** Row f of a clip, and the bit after it, added to `o` with weight k. */
function add(c: Clip, f: number, round: boolean, k: number, o: Moment): void {
  const d = table(), g = round ? ((f % c.n) + c.n) % c.n : clamp(f, 0, c.n - 1), i = Math.min(c.n - 1, Math.floor(g)), j = round ? (i + 1) % c.n : Math.min(c.n - 1, i + 1), u = g - i, A = (c.from + i) * WIDE, B = (c.from + j) * WIDE;
  for (let q = 0; q < WIDE; q++) o[q] = o[q]! + k * (d[A + q]! * (1 - u) + d[B + q]! * u);
}
export function into(a: Moment, b: Moment, k: number): void { if (k > 0) for (let q = 0; q < WIDE; q++) a[q] = a[q]! + (b[q]! - a[q]!) * k; }

/** The same thing done by a left-footed man. */
export function mirror(o: Moment): void {
  for (const q of [AT.hips + 2, AT.spine + 2, AT.chest, AT.pelvis]) o[q] = -o[q]!;
  const swap = (a: number, b: number): void => { const x = o[a]!; o[a] = o[b]!; o[b] = x; };
  swap(AT.toes[0], AT.toes[1]);
  for (const [l, r] of [AT.feet, AT.knees, AT.hands, AT.elbows]) { for (let c = 0; c < 3; c++) swap(l + c, r + c); o[l + 2] = -o[l + 2]!; o[r + 2] = -o[r + 2]!; }
}

const G = CLIPS.gaits, LAST = G[G.length - 1]!;
/** Between which two of the recorded speeds this is. */
const where = (v: number): [number, number] => { let i = 0; while (i + 2 < G.length && G[i + 1]!.v! <= v) i++; return [i, clamp((v - G[i]!.v!) / (G[i + 1]!.v! - G[i]!.v!), 0, 1)]; };
/** Seconds for two steps at a given speed: as recorded, quicker still for a sprint nobody was filmed doing. */
export function cycle(v: number): number {
  if (v > LAST.v!) return LAST.T! * Math.pow(LAST.v! / v, 0.4);
  const [i, k] = where(v); return G[i]!.T! + (G[i + 1]!.T! - G[i]!.T!) * k;
}
/**
 * Him at this speed, this far through his stride; 0 is his left foot coming down.
 * His feet travel exactly as far as he does, so a boot on the grass stays put.
 */
export function stride(v: number, phase: number, o: Moment): void {
  o.fill(0);
  const [i, k] = where(v); add(G[i]!, phase * G[i]!.n, true, 1 - k, o); if (k > 0) add(G[i + 1]!, phase * G[i + 1]!.n, true, k, o);
  const far = (v * cycle(v)) / (G[i]!.D! * (1 - k) + G[i + 1]!.D! * k), low = Math.min(1, far);
  for (const q of AT.feet) { o[q] = o[q]! * far; o[q + 1] = SOLE + (o[q + 1]! - SOLE) * low; }
  if (low < 1) for (const q of AT.toes) o[q] = o[q]! * low;
  if (far > 1) o[AT.hips + 1] = o[AT.hips + 1]! - (far - 1) * 0.06;
}
/** Standing about, in one of a few ways. `secs` may be anything. */
export const ready = CLIPS.still.length - 1;
export function stand(which: number, secs: number, o: Moment): void { o.fill(0); const c = CLIPS.still[which]!; add(c, secs * c.fps!, true, 1, o); }
/** A right-footed kick, `secs` from contact. */
export function strike(which: number, secs: number, o: Moment): void { o.fill(0); const c = CLIPS.kicks[which % CLIPS.kicks.length]!; add(c, (secs + c.at!) * c.fps!, false, 1, o); }
/** A jump, `secs` from the top of it, with the height taken out. */
export function leap(secs: number, o: Moment): void {
  o.fill(0); const c = CLIPS.jumps[0]!; add(c, (secs + c.at!) * c.fps!, false, 1, o);
  const air = Math.max(0, Math.min(o[AT.feet[0] + 1]!, o[AT.feet[1] + 1]!) - SOLE); o[AT.hips + 1] = o[AT.hips + 1]! - air; for (const q of AT.feet) o[q + 1] = o[q + 1]! - air;
}
