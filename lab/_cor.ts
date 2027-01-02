import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.56), labTeam('wb' + i, 0.56))); const o: any = {}; const inc = (k: string) => { o[k] = (o[k] ?? 0) + 1; }; let last: any[] = [];
  while (S.phase !== 'end') { const n0 = S.events.length; step(S); for (let n = n0; n < S.events.length; n++) { const e: any = S.events[n]; if (['block', 'save', 'claim', 'miss', 'clear', 'cross'].includes(e.kind)) { inc('n ' + e.kind + (e.note ? ' ' + e.note : '')); last.push({ k: e.kind + (e.note ? ' ' + e.note : ''), t: S.tick }); } if (e.kind === 'corner') { const l = last.filter((q) => S.tick - q.t < 40).pop(); inc('corner after ' + (l ? l.k : 'other ' + S.ball.kind)); } } }
  return o; }
if (isMainThread) { const N = 50, R = await runAll<any, any>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => i)), o: any = {}; for (const r of R) for (const k in r) o[k] = (o[k] ?? 0) + r[k] / N; for (const k of Object.keys(o).sort()) console.log(k.padEnd(26), o[k].toFixed(1)); }
