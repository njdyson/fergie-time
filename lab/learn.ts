/**
 * Players judge a spot by what having the ball there has been worth. This plays matches, looks at what it was worth,
 * tells them, and plays again with what they now know, because they will play differently. Writes src/engine/worth.data.ts.
 *   node --import tsx lab/learn.ts 200 [share of the new lesson to take, 1 by default]
 */
import { isMainThread } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { c01, hats } from '../src/engine/pitch.ts';
import { BARE, FEEL, SPOT, XS, YS } from '../src/engine/worth.data.ts';
import { runAll } from './pool.ts';
import type { Row } from './worth.ts';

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
if (isMainThread && process.argv[1]?.endsWith('learn.ts')) {
  const N = Number(process.argv[2] ?? 200), take = Number(process.argv[3] ?? 1);
  const R = (await runAll<number, Row[]>(new URL('./worth.ts', import.meta.url).href, 'go', Array.from({ length: N }, (_, i) => i + Number(process.argv[4] ?? 0)))).flat();
  const spot = fit(R, false), full = fit(R, true), mix = (was: readonly number[], now: number[]): string => JSON.stringify(now.map((v, i) => Math.round(((was[i] ?? v) * (1 - take) + v * take) * 1000) / 1000));
  const off = spot.map((v, i) => Math.abs(v - SPOT[i]!)).reduce((a, b) => a + b, 0) / CELLS;
  console.log(`${R.length} moments, mean worth ${(R.reduce((s, r) => s + r[7], 0) / R.length).toFixed(4)}, moved by ${off.toFixed(3)} on average (log)`);
  for (const j of [0, 2, 4, 5]) console.log(`off centre ${YS[j]}`.padEnd(15), XS.map((_, i) => Math.exp(spot[i * YS.length + j]!).toFixed(3)).join('  '));
  console.log('room, room near goal, way through, and near goal', full.slice(CELLS).map((v) => v.toFixed(2)).join('  '));
  writeFileSync(new URL('../src/engine/worth.data.ts', import.meta.url), `/** What having the ball is worth, learned by lab/learn.ts from matches the engine played. Do not edit by hand. */
export const XS = [${XS.join(', ')}] as const, YS = [${YS.join(', ')}] as const;
/** By spot alone, as logs: for each of XS up the pitch, each of YS off centre. */
export const SPOT: readonly number[] = ${mix(SPOT, spot)};
/** The same with the company taken out, and what the company adds: room, room near goal, a way through, a way through near goal. */
export const BARE: readonly number[] = ${mix(BARE, full.slice(0, CELLS))};
export const FEEL: readonly number[] = ${mix(FEEL, full.slice(CELLS))};
`);
}
