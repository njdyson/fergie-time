import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx } from '../src/engine/pitch.ts';
import { homeSpot } from '../src/engine/offball.ts';
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))); const o: any = {};
  while (S.phase !== 'end') { step(S); const b = S.ball; if (S.phase !== 'play' || b.own < 0 || S.tick % 7) continue; const s = S.P[b.own].side, d = 1 - s, bx = fx(S, d, b.x); if (bx < 23 || bx > 50) continue;
    for (const q of S.P) if (!q.off && q.pos !== 'GK' && q.side === d) { const h = homeSpot(S, q, false).x, k = (bx < 35 ? 'near ' : 'mid  ') + q.pos, r = (o[k] ??= [0, 0, 0, 0, 0, 0, 0]), x = fx(S, d, q.x); r[0]++; r[1] += bx - h; r[2] += bx - x; r[3] += x < bx ? 1 : 0; r[4] += q.act === 0 ? 1 : 0; r[5] += h < bx ? 1 : 0; r[6] += Math.hypot(q.vx, q.vy); } }
  return o; }
if (isMainThread) { const R = await runAll<number, any>(import.meta.url, 'go', Array.from({ length: 24 }, (_, i) => i)), o: any = {}; for (const r of R) for (const k in r) { const a = (o[k] ??= [0, 0, 0, 0, 0, 0, 0]); r[k].forEach((v: number, j: number) => (a[j] += v)); } for (const k of Object.keys(o).sort()) { const r = o[k], f = (j: number) => r[j] / r[0]; console.log(k.padEnd(8), 'home goal side by', f(1).toFixed(1), 'is', f(2).toFixed(1), '| home goal side', (100 * f(5)).toFixed(0) + '%', 'is', (100 * f(3)).toFixed(0) + '%', '| speed', f(6).toFixed(1)); } }
