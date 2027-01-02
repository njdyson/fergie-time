import { isMainThread } from 'node:worker_threads';
import { both } from './worth.ts';
import { BODY } from '../src/engine/body.ts';
Object.assign(BODY, JSON.parse(process.env.B ?? '{}'));
import { runAll } from './pool.ts';
import { comesOff } from '../src/engine/onball.ts';
export const go = (i: number) => both(i);
if (isMainThread) {
const A = (await runAll<number, any>(import.meta.url, 'go', Array.from({ length: 30 }, (_, i) => i + 500))).flatMap((a) => a.deeds);
for (const k of ['carry', 'hold', 'short', 'long', 'through', 'takeOn', 'cross']) { const D = A.filter((d: any) => d[0] === k && d[4] >= 0); console.log(k.padEnd(8), [[-1, .1], [.1, .3], [.3, .6], [.6, .9], [.9, 1.2], [1.2, 9]].map(([a, b]) => { const E = D.filter((d: any) => d[12] >= a! && d[12] < b!); const m = (f: any) => E.reduce((s: number, d: any) => s + f(d), 0) / E.length; return `p<${b} n${(E.length / 30).toFixed(0)} thinks ${m((d: any) => comesOff(k as any, d[1])).toFixed(2)} is ${m((d: any) => d[4]).toFixed(2)}`; }).join(' | ')); }

const goals = 0; }
