import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx } from '../src/engine/pitch.ts';
import { Act } from '../src/engine/types.ts';
const nm: any = Object.fromEntries(Object.entries(Act).map(([k, v]) => [v, k]));
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.58), labTeam('wb' + i, 0.58))); const o: any = {}; const inc = (k: string, v: number) => { const e = (o[k] ??= [0, 0]); e[0]++; e[1] += v; }; let last = '', got = 0, run = 0;
  while (S.phase !== 'end') { const n0 = S.events.length, own = S.ball.own, kd = S.ball.kind; const c0 = own >= 0 ? S.P[own] : null, held = c0 ? S.tick - c0.gotAt : 0; if (c0 && held === 1) run = fx(S, c0.side, c0.x); if (kd) last = kd; step(S);
    for (let n = n0; n < S.events.length; n++) { const e: any = S.events[n]; if (e.kind !== 'shot') continue; const s = e.side, x = fx(S, s, e.x), c = S.P[e.p]; let back = 0, near = 0; for (const q of S.P) if (q.side !== s && !q.off) { if (fx(S, s, q.x) > x) back++; if (Math.hypot(q.x - e.x, q.y - e.y) < 2) near++; } const t = (S.tick - S.turnover) / 10;
      inc('ALL', e.v); inc('since win ' + (t < 6 ? '0-6' : t < 12 ? '6-12' : t < 25 ? '12-25' : '25+'), e.v); inc('goal side ' + (back <= 2 ? '0-2' : back <= 4 ? '3-4' : back <= 6 ? '5-6' : '7+'), e.v); inc('from ' + last, e.v); inc('held ' + (!c0 ? 'first time' : held < 10 ? '<1s' : held < 30 ? '1-3s' : '3s+'), e.v); if (c0 && held >= 10) inc('carried ' + (x - run < 4 ? '<4m' : x - run < 12 ? '4-12m' : '12m+'), e.v); inc('near ' + near, e.v); inc('dist ' + (Math.hypot(105 - x, e.y - 34) < 11 ? '<11' : Math.hypot(105 - x, e.y - 34) < 18 ? '11-18' : '18+'), e.v); } }
  return o; }
if (isMainThread) { const N = 60, R = await runAll<any, any>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => i)), o: any = {}; for (const r of R) for (const k in r) { const e = (o[k] ??= [0, 0]); e[0] += r[k][0] / N; e[1] += r[k][1] / N; } for (const k of Object.keys(o).sort()) console.log(k.padEnd(20), o[k][0].toFixed(1), 'xg', o[k][1].toFixed(2), 'each', (o[k][1] / o[k][0]).toFixed(3)); }
