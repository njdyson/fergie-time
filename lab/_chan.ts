import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx, fy } from '../src/engine/pitch.ts';
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))), o: any = { ch: {}, pos: {}, def: {} }; let was = 0;
  while (S.phase !== 'end') { step(S); S.events.length = 0; S.thoughts.length = 0; if (S.phase !== 'play' || S.ball.own < 0) continue; const c = S.P[S.ball.own], x = fx(S, c.side, c.x), y = Math.abs(c.y - 34);
    const z = x < 35 ? 'own' : x < 70 ? 'mid' : 'final', l = y < 10 ? 'centre' : y < 20 ? 'half' : 'wide'; o.ch[z + ' ' + l] = (o.ch[z + ' ' + l] ?? 0) + 0.1;
    if (z === 'final' && was !== c.side + 1) { o.ch['entry ' + l] = (o.ch['entry ' + l] ?? 0) + 1; was = c.side + 1; } if (z !== 'final') was = 0;
    if (x > 62 && x < 85) for (const q of S.P) { if (q.off) continue; const k = q.side === c.side ? o.pos : o.def, e = (k[q.pos] ??= [0, 0, 0]); e[0]++; e[1] += fx(S, c.side, q.x); e[2] += Math.abs(q.y - 34); } }
  return o; }
if (isMainThread) { const N = 24, R = await runAll<number, any>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => i)), o: any = {}; for (const r of R) for (const k in r.ch) o[k] = (o[k] ?? 0) + r.ch[k] / N; console.log(Object.keys(o).sort().map((k) => `${k} ${o[k].toFixed(0)}`).join(', ')); for (const w of ['pos', 'def']) { const t: any = {}; for (const r of R) for (const k in r[w]) { t[k] ??= [0, 0, 0]; r[w][k].forEach((v: number, j: number) => (t[k][j] += v)); } console.log(w, Object.entries<any>(t).map(([k, v]) => `${k} x${(v[1] / v[0]).toFixed(0)} out${(v[2] / v[0]).toFixed(0)}`).join(' | ')); } }
