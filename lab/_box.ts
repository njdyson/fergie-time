import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx, CY } from '../src/engine/pitch.ts';
import type { Deed } from './worth.ts';
import { trying } from './worth.ts';
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))); const o = [0, 0, 0, 0, 0, 0];
  while (S.phase !== 'end') { step(S); const b = S.ball; if (S.phase !== 'play' || b.own < 0 || S.tick % 5) continue; const s = S.P[b.own].side, x = fx(S, s, b.x), w = Math.abs(b.y - CY); o[0]++; if (x > 75 && w > 14) { o[1]++; for (const q of S.P) if (!q.off && q.pos !== 'GK' && q !== S.P[b.own] && fx(S, s, q.x) > 88.5 && Math.abs(q.y - CY) < 16) q.side === s ? o[2]++ : o[3]++; } if (x > 75 && w <= 14) o[4]++; }
  return { o, d: trying(i).deeds }; }
if (isMainThread) { const N = Number(process.argv[2]), R = await runAll<number, { o: number[]; d: Deed[] }>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => i)), t = (k: number) => R.reduce((s, r) => s + r.o[k]!, 0);
  console.log('wide high', (100 * t(1) / t(0)).toFixed(1) + '% of ball, central high', (100 * t(4) / t(0)).toFixed(1) + '%, attackers in box when wide', (t(2) / t(1)).toFixed(2), 'defenders', (t(3) / t(1)).toFixed(2));
  const D = R.flatMap((r) => r.d).filter((d) => d[8] > 75 && d[9] > 14); for (const k of ['cross', 'short', 'long', 'carry', 'takeOn', 'hold', 'trap', 'far']) for (const tr of [0, 1]) { const q = D.filter((d) => d[0] === k && d[7] === tr); if (q.length < 20) continue; const v = q.map((d) => d[5] - d[6]), m = v.reduce((a, b) => a + b, 0) / v.length; console.log('  ', k.padEnd(7), tr ? 'random' : 'chosen', (q.length / N).toFixed(1).padStart(5), (1000 * m).toFixed(0), '±' + (1000 * Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0)) / v.length).toFixed(0)); } }
