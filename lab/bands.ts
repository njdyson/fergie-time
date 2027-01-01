/**
 * How much do the rating bands leave for the figures to tell? node --import tsx lab/bands.ts <file from skill-world.ts>
 * Makes what we are told about a man's level more and more vague, and asks how well a manager
 * judges players from that alone, and from that together with last season's figures.
 */
import { deserialize } from 'node:v8';
import { readFileSync } from 'node:fs';
import { squadOf } from '../src/world/brains.ts';
import { cell, FIGS, tallyOf, valueOf } from '../src/world/numbers.ts';
import { guess, rate, type Player } from '../src/world/player.ts';
import { groupOf, type Group } from '../src/world/style.ts';
import type { World } from '../src/world/types.ts';

const w = deserialize((deserialize(readFileSync(process.argv[2]!)) as { start: Uint8Array }).start) as World, s = w.numbers!.last!;
const mean = (x: number[]): number => x.reduce((a, b) => a + b, 0) / x.length, sd = (x: number[]): number => { const m = mean(x); return Math.sqrt(mean(x.map((v) => (v - m) ** 2))); };
const corr = (x: number[], y: number[]): number => { const a = mean(x), b = mean(y); return mean(x.map((v, i) => (v - a) * (y[i]! - b))) / (sd(x) * sd(y) || 1); };
/** Ridge regression, by Gaussian elimination. */
function fit(X: number[][], y: number[], ridge: number): number[] {
  const n = X[0]!.length, A = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => X.reduce((a, r) => a + r[i]! * r[j]!, 0) + (i === j ? ridge : 0)), X.reduce((a, r, k) => a + r[i]! * y[k]!, 0)]);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (j !== i) { const f = A[j]![i]! / A[i]![i]!; for (let k = i; k <= n; k++) A[j]![k]! -= f * A[i]![k]!; }
  return A.map((r, i) => r[n]! / r[i]!);
}
const clubOf = new Map(w.clubs.flatMap((c) => c.squad.map((id) => [id, c] as const)));
console.log('vagueness: agreement with the true level from the band alone, from figures alone, from both. Men with 900 minutes, compared within their position');
for (const k of [1, 2, 3, 4, 6]) {
  const told = (p: Player): number => rate(p) + k * (guess(p, 'level').mid - rate(p)), club = new Map(w.clubs.map((c) => [c.id, mean(squadOf(w, c).map(told))]));
  const T: number[] = [], A: number[] = [], F: number[] = [], B: number[] = [];
  for (const g of ['GK', 'CB', 'FB', 'DM', 'CM', 'W', 'ST'] as Group[]) {
    const men = Object.values(w.players).filter((p) => groupOf(p.pos[0]!) === g && clubOf.has(p.id) && cell(tallyOf(s, p.id, g)?.n ?? [], 'mins') >= 900);
    if (men.length < 20) continue;
    const figs = FIGS.filter((f) => (g === 'GK' ? f.fam === 'keep' || f.fam === 'all' : f.fam !== 'keep')), raw = men.map((p) => [...figs.map((f) => valueOf(f, tallyOf(s, p.id, g)!.n) ?? NaN), club.get(clubOf.get(p.id)!.id)!]);
    const X = raw.map((r) => r.map((v, j) => { const col = raw.map((q) => q[j]!).filter((x) => !Number.isNaN(x)); return Number.isNaN(v) || !col.length ? 0 : (v - mean(col)) / (sd(col) || 1); }));
    const y = men.map(told), my = mean(y), t = men.map((p) => rate(p)), mt = mean(t);
    // what the figures say, learned from everybody else's bands, never from the truth
    const from = men.map((_, i) => { const Xi = X.filter((_, j) => j !== i), yi = y.filter((_, j) => j !== i).map((v) => v - my), b = fit(Xi, yi, 25); return X[i]!.reduce((a, v, j) => a + v * b[j]!, 0); });
    // how far to lean on each, judged from what is known: how vague the band is, and how far the figures miss the bands by
    const vague = (k * 0.0216) ** 2, miss = Math.max(1e-5, mean(from.map((v, i) => (v - (y[i]! - my)) ** 2)) - vague), lean = vague / (vague + miss);
    men.forEach((_, i) => { T.push(t[i]! - mt); A.push(y[i]! - my); F.push(from[i]!); B.push((1 - lean) * (y[i]! - my) + lean * from[i]!); });
  }
  console.log(`x${k}  band ${corr(A, T).toFixed(2)}  figures ${corr(F, T).toFixed(2)}  both ${corr(B, T).toFixed(2)}   usual error of the band, in points: ${(100 * Math.sqrt(mean(A.map((v, i) => (v - T[i]!) ** 2)))).toFixed(1)}, of both: ${(100 * Math.sqrt(mean(B.map((v, i) => (v - T[i]!) ** 2)))).toFixed(1)}  men ${T.length}`);
}
