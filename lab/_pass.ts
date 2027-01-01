import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx, CY } from '../src/engine/pitch.ts';
export function go(i: number) {
  const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))), out: any[] = []; let cur: any = null, at = -1;
  while (S.phase !== 'end') { step(S); const b = S.ball;
    if (S.phase !== 'play') { if (cur) { cur.res = S.restart && S.restart.side === cur.side ? 'kept' : 'out'; out.push(cur); cur = null; } continue; }
    if (b.kickedAt !== at && b.own < 0) { if (cur) { cur.res = S.P[b.kicker]?.side === cur.side ? 'nod kept' : 'nod lost'; out.push(cur); } at = b.kickedAt; const t = b.target >= 0 ? S.P[b.target] : null, k = S.P[b.kicker]; cur = k ? { kind: b.kind, side: k.side, tgt: b.target, t0: S.tick, d: t ? Math.hypot(t.x - k.x, t.y - k.y) : 0, x: fx(S, k.side, k.x), near: t ? Math.min(...S.P.filter((q: any) => q.side !== k.side && !q.off).map((q: any) => Math.hypot(q.x - t.x, q.y - t.y))) : 0 } : null; }
    if (cur && b.own >= 0) { const o = S.P[b.own]; cur.res = o.side !== cur.side ? 'lost' : b.own === cur.tgt ? 'target' : 'other'; cur.gain = fx(S, cur.side, o.x) - cur.x; out.push(cur); cur = null; } }
  return out;
}
if (isMainThread) { const N = Number(process.argv[2]), R = (await runAll<number, any[]>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => i))).flat();
  for (const k of ['pass', 'short', 'long', 'switch', 'through', 'cross', 'shot', 'clear', 'header', 'nod', 'throw', '']) { const q = R.filter((r) => r.kind === k); if (!q.length) continue; const c: any = {}; for (const r of q) c[r.res] = (c[r.res] ?? 0) + 1; console.log(k.padEnd(8), (q.length / N).toFixed(1).padStart(6), 'd', (q.reduce((s, r) => s + r.d, 0) / q.length).toFixed(1), 'free', (q.reduce((s, r) => s + r.near, 0) / q.length).toFixed(1), Object.entries(c).map(([a, v]: any) => `${a} ${(100 * v / q.length).toFixed(0)}%`).join('  ')); }
  const P = R.filter((r) => ['pass', 'short', 'long', 'switch', 'through'].includes(r.kind)); for (const [a, b] of [[0, 8], [8, 15], [15, 22], [22, 30], [30, 40], [40, 80]] as const) { const q = P.filter((r) => r.d >= a && r.d < b); console.log(`${a}-${b} m`, (q.length / N).toFixed(0), 'came off', (100 * q.filter((r) => ['target', 'other', 'nod kept', 'kept'].includes(r.res)).length / q.length).toFixed(0) + '%'); } }
