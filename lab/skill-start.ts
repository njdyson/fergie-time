/**
 * The first day of a real career, for the tests of skill: the season before is played in full and everybody has his record (docs/PAST.md).
 * node --import tsx lab/skill-start.ts <seed> <folder>. About four minutes a world on four cores.
 */
import { serialize } from 'node:v8';
import { writeFileSync } from 'node:fs';
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import type { MatchSetup } from '../src/engine/types.ts';
import type { Report } from '../src/world/report.ts';
import { runMatch } from '../src/world/run.ts';
import { endYear, playDay, yearBefore, yearOver } from '../src/world/prologue.ts';
import { takeCharge } from '../src/world/world.ts';

export const job = (m: MatchSetup): Report => runMatch(m);

if (isMainThread) {
  const seed = process.argv[2]!, dir = process.argv[3]!, t0 = performance.now(), w = yearBefore(seed, 'Lab');
  while (!yearOver(w)) await playDay(w, (m) => runAll<MatchSetup, Report>(import.meta.url, 'job', m));
  endYear(w);
  // somebody has to be the player's club. It is the smallest, and it is never one of those tested.
  takeCharge(w, [...w.clubs].sort((a, b) => a.rep - b.rep)[0]!.id);
  writeFileSync(`${dir}/${seed}.world`, serialize({ start: serialize(w) }));
  console.log(`${seed} took ${((performance.now() - t0) / 60000).toFixed(1)} minutes`);
}
