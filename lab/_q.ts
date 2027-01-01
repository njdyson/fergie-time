import { writeFileSync } from 'node:fs';
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
export { trying as go } from './worth.ts';
if (isMainThread) { const A = await runAll<number, any>(new URL('./worth.ts', import.meta.url).href, 'trying', Array.from({ length: 160 }, (_, i) => i + 5000)); const D = A.flatMap((a) => a.deeds); writeFileSync('/tmp/deeds.json', JSON.stringify(D.filter((d: any) => d[7]))); 
 const Z: [string, (d: any) => boolean][] = [['central 75-88', (d) => d[8] > 75 && d[8] < 88 && d[9] < 16], ['wide 75-105', (d) => d[8] > 75 && d[9] > 20], ['midfield 45-70', (d) => d[8] > 45 && d[8] < 70], ['own third', (d) => d[8] < 35]];
 for (const [n, f] of Z) { console.log(n); for (const k of ['short', 'long', 'switch', 'through', 'cross', 'carry', 'takeOn', 'hold', 'shot', 'far', 'clear']) { const q = D.filter((d: any) => d[7] && d[0] === k && f(d)); if (q.length < 25) continue; const m = (g: (d: any) => number) => q.reduce((a: number, d: any) => a + g(d), 0) / q.length; const got = m((d) => d[5]), sd = Math.sqrt(m((d) => (d[5] - got) ** 2) / q.length); console.log('  ', k.padEnd(8), String(q.length).padStart(5), 'looked', m((d) => d[1]).toFixed(3), 'kept', m((d) => d[4]).toFixed(2), 'promised', m((d) => d[2]).toFixed(4), '| for', got.toFixed(4), '±', sd.toFixed(4), 'against', m((d) => d[6]).toFixed(4)); } } }
