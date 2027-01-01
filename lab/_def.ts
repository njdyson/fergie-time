import { isMainThread } from 'node:worker_threads';
import { createMatch, step } from '../src/engine/match.ts';
import { fx, fy } from '../src/engine/pitch.ts';
import { Act } from '../src/engine/types.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
// what the defenders are doing while a man runs more than 25 metres with it
export function go(i: number): number[][] {
  const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035)) as any), out: number[][] = []; let rows: number[][] = [], o = -1, x0 = 0;
  while (S.phase !== 'end') {
    step(S); const b = S.ball; if (b.own === o && S.phase === 'play' && o >= 0) { } else { if (rows.length && rows[rows.length - 1]![0]! - x0 > 25) out.push(...rows); rows = []; o = S.phase === 'play' ? b.own : -1; if (o >= 0) x0 = fx(S, S.P[o].side, S.P[o].x); }
    if (o < 0 || S.tick % 3) continue; const p = S.P[o], x = fx(S, p.side, p.x), y = fy(S, p.side, p.y); if (p.pos === 'GK') continue;
    const D = S.P.filter((q: any) => q.side !== p.side && !q.off && q.pos !== 'GK').map((q: any) => { const gx = 105 - x, gy = 34 - y, l = Math.hypot(gx, gy), dx = fx(S, p.side, q.x) - x, dy = fy(S, p.side, q.y) - y; return { a: (dx * gx + dy * gy) / l, c: Math.abs(dx * gy - dy * gx) / l, d: Math.hypot(dx, dy), act: q.act, v: Math.hypot(q.vx, q.vy), vm: q.vmax, busy: q.busy > S.tick, who: q.who === o }; });
    const pr = D.filter((d: any) => d.act === Act.PRESS && d.who).sort((u: any, v: any) => u.d - v.d)[0], f = D.filter((d: any) => d.a > 0 && d.c < 3).sort((u: any, v: any) => u.a - v.a)[0];
    rows.push([x, Math.hypot(p.vx, p.vy), p.vmax, D.filter((d: any) => d.a > 0).length, f ? f.a : 40, D.filter((d: any) => d.act === Act.PRESS && d.who).length, D.filter((d: any) => d.act === Act.COVER && d.who).length, pr ? pr.a : NaN, pr ? pr.c : NaN, pr ? pr.v / pr.vm : NaN, pr ? +pr.busy : NaN, D.filter((d: any) => d.act === Act.SHAPE).length, D.filter((d: any) => d.a < 0 && d.d < 12).length, D.filter((d: any) => d.act === Act.SHAPE).reduce((s: number, d: any) => s + d.v / d.vm, 0) / 10]);
  }
  return out;
}
if (isMainThread) { const R = (await runAll<number, number[][]>(import.meta.url, 'go', Array.from({ length: 16 }, (_, i) => i))).flat(), N = ['x', 'speed', 'top', 'goalside', 'first in way m', 'pressers', 'coverers', 'presser ahead', 'presser aside', 'presser pace share', 'presser busy', 'in shape', 'behind within 12'];
  for (const [a, b] of [[0, 45], [45, 65], [65, 80], [80, 90], [90, 106]] as const) { const q = R.filter((r) => r[0]! >= a && r[0]! < b); console.log(a + '-' + b, (q.length * 3 / 160).toFixed(0) + ' s', N.map((n, k) => { const z = q.map((r) => r[k]!).filter((v) => !Number.isNaN(v)); return n + ' ' + (z.reduce((s, v) => s + v, 0) / z.length).toFixed(2); }).slice(1).join(' | '), '| ahead>0', (100 * q.filter((r) => r[7]! > 0).length / q.length).toFixed(0) + '%'); } }
