/**
 * What does an idea bring that the next best thing would not? Now and then when a man could do it he is made to, and what came
 * of it is set against the times he was left to choose. Thousandths of a goal, his side's chances less the other side's next.
 *   node --import tsx lab/pays.ts cross,shot 100
 */
import { isMainThread } from 'node:worker_threads';
import { practice } from '../src/engine/onball.ts';
import type { Sort } from '../src/engine/worth.data.ts';
import { runAll } from './pool.ts';
import { both, type Deed } from './worth.ts';

/** Ideas a man has all the time are tried only now and then, or it would be another game. */
const OFTEN: Partial<Record<Sort, number>> = { short: 0.03, long: 0.06, switch: 0.1, through: 0.35, carry: 0.015, takeOn: 0.04, hold: 0.015, far: 0.35, clear: 0.1 };
export function go(j: { i: number; want: Sort }): Deed[] { practice.want = j.want; practice.often = OFTEN[j.want] ?? 0.5; try { return both(j.i).deeds.filter((d) => d[11]); } finally { practice.want = ''; } }
if (isMainThread && process.argv[1]?.endsWith('pays.ts')) {
  const N = Number(process.argv[3] ?? 100);
  for (const want of (process.argv[2] ?? 'cross').split(',') as Sort[]) {
    const D = (await runAll<{ i: number; want: Sort }, Deed[]>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => ({ i, want })))).flat();
    const say = (name: string, E: Deed[]): string => {
      const A = E.filter((d) => d[7]), B = E.filter((d) => !d[7]), net = (d: Deed): number => d[5] - d[6], m = (G: Deed[], f: (d: Deed) => number): number => G.reduce((s, d) => s + f(d), 0) / Math.max(1, G.length), v = (G: Deed[]): number => { const a = m(G, net); return m(G, (d) => (net(d) - a) ** 2) / Math.max(1, G.length); };
      return `${name.padEnd(30)} ${(E.length / N).toFixed(1).padStart(6)} a match | brings ${(1000 * m(A, (d) => d[5])).toFixed(1)} and costs ${(1000 * m(A, (d) => d[6])).toFixed(1)}, otherwise ${(1000 * m(B, (d) => d[5])).toFixed(1)} and ${(1000 * m(B, (d) => d[6])).toFixed(1)} | better by ${(1000 * (m(A, net) - m(B, net))).toFixed(1)} ± ${(1000 * Math.sqrt(v(A) + v(B))).toFixed(1)} | he thought ${(1000 * m(A, (d) => d[1] * d[2])).toFixed(1)}`;
    };
    console.log(say(want, D)); const s = D.map((d) => d[1] * d[2]).sort((a, b) => a - b), q = [0.33, 0.67].map((f) => s[Math.floor(f * s.length)]!);
    [[-1, q[0]!], [q[0]!, q[1]!], [q[1]!, 9]].forEach(([a, b], i) => console.log(say(`  ${['dull', 'fair', 'bright'][i]} looking`, D.filter((d) => d[1] * d[2] > a! && d[1] * d[2] <= b!))));
  }
}
