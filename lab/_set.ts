import { isMainThread } from 'node:worker_threads';
import { BODY } from '../src/engine/body.ts';
import { WAYS } from '../src/engine/ways.ts';
import { play } from './evolve.ts';
import { runAll } from './pool.ts';
export const go = (j: any) => play(j);
const NM = 'goals 2.4-3.1,shots 22-29,onT,blk 5-9,xg 2.4-3.1,pass 780-1050,comp,long 8-17,thru 6-30,cross 22-42,tkOn 25-45,tk% 40-58,tack 18-34,cut 30-95,aer 20-45'.split(',');
if (isMainThread) { const N = Number(process.argv[2]);
  for (const a of process.argv.slice(3)) { const b: any = {}, w: any = {}; for (const q of a.split(',').filter((x) => x.includes('='))) { const [k, v] = q.split('=') as [string, string]; (k in BODY ? b : w)[k] = Number(v); if (!(k in BODY) && !(k in WAYS)) throw Error(k); }
    const out = await runAll<any, any>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => ({ seed: 700000 + i, body: { ...BODY, ...b }, home: w, away: w })));
    const m = (k: number) => { const v = out.reduce((s, o) => s + o.stats[k], 0) / N; return v < 20 ? v.toFixed(1) : v.toFixed(0); }, L = out[0].stats.length;
    console.log(a.padEnd(28), Array.from({ length: L }, (_, k) => `${['goals', 'shots', 'onT', 'blk', 'xg', 'pass', 'comp', 'long', 'thru', 'cross', 'tkOn', 'tk%', 'tack', 'cut', 'aer'][k] ?? k}:${m(k)}`).join(' ')); } }
