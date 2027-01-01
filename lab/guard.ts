/**
 * What does a defender's job save? In practice matches men now and then do a job at random. Holding his place is the
 * yardstick: a job has saved whatever they made of the possession when he held, less what they made of it when he went.
 *   node --import tsx lab/guard.ts 100 [share of the lesson to take, 0 only looks] [first match]
 */
import { isMainThread } from 'node:worker_threads';
import { readFileSync, writeFileSync } from 'node:fs';
import { drill, type Offer } from '../src/engine/defend.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { Act, type Side } from '../src/engine/types.ts';
import { SAVES } from '../src/engine/worth.data.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';

/** What he did (-1 held his place), what was on offer, how dangerous it was and where, what they made of it and what we made of the ball after. */
type Try = { did: number; on: Offer[]; now: number; x: number; took: number; gave: number };
export function go(i: number): Try[] {
  drill.rate = 0.08; drill.log = [];
  const S = createMatch(labMatch('g' + i, labTeam('ga' + i, 0.5 + (i % 5) * 0.05), labTeam('gb' + i, 0.5 + (i % 7) * 0.035))), out: Try[] = [];
  let holder = -1, xg = 0, hot = 0, n = 0, told = 0, open: [Try, number][] = [], wait: Try[] = [];
  const turn = (to: number): void => { for (const t of wait) t.gave = xg; for (const [t, was] of open) t.took = xg - was; wait = open.map((o) => o[0]); open = []; xg = 0; holder = to; };
  while (S.phase !== 'end') {
    step(S);
    for (; n < S.events.length; n++) { const e = S.events[n]!; if (e.kind === 'shot') { hot = S.shotFrom?.hot ?? 0; if (e.side === holder) xg += hot; } if (e.kind === 'block' && e.side !== holder) { xg = Math.max(0, xg - hot); hot = 0; } }
    const b = S.ball, has = b.own >= 0 ? S.P[b.own]!.side : -1;
    if (S.phase !== 'play') { if (S.restart && holder >= 0 && S.restart.side !== holder) turn(S.restart.side); } else if (has >= 0 && has !== holder) turn(has);
    for (; told < drill.log.length; told++) { const d = drill.log[told]!; if (d.side === (holder as Side) || holder < 0) continue; const t: Try = { did: d.did, on: d.on, now: d.now, x: d.x, took: 0, gave: 0 }; out.push(t); open.push([t, xg]); }
  }
  drill.rate = 0; return out;
}
/** Least squares by the normal equations, with how sure we are of each. */
export function ols(X: number[][], y: number[]): [number[], number[]] {
  const n = X[0]!.length, A = Array.from({ length: n }, () => new Float64Array(2 * n)), g = new Float64Array(n);
  X.forEach((r, q) => { for (let i = 0; i < n; i++) { g[i]! += r[i]! * y[q]!; for (let j = 0; j < n; j++) A[i]![j]! += r[i]! * r[j]!; } });
  for (let i = 0; i < n; i++) { A[i]![n + i] = 1; A[i]![i]! *= 1 + 1e-9; }
  for (let i = 0; i < n; i++) { const d = A[i]![i]!; for (let k = 0; k < 2 * n; k++) A[i]![k]! /= d; for (let j = 0; j < n; j++) if (j !== i) { const f = A[j]![i]!; for (let k = 0; k < 2 * n; k++) A[j]![k]! -= f * A[i]![k]!; } }
  const b = Array.from({ length: n }, (_, i) => g.reduce((s, v, j) => s + A[i]![n + j]! * v, 0));
  const v = y.reduce((s, t, q) => s + (t - X[q]!.reduce((u, x, i) => u + x * b[i]!, 0)) ** 2, 0) / y.length;
  return [b, b.map((_, i) => Math.sqrt(v * A[i]![n + i]!))];
}
if (isMainThread && process.argv[1]?.endsWith('guard.ts')) {
  const N = Number(process.argv[2] ?? 100), take = Number(process.argv[3] ?? 0), first = Number(process.argv[4] ?? 0);
  const T = (await runAll<number, Try[]>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => i + first))).flat();
  console.log(T.length, 'tries; they made', (T.reduce((s, t) => s + t.took, 0) / T.length).toFixed(4), 'and we made', (T.reduce((s, t) => s + t.gave, 0) / T.length).toFixed(4));
  const next: Record<string, number[]> = structuredClone(SAVES) as never;
  for (const [name, act] of [['press', Act.PRESS], ['cover', Act.COVER], ['mark', Act.MARK]] as const) {
    const Q = T.flatMap((t) => { const k = t.on.findIndex((o) => o[0] === act); return k >= 0 && (t.did === k || t.did < 0) ? [{ t, o: t.on[k]!, w: t.did === k ? 0.5 : -0.5 }] : []; });
    // the draw was blind, so whatever else was going on evens out; what is known of the danger only steadies the sum
    const X = Q.map(({ t, o, w }) => [-w * o[3], ...o[2].map((v) => w * v), 1, t.now, t.now * t.now, t.x / 100, o[2][0]!, o[3]]), [b, e] = ols(X, Q.map(({ t }) => t.gave - t.took));
    const m = o2(Q), was = SAVES[name];
    console.log(name.padEnd(6), Q.length, 'tries | saved by going', m, '| now', was.join(' '), '| found', was.map((_, i) => `${b[i]!.toFixed(2)}±${e[i]!.toFixed(2)}`).join(' '));
    // the less sure, the less he moves from what he thought
    next[name] = was.map((v, i) => { const sure = 1 / (1 + (e[i]! / (0.5 * Math.max(0.3, v))) ** 2); return Math.round(Math.max(0, v + take * sure * (b[i]! - v)) * 1000) / 1000; });
  }
  if (take > 0) { const f = new URL('../src/engine/worth.data.ts', import.meta.url), s = readFileSync(f, 'utf8'); writeFileSync(f, s.replace(/(export const SAVES: .* = ).*;/, (_, a: string) => `${a}${JSON.stringify(next)};`)); console.log('now', JSON.stringify(next)); }
}
function o2(Q: { t: Try; w: number }[]): string { const a = [0, 0, 0, 0]; for (const { t, w } of Q) { const k = w > 0 ? 0 : 2; a[k]! += t.gave - t.took; a[k + 1]!++; } return (a[0]! / a[1]! - a[2]! / a[3]!).toFixed(5); }
