/** What a style does to both ends of the pitch: chances for and against, men behind the ball, where it is won. */
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx } from '../src/engine/pitch.ts';
import { SCHOOLS } from '../src/world/clubs.ts';
import type { MatchSetup, Side } from '../src/engine/types.ts';

type Out = Record<string, number>;
export const job = (m: MatchSetup & { me: Side }): Out => {
  const S = createMatch(m), me = m.me, op = (1 - me) as Side;
  const o: Out = {}; const add = (k: string, v = 1): void => { o[k] = (o[k] ?? 0) + v; };
  let last = -1, wonAt = 0;
  while (S.phase !== 'end') {
    step(S);
    if (S.turnover !== last) { last = S.turnover; wonAt = fx(S, S.poss, S.ball.x); add(S.poss === me ? 'poss for' : 'poss agst'); if (S.poss === me && S.phase === 'play') { add('won n'); add('won x', wonAt); } }
    if (S.phase === 'play' && S.tick % 10 === 0 && S.poss === op && fx(S, me, S.ball.x) < 32) { add('def n'); add('behind', S.P.filter((p) => p.side === me && !p.off && p.pos !== 'GK' && fx(S, me, p.x) < fx(S, me, S.ball.x)).length); add('line', S.teams[me].lineX); }
    for (const e of S.events) {
      const s = e.side === me ? 'for' : 'agst';
      if (e.kind === 'shot') { add(`xg ${s}`, e.v); add(`shots ${s}`); if (S.tick - S.turnover < 120) { add(`fast xg ${s}`, e.v); } }
      if (e.kind === 'goal') add(`goals ${s}`);
    }
    S.events.length = 0; S.thoughts.length = 0;
  }
  return o;
};
if (isMainThread) {
  const N = Number(process.argv[2] ?? 60);
  const v: Array<[string, object]> = [['nothing', {}], ...(process.argv[3] ? (['line', 'press', 'compact', 'direct', 'tempo', 'mentality', 'counterPress'] as const).filter((k) => SCHOOLS[process.argv[3]!]!.t[k] !== undefined).map((k) => [`-${k}`.slice(0, 9), { ...SCHOOLS[process.argv[3]!]!.t, [k]: 0.5 }] as [string, object]) : Object.entries(SCHOOLS).filter(([k]) => k !== 'plain').map(([k, s]) => [k, s.t] as [string, object]))];
  const args = v.flatMap(([, t]) => Array.from({ length: N }, (_, i) => { const A = labTeam(`sA${i}`, 0.63, '4-4-2', t), B = labTeam(`sB${i}`, 0.63, i % 2 ? '4-4-2' : '4-3-3'); const home = i % 4 < 2; return { ...labMatch(`s${i}`, home ? A : B, home ? B : A, 0), me: (home ? 0 : 1) as Side }; }));
  const R = await runAll<typeof args[0], Out>(import.meta.url, 'job', args);
  const cols = ['goals for', 'goals agst', 'xg for', 'xg agst', 'fast xg for', 'fast xg agst', 'shots for', 'shots agst'];
  console.log('style'.padEnd(10) + cols.map((c) => c.padStart(13)).join('') + '   poss/m  xG/100poss for agst   behind  line  wonAt');
  v.forEach(([n], j) => {
    const s = (k: string): number => R.slice(j * N, j * N + N).reduce((a, o) => a + (o[k] ?? 0), 0);
    console.log(n.padEnd(10) + cols.map((c) => (s(c) / N).toFixed(2).padStart(13)).join('') + `   ${(s('poss for') / N).toFixed(0)}  ${(100 * s('xg for') / s('poss for')).toFixed(2)} ${(100 * s('xg agst') / s('poss agst')).toFixed(2)}   ${(s('behind') / s('def n')).toFixed(1)}  ${(s('line') / s('def n')).toFixed(1)}  ${(s('won x') / s('won n')).toFixed(0)}`);
  });
}
