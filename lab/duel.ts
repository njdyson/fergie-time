/** One style against another, many times: node lab/duel.ts press plain 160 */
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { SCHOOLS } from '../src/world/clubs.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx } from '../src/engine/pitch.ts';
import type { MatchSetup, Side } from '../src/engine/types.ts';
type Out = Record<string, number>;
export const job = (m: MatchSetup & { me: Side }): Out => {
  const S = createMatch(m), o: Out = {}, add = (k: string, v = 1): void => { o[k] = (o[k] ?? 0) + v; };
  let turn = -1;
  while (S.phase !== 'end') {
    step(S);
    if (S.turnover !== turn) { turn = S.turnover; const s = S.poss === m.me ? 'A' : 'B'; add(`${s} poss`); add(`${s} wonAt`, fx(S, S.poss, S.ball.x)); }
    for (const e of S.events) { const s = e.side === m.me ? 'A' : 'B'; if (e.kind === 'shot') { add(`${s} xg`, e.v); add(`${s} shots`); if (S.tick - S.turnover < 100) add(`${s} fast xg`, e.v); } if (e.kind === 'goal') add(`${s} goals`); if (e.kind === 'tackle') { add(`${s} tackles`); if (fx(S, e.side, e.x) > 52) add(`${s} high tackles`); } if (e.kind === 'intercept') { add(`${s} intercepts`); if (fx(S, e.side, e.x) > 52) add(`${s} high intercepts`); } }
    if (S.tick === 40000) for (const p of S.P) add(p.side === m.me ? 'A legs' : 'B legs', p.energy / 11);
    S.events.length = 0; S.thoughts.length = 0;
  }
  for (const p of [...S.P, ...S.benched]) { const s = p.side === m.me ? 'A' : 'B'; add(`${s} passes`, p.st.passes); add(`${s} ok`, p.st.passesOk); add(`${s} long`, p.st.longBalls); add(`${s} through`, p.st.through); add(`${s} lost`, p.st.lost); }
  return o;
};
if (isMainThread) {
  const [a, b] = [process.argv[2] ?? 'press', process.argv[3] ?? 'plain'], N = Number(process.argv[4] ?? 160);
  const args = Array.from({ length: N }, (_, i) => { const A = labTeam(`mA${i >> 2}`, 0.63, '4-4-2', SCHOOLS[i % 4 < 2 ? a : b]!.t), B = labTeam(`mB${i >> 2}`, 0.63, '4-3-3', SCHOOLS[i % 4 < 2 ? b : a]!.t); const homeIsA = i % 2 === 1; return { ...labMatch(`mx${i}`, homeIsA ? A : B, homeIsA ? B : A, 0), me: ((i % 4 < 2) === homeIsA ? 0 : 1) as Side }; });
  const R = await runAll<typeof args[0], Out>(import.meta.url, 'job', args);
  const s = (k: string): number => R.reduce((x, o) => x + (o[k] ?? 0), 0) / N;
  const ks = ['goals', 'xg', 'fast xg', 'shots', 'poss', 'tackles', 'high tackles', 'intercepts', 'high intercepts', 'passes', 'long', 'through', 'lost', 'legs'];
  console.log(''.padEnd(16), a.padStart(8), b.padStart(8));
  for (const k of ks) console.log(k.padEnd(16), s(`A ${k}`).toFixed(2).padStart(8), s(`B ${k}`).toFixed(2).padStart(8));
  console.log('completion'.padEnd(16), (100 * s('A ok') / s('A passes')).toFixed(1).padStart(8), (100 * s('B ok') / s('B passes')).toFixed(1).padStart(8));
  console.log('xg/100 poss'.padEnd(16), (100 * s('A xg') / s('A poss')).toFixed(2).padStart(8), (100 * s('B xg') / s('B poss')).toFixed(2).padStart(8));
}
