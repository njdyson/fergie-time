/** Plays the year before a career and keeps it, for lab/past.ts to learn from. node --import tsx lab/year.ts <folder> <seed>[:luck] ... */
import { writeFileSync } from 'node:fs';
import { serialize } from 'node:v8';
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import type { MatchSetup } from '../src/engine/types.ts';
import type { Report } from '../src/world/report.ts';
import { runMatch } from '../src/world/run.ts';
import { playDay, yearBefore, yearOver } from '../src/world/prologue.ts';

export const job = (m: MatchSetup): Report => runMatch(m);
if (isMainThread) for (const a of process.argv.slice(3)) {
  const [seed, luck] = a.split(':') as [string, string?], t0 = performance.now(), w = yearBefore(seed, 'Lab');
  while (!yearOver(w)) await playDay(w, (ms) => runAll<MatchSetup, Report>(import.meta.url, 'job', ms.map((m) => ({ ...m, seed: `${m.seed}${luck ?? ''}` }))));
  writeFileSync(`${process.argv[2]}/${a.replace(':', '-')}.year`, serialize(w));
  console.log(`${a}: ${((performance.now() - t0) / 60000).toFixed(1)} minutes`);
}
