import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { BODY } from '../src/engine/body.ts';
Object.assign(BODY, JSON.parse(process.env.B ?? '{}'));
import { createMatch, step } from '../src/engine/match.ts';
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))), o: any = {}; let cur: any = null, at = -1;
  const inc = (k: string) => { o[k] = (o[k] ?? 0) + 1; };
  while (S.phase !== 'end') { const bx = S.ball.x, by = S.ball.y; step(S); const b = S.ball;
    if (b.own < 0 && b.kickedAt !== at) { at = b.kickedAt; const k = S.P[b.kicker], t = b.target >= 0 ? S.P[b.target] : null; cur = k && t && b.kind === 'short' ? { k, t, d: Math.hypot(t.x - k.x, t.y - k.y), side: k.side, x: k.x, y: k.y, m: 99, nr: Math.min(...S.P.filter((q: any) => q.side !== k.side && !q.off).map((q: any) => Math.hypot(q.x - k.x, q.y - k.y))), nt: Math.min(...S.P.filter((q: any) => q.side !== k.side && !q.off).map((q: any) => Math.hypot(q.x - t.x, q.y - t.y))) } : null; continue; }
    if (!cur) continue; const c = cur; c.m = Math.min(c.m, Math.hypot(b.x - c.t.x, b.y - c.t.y)); const z = c.d < 10 ? 'A <10 ' : c.d < 17 ? 'B 10-17 ' : 'C 17+ ';
    if (S.phase !== 'play') { inc(z + 'all'); inc(z + (S.restart?.side === c.side ? 'kept dead' : 'out')); cur = null; continue; }
    const ls = b.own >= 0 ? S.P[b.own].side : b.lastSide; const q = b.own >= 0 ? S.P[b.own] : S.P[b.last];
    if (b.own >= 0 || b.lastSide !== c.side) { inc(z + 'all'); if (ls === c.side) inc(z + 'ok'); else { const from = Math.hypot(b.x - c.x, b.y - c.y), to = Math.hypot(b.x - c.t.x, b.y - c.t.y); inc(z + (c.m < 1.2 ? 'lost at his feet' : from < 3 ? 'blocked by the man on the passer' : to < 4 ? 'nipped in front of him' : 'cut out on the way')); if (c.nr < 1.5) inc(z + '(passer hurried)'); if (c.nt < 2) inc(z + '(man marked)'); } cur = null; } }
  return o; }
if (isMainThread) { const R = await runAll<number, any>(import.meta.url, 'go', Array.from({ length: 24 }, (_, i) => i)), o: any = {}; for (const r of R) for (const k in r) o[k] = (o[k] ?? 0) + r[k] / 24; for (const k of Object.keys(o).sort()) console.log(k.padEnd(44), o[k].toFixed(1), (100 * o[k] / o[k.slice(0, k.indexOf(' ', 2)) + ' all']).toFixed(0) + '%'); }
