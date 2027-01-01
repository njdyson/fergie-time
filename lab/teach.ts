/**
 * What is each sort of idea worth? For one sort at a time, a man who could do it now and then does the best of that sort,
 * whether or not he fancies it, and what came of it is what he learns. Writes TRUST and COST in src/engine/worth.data.ts.
 *   node --import tsx lab/teach.ts 48 [share of the new lesson to take, 0.5] [seed]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { comesOff } from '../src/engine/onball.ts';
import { COST, TRUST, type Sort } from '../src/engine/worth.data.ts';
import { believe } from './learn.ts';
import { runAll } from './pool.ts';
import type { Deed } from './worth.ts';

const N = Number(process.argv[2] ?? 48), take = Number(process.argv[3] ?? 0.5), seed = Number(process.argv[4] ?? 0), sorts = Object.keys(TRUST) as Sort[];
const jobs = sorts.flatMap((want, k) => Array.from({ length: N }, (_, i) => ({ i: seed + k * N + i, want })));
const out = await runAll<{ i: number; want: Sort }, Deed[]>(new URL('./pays.ts', import.meta.url).href, 'go', jobs);
const trust = structuredClone(TRUST) as Record<Sort, readonly number[]>, cost = { ...COST }, r3 = (v: number): number => Math.round(v * 1000) / 1000;
sorts.forEach((k, q) => {
  const D = out.slice(q * N, (q + 1) * N).flat(), A = D.filter((d) => d[7]), B = D.filter((d) => !d[7]), own = k === 'shot' || k === 'far' || k === 'header';
  const p = (d: Deed): number => comesOff(k, d[1]), m = (G: Deed[], f: (d: Deed) => number): number => G.reduce((s, d) => s + f(d), 0) / Math.max(1, G.length);
  trust[k] = believe(A.map((d) => [Math.log(Math.max(1e-5, p(d) * d[2])), d[5], d[10]]), TRUST[k], take);
  const lost = own ? A : A.filter((d) => d[4] === 0), c = lost.reduce((s, d) => s + d[6], 0) / Math.max(1e-9, lost.reduce((s, d) => s + d[3], 0)), know = lost.length / (lost.length + 100);
  cost[k] = r3(Math.exp(Math.log(COST[k]) + take * know * Math.log(Math.max(0.1, Math.min(4, c)) / COST[k])));
  console.log(k.padEnd(11), (D.length / N).toFixed(1).padStart(6), `a match | promised ${(1000 * m(A, (d) => p(d) * d[2])).toFixed(1)} brought ${(1000 * m(A, (d) => d[5])).toFixed(1)} gave ${(1000 * m(A, (d) => d[6])).toFixed(1)}, left alone ${(1000 * m(B, (d) => d[5])).toFixed(1)} and ${(1000 * m(B, (d) => d[6])).toFixed(1)} | trust ${trust[k].join(' ')} | cost ${cost[k]}`);
});
const f = new URL('../src/engine/worth.data.ts', import.meta.url); let s = readFileSync(f, 'utf8');
s = s.replace(/(export const TRUST: .*?= ).*;/, `$1${JSON.stringify(trust)};`).replace(/(export const COST: .*?= ).*;/, `$1${JSON.stringify(cost)};`);
writeFileSync(f, s);
