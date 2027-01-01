import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx } from '../src/engine/pitch.ts';
const B = [0, 1, 1.5, 2, 3, 4.5, 7, 99];
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))), o = Array.from({ length: 2 }, () => Array.from({ length: 7 }, () => [0, 0, 0, 0, 0])); let prev = -1, cell: number[] | null = null;
  while (S.phase !== 'end') { step(S); const b = S.ball; if (cell && prev >= 0) { const lostNow = S.phase === 'play' && b.own >= 0 && S.P[b.own].side !== S.P[prev].side || (b.own < 0 && b.lastSide !== S.P[prev].side); if (lostNow) cell[1]!++; if (b.own < 0 && b.kicker === prev && b.kickedAt === S.tick) cell[2]!++; }
    cell = null; prev = -1; if (S.phase !== 'play' || b.own < 0) continue; const c = S.P[b.own]; if (c.pos === 'GK') continue; const d = S.dir[c.side]; let nf = 99, nb = 99; for (const q of S.P) if (q.side !== c.side && !q.off) { const r = Math.hypot(q.x - c.x, q.y - c.y); if ((q.x - c.x) * d > 0) nf = Math.min(nf, r); else nb = Math.min(nb, r); }
    const near = Math.min(nf, nb), k = B.findIndex((v) => v > near) - 1; cell = o[nf <= nb ? 0 : 1]![k]!; cell[0]!++; cell[3]! += Math.hypot(c.vx, c.vy); cell[4]! += c.vx * d; prev = b.own; }
  return o; }
if (isMainThread) { const R = await runAll<number, number[][][]>(import.meta.url, 'go', Array.from({ length: 40 }, (_, i) => i)); for (const w of [0, 1]) for (let k = 0; k < 7; k++) { const t = (j: number) => R.reduce((s, r) => s + r[w]![k]![j]!, 0), n = t(0); console.log(w ? 'nearest behind' : 'nearest ahead ', `${B[k]}-${B[k + 1]} m`.padEnd(9), (n / 400).toFixed(0).padStart(5), 's a match | loses it', (1000 * t(1) / n).toFixed(0) + '% a second | plays it', (1000 * t(2) / n).toFixed(0) + '% | speed', (t(3) / n).toFixed(1), 'forward', (t(4) / n).toFixed(1)); } }
