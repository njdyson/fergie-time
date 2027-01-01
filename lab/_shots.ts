import { runAll } from './pool.ts';
import { TRUST, ODDS, COST } from '../src/engine/worth.data.ts';
const N = Number(process.argv[2]), A: any[] = await runAll<number, any>(new URL('./worth.ts', import.meta.url).href, 'trying', Array.from({ length: N }, (_, i) => i)), D = A.flatMap((a) => a.deeds);
// what each choice brings by distance to goal, chosen ones, net
const bins = [[0, 12], [12, 16], [16, 20], [20, 25], [25, 30], [30, 38]] as const;
for (const [a, b] of bins) { const z = D.filter((d) => { const r = Math.hypot(105 - d[8], d[9]); return r >= a && r < b; }); console.log(`-- ${a}-${b} m from goal`, (z.length / N).toFixed(0), 'decisions a match');
  for (const k of ['shot', 'far', 'header', 'short', 'long', 'through', 'cross', 'carry', 'takeOn', 'hold', 'trap']) for (const tr of [0, 1]) { const q = z.filter((d) => d[0] === k && d[7] === tr); if (q.length < 25) continue; const m = q.reduce((s, d) => s + d[5] - d[6], 0) / q.length, v = q.reduce((s, d) => s + (d[5] - d[6] - m) ** 2, 0) / q.length; console.log('  ', k.padEnd(8), tr ? 'random' : 'chosen', (q.length / N).toFixed(1).padStart(5), (1000 * m).toFixed(0).padStart(5), '±' + (1000 * Math.sqrt(v / q.length)).toFixed(0)); } }
