/** A goal down with twenty minutes left: does throwing men forward help? node lab/chase.ts [positions] */
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, setTactic, step } from '../src/engine/match.ts';
import { clamp } from '../src/engine/pitch.ts';
import { makeRng, pick } from '../src/engine/rng.ts';
import { FORMATIONS } from '../src/engine/roles.ts';
import type { MatchSetup, MatchState, Side, Tactic } from '../src/engine/types.ts';

const PLANS: Record<string, Partial<Record<'mentality' | 'line' | 'tempo' | 'press' | 'compact', number>>> = {
  'carry on': {}, 'go for it': { mentality: 0.3, line: 0.15, tempo: 0.15, press: 0.15 }, 'shut the door': { mentality: -0.3, line: -0.25, compact: 0.2, tempo: -0.15 },
};
const TIMES = 4;
export const job = (m: MatchSetup): Record<string, [number, number]> | null => {
  const S = createMatch(m);
  while (S.phase !== 'end' && !(S.half === 2 && S.clock > 25 * 60)) { step(S); S.events.length = 0; S.thoughts.length = 0; }
  const gap = S.score[0] - S.score[1];
  if (Math.abs(gap) !== 1) return null;
  const side = (gap < 0 ? 0 : 1) as Side, out: Record<string, [number, number]> = {};
  for (const [name, d] of Object.entries(PLANS)) {
    out[name] = [0, 0];
    for (let k = 0; k < TIMES; k++) {
      const s = structuredClone(S) as MatchState, was = [...s.score]; s.rng = makeRng(`${m.seed}-${k}`); s.teams[side].auto = false;
      const t = structuredClone(s.teams[side].tactic) as Tactic; for (const [key, v] of Object.entries(d)) t[key as 'line'] = clamp(t[key as 'line'] + v, 0.05, 0.95); setTactic(s, side, t);
      while (s.phase !== 'end') { step(s); s.events.length = 0; s.thoughts.length = 0; }
      if (s.score[side] >= s.score[1 - side]!) out[name][0]++;
      out[name][1] += s.score[1 - side]! - was[1 - side]!;
    }
  }
  return out;
};
if (isMainThread) {
  const N = Number(process.argv[2] ?? 400), r = makeRng('chase'), f = (): string => pick(r, Object.keys(FORMATIONS));
  const R = (await runAll<MatchSetup, ReturnType<typeof job>>(import.meta.url, 'job', Array.from({ length: N }, (_, i) => labMatch(`ch${i}`, labTeam(`cA${i}`, 0.62, f()), labTeam(`cB${i}`, 0.62, f()))))).filter((x) => x !== null);
  console.log(`${R.length} positions, one goal down after 70 minutes, ${TIMES} futures each`);
  for (const k of Object.keys(PLANS)) { const n = R.length * TIMES, p = R.reduce((a, x) => a + x[k]![0], 0) / n; console.log(`${k.padEnd(14)} saved the match ${(100 * p).toFixed(1)}% (give or take ${(196 * Math.sqrt(p * (1 - p) / n)).toFixed(1)}), let in ${(R.reduce((a, x) => a + x[k]![1], 0) / n).toFixed(2)} more`); }
}
