import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx, offsideLine } from '../src/engine/pitch.ts';
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))), o: string[] = []; let at = -1, snap: any = null;
  while (S.phase !== 'end') { const acts = S.P.map((p: any) => [p.act, p.x, p.vx]); const L = [offsideLine(S, 0), offsideLine(S, 1)]; step(S); const b = S.ball; if (b.kickedAt !== at) { at = b.kickedAt; snap = { kind: b.kind, acts, L, target: b.target }; }
    for (const e of S.events) if (e.kind === 'offside' && snap) { const q = S.P.find((p: any) => p.id === e.id || p.idx === e.id || p.idx === e.p); if (!q) continue; const k = snap.acts[q.idx]; o.push([snap.kind, 'act' + k[0], snap.target === q.idx ? 'target' : 'other', 'by ' + Math.min(6, Math.floor(fx(S, q.side, k[1]) - snap.L[q.side]))].join(' ')); }
    S.events.length = 0; S.thoughts.length = 0; } return o; }
if (isMainThread) { const R = (await runAll<number, any>(import.meta.url, 'go', Array.from({ length: 16 }, (_, i) => i))).flat(), c: any = {}; for (const r of R) c[r] = (c[r] ?? 0) + 1 / 16; console.log(Object.entries(c).sort((a: any, b: any) => b[1] - a[1]).slice(0, 22).map(([k, v]: any) => `${k}: ${v.toFixed(1)}`).join('\n')); }
