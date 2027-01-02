import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx } from '../src/engine/pitch.ts';
import { Act } from '../src/engine/types.ts';
import { BODY } from '../src/engine/body.ts';
const nm: any = Object.fromEntries(Object.entries(Act).map(([k, v]) => [v, k]));
export function go(a: [number, any]) { const i = a[0]; Object.assign(BODY, a[1]); const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.58), labTeam('wb' + i, 0.58))); const o: any = {}; const inc = (k: string, v = 1) => { o[k] = (o[k] ?? 0) + v; }; let kt = -1, T: any = null, inb = false;
  const box = (s: number, x: number, y: number) => fx(S, s as any, x) > 88.5 && Math.abs(y - 34) < 20.2;
  while (S.phase !== 'end') { step(S); S.events.length = 0; const b = S.ball;
    if (T && (b.own >= 0 || S.phase !== 'play' || b.kickedAt !== kt)) { const ok = b.own >= 0 && S.P[b.own].side === T.s; inc('into box ' + T.k + (ok ? ' ok' : ' no')); if (ok) { const c = S.P[b.own]; let n = 9; for (const q of S.P) if (q.side !== T.s && !q.off) n = Math.min(n, Math.hypot(q.x - c.x, q.y - c.y)); inc('got with nearest ' + (n < 1 ? '<1' : n < 2 ? '1-2' : n < 3.5 ? '2-3.5' : '3.5+')); inc('believed ok', T.p); inc('man was ' + T.act); } T = null; }
    if (b.kickedAt !== kt) { kt = b.kickedAt; if (S.phase === 'play' && b.kicker >= 0 && b.target >= 0 && b.kind !== 'shot') { const s = S.P[b.kicker].side, q = S.P[b.target]; const h = S.path, j = Math.min(h.n - 1, 12); const ex = q.x, ey = q.y; if (box(s, ex, ey) && !box(s, b.fromX, b.fromY)) { T = { s, k: b.kind, p: b.p, act: nm[q.act] }; } } }
    if (b.own >= 0) { const c = S.P[b.own], n = box(c.side, c.x, c.y); if (n && !inb && S.tick - c.gotAt > 3) inc('carried into box'); inb = n; } }
  return o; }
if (isMainThread) { const N = 50, R = await runAll<any, any>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => [i, JSON.parse(process.env.B ?? '{}')])), o: any = {}; for (const r of R) for (const k in r) o[k] = (o[k] ?? 0) + r[k] / N; for (const k of Object.keys(o).sort()) console.log(k.padEnd(26), o[k].toFixed(1)); }
