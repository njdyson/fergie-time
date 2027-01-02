/**
 * Where a player has been. The year before a career is played for real, and the
 * years before that are worked out backwards from the man he is now: younger and
 * less good, or older legs made young again, at a club that would have wanted him.
 * His figures are drawn from what the engine gives men like him (lab/past.ts),
 * nudged by how his last season went, with the same luck a real one has.
 *
 * So a record is evidence, as good as a season on the pitch and no better. It
 * never says how good he is, and it has lucky years in it like anybody's.
 */
import { clamp } from '../engine/pitch.ts';
import { chance, gauss, int, makeRng, rand, type Rng } from '../engine/rng.ts';
import type { MindKey, SkillKey, Skills } from '../engine/types.ts';
import { levelFor } from './clubs.ts';
import { ABROAD, BELOW, type Elsewhere } from './elsewhere.ts';
import { FORM, LEVEL, TIME } from './past.data.ts';
import { MIND_KEYS, rate, SKILL_KEYS, type Player, type SeasonLine } from './player.ts';
import { roundsFor, sizeOf } from './season.ts';
import { groupOf, type Group } from './style.ts';
import type { World } from './types.ts';

// ── What sort of season a man has ───────────────────────────────────────────

export const COUNTS = ['goals', 'assists', 'xg', 'shots', 'passes', 'passesOk', 'tackles', 'takeOns', 'takeOnsOk', 'keyPasses', 'yellows', 'reds', 'motm', 'cleanSheets', 'saves'] as const;
export type Count = (typeof COUNTS)[number];
/** The log of what he does in 90 minutes, or his average rating: a start, a slope for each trait, how far men like him still differ, and the least and most anybody played was expected to do, which nobody goes beyond. */
export interface Shape { a: number; b: number[]; t: number; lo: number; hi: number }
export type Form = Record<Group, Record<Count | 'rating', Shape>>;
/** Minutes an appearance: some for a man hardly used, more for each match he plays, and how far men differ. Strikers are taken off, and keepers are not. */
export type Time = Record<Group, { a: number; b: number; sd: number }>;
/** What is still out when made up seasons are set beside played ones: something to multiply a count by, or to add to the rating. Only what was out in every world is put right. */
export type Level = Record<Group, Own>;
/** How much more or less of each thing he does than men like him. */
export type Own = Partial<Record<Count | 'rating', number>>;

const KEEPER = new Set<SkillKey>(['reflexes', 'handling', 'command', 'oneOnOne', 'kicking']);
export const groupIn = (p: Pick<Player, 'pos'>): Group => groupOf(p.pos[0]!);
/** Everything about him that a season depends on. `club` is the level of his club and `mid` that of the clubs they play. */
export function traits(p: Pick<Player, 'pos' | 'mind' | 'height'>, skills: Skills, club: number, mid: number): number[] {
  const gk = p.pos[0] === 'GK';
  return [...SKILL_KEYS.filter((k) => gk || !KEEPER.has(k)).map((k) => skills[k]), ...MIND_KEYS.map((k: MindKey) => p.mind[k]), p.height, 10 * (club - mid), 10 * (mid - 0.58)];
}
const along = (s: Shape, x: number[]): number => { let v = s.a; for (let i = 0; i < x.length; i++) v += s.b[i]! * x[i]!; return clamp(v, s.lo, s.hi); };
export const expected = (f: Form, g: Group, k: Count, x: number[]): number => Math.exp(along(f[g][k], x));

/** What a played season says he has that men like him do not, less whatever could be luck. */
export function sizeUp(f: Form, g: Group, x: number[], l: SeasonLine): Own {
  const o: Own = {}, n = l.mins / 90;
  if (n < 5) return o;
  for (const k of COUNTS) { const m = n * expected(f, g, k, x), t2 = f[g][k].t ** 2; if (m > 0.5) o[k] = clamp(((l[k] - m) / m) * (t2 / (t2 + 1 / m)), -0.6, 0.8); }
  const s = f[g].rating; o.rating = 0.4 * (l.rating - along(s, x)) * (l.apps / (l.apps + 12));
  return o;
}
const poisson = (r: Rng, m: number): number => {
  if (m > 60) return Math.max(0, Math.round(m + Math.sqrt(m) * gauss(r)));
  let k = 0, p = Math.exp(-m), s = p; const u = rand(r);
  while (u > s && k < 200) { k++; p *= m / k; s += p; }
  return k;
};
const r2 = (v: number): number => Math.round(v * 100) / 100;
/** One season's figures. */
export function invent(r: Rng, f: Form, g: Group, x: number[], own: Own, apps: number, mins: number): Omit<SeasonLine, 'season' | 'club'> {
  const n = mins / 90, s = f[g], say = (k: Count): number => Math.max(0.1, 1 + (own[k] ?? 0)) * n * expected(f, g, k, x) * (LEVEL[g]?.[k] ?? 1);
  // some of how men differ is the year he had, and the rest is who he is
  const year = (k: Count): number => { const t = 0.45 * s[k].t; return Math.exp(t * gauss(r) - (t * t) / 2); }, count = (k: Count, by = 1): number => poisson(r, say(k) * by * year(k));
  const shots = count('shots'), fed = say('shots') > 0 ? clamp(shots / say('shots'), 0, 2) : 1, xg = Math.min(0.6 * shots, say('xg') * fed * Math.exp(0.12 * gauss(r))), goals = Math.min(shots, poisson(r, say('goals') * fed));
  const passes = count('passes'), takeOns = count('takeOns');
  const part = (of: number, a: Count, b: Count): number => { const q = clamp(say(a) / Math.max(1e-6, say(b)), 0, 1); return clamp(Math.round(of * q + Math.sqrt(of * q * (1 - q)) * gauss(r)), 0, of); };
  const rating = along(s.rating, x) + (LEVEL[g]?.rating ?? 0) + (own.rating ?? 0) + 0.7 * ((goals - say('goals')) / Math.max(1, apps)) + 0.7 * s.rating.t * gauss(r);
  return {
    apps, mins, goals, assists: count('assists'), xg: r2(xg), shots, passes, passesOk: part(passes, 'passesOk', 'passes'), tackles: count('tackles'), takeOns, takeOnsOk: part(takeOns, 'takeOnsOk', 'takeOns'), keyPasses: count('keyPasses'),
    yellows: count('yellows'), reds: count('reds'), motm: Math.min(apps, count('motm')), rating: r2(clamp(rating, 5, 8.6)), cleanSheets: Math.min(apps, count('cleanSheets')), saves: g === 'GK' ? count('saves') : 0,
  };
}

// ── Where he has been ───────────────────────────────────────────────────────

const LEGS: SkillKey[] = ['pace', 'accel', 'stamina', 'agility'], WISE: SkillKey[] = ['anticipation', 'positioning', 'vision'];
const between = (from: number, a: number, b: number): number => Math.max(0, b - from) - Math.max(0, a - from);
/** Him at an earlier age. Undoes what the years do: the same numbers as makePlayer uses for a man who is young or old now. `quick` is how fast he grew up. */
export function younger(p: Player, age: number, quick: number): Skills {
  const s = { ...p.skills }, A = p.age, grown = (Math.min(A, 27) - Math.min(age, 27)) * 0.011 * quick + (Math.min(A, 21) - Math.min(age, 21)) * 0.008;
  for (const k of SKILL_KEYS) {
    if (KEEPER.has(k) && p.pos[0] !== 'GK') continue;
    s[k] = clamp(s[k] - grown + (LEGS.includes(k) ? 0.022 * between(30, age, A) : 0) - (WISE.includes(k) ? 0.01 * between(29, age, A) : 0), 0.03, 0.98);
  }
  return s;
}
interface Place { id: string; level: number; mid: number; /** matches in a season there */ games: number }
/** The league and a run in the cup. */
const games = (clubs: number): number => roundsFor(clubs) + 5;
/** How much of a season he plays: more the better he is than his team-mates, and less as a boy or after an injury. */
function outings(r: Rng, edge: number, age: number, most: number): number {
  const share = 1 / (1 + Math.exp(-(0.55 + 32 * edge + 0.7 * gauss(r)))) * (age < 21 ? 0.4 + 0.15 * (age - 17) : 1) * (chance(r, 0.14) ? 0.25 + 0.55 * rand(r) : 1);
  return Math.round(most * clamp(share, 0, 1));
}
const BRITISH = new Set(['ENG', 'SCO', 'IRL', 'WAL']);

/** Fill in the years before the one that was played. `reps` is how each club stood while it was. */
export function givePasts(w: World, reps: Record<string, number>): void {
  const ours = w.clubs.map((c) => ({ id: c.id, level: levelFor(reps[c.id] ?? c.rep) })), sorted = ours.map((c) => c.level).sort((a, b) => b - a), mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
  // who was in which division is only known for the year that was played, so the better half are taken to have been in the first
  const [n] = sizeOf(w.clubs), top = mean(sorted.slice(0, n)), second = mean(sorted.slice(n)), cut = sorted[n - 1]!, home: Place[] = ours.map((c) => ({ ...c, ...(c.level >= cut ? { mid: top, games: games(n) } : { mid: second, games: games(w.clubs.length - n) }) }));
  const below = there(BELOW), at = new Map(home.map((c) => [c.id, c]));
  const lines = Object.values(w.players).map((p) => past(w, p, at, [...home, ...below], p.nation in ABROAD ? there(ABROAD[p.nation]!) : []));
  Object.values(w.players).forEach((p, i) => { p.lines = [...lines[i]!, ...p.lines]; });
}
const there = (xs: Elsewhere[]): Place[] => xs.map((c) => ({ id: c.id, level: levelFor(c.rep), mid: levelFor(c.mid), games: games(16) }));
/** The years behind a man who comes on to the market from outside, up to last season. */
export function pastOf(w: World, p: Player, c: Elsewhere): SeasonLine[] {
  const mean = (div: 0 | 1): number => { const xs = w.clubs.filter((x) => x.div === div); return levelFor(xs.reduce((a, x) => a + x.rep, 0) / Math.max(1, xs.length)); }, mid = [mean(0), mean(1)] as const;
  const home = w.clubs.map((x) => ({ id: x.id, level: levelFor(x.rep), mid: mid[x.div], games: games(w.clubs.filter((y) => y.div === x.div).length) })), his = there([c]);
  return past(w, p, new Map([...home, ...his].map((x) => [x.id, x])), [...home, ...there(BELOW)], p.nation in ABROAD ? there(ABROAD[p.nation]!) : [], { club: c.id, joined: p.joined }, w.season);
}
/** `was` is the club he is known to have been at and since when, and `now` the season that is being played. */
function past(w: World, p: Player, at: Map<string, Place>, near: Place[], far: Place[], was = w.began?.[p.id], now = 1): SeasonLine[] {
  const r = makeRng(`${w.seed}|past|${p.id}`), g = groupIn(p), played = p.lines.find((l) => l.season === 0), ageIn = (s: number): number => p.age - (now - s), out: SeasonLine[] = [];
  const start = Math.max(int(r, 17, 19), p.homegrown ? p.age : 0), quick = 0.6 + 0.8 * rand(r), peak = rate({ skills: younger(p, Math.min(p.age, 27), quick), pos: p.pos });
  // what the played year says about him goes with him, though less of it to another club, because some of it was the side he was in
  const then = played && at.get(played.club), own = then ? sizeUp(FORM, g, traits(p, p.skills, then.level, then.mid), played) : {}, less = Object.fromEntries(Object.entries(own).map(([k, v]) => [k, v * 0.6])) as Own;
  // a man from abroad begins there and comes over at some point before he joined the club he was at
  const here = was ? ageIn(was.joined) : p.age, came = !far.length || (BRITISH.has(p.nation) && !chance(r, 0.5)) ? 0 : int(r, 18, Math.max(18, Math.min(here, 28)));
  let spot: Place | undefined = was && at.get(was.club), left = 0, abroad = false;
  for (let s = now > 1 || p.away !== undefined ? now - 1 : was || played ? -1 : p.contract > 0 ? 0 : -1; ageIn(s) >= start; s--) {
    const age = ageIn(s), skills = younger(p, age, quick), level = rate({ skills, pos: p.pos });
    const settled = was !== undefined && s >= was.joined;
    left = settled ? 1 : left - 1;
    if (!spot || left <= 0 || (!settled && !abroad && age < came)) {
      abroad = age < came; left = int(r, 1, 5);
      // a boy is taken on for what he might become
      const aim = (age < 21 ? 0.5 * level + 0.5 * (peak - 0.02) : level) - 0.008, pool = abroad ? far : near, last = spot;
      spot = pool.filter((c) => c.id !== last?.id).map((c) => ({ c, d: Math.abs(c.level - aim + 0.016 * gauss(r)) })).sort((a, b) => a.d - b.d)[0]!.c;
    }
    const apps = outings(r, level - spot.level, age, spot.games), t = TIME[g], mins = Math.round(apps * clamp(t.a + t.b * ((apps * 35) / spot.games) + t.sd * gauss(r), 12, 95));
    out.push({ season: s, club: spot.id, ...(apps ? invent(r, FORM, g, traits(p, skills, spot.level, spot.mid), spot.id === played?.club ? own : less, apps, mins) : { ...NONE }) });
  }
  return out.reverse();
}
const NONE = { ...Object.fromEntries(COUNTS.map((k) => [k, 0])), apps: 0, mins: 0, rating: 0 } as Omit<SeasonLine, 'season' | 'club'>;
