import { runAll } from './pool.ts';
import { ODDS } from '../src/engine/worth.data.ts';
const N = Number(process.argv[2]), A: any[] = await runAll<number, any>(new URL('./worth.ts', import.meta.url).href, 'trying', Array.from({ length: N }, (_, i) => i)), D = A.flatMap((a) => a.deeds).filter((d) => d[4] >= 0);
const cuts = [0, 0.02, 0.1, 0.25, 0.5, 0.7, 0.85, 0.95, 1.01];
for (const k of ['short', 'long', 'switch', 'through', 'carry', 'hold', 'takeOn', 'cross']) for (const tr of [1, 0]) { const q = D.filter((d) => d[0] === k && d[7] === tr); console.log(k.padEnd(8), tr ? 'random' : 'chosen', (q.length / N).toFixed(0).padStart(4), cuts.slice(1).map((b, i) => { const c = q.filter((d) => d[1] >= cuts[i]! && d[1] < b); return c.length < 15 ? '   -    ' : `${cuts[i]}:${(100 * c.reduce((s, d) => s + d[4], 0) / c.length).toFixed(0)}%(${(c.length / N).toFixed(0)})`; }).join(' ')); }
