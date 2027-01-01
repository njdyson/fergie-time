import { isMainThread } from 'node:worker_threads';
import { createMatch, step } from '../src/engine/match.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
// what each restart brings: expected goals until the other side has had it under control for a second
export function go(i: number): any[] { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.55), labTeam('wb' + i, 0.55)) as any), out: any[] = []; let n = 0, w: any = null, was: any = null, them = 0;
  while (S.phase !== 'end') { step(S); for (; n < S.events.length; n++) { const e = S.events[n]; if (e.kind === 'shot' && w && e.side === w.side) { w.xg += e.v; w.n++; w.first ||= S.tick - w.t; } }
    if (S.phase === 'dead') { if (S.restart && S.restart !== was) { if (w && S.restart.side !== w.side) { out.push(w); w = null; } if (S.restart.kind === 'corner' || S.restart.kind === 'throw' || S.restart.kind === 'goalKick') { if (w) out.push(w); w = { k: S.restart.kind, side: S.restart.side, xg: 0, n: 0, t: S.tick }; } } was = S.restart; continue; }
    if (w && S.ball.own >= 0) { them = S.P[S.ball.own].side !== w.side ? them + 1 : 0; if (them > 3) { out.push(w); w = null; them = 0; } } }
  return out; }
if (isMainThread) { const R = (await runAll<number, any[]>(import.meta.url, 'go', Array.from({ length: 32 }, (_, i) => i))).flat(); for (const k of ['corner', 'throw', 'goalKick']) { const q = R.filter((r) => r.k === k); console.log(k, (q.length / 32).toFixed(1), 'a match, xG', (q.reduce((s, r) => s + r.xg, 0) / q.length).toFixed(4), 'shots', (q.reduce((s, r) => s + r.n, 0) / q.length).toFixed(2), 'with a shot', (100 * q.filter((r) => r.n).length / q.length).toFixed(0) + '%'); } }
