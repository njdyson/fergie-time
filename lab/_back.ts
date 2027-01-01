import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx, CY } from '../src/engine/pitch.ts';
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))); const o = Array.from({ length: 5 }, () => new Array(9).fill(0)); let had = -1, t0 = 0;
  while (S.phase !== 'end') { step(S); const b = S.ball; if (S.phase !== 'play' || b.own < 0) continue; const s = S.P[b.own].side; if (s !== had) { had = s; t0 = S.tick; } if (S.tick % 5) continue; const x = fx(S, s, b.x); const z = x < 35 ? 0 : x < 55 ? 1 : x < 70 ? 2 : x < 82 ? 3 : 4, r = o[z]!; r[0]++; let sp = 0;
    for (const q of S.P) if (!q.off && q.pos !== 'GK') { const qx = fx(S, s, q.x); if (q.side !== s) { if (qx > x) { r[1]++; } if (qx > 88.5 && Math.abs(q.y - CY) < 20) r[2]++; sp += Math.hypot(q.vx, q.vy); } else { if (qx > x) r[3]++; if (qx > 88.5 && Math.abs(q.y - CY) < 20) r[4]++; } }
    r[5] += sp / 10; r[6] += (S.tick - t0) / 10; r[7] += S.tick - t0 < 100 ? 1 : 0; r[8] += Math.hypot(S.P[b.own].vx, S.P[b.own].vy); }
  return o; }
if (isMainThread) { const N = Number(process.argv[2]), R = await runAll<number, number[][]>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => i)); let all = 0; for (let z = 0; z < 5; z++) all += R.reduce((a, r) => a + r[z]![0]!, 0);
  ['0-35', '35-55', '55-70', '70-82', '82+'].forEach((nm, z) => { const t = (k: number) => R.reduce((a, r) => a + r[z]![k]!, 0), n = t(0); console.log(nm.padEnd(6), (100 * n / all).toFixed(0) + '%', 'opponents goal side', (t(1) / n).toFixed(1), 'in box', (t(2) / n).toFixed(1), '| mates ahead', (t(3) / n).toFixed(1), 'in box', (t(4) / n).toFixed(1), '| defenders speed', (t(5) / n).toFixed(1), 'carrier', (t(8) / n).toFixed(1), '| seconds since won', (t(6) / n).toFixed(0), 'within 10 s', (100 * t(7) / n).toFixed(0) + '%'); }); }
