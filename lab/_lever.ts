import { isMainThread } from 'node:worker_threads';
import { makeRng, rand } from '../src/engine/rng.ts';
import { BODY } from '../src/engine/body.ts';
import { WAYS } from '../src/engine/ways.ts';
import { play, ridge } from './evolve.ts';
import { runAll } from './pool.ts';
export const go = (j: any) => play(j);
const K: [string, number][] = [['like_carry', 0.5], ['press', 0.5], ['like_shot', 0.4], ['like_far', 0.4], ['like_long', 0.4], ['wary', 0.5]];
// what pays, for sides that already lean `from`, under each set of bodies
if (isMainThread) { const N = Number(process.argv[2]), from = JSON.parse(process.argv[3] ?? '{}');
  for (const a of process.argv.slice(4)) { const b = Object.fromEntries(a.split(',').filter(Boolean).map((q) => { const [k, v] = q.split('='); return [k, Number(v)]; }));
    const r = makeRng('lever'), f = () => (rand(r) < 0.5 ? -1 : 1), put = (e: number[]) => ({ ...from, ...Object.fromEntries(K.map(([k, s], i) => [k, (from[k] ?? (WAYS as any)[k]) + e[i]! * s])) });
    const plan = Array.from({ length: N }, (_, i) => ({ h: K.map(f), a: K.map(f), i })), out = await runAll<any, any>(import.meta.url, 'go', plan.map((p) => ({ seed: 900000 + p.i, body: { ...BODY, ...b }, home: put(p.h), away: put(p.a) })));
    const X = plan.map((p, q) => [1, ...K.map((_, i) => p.h[i]! - p.a[i]!), 20 * out[q].better]), Y = out.map((o) => [Math.max(-3, Math.min(3, o.won))]), R = ridge(X, Y, 5), res = Math.sqrt(Y.reduce((s, y, q) => s + (y[0]! - X[q]!.reduce((u, x, i) => u + x * R.B[i]![0]!, 0)) ** 2, 0) / N), m = (k: number) => out.reduce((s, o) => s + o.stats[k], 0) / N;
    console.log((a || 'as is').padEnd(44), K.map(([k], i) => `${k} ${(100 * R.B[i + 1]![0]!).toFixed(0)}±${(100 * res * R.se[i + 1]!).toFixed(0)}`).join(' '), '|', ['goals', 'shots', 'onT', 'blk', 'xg', 'pass', 'comp', 'long', 'thru', 'cross', 'tkOn', '%', 'tack', 'cut', 'aer', 'foul'].map((n, k) => `${n} ${m(k).toFixed(m(k) < 10 ? 1 : 0)}`).join(' ')); } }
