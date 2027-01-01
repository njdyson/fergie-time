import { createMatch, step } from '../src/engine/match.ts';
import { fx, fy } from '../src/engine/pitch.ts';
import { weighed } from '../src/engine/onball.ts';
import { labMatch, labTeam } from './setup.ts';
const A = ['', ...Object.keys((await import('../src/engine/types.ts')).Act)];
const S: any = createMatch(labMatch('w1', labTeam('wa1', 0.55), labTeam('wb1', 0.535)) as any); let rows: string[] = [], o = -1, x0 = 0, x1 = 0, shown = 0;
const act = Object.fromEntries(Object.entries((await import('../src/engine/types.ts')).Act).map(([k, v]) => [v, k]));
while (S.phase !== 'end' && shown < 3) {
  step(S); const b = S.ball;
  if (b.own !== o || S.phase !== 'play') { if (x1 - x0 > 30 && o >= 0) { console.log(rows.join('\n'), '\nthen', S.events.slice(-2).map((e: any) => e.kind + ' ' + e.id).join(', '), '\n'); shown++; } rows = []; o = S.phase === 'play' ? b.own : -1; if (o >= 0) x0 = fx(S, S.P[o].side, S.P[o].x); }
  if (o < 0) continue; const p = S.P[o], x = fx(S, p.side, p.x), y = fy(S, p.side, p.y); x1 = x; if (S.tick % 4) continue;
  const near = S.P.filter((q: any) => q.side !== p.side && !q.off).map((q: any) => ({ q, dx: fx(S, p.side, q.x) - x, dy: fy(S, p.side, q.y) - y })).sort((a: any, c: any) => Math.hypot(a.dx, a.dy) - Math.hypot(c.dx, c.dy)).slice(0, 4);
  rows.push(`${x.toFixed(0)},${y.toFixed(0)} v${Math.hypot(p.vx, p.vy).toFixed(1)} ${act[p.act]} ${weighed.sort} ball+${Math.hypot(b.x - p.x, b.y - p.y).toFixed(1)} | ` + near.map(({ q, dx, dy }: any) => `${q.pos} ${dx.toFixed(1)},${dy.toFixed(1)} ${act[q.act]}${q.busy > S.tick ? '*' : ''} v${Math.hypot(q.vx, q.vy).toFixed(1)}`).join(' | '));
}
