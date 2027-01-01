import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx, CY } from '../src/engine/pitch.ts';
import { homeSpot } from '../src/engine/offball.ts';
const POS = ['CB', 'LB', 'DM', 'CM', 'LM', 'AM', 'LW', 'ST'];
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))); const o: any = {};
  while (S.phase !== 'end') { step(S); const b = S.ball; if (S.phase !== 'play' || b.own < 0 || S.tick % 7) continue; const s = S.P[b.own].side, x = fx(S, s, b.x); if (x < 68 || x > 82) continue;
    for (const q of S.P) if (!q.off && q.pos !== 'GK' && q !== S.P[b.own]) { const h = homeSpot(S, q, q.side === s), k = (q.side === s ? 'att ' : 'def ') + q.pos, r = (o[k] ??= [0, 0, 0, 0]); r[0]++; r[1] += fx(S, s, h.x); r[2] += fx(S, s, q.x); r[3] += x; } }
  return o; }
if (isMainThread) { const R = await runAll<number, any>(import.meta.url, 'go', Array.from({ length: 24 }, (_, i) => i)), o: any = {}; for (const r of R) for (const k in r) { const a = (o[k] ??= [0, 0, 0, 0]); r[k].forEach((v: number, j: number) => (a[j] += v)); } for (const k of Object.keys(o).sort()) console.log(k.padEnd(8), 'ball', (o[k][3] / o[k][0]).toFixed(0), 'home', (o[k][1] / o[k][0]).toFixed(1), 'is', (o[k][2] / o[k][0]).toFixed(1)); }
