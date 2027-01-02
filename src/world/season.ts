/** Calendar, fixtures, tables and the cup. */
import { rand, type Rng } from '../engine/rng.ts';
import { cupName, type Club, type Comp, type Fixture, type Matchday, type World } from './types.ts';

/** How many clubs there are in the First Division and the Second. Once a career has begun this is never asked: it is however many clubs are in each. */
export type Size = readonly [first: number, second: number];
export const SMALL: Size = [16, 16], FULL: Size = [20, 24];
export const sizeOf = (clubs: Club[]): Size => { const first = clubs.filter((c) => c.div === 0).length; return [first, clubs.length - first]; };
/** Everybody plays everybody twice. */
export const roundsFor = (clubs: number): number => 2 * (clubs - 1);
/** A club's matches so far this season, in the order they were played. `fixtures` is not in that order: a cup round is drawn later, so it sits after the whole league season. */
export const played = (w: Pick<World, 'fixtures'>, club: string): Fixture[] => w.fixtures.filter((f) => f.score && (f.home === club || f.away === club)).sort((a, b) => a.md - b.md);

/** 4 is always the final, so a cup with more than thirty-two clubs begins before 0. */
const CUP_ROUNDS = ['First round', 'Second round', 'Quarter-final', 'Semi-final', 'Final'];
export const FINAL = 4;
const IN_THE_FIRST = 2 ** CUP_ROUNDS.length;
export const cupRound = (round: number): string => CUP_ROUNDS[round] ?? 'Preliminary round';
/** Who has to play in the preliminary round, so that thirty-two are left: the smallest clubs, lowest division first. */
export function early(clubs: Club[]): string[] { const over = Math.max(0, clubs.length - IN_THE_FIRST); return [...clubs].sort((a, b) => b.div - a.div || a.rep - b.rep).slice(0, 2 * over).map((c) => c.id); }
/** What a match is part of. */
export const compName = (w: World, f: Fixture): string => (f.comp === 'cup' ? `${cupName(w)}, ${cupRound(f.round).toLowerCase()}` : `League, round ${f.round + 1}`);

/** After which weekends the cup is played, which are followed by a two week gap, and where a division with more rounds fits them in midweek. */
const YEARS: Record<number, { cup: number[]; breaks: number[]; midweek: number[] }> = {
  30: { cup: [4, 10, 16, 22, 27], breaks: [5, 9, 13, 24], midweek: [] },
  38: { cup: [3, 8, 14, 21, 27, 33], breaks: [5, 9, 13, 30], midweek: [2, 7, 11, 17, 19, 24, 29, 35] },
};
export function makeCalendar([first, second]: Size): Matchday[] {
  const of = [roundsFor(first), roundsFor(second)] as const, weekends = Math.min(...of), y = YEARS[weekends], long = of[1] > of[0] ? 1 : 0;
  if (!y || y.midweek.length !== Math.abs(of[0] - of[1]) || 2 ** y.cup.length < first + second) throw new Error(`There is no calendar for divisions of ${first} and ${second}`);
  const out: Matchday[] = [];
  let day = 0, extra = 0, cup = CUP_ROUNDS.length - y.cup.length;
  const both = (r: number | null, l: number): [number | null, number | null] => (long ? [r, l] : [l, r]);
  for (let r = 0; r < weekends; r++) {
    out.push({ md: out.length, kind: 'league', round: r, day, ...(y.midweek.length ? { label: `Week ${r + 1}`, rounds: both(r, r + extra) } : { label: `Round ${r + 1}` }) });
    // a midweek round belongs to the weekend before it
    if (y.midweek.includes(r + 1)) { extra++; out.push({ md: out.length, kind: 'league', round: r, day: day + 4, label: `Midweek, week ${r + 1}`, rounds: both(null, r + extra) }); }
    if (y.cup.includes(r + 1)) { out.push({ md: out.length, kind: 'cup', round: cup, day: day + 4, label: cupRound(cup) }); cup++; }
    day += y.breaks.includes(r + 1) ? 14 : 7;
  }
  return out;
}
/** Which round a division plays that day, if it plays at all. */
export const roundOn = (d: Matchday, div: 0 | 1): number | null => (d.kind !== 'league' ? null : d.rounds ? d.rounds[div] : d.round);
/** From the first match to the last payday. */
export const weeksIn = (cal: Matchday[]): number => (cal[cal.length - 1]!.day + 7) / 7;
/** What happens by the matchday and not by the day was settled for a season of 35 of them. In a longer one each counts for this much. */
export const perMatchday = (cal: Matchday[]): number => 35 / cal.length;

/** Season 1 kicks off on Saturday 15 August 2026. */
export function dateOf(season: number, day: number): Date {
  const y = 2025 + season;
  const aug = new Date(Date.UTC(y, 7, 15));
  const shift = (6 - aug.getUTCDay() + 7) % 7;
  return new Date(Date.UTC(y, 7, 15 + shift + day));
}
export const seasonName = (s: number): string => `${2025 + s}/${String((2026 + s) % 100).padStart(2, '0')}`;

const shuffle = <T>(r: Rng, xs: T[]): T[] => { for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(rand(r) * (i + 1)); [xs[i], xs[j]] = [xs[j]!, xs[i]!]; } return xs; };

export function makeLeague(r: Rng, clubs: Club[], comp: Comp, cal: Matchday[], id0: number): Fixture[] {
  const t = shuffle(r, clubs.map((c) => c.id)), n = t.length, half: Array<Array<[string, string]>> = [];
  for (let k = 0; k < n - 1; k++) {
    const round: Array<[string, string]> = [];
    for (let i = 0; i < n / 2; i++) {
      const a = t[(k + i) % (n - 1)]!, b = i === 0 ? t[n - 1]! : t[(k + n - 1 - i) % (n - 1)]!;
      round.push((i === 0 ? k % 2 === 0 : i % 2 === 1) ? [a, b] : [b, a]);
    }
    half.push(round);
  }
  const div = comp === 'l0' ? 0 : 1, days = cal.filter((d) => roundOn(d, div) !== null);
  let id = id0;
  const out: Fixture[] = [];
  for (let k = 0; k < roundsFor(n); k++) {
    for (const [h, a] of half[k % (n - 1)]!) {
      const second = k >= n - 1;
      out.push(fixture(id++, days[k]!.md, comp, k, second ? a : h, second ? h : a));
    }
  }
  return out;
}
const fixture = (id: number, md: number, comp: Comp, round: number, home: string, away: string): Fixture => ({ id, md, comp, round, home, away, score: null, pens: null, goals: [], xg: null, gate: 0 });

export function drawCup(w: World, round: number): Fixture[] {
  const md = w.calendar.find((d) => d.kind === 'cup' && d.round === round)!.md;
  const first = round < 0 ? new Set(early(w.clubs)) : null, pot = shuffle(w.rng, w.cupIn.filter((id) => !first || first.has(id)));
  const out: Fixture[] = [];
  for (let i = 0; i + 1 < pot.length; i += 2) out.push(fixture(w.ids++, md, 'cup', round, pot[i]!, pot[i + 1]!));
  w.fixtures.push(...out);
  return out;
}

export interface Row { id: string; p: number; w: number; d: number; l: number; f: number; a: number; gd: number; pts: number }
export function table(w: Pick<World, 'clubs' | 'fixtures'>, div: 0 | 1): Row[] {
  const rows = new Map<string, Row>();
  for (const c of w.clubs) if (c.div === div) rows.set(c.id, { id: c.id, p: 0, w: 0, d: 0, l: 0, f: 0, a: 0, gd: 0, pts: 0 });
  for (const f of w.fixtures) {
    if (!f.score || f.comp !== `l${div}`) continue;
    const h = rows.get(f.home), a = rows.get(f.away);
    if (!h || !a) continue;
    const [x, y] = f.score;
    h.p++; a.p++; h.f += x; h.a += y; a.f += y; a.a += x;
    if (x > y) { h.w++; a.l++; h.pts += 3; } else if (x < y) { a.w++; h.l++; a.pts += 3; } else { h.d++; a.d++; h.pts++; a.pts++; }
  }
  return [...rows.values()].map((r) => ({ ...r, gd: r.f - r.a })).sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.f - x.f || (x.id < y.id ? -1 : 1));
}
export const place = (w: World, id: string): number => table(w, w.clubs.find((c) => c.id === id)!.div).findIndex((r) => r.id === id) + 1;
export const winnerOf = (f: Fixture): string | null => {
  if (!f.score) return null;
  if (f.score[0] !== f.score[1]) return f.score[0] > f.score[1] ? f.home : f.away;
  return f.pens ? (f.pens[0] > f.pens[1] ? f.home : f.away) : null;
};
