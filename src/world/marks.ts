/**
 * What the stopwatch and the bar say. Times and weights from training, kept for
 * each of my players, so that speed, endurance and strength can be measured and
 * not guessed at. Nobody is at his best every day, so one reading is a hint and
 * the average of several is worth more.
 */
import type { Work } from './ground.ts';
import type { Player } from './player.ts';

/** race: seconds for 10 and for 30 metres. run: seconds he kept his pace up for, and metres covered. gym: kilos squatted. jump: centimetres. throw: metres. range: his hardest shot, in kilometres an hour. */
export type Test = 'race' | 'run' | 'gym' | 'jump' | 'throw' | 'range';
const TESTS: readonly Work[] = ['race', 'run', 'gym', 'jump', 'throw', 'range'] satisfies Test[];
/** Each reading starts with when it was: a hundred times the season, plus the matchday. */
export type Marks = Partial<Record<Test, number[][]>>;
/** Readings kept for each man: a whole season, so that his best of it is never lost. */
const KEEP = 45;
/** How many of the latest anything is worked out from. */
const WINDOW = 12;
/** How many of the latest go into his average. */
export const LATEST = 6;
/** Readings before an average says much. */
export const ENOUGH = 3;

export function keepMarks(p: Player, work: Work, when: number, marks: number[]): void {
  if (!TESTS.includes(work)) return;
  const all = ((p.marks ??= {})[work as Test] ??= []);
  all.push([when, ...marks]);
  if (all.length > KEEP) all.splice(0, all.length - KEEP);
}
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

export interface Reading { p: Player; n: number; /** average of the latest, figure by figure */ usual: number[]; last: number[]; /** the latest three against the three before those readings began, once there are enough */ change: number[] | null }
/** Everybody who has been measured at this. */
export function readings(men: Player[], k: Test): Reading[] {
  return men.flatMap((p) => {
    const all = (p.marks?.[k] ?? []).slice(-WINDOW);
    if (!all.length) return [];
    const wide = all[0]!.length - 1, of = (xs: number[][]): number[] => Array.from({ length: wide }, (_, i) => mean(xs.map((x) => x[i + 1]!)));
    const now = of(all.slice(-3)), then = of(all.slice(0, 3));
    return [{ p, n: all.length, usual: of(all.slice(-LATEST)), last: all.at(-1)!.slice(1), change: all.length >= 6 ? now.map((v, i) => v - then[i]!) : null }];
  });
}

// ── How he does in the drills ───────────────────────────────────────────────

/** A drill and his job in it: 0 for the man with the ball, 1 for the one against him or on the end of it. Passing is the same for both. */
export type Job = 'duel0' | 'duel1' | 'finish0' | 'finish1' | 'range0' | 'range1' | 'pen0' | 'pen1' | 'cross0' | 'cross1' | 'pass';
/** One row for each week: when it was, as in Marks, goes he had, and how many came off. */
export type Goes = Partial<Record<Job, number[][]>>;
const COUNTED = new Set(['duel', 'finish', 'range', 'pen', 'cross', 'pass']);

/** Put down what a man did in a drill. Everything from one week goes on one row. */
export function keepGoes(p: Player, work: Work, at: number, when: number, n: number, ok: number): void {
  if (!COUNTED.has(work) || !n) return;
  const all = ((p.goes ??= {})[(work === 'pass' ? work : `${work}${at}`) as Job] ??= []), row = all.at(-1);
  if (row && row[0] === when) { row[1]! += n; row[2]! += ok; } else all.push([when, n, ok]);
  if (all.length > KEEP) all.splice(0, all.length - KEEP);
}

// ── How he does in the practice games ───────────────────────────────────────

/** What is put down from practice matches and small-sided games, in this order after when it was. One row for each week. */
export const PLAYED = ['mins', 'goals', 'shots', 'passes', 'passesOk', 'tackles', 'beaten'] as const;
export type Played = Record<(typeof PLAYED)[number], number>;
export function keepGames(p: Player, when: number, play: number[]): void {
  const all = (p.games ??= []), row = all.at(-1);
  if (row && row[0] === when) play.forEach((v, i) => { row[i + 1]! += v; }); else all.push([when, ...play]);
  if (all.length > KEEP) all.splice(0, all.length - KEEP);
}
/** Everything from his latest season of them, or from one week. Null if there is nothing. */
export function gamesOf(p: Player, season: number, when?: number): Played | null {
  const rows = (p.games ?? []).filter((r) => (when === undefined ? seasonOf(r) === season : r[0] === when));
  return rows.length ? Object.fromEntries(PLAYED.map((k, i) => [k, rows.reduce((s, r) => s + r[i + 1]!, 0)])) as Played : null;
}

const seasonOf = (row: number[]): number => Math.floor(row[0]! / 100);
/** Goes in a week before it can be his best of the season. Two out of two is nothing to boast about. */
export const FAIR_WEEK = 5;
/** Goes in a season before his rate says much. */
export const FAIR_SEASON = 20;
export interface Form { /** which season `n`, `ok` and `best` are from: the latest he did this in */ season: number; n: number; ok: number; best: number[] | null; last: number[]; /** every week of it, oldest first */ rows: number[][] }
/** His season at one job in the drills. Null if he has never done it. */
export function formAt(p: Player, k: Job): Form | null {
  const all = p.goes?.[k] ?? [], last = all.at(-1);
  if (!last) return null;
  const season = seasonOf(last), rows = all.filter((r) => seasonOf(r) === season), rate = (r: number[]): number => r[2]! / r[1]!;
  const best = rows.filter((r) => r[1]! >= FAIR_WEEK).reduce<number[] | null>((a, r) => (!a || rate(r) > rate(a) || (rate(r) === rate(a) && r[1]! > a[1]!) ? r : a), null);
  return { season, n: rows.reduce((s, r) => s + r[1]!, 0), ok: rows.reduce((s, r) => s + r[2]!, 0), best, last, rows };
}

/** One figure from the stopwatch or the bar. */
export interface Gauge { k: Test; of: (row: number[]) => number; /** is a bigger one better? */ up: boolean }
export const GAUGES = {
  // the last twenty of his thirty metres, in kilometres an hour
  top: { k: 'race', of: (r) => 72 / (r[2]! - r[1]!), up: true },
  ten: { k: 'race', of: (r) => r[1]!, up: false },
  thirty: { k: 'race', of: (r) => r[2]!, up: false },
  lasts: { k: 'run', of: (r) => r[1]!, up: true },
  far: { k: 'run', of: (r) => r[2]!, up: true },
  squat: { k: 'gym', of: (r) => r[1]!, up: true },
  jump: { k: 'jump', of: (r) => r[1]!, up: true },
  throw: { k: 'throw', of: (r) => r[1]!, up: true },
  shot: { k: 'range', of: (r) => r[1]!, up: true },
} satisfies Record<string, Gauge>;
export interface Measure { season: number; best: number; last: number; when: number; /** average of his latest few */ usual: number; n: number; /** every one of that season, oldest first */ all: Array<{ when: number; v: number }> }
/** His season on one of them. Null if he has never been measured at it. */
export function measure(p: Player, g: Gauge): Measure | null {
  const rows = p.marks?.[g.k] ?? [], last = rows.at(-1);
  if (!last) return null;
  const season = seasonOf(last), all = rows.filter((r) => seasonOf(r) === season).map((r) => ({ when: r[0]!, v: g.of(r) })), vs = all.map((x) => x.v);
  return { season, best: g.up ? Math.max(...vs) : Math.min(...vs), last: g.of(last), when: last[0]!, usual: mean(rows.slice(-LATEST).map(g.of)), n: rows.length, all };
}
/** Where he comes among the others, 1 for the best, and how many there are. Null without at least five to compare. */
export function placeOf<T>(him: T, all: T[], v: (x: T) => number | null, up = true): { at: number; of: number } | null {
  const his = v(him), others = all.filter((x) => x !== him).map(v).filter((x): x is number => x !== null);
  return his === null || others.length < 4 ? null : { at: 1 + others.filter((x) => (up ? x > his : x < his)).length, of: others.length + 1 };
}

// ── What they are called ────────────────────────────────────────────────────

/** minutes and seconds */
export const clock = (v: number): string => { const t = Math.round(v); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const sec = (v: number): string => `${v.toFixed(2)} s`;
export const TIMED: Array<{ name: string; g: Gauge; show: (v: number) => string }> = [
  { name: 'Top sprint speed', g: GAUGES.top, show: (v) => `${v.toFixed(1)} km/h` }, { name: '10 metres', g: GAUGES.ten, show: sec }, { name: '30 metres', g: GAUGES.thirty, show: sec },
  { name: 'Long run, kept going', g: GAUGES.lasts, show: clock }, { name: 'Long run, distance', g: GAUGES.far, show: (v) => `${Math.round(v).toLocaleString('en-GB')} m` }, { name: 'Squat', g: GAUGES.squat, show: (v) => `${Math.round(v)} kg` },
  { name: 'Box jump', g: GAUGES.jump, show: (v) => `${Math.round(v)} cm` }, { name: 'Long throw', g: GAUGES.throw, show: (v) => `${Math.round(v)} m` }, { name: 'Hardest shot', g: GAUGES.shot, show: (v) => `${Math.round(v)} km/h` },
];
export const JOBS: Array<[Job, string, string]> = [
  ['finish1', 'Shots saved, close in', 'On target, one on one'], ['range1', 'Long shots saved', 'On target, 18 to 30 metres'], ['pen1', 'Penalties saved', 'On target'],
  ['finish0', 'Chance conversion', 'One on one with the keeper'], ['range0', 'Long shots on target', 'From 18 to 30 metres'], ['pen0', 'Penalties scored', ''], ['duel0', 'Getting past his man', 'One against one'], ['duel1', 'Stopping his man', 'One against one'],
  ['pass', 'Passes to feet', '12 to 30 metres'], ['cross0', 'Crosses on the spot', ''], ['cross1', 'Crosses met', 'Scored or kept the ball'],
];
