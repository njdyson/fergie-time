/**
 * What the game knows about a man on the staff before he works for you: where he
 * has been, how his work there turned out season by season, how well he is thought
 * of, and what he earns.
 *
 * His record comes from how good he is and a fair share of luck, so one season of
 * it says little and ten say a lot. What people think of him, and so his price,
 * goes by his last two seasons and the size of his club. The two often disagree,
 * and that is where the bargains are.
 */
import { gauss, int, makeRng, rand, type Rng } from '../engine/rng.ts';
import { clamp } from '../engine/pitch.ts';
import { BELOW } from './elsewhere.ts';
import type { Field, Job, Spell, Staff } from './staff.ts';
import type { Club, World } from './types.ts';

/** How many he is judged on in a season, how often it comes off for a hopeless man, and how much oftener for a perfect one. */
export const PROOF: Record<Job, { of: [number, number]; from: number; by: number }> = {
  assistant: { of: [4, 10], from: 0.18, by: 0.42 }, coach: { of: [18, 24], from: 0.25, by: 0.5 }, scout: { of: [4, 9], from: 0.15, by: 0.6 },
};
const r2 = (v: number): number => Math.round(v * 100) / 100;
const PAY: Record<Job, number> = { assistant: 1.6, coach: 1.2, scout: 0.85 };
/** Thousands a week, for somebody this well thought of. */
export const payFor = (job: Job, fame: number): number => Math.max(1, Math.round(PAY[job] * Math.exp(2.4 * fame)));

export function aSeason(r: Rng, s: Pick<Staff, 'job' | 'eye'>, season: number, club: string): Spell {
  const p = PROOF[s.job], n = int(r, p.of[0], p.of[1]);
  let ok = 0;
  for (let i = 0; i < n; i++) if (rand(r) < p.from + p.by * s.eye) ok++;
  return { season, club, n, ok };
}
/** What his last two seasons would make you think of him, 0 to 1. */
function lately(s: Staff): number {
  const two = (s.record ?? []).slice(-2), n = two.reduce((a, x) => a + x.n, 0), p = PROOF[s.job];
  return n ? clamp((two.reduce((a, x) => a + x.ok, 0) / n - p.from) / p.by, -0.1, 1.1) : 0.3;
}
export function thoughtOf(r: Rng, s: Staff, rep: number): number { return r2(clamp(0.5 * lately(s) + 0.38 * rep + 0.012 * Math.min(10, s.record?.length ?? 0) + 0.05 * gauss(r), 0.02, 0.98)); }

/** Clubs about this size, ours or the ones below. */
function near(r: Rng, w: World, rep: number): string {
  const all: Array<Pick<Club, 'id' | 'rep'>> = [...w.clubs, ...BELOW], by = all.map((c) => ({ id: c.id, v: Math.abs(c.rep - rep) + 0.25 * rand(r) })).sort((a, b) => a.v - b.v);
  return by[0]!.id;
}
/** About a third of them know young players best, because every club has a youth coach. */
const FIELDS: Field[] = ['defence', 'attack', 'fitness', 'keepers', 'youth', 'youth'];
/** Fill in whatever is not known about him yet, as things stood before this season. He has dice of his own. `now` is the club he is at. */
export function giveRecord(w: World, s: Staff, rep: number, season: number, now: string | null): void {
  const r = makeRng(`${w.seed}-record-${s.id}`);
  // the man who runs the training is not a goalkeeping coach
  if (s.job === 'coach') s.field ??= FIELDS[int(r, 0, now === w.me || s.club === undefined ? 2 : 5)]!;
  if (!s.record) {
    const years = clamp(Math.round((s.age - 36) * (0.25 + 0.35 * rand(r))), 1, 14);
    s.record = [];
    let club = now ?? near(r, w, rep), left = int(r, 1, 4);
    for (let i = 1; i <= years; i++) { s.record.unshift(aSeason(r, s, season - i, club)); if (--left <= 0) { club = near(r, w, rep - 0.05 * rand(r)); left = int(r, 2, 4); } }
  }
  s.fame ??= thoughtOf(r, s, rep);
  s.wage ??= payFor(s.job, s.fame);
}
/** All of it added up. */
export const total = (s: Staff): { n: number; ok: number; seasons: number } => (s.record ?? []).reduce((a, x) => ({ n: a.n + x.n, ok: a.ok + x.ok, seasons: a.seasons + 1 }), { n: 0, ok: 0, seasons: 0 });
