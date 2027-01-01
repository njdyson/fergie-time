/**
 * Part one of the skill test (see skill.ts): two whole seasons of a world, kept in full.
 * node --import tsx lab/skill-world.ts <seed> <folder>. About ten minutes a world on four cores.
 */
import { serialize } from 'node:v8';
import { writeFileSync } from 'node:fs';
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import type { MatchSetup } from '../src/engine/types.ts';
import type { Report } from '../src/world/report.ts';
import { runMatch } from '../src/world/run.ts';
import { hold, type Held, type Turn } from '../src/world/ground.ts';
import { allTurns, landGround } from '../src/world/growing.ts';
import { createWorld, friendlies, landFriendlies, nextSeason, takeCharge } from '../src/world/world.ts';
import { closeMatchday, openMatchday } from '../src/world/week.ts';

export const train = (ts: Turn[]): Held[] => ts.map((t) => hold(t));
export const job = (m: MatchSetup): Report => runMatch(m);

if (isMainThread) {
  const seed = process.argv[2]!, dir = process.argv[3]!, w = createWorld(seed, 'Lab');
  landFriendlies(w, await runAll<MatchSetup, Report>(import.meta.url, 'job', friendlies(w)));
  // somebody has to be the player's club. It is the smallest, and it is never one of those tested.
  takeCharge(w, [...w.clubs].sort((a, b) => a.rep - b.rep)[0]!.id);
  w.settings.autoSubs = true;
  const days: Uint8Array[] = [];
  let start: Uint8Array | null = null;
  for (let s = 1; s <= 2; s++) {
    const t0 = performance.now();
    if (s === 2) { nextSeason(w); start = serialize(w); }
    while (w.md < w.calendar.length) {
      w.state = 'playing'; w.board.confidence = 60;
      const morning = s === 2 ? serialize({ ...w, numbers: undefined, reports: [], inbox: [], session: null }) : null;
      const d = openMatchday(w), reps = await runAll<MatchSetup, Report>(import.meta.url, 'job', d.setups.map((x) => x.setup));
      const reports = d.setups.map((x, i) => ({ id: x.id, report: reps[i]! }));
      const kept = morning && structuredClone(reports);
      closeMatchday(w, reports);
      const g = w.ground!;
      let others = g.others;
      for (const who of ['them', 'us'] as const) {
        const turns = allTurns(w, who), lots = new Map<string, Turn[]>();
        for (const t of turns) { const l = lots.get(t.club) ?? []; l.push(t); lots.set(t.club, l); }
        const held = await runAll<Turn[], Held[]>(import.meta.url, 'train', [...lots.values()]);
        landGround(w, held.flat(), [...lots.values()].flat(), who);
        // before my own squad's lessons are added to it
        if (who === 'them') others = structuredClone(g.others);
      }
      if (morning) days.push(serialize({ morning, reports: kept, others }));
    }
    console.log(`${seed}: season ${s} took ${((performance.now() - t0) / 60000).toFixed(1)} minutes`);
  }
  writeFileSync(`${dir}/${seed}.world`, serialize({ start, days }));
}
