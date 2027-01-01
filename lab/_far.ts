import { isMainThread } from 'node:worker_threads';
import { createMatch, step } from '../src/engine/match.ts';
import { practice, weighed } from '../src/engine/onball.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
export function go(i: number): any[] { practice.rate = 0.07; const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.55), labTeam('wb' + i, 0.55)) as any), out: any[] = []; let n = 0, w: any = null, told = 0, them = 0, tryTick = -99;
  while (S.phase !== 'end') { step(S); if (S.thoughts.length > told) { told = S.thoughts.length; if (weighed.tried && weighed.sort === 'far') tryTick = S.tick; }
    for (; n < S.events.length; n++) { const e = S.events[n]; if (e.kind === 'shot') { const hot = S.shotFrom?.hot ?? 0; if (w && e.side === w.side) { w.later += hot; w.ln++; w.cur = hot; } else if (!w && S.tick - tryTick < 12) { w = { side: e.side, v: e.v, hot, later: 0, ln: 0, cur: hot, ldirect: true, path: [] }; } } else if (w && e.kind === 'block') { if (w.ln) w.later -= w.cur; else w.hot = 0; w.path.push('block'); } else if (w && ['save', 'miss', 'goal', 'tip'].includes(e.kind)) w.path.push(e.kind); }
    if (!w) continue; if (S.phase === 'dead') { const k = (S.restart?.side === w.side ? 'own ' : 'their ') + S.restart?.kind; if (w.path[w.path.length - 1] !== k) w.path.push(k); if (S.restart && S.restart.side !== w.side) { out.push(w); w = null; } continue; }
    if (S.ball.own >= 0) { if (S.P[S.ball.own].side !== w.side) { out.push(w); w = null; } else if (w.path[w.path.length - 1] !== 'ours') w.path.push('ours'); } }
  practice.rate = 0; return out; }
if (isMainThread) { const R = (await runAll<number, any[]>(import.meta.url, 'go', Array.from({ length: 80 }, (_, i) => i + 900))).flat(), m = (q: any[], f: any) => (q.reduce((s, r) => s + f(r), 0) / q.length).toFixed(4); console.log(R.length, 'xG', m(R, (r: any) => r.v), 'as struck', m(R, (r: any) => r.hot), 'later', m(R, (r: any) => r.later), 'later shots', m(R, (r: any) => r.ln)); const h: any = {}; for (const r of R) { const k = r.path.slice(0, 2).join(' > '); (h[k] ??= []).push(r); } for (const [k, q] of Object.entries(h).sort((a: any, b: any) => b[1].length - a[1].length).slice(0, 14) as any) console.log((100 * q.length / R.length).toFixed(1) + '%', k, 'later', m(q, (r: any) => r.later)); }
