/**
 * Players judge a spot by what having the ball there has been worth. This plays matches, looks at what it was worth,
 * tells them, and plays again with what they now know, because they will play differently. Writes src/engine/worth.data.ts.
 *   node --import tsx lab/learn.ts 200 [share of the new lesson to take, 1 by default]
 */
import { isMainThread } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { c01, hats } from '../src/engine/pitch.ts';
import { BARE, BRINGS, COST, FEEL, ODDS, SAVES, SPOT, TRUST, XS, YS, type Sort } from '../src/engine/worth.data.ts';
import { runAll } from './pool.ts';
import type { Deed, Row } from './worth.ts';

const CELLS = XS.length * YS.length;
/** Goals as they come: log of the expected number, with neighbouring spots kept in line with each other. */
export function fit(rows: Row[], feel: boolean): number[] {
  const n = CELLS + (feel ? 4 : 0), B = new Float64Array(n);
  B.fill(Math.log(rows.reduce((s, r) => s + r[7], 0) / rows.length), 0, CELLS);
  const X = rows.map((r) => { const f = hats(r[0], r[1]).filter((h) => h[1] > 0); if (feel) { const [o, c] = [r[9], r[10]]; f.push([CELLS, o], [CELLS + 1, o * c01((r[0] - 70) / 25)], [CELLS + 2, c], [CELLS + 3, c * c01((r[0] - 48) / 32)]); } return f; });
  // neighbours: a bend in the surface costs, more where there is less to go on
  const bends: number[][] = [];
  for (let i = 0; i < XS.length; i++) for (let j = 0; j < YS.length; j++) { const k = i * YS.length + j; if (i > 0 && i < XS.length - 1) bends.push([k - YS.length, k, k + YS.length]); if (j > 0 && j < YS.length - 1) bends.push([k - 1, k, k + 1]); }
  for (let it = 0; it < 12; it++) {
    const A = Array.from({ length: n }, () => new Float64Array(n)), g = new Float64Array(n);
    rows.forEach((r, q) => { const f = X[q]!; let z = 0; for (const [k, v] of f) z += B[k]! * v; const m = Math.exp(Math.min(1, z)), e = r[7] - m; for (const [k, v] of f) { g[k]! += e * v; for (const [l, u] of f) A[k]![l]! += m * v * u; } });
    const L = 3;
    for (const [a, b, c] of bends as [number, number, number][]) { const d = B[a]! - 2 * B[b]! + B[c]!; for (const [k, v] of [[a, 1], [b, -2], [c, 1]] as const) { g[k]! -= L * d * v; for (const [l, u] of [[a, 1], [b, -2], [c, 1]] as const) A[k]![l]! += L * v * u; } }
    for (let k = 0; k < n; k++) A[k]![k]! += 0.05;
    for (let k = CELLS; k < n; k++) g[k]! -= 0.05 * B[k]!;
    // solve A d = g
    for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j]![i]!) > Math.abs(A[p]![i]!)) p = j; [A[i], A[p]] = [A[p]!, A[i]!]; [g[i], g[p]] = [g[p]!, g[i]!]; for (let j = i + 1; j < n; j++) { const f = A[j]![i]! / A[i]![i]!; if (f) { for (let k = i; k < n; k++) A[j]![k]! -= f * A[i]![k]!; g[j]! -= f * g[i]!; } } }
    for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) g[i]! -= A[i]![k]! * g[k]!; g[i]! /= A[i]![i]!; }
    let big = 0; for (let k = 0; k < n; k++) { const d = Math.max(-1.5, Math.min(1.5, g[k]!)); B[k]! += d; big = Math.max(big, Math.abs(d)); }
    if (big < 0.002) break;
  }
  return [...B];
}
/** What a promise brings: log of what came of it against log of the promise and of what the ball was worth where he stood, leaning on what was thought before when there is little to go on. */
export function believe(D: [promise: number, got: number, stand: number][], was: readonly number[], take: number): [number, number, number] {
  const n = D.length, avg = (k: 0 | 1 | 2): number => D.reduce((s, d) => s + d[k], 0) / n, mp = avg(0), ms = avg(2), mean = avg(1), lump = Math.max(0.02, D.reduce((s, d) => s + (d[1] - mean) ** 2, 0) / n / Math.max(1e-4, mean));
  const A0 = was[0]! + was[1]! * mp + was[2]! * ms, B = [A0, was[1]!, was[2]!], from = [A0, was[1]!, was[2]!], hold = [3, 8, 8];
  for (let it = 0; it < 40; it++) {
    const g = B.map((v, i) => -(v - from[i]!) * hold[i]!), H = B.map((_, i) => B.map((_, j) => (i === j ? hold[i]! : 0)));
    for (const [x, got, s] of D) { const f = [1, x - mp, s - ms], m = Math.exp(Math.min(0, B[0]! + B[1]! * f[1]! + B[2]! * f[2]!)), e = (got - m) / lump, w = m / lump; for (let i = 0; i < 3; i++) { g[i]! += e * f[i]!; for (let j = 0; j < 3; j++) H[i]![j]! += w * f[i]! * f[j]!; } }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (j !== i) { const f = H[j]![i]! / H[i]![i]!; for (let k = 0; k < 3; k++) H[j]![k]! -= f * H[i]![k]!; g[j]! -= f * g[i]!; }
    const d = g.map((v, i) => v / H[i]![i]!), cut = Math.min(1, 0.5 / Math.max(...d.map(Math.abs), 1e-9)); B.forEach((_, i) => { B[i]! += d[i]! * cut; });
  }
  const b = Math.max(0.05, Math.min(1.3, B[1]!)), c = Math.max(-0.3, Math.min(1, B[2]!)), now = [B[0]! - b * mp - c * ms, b, c];
  return now.map((v, i) => Math.round((was[i]! * (1 - take) + v * take) * 1000) / 1000) as [number, number, number];
}
if (isMainThread && process.argv[1]?.endsWith('learn.ts')) {
  const N = Number(process.argv[2] ?? 200), take = Number(process.argv[3] ?? 1);
  const A = await runAll<number, { rows: Row[]; deeds: Deed[] }>(new URL('./worth.ts', import.meta.url).href, 'trying', Array.from({ length: N }, (_, i) => i + Number(process.argv[4] ?? 0))), R = A.flatMap((a) => a.rows), trust = structuredClone(TRUST) as Record<Sort, [number, number]>, cost = { ...COST }, odds = structuredClone(ODDS) as Record<Sort, [number, number]>;
  const spot = fit(R, false), full = fit(R, true), mix = (was: readonly number[], now: number[]): string => JSON.stringify(now.map((v, i) => Math.round(((was[i] ?? v) * (1 - take) + v * take) * 1000) / 1000));
  const off = spot.map((v, i) => Math.abs(v - SPOT[i]!)).reduce((a, b) => a + b, 0) / CELLS;
  console.log(`${R.length} moments, mean worth ${(R.reduce((s, r) => s + r[7], 0) / R.length).toFixed(4)}, moved by ${off.toFixed(3)} on average (log)`);
  for (const j of [0, 2, 4, 5]) console.log(`off centre ${YS[j]}`.padEnd(15), XS.map((_, i) => Math.exp(spot[i * YS.length + j]!).toFixed(3)).join('  '));
  console.log('room, room near goal, way through, and near goal', full.slice(CELLS).map((v) => v.toFixed(2)).join('  '));
  // what each sort of idea came to: how often it came off, what it was worth when it did and what it cost when it did not
  const D = A.flatMap((a) => a.deeds), r3 = (v: number): number => Math.round(v * 1000) / 1000, mix2 = (was: number, now: number, know: number): number => r3(Math.exp(Math.log(was) + take * know * Math.log(Math.max(0.1, Math.min(4, now)) / was)));
  for (const k of Object.keys(TRUST) as Sort[]) {
    const shot = k === 'shot' || k === 'far' || k === 'header', tried = D.filter((d) => d[0] === k && d[7]), did = D.filter((d) => d[0] === k && !d[7]), every = Math.max(1, did.length / (2 * tried.length + 200)),
      // what he tried blind tells him what an idea is worth; what he chose tells him how far his own judgement flatters it. He needs both
      q = shot ? [...tried, ...did] : [...tried, ...did.filter((_, i) => Math.floor(i / every) !== Math.floor((i - 1) / every))], known = q.filter((d) => d[4] >= 0), know = q.length / (q.length + 60);
    if (!q.length) continue;
    const lg = (p: number): number => { const c = Math.max(0.01, Math.min(0.99, p)); return Math.log(c / (1 - c)); };
    let a = 0, b = 1;
    // a shot is judged by the goals in it, not by who gets the ball back
    if (!shot) for (let it = 0; it < 40; it++) { let g0 = -a * 10, g1 = (1 - b) * 60, h00 = 10, h01 = 0, h11 = 60; for (const d of known) { const x = lg(d[1]), p = 1 / (1 + Math.exp(-a - b * x)), w = p * (1 - p); g0 += d[4] - p; g1 += (d[4] - p) * x; h00 += w; h01 += w * x; h11 += w * x * x; } const det = h00 * h11 - h01 * h01; const da = (h11 * g0 - h01 * g1) / det, db = (h00 * g1 - h01 * g0) / det, cut = Math.min(1, 0.5 / Math.max(Math.abs(da), Math.abs(db), 1e-9)); a += da * cut; b += db * cut; }
    b = Math.max(0.1, b); odds[k] = [r3(ODDS[k][0] * (1 - take) + a * take), r3(ODDS[k][1] * (1 - take) + b * take)];
    const off = (d: Deed): number => 1 / (1 + Math.exp(-a - b * lg(d[1]))), sum = (xs: Deed[], f: (d: Deed) => number): number => xs.reduce((t, d) => t + f(d), 0), lost = shot ? q : known.filter((d) => !d[4]);
trust[k] = believe(q.map((d) => [Math.log(Math.max(1e-5, off(d) * d[2])), d[5], d[10]]), TRUST[k], take);
    cost[k] = mix2(COST[k], sum(lost, (d) => d[6]) / Math.max(1e-9, sum(lost, (d) => d[3])), lost.length / (lost.length + 100));
    console.log(k.padEnd(11), (q.length / N).toFixed(1).padStart(7), 'a match | looked', (sum(known, (d) => d[1]) / known.length).toFixed(2), 'came off', (sum(known, (d) => d[4]) / known.length).toFixed(2), '| promised', (sum(q, (d) => off(d) * d[2]) / q.length).toFixed(4), 'came to', (sum(q, (d) => d[5]) / q.length).toFixed(4), '| trust', trust[k].join(' '), '| cost', cost[k], '| odds', odds[k].join(' '));
  }
  // only what the spots are worth and how often things come off: what each sort of idea is worth is left to lab/evolve.ts
  if (process.argv[5] === 'maps') { Object.assign(trust, TRUST); Object.assign(cost, COST); }
  writeFileSync(new URL('../src/engine/worth.data.ts', import.meta.url), `/** What having the ball is worth, learned by lab/learn.ts from matches the engine played. Do not edit by hand. */
export const XS = [${XS.join(', ')}] as const, YS = [${YS.join(', ')}] as const;
/** By spot alone, as logs: for each of XS up the pitch, each of YS off centre. */
export const SPOT: readonly number[] = ${mix(SPOT, spot)};
/** The same with the company taken out, and what the company adds: room, room near goal, a way through, a way through near goal. */
export const BARE: readonly number[] = ${mix(BARE, full.slice(0, CELLS))};
export const FEEL: readonly number[] = ${mix(FEEL, full.slice(CELLS))};
export type Sort = ${Object.keys(TRUST).map((k) => `'${k}'`).join(' | ')};
/** What ideas of each sort bring, from what they promise and what the ball is worth where he stands: [lean, slope, slope] on the logs. The flatter the slope, the less a promise has proved to mean. */
export const TRUST: Record<Sort, readonly [number, number, number]> = ${JSON.stringify(trust)};
/** How often ideas of each sort come off, from how likely they look: [lean, slope] on the log odds. */
export const ODDS: Record<Sort, readonly [number, number]> = ${JSON.stringify(odds)};
/** What failing has cost, for every goal it was feared to. */
export const COST: Record<Sort, number> = ${JSON.stringify(cost)};
/** What a defender's jobs save, learned by lab/guard.ts: [what leaving his place lets in, then what each part of the danger he goes to is cut by]. */
export const SAVES: Record<'press' | 'cover' | 'mark', readonly number[]> = ${JSON.stringify(SAVES)};
/** What a man off the ball brings, learned by lab/guard.ts: [what leaving his place costs, what comes of the promise]. */
export const BRINGS: Record<'support' | 'run' | 'box', readonly number[]> = ${JSON.stringify(BRINGS)};
`);
}
