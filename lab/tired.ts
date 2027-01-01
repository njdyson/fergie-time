/** node --import tsx lab/tired.ts: what does pressing cost the week after? Three matches in ten days with the same eleven and no training, by how hard they press. */
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { playOut } from './play.ts';
export const go = (j: { i: number; press: number }) => {
  const out: number[][] = []; const legs: Record<string, number> = {}, us = labTeam(`ra${j.i}`, .62, '4-4-2', { press: j.press });
  for (let k = 0; k < 3; k++) { const a = structuredClone(us);
    for (const p of [...a.xi, ...a.bench]) p.energy = Math.min(1, legs[p.id] === undefined ? p.energy : legs[p.id]! + 3 * 1.35 * (.03 + .038 * p.skills.stamina));
    const st = a.xi.slice(1).reduce((q, p) => q + p.energy, 0) / 10, r = playOut(labMatch(`run${j.i}-${k}`, a, labTeam(`rb${j.i}-${k}`, .62, '4-3-3'), 0));
    for (const p of r.players) if (p.side === 0) legs[p.id] = p.energy;
    out.push([st, r.team[0].xg! - r.team[1].xg!]); }
  return out;
};
if (isMainThread) { const N = 44, P = [.2, .5, .9], R = await runAll<any, number[][]>(import.meta.url, 'go', P.flatMap((press) => Array.from({ length: N }, (_, i) => ({ i, press }))));
  P.forEach((p, a) => console.log('press', p, [0, 1, 2].map((k) => { const r = R.slice(a * N, (a + 1) * N), m = r.reduce((q, x) => q + x[k]![1]!, 0) / N, sd = Math.sqrt(r.reduce((q, x) => q + (x[k]![1]! - m) ** 2, 0)) / N; return `match ${k + 1}: starts at ${(r.reduce((q, x) => q + x[k]![0]!, 0) / N).toFixed(2)}, net xG ${m.toFixed(2)} ±${(2 * sd).toFixed(2)}`; }).join(' | '))); }
