/**
 * What would the matches look like with other numbers in body.ts or ways.ts? Both sides get them, and the same draw is played each time.
 *   node --import tsx lab/tryout.ts 60 base like_cross=2.5,spread=.2 goIn=.01
 */
import { isMainThread } from 'node:worker_threads';
import { BODY } from '../src/engine/body.ts';
import { WAYS } from '../src/engine/ways.ts';
import { play, REAL } from './evolve.ts';
import { runAll } from './pool.ts';
export const go = (j: any) => play(j);
if (isMainThread) { const N = Number(process.argv[2]);
  for (const a of process.argv.slice(3)) { const b: any = {}, w: any = {}; for (const q of a.split(',').filter((x) => x.includes('='))) { const [k, v] = q.split('=') as [string, string]; (k in BODY ? b : w)[k] = Number(v); if (!(k in BODY) && !(k in WAYS)) throw Error(k); }
    const out = await runAll<any, any>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => ({ seed: 700000 + i, body: { ...BODY, ...b }, home: w, away: w })));
    const m = (k: number) => { const v = out.reduce((s, o) => s + o.stats[k], 0) / N; return v < 20 ? v.toFixed(1) : v.toFixed(0); }, L = out[0].stats.length;
    console.log(a.padEnd(28), Array.from({ length: L }, (_, k) => `${REAL[k]![0]}:${m(k)}`).join(' ')); } }
