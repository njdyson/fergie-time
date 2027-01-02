import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx } from '../src/engine/pitch.ts';
export function go(a: [number, number]) { const [i, l] = a, hi = (i % 2) as 0 | 1; const T = [labTeam('wa' + i, 0.58 ), labTeam('wb' + i, 0.58)]; (T[hi] as any).tactic.line = l; const S: any = createMatch(labMatch('w' + i, T[0]!, T[1]!)), o: any = {}; const inc = (k: string, v = 1) => { o[k] = (o[k] ?? 0) + v; }; let thr = [-99, -99], lastWin = -99, winX = 0, had = -1, kt = -1;
  while (S.phase !== 'end') { const n0 = S.events.length; step(S); const b = S.ball, w = (s: number) => s === hi ? 'high ' : 'other '; 
    if (b.kickedAt !== kt) { kt = b.kickedAt; if (b.kind === 'through' && b.kicker >= 0) { const s = S.P[b.kicker].side; thr[s] = S.tick; inc(w(s) + 'through tried'); } }
    if (b.own >= 0) { const c = S.P[b.own]; if (had !== c.side) { if (had >= 0) { inc(w(c.side) + 'wins'); inc(w(c.side) + 'wins at x', fx(S, c.side, c.x)); lastWin = S.tick; winX = fx(S, c.side, c.x); } had = c.side; } if (b.own === b.target && 0) inc(''); }
    for (let n = n0; n < S.events.length; n++) { const e: any = S.events[n]; if (!['shot', 'goal', 'save', 'offside'].includes(e.kind)) continue; if (e.kind === 'offside') inc(w(e.side ?? S.P[e.p ?? 0].side) + 'offside'); if (e.kind === 'shot') { const s = e.side ?? S.P[e.p ?? e.a].side, xg = e.v ?? e.xg ?? 0; inc(w(s) + 'xg', xg); inc(w(s) + 'shots'); if (S.tick - thr[s]! < 60) inc(w(s) + 'xg after through', xg); else if (S.tick - lastWin < 100) inc(w(s) + (winX > 52 ? 'xg after high win' : 'xg on the break'), xg); } } }
  return o; }
if (isMainThread) { const N = 80; for (const l of [0.5, 0.9]) { const R = await runAll<any, any>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => [i, l])), o: any = {}; for (const r of R) for (const k in r) o[k] = (o[k] ?? 0) + r[k] / N; console.log('line', l, Object.keys(o).sort().map((k) => `${k} ${o[k].toFixed(2)}`).join(', ')); } }
