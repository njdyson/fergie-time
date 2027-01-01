import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))), o: any = {}; let c: any = null, at = -1;
  const inc = (k: string, v = 1) => { o[k] = (o[k] ?? 0) + v; }, X = (s: number, x: number) => S.dir[s] > 0 ? 105 - x : x;
  let wideT = 0, lastW = -1;
  while (S.phase !== 'end') { step(S); const b = S.ball;
    if (S.phase === 'play' && b.own >= 0 && !b.hands) { const p = S.P[b.own], d = X(p.side, b.x), off = Math.abs(b.y - 34); if (d < 28 && off > 17) { inc('wide ticks'); if (lastW !== S.turnover) { lastW = S.turnover; inc('moves with it wide'); } const near = Math.min(...S.P.filter((q: any) => q.side !== p.side && !q.off).map((q: any) => Math.hypot(q.x - p.x, q.y - p.y))); inc('wide ticks, nearest man', near);
      const box = S.P.filter((q: any) => q.side === p.side && q !== p && !q.off && X(p.side, q.x) < 17 && Math.abs(q.y - 34) < 18).length, def = S.P.filter((q: any) => q.side !== p.side && !q.off && X(p.side, q.x) < 17 && Math.abs(q.y - 34) < 18).length; inc('mates in box', box); inc('theirs in box', def); } }
    for (const e of S.events) { if (e.kind === 'goal') { inc('goals'); if (c) inc('goal from cross'); } if (e.kind === 'shot' && c && e.side === c.side) { inc('shot after cross'); inc('xg after cross', e.v); inc('hot after cross', S.shotFrom?.hot ?? 0); if (e.note === 'header') { inc('header after cross'); inc('header d', Math.hypot(X(e.side, e.x), e.y - 34)); } } }
    S.events.length = 0; S.thoughts.length = 0;
    if (c && (S.tick - c.t > 50 || S.phase !== 'play')) c = null;
    if (b.own < 0 && b.kickedAt !== at) { at = b.kickedAt; if (b.kind === 'cross') { const k = S.P[b.kicker], s = k.side; c = { side: s, t: S.tick, f: 0 }; inc('crosses'); inc('c mates in box', S.P.filter((q: any) => q.side === s && q !== k && !q.off && X(s, q.x) < 17 && Math.abs(q.y - 34) < 18).length); inc('c theirs in box', S.P.filter((q: any) => q.side !== s && !q.off && X(s, q.x) < 17 && Math.abs(q.y - 34) < 18).length); } }
    else if (c && !c.f && (b.own >= 0 || b.last !== b.kicker && b.last >= 0 && b.kind !== 'cross')) { c.f = 1; const q = S.P[b.own >= 0 ? b.own : b.last]; inc('first touch ' + (q.side === c.side ? 'ours' : q.pos === 'GK' ? 'keeper' : 'theirs')); } }
  return o; }
if (isMainThread) { const n = Number(process.argv[2] ?? 60), R = await runAll<number, any>(import.meta.url, 'go', Array.from({ length: n }, (_, i) => i)), o: any = {}; for (const r of R) for (const k in r) o[k] = (o[k] ?? 0) + r[k] / n; const w = o['wide ticks'], c = o.crosses;
  for (const k of ['wide ticks, nearest man', 'mates in box', 'theirs in box']) o[k] /= w; for (const k of Object.keys(o)) if (/^c |first|after cross|goal from/.test(k)) o[k + ' /cross'] = o[k] / c; o['header d'] /= o['header after cross']; for (const k of Object.keys(o).sort()) console.log(k.padEnd(40), o[k].toFixed(3)); }
