/**
 * Seats a file's clubs and players and plays the season before with them, to see how each man turns out.
 * node --import tsx lab/real/play.ts <pack.json> <seed> <out> [an earlier out, to put right what was still wrong] [plain]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { deserialize, serialize } from 'node:v8';
import { isMainThread } from 'node:worker_threads';
import type { MatchSetup } from '../../src/engine/types.ts';
import { groupIn, type Count } from '../../src/world/past.ts';
import { asYearBefore, playDay, yearOver } from '../../src/world/prologue.ts';
import type { Player } from '../../src/world/player.ts';
import type { Report } from '../../src/world/report.ts';
import { runMatch } from '../../src/world/run.ts';
import { table } from '../../src/world/season.ts';
import type { World } from '../../src/world/types.ts';
import { seasonTotal } from '../../src/world/week.ts';
import { runAll } from '../pool.ts';
import { fitNatures, SIGNS } from './fit.ts';
import type { Pack } from './pack.ts';
import { seat } from './seat.ts';

/** A season played: the world at the end of it, everybody as he was before it, and who is who in the file. */
export interface Played { w: World; men: Player[]; who: Array<[string, string]> }
export const job = (m: MatchSetup): Report => runMatch(m);
if (isMainThread) {
  const [file, seed, out, ...more] = process.argv.slice(2) as [string, string, string, ...string[]], plain = more.includes('plain'), prev = more.find((x) => x !== 'plain');
  const pack = JSON.parse(readFileSync(file, 'utf8')) as Pack, s = seat(seed, pack), t0 = performance.now();
  if (prev) {
    // the man he was when that season was played, and what he did in it
    const old = deserialize(readFileSync(prev)) as Played, was = new Map(old.who.map(([id, eid]) => [eid, old.men.find((p) => p.id === id)!])), did = new Map(old.who.map(([id, eid]) => [eid, old.w.players[id]]));
    const rates = new Map<string, Partial<Record<Count, { n: number; m: number }>>>();
    for (const [id, m] of s.who) { const a = was.get(m.eid), b = did.get(m.eid), p = s.w.players[id]!; if (!a || !b || groupIn(a) !== groupIn(p)) continue; p.skills = { ...a.skills }; p.mind = { ...a.mind }; const l = seasonTotal(b, 0); rates.set(id, Object.fromEntries(SIGNS.map(([c]) => [c, { n: l[c], m: l.mins }]))); }
    fitNatures(s, pack, rates);
  } else if (!plain) fitNatures(s, pack);
  const w = asYearBefore(s.w), men = structuredClone([...s.who.keys()].map((id) => w.players[id]!));
  while (!yearOver(w)) { await playDay(w, (ms) => runAll<MatchSetup, Report>(import.meta.url, 'job', ms)); if (w.md % 10 === 0) console.log(w.md, ((performance.now() - t0) / 60000).toFixed(1)); }
  for (const d of [0, 1] as const) console.log(table(w, d).map((r, i) => `${i + 1} ${r.id} ${r.pts} ${r.f}-${r.a}`).join(', '));
  writeFileSync(out, serialize({ w, men, who: [...s.who].map(([id, m]) => [id, m.eid]) } satisfies Played));
  console.log(((performance.now() - t0) / 60000).toFixed(1), 'minutes');
}
