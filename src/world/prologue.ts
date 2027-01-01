/**
 * The season before you arrive. It is played in full, like any other, but with
 * nobody in your chair: every club is run by its own manager. When it is over the
 * summer comes, each man's earlier years are filled in behind it (see past.ts),
 * and the career begins with something to read.
 */
import { int } from '../engine/rng.ts';
import type { MatchSetup } from '../engine/types.ts';
import { clubOf, squadOf } from './brains.ts';
import { addReps, type Reps } from './ground.ts';
import { landGround, USUAL } from './growing.ts';
import { givePasts } from './past.ts';
import { keySkills } from './player.ts';
import type { Report } from './report.ts';
import { hireStaff } from './staff.ts';
import type { World } from './types.ts';
import { closeMatchday, openMatchday } from './week.ts';
import { createWorld, nextSeason } from './world.ts';

/** A world a year early. Careers begin in season 1, so this is season 0. */
export function yearBefore(seed: string, manager: string): World {
  const w = createWorld(seed, manager);
  w.season = 0;
  for (const c of w.clubs) c.boss.since = -int(w.rng, 0, 5);
  w.began = Object.fromEntries(w.clubs.flatMap((c) => squadOf(w, c).map((p) => [p.id, { club: c.id, joined: p.joined }])));
  return w;
}
export const yearOver = (w: World): boolean => w.md >= w.calendar.length;

/** Play one matchday of it. `play` is given the matches and must hand the reports back in the same order. */
export async function playDay(w: World, play: (m: MatchSetup[]) => Promise<Report[]>, still: () => boolean = () => true): Promise<boolean> {
  const day = openMatchday(w), reps = await play(day.setups.map((s) => s.setup));
  if (!still()) return false;
  closeMatchday(w, day.setups.map((s, i) => ({ id: s.id, report: reps[i]! })));
  // acting out every squad's training would add half as long again, and nobody was there to see it
  for (const c of w.clubs) for (const p of squadOf(w, c)) p.did = addReps(p.did ?? {}, ordinaryWeek(keySkills(p.pos[0]!)));
  landGround(w, [], [], 'all');
  return true;
}
/** What a week of training gives a man to learn from, on average: most of the goes he gets at the skills of his position, and six in ten coming off. */
const SHARE = 0.45;
const ordinaryWeek = (ks: ReturnType<typeof keySkills>): Reps => Object.fromEntries(ks.map((k) => [k, [SHARE * USUAL[k][0], 0.6 * SHARE * USUAL[k][0]]]));

/** The summer after it: prizes, promotion, retirements and a new intake, and then everybody's years before. */
export function endYear(w: World): void {
  const from = Object.fromEntries(w.clubs.map((c) => [c.id, c.rep]));
  nextSeason(w);
  givePasts(w, from);
  delete w.began;
  w.inbox = []; w.summary = null;
}
/** The people who will work for you, introduced before the year is out. */
export function meetStaff(w: World, club: string): void { hireStaff(w, clubOf(w, club), 1); }
export function forgetStaff(w: World): void { w.staff = undefined; w.staffFaces = undefined; }
