import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { weighed } from '../src/engine/onball.ts';
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))); const o: any = {}; let had = -1, n = 0, lastEv = '', lastT = 0, kind = '', own = false, t0 = 0, kt = -1; let dur = 0, poss = 0, passes = 0;
  const inc = (k: string) => { o[k] = (o[k] ?? 0) + 1; };
  while (S.phase !== 'end') { step(S); for (; n < S.events.length; n++) { const e = S.events[n]; if (['tackle', 'intercept', 'interception', 'foul', 'dispossess', 'block', 'shot'].includes(e.kind)) { lastEv = e.kind; lastT = S.tick; } } const b = S.ball; if (b.kickedAt !== kt) { kt = b.kickedAt; kind = b.kind; if (had >= 0) passes++; }
    const to = S.phase === 'play' ? (b.own >= 0 ? S.P[b.own].side : had) : S.restart ? S.restart.side : had; if (to !== had) { if (had >= 0) { inc(S.phase !== 'play' ? 'dead ball after ' + (kind || lastEv) : S.tick - lastT < 12 && lastEv === 'tackle' ? 'tackle' : 'from a ' + (kind || 'loose ball')); dur += S.tick - t0; poss++; } had = to; t0 = S.tick; kind = ''; } }
  o.zpossessions = poss; o.zseconds = dur / 10 / poss; o.zpasses = passes / poss; return o; }
if (isMainThread) { const N = 24, R = await runAll<number, any>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => i)), o: any = {}; for (const r of R) for (const k in r) o[k] = (o[k] ?? 0) + r[k] / N; console.log(Object.entries(o).sort((a: any, b: any) => b[1] - a[1]).filter((e: any) => e[1] > 1).map(([k, v]: any) => `${k} ${v.toFixed(1)}`).join(', ')); }
