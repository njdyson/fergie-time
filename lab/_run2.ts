import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { Act } from '../src/engine/types.ts';
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))), o: any = {}; 
  while (S.phase !== 'end') { step(S); S.events.length = 0; S.thoughts.length = 0; for (const p of S.P) { if (p.off || p.pos === 'GK') continue; const v = Math.hypot(p.vx, p.vy), k = (S.phase === 'play' ? '' : 'dead ') + (S.poss === p.side ? 'with ' : 'without ') + p.act; o[k] ??= [0, 0, 0]; o[k][0]++; o[k][1] += v / 10; if (v > 7) o[k][2] += v / 10; } } return o; }
if (isMainThread) { const R = await runAll<number, any>(import.meta.url, 'go', Array.from({ length: 12 }, (_, i) => i)), o: any = {}; for (const r of R) for (const k in r) { o[k] ??= [0, 0, 0]; r[k].forEach((v: number, j: number) => (o[k][j] += v / 12 / 20)); } const nm = Object.fromEntries(Object.entries(Act).map(([k, v]) => [v, k])); for (const [k, v] of Object.entries<any>(o).sort((a: any, b: any) => b[1][1] - a[1][1]).slice(0, 18)) console.log(k.replace(/\d+$/, (x) => nm[x]!).padEnd(20), 'min', (v[0] / 600).toFixed(1), 'm', v[1].toFixed(0), 'sprint', v[2].toFixed(0)); }
