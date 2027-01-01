import { isMainThread } from 'node:worker_threads';
import { createMatch, step } from '../src/engine/match.ts';
import { fx, CY } from '../src/engine/pitch.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
// what becomes of a shot: its own expected goals, and who has the ball next
export function go(i: number): any[] { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.55), labTeam('wb' + i, 0.55)) as any), out: any[] = []; let n = 0, w: any = null;
  while (S.phase !== 'end') { step(S); for (; n < S.events.length; n++) { const e = S.events[n]; if (e.kind === 'shot') { const p = S.P.find((q: any) => q.id === e.id); if (w) { if (w.side === e.side) { w.next = 'shot again'; w.v2 = e.v; } out.push(w); } w = { side: e.side, v: e.v, d: Math.hypot(105 - fx(S, e.side, p.x), p.y - CY), t: S.tick, next: '', how: '' }; } else if (w && ['goal', 'save', 'block', 'miss', 'post', 'saved', 'blocked', 'corner', 'wide'].includes(e.kind) && !w.how) w.how = e.kind; }
    if (w && S.tick > w.t + 2) { if (S.phase !== 'play') { w.next = w.next || (S.restart ? (S.restart.side === w.side ? 'own ' : 'their ') + S.restart.kind : 'dead'); out.push(w); w = null; } else if (S.ball.own >= 0 && S.P[S.ball.own].pos === 'GK') { w.next = 'keeper'; out.push(w); w = null; } else if (S.tick > w.t + 50) { w.next = S.poss === w.side ? 'own ball' : 'their ball'; out.push(w); w = null; } } }
  return out; }
if (isMainThread) { const R = (await runAll<number, any[]>(import.meta.url, 'go', Array.from({ length: 24 }, (_, i) => i))).flat(); for (const [a, b] of [[0, 16], [16, 22], [22, 28], [28, 40]] as const) { const q = R.filter((r) => r.d >= a && r.d < b), h: any = {}; for (const r of q) h[r.next] = (h[r.next] ?? 0) + 1; console.log(a + '-' + b, (q.length / 24).toFixed(1), 'xG', (q.reduce((s, r) => s + r.v, 0) / q.length).toFixed(3), 'next shot xG', (q.reduce((s, r) => s + (r.v2 ?? 0), 0) / q.length).toFixed(3), Object.entries(h).sort((x: any, y: any) => y[1] - x[1]).map(([k, v]: any) => k + ' ' + (100 * v / q.length).toFixed(0) + '%').join(', ')); } }
