import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx } from '../src/engine/pitch.ts';
import { Act } from '../src/engine/types.ts';
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))), o: any = {}; const nm = Object.fromEntries(Object.entries(Act).map(([k, v]) => [v, k]));
  const inc = (k: string) => { o[k] = (o[k] ?? 0) + 1; }; let hist: any[] = [];
  while (S.phase !== 'end') { const b = S.ball; let pre: any = null; if (b.own >= 0) { const c = S.P[b.own]; const ds = S.P.filter((q: any) => q.side !== c.side && !q.off).map((q: any) => Math.hypot(q.x - c.x, q.y - c.y)).sort((a: number, z: number) => a - z); pre = { c, held: S.tick - c.gotAt, act: nm[c.act], kick: !!c.kick, d2: ds[1], x: fx(S, c.side, c.x), run: Math.hypot(c.x - b.x, c.y - b.y), v: Math.hypot(c.vx, c.vy), d1: ds[0] }; }
    hist.push(pre); if (hist.length > 15) hist.shift();
    const n0 = S.events.length; step(S); for (let n = n0; n < S.events.length; n++) { const e = S.events[n]; if (e.kind !== 'tackle' || !pre) continue; const late = hist[hist.length - 11];
      inc('ALL'); inc('act ' + pre.act); inc('held ' + (pre.held < 5 ? '0-.5' : pre.held < 10 ? '.5-1' : pre.held < 20 ? '1-2' : pre.held < 40 ? '2-4' : '4+')); if (pre.kick) inc('winding up a kick'); inc('second man ' + (pre.d2 < 2 ? '<2' : pre.d2 < 4 ? '2-4' : '4+')); inc('third ' + (pre.x < 35 ? 'own' : pre.x < 70 ? 'middle' : 'final')); if (pre.run > 1) inc('ball away from him'); inc('speed ' + (pre.v < 2 ? '<2' : pre.v < 4 ? '2-4' : '4+')); if (late && late.c === pre.c) inc('a second before nearest was ' + (late.d1 < 1.5 ? '<1.5' : late.d1 < 3 ? '1.5-3' : '3+')); } }
  return o; }
if (isMainThread) { const N = 32, R = await runAll<number, any>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => i)), o: any = {}; for (const r of R) for (const k in r) o[k] = (o[k] ?? 0) + r[k] / N; for (const k of Object.keys(o).sort()) console.log(k, o[k].toFixed(1)); }
