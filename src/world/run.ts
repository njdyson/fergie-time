/** Play a match from start to finish with nobody watching. Every match in the world goes through here. */
import { createMatch, step } from '../engine/match.ts';
import { shootout } from '../engine/shootout.ts';
import type { MatchEvent, MatchSetup } from '../engine/types.ts';
import { makeReport, pulse, type Report } from './report.ts';
import { watch, type Notes } from './watch.ts';

const SKIP = new Set(['pass', 'aerial', 'intercept', 'tackle', 'lost', 'throw', 'goalKick', 'clear', 'keyPass', 'takeOn']);

export function runMatch(m: MatchSetup): Report {
  const S = createMatch(m);
  const events: MatchEvent[] = [], flow: number[] = [], notes: Notes = {};
  let sum = 0;
  while (S.phase !== 'end' && S.tick < 90000) {
    step(S);
    watch(S, notes);
    if (S.events.length) { for (const e of S.events) if (!SKIP.has(e.kind)) events.push(e); S.events.length = 0; }
    S.thoughts.length = 0;
    if (S.tick % 10 === 0) sum += pulse(S);
    if (S.tick % 600 === 0) { flow.push(Math.round(sum / 0.6) / 100); sum = 0; }
  }
  const so = m.extraTime && S.score[0] === S.score[1] ? shootout(S) : null;
  return makeReport(S, events, flow, so, notes);
}
