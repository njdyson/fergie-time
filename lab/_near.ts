import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))), o: any = {}; const inc = (k: string) => { o[k] = (o[k] ?? 0) + 1; }; let own = -1, last: any = null;
  while (S.phase !== 'end') { step(S); const b = S.ball; for (const e of S.events) if (e.kind === 'tackle' && last) { const w = (S.tick - last.t) / 10; inc('tackle held ' + (w < .5 ? '0-.5' : w < 1 ? '.5-1' : w < 2 ? '1-2' : w < 4 ? '2-4' : '4+')); inc('tackle third ' + (last.x < 35 ? 1 : last.x < 70 ? 2 : 3)); } S.events.length = 0; S.thoughts.length = 0; if (S.phase !== 'play' || b.own < 0 || b.hands) { own = -1; continue; } const p = S.P[b.own], n = Math.min(...S.P.filter((q: any) => q.side !== p.side && !q.off && q.pos !== 'GK').map((q: any) => Math.hypot(q.x - p.x, q.y - p.y)));
    if (b.own !== own) { own = b.own; inc('gets it'); inc('gets it, nearest ' + (n < 1.5 ? '0-1.5' : n < 3 ? '1.5-3' : n < 5 ? '3-5' : '5+')); last = { t: S.tick }; } last.x = S.dir[p.side] > 0 ? b.x : 105 - b.x; inc('ticks'); inc('ticks, nearest ' + (n < 1.5 ? '0-1.5' : n < 3 ? '1.5-3' : n < 5 ? '3-5' : '5+')); }
  return o; }
if (isMainThread) { const R = await runAll<number, any>(import.meta.url, 'go', Array.from({ length: 24 }, (_, i) => i)), o: any = {}; for (const r of R) for (const k in r) o[k] = (o[k] ?? 0) + r[k] / 24; console.log(Object.keys(o).sort().map((k) => `${k}: ${o[k].toFixed(0)}`).join(' | ')); }
