/** Calendar, fixtures, tables and the cup. */
import { rand, type Rng } from '../engine/rng.ts';
import { CUP_NAME, type Club, type Comp, type Fixture, type Matchday, type World } from './types.ts';

export const ROUNDS = 30;
const CUP_AFTER = [4, 10, 16, 22, 27];
export const CUP_ROUNDS = ['First round', 'Second round', 'Quarter-final', 'Semi-final', 'Final'];
/** A club's matches so far this season, in the order they were played. `fixtures` is not in that order: a cup round is drawn later, so it sits after the whole league season. */
export const played = (w: Pick<World, 'fixtures'>, club: string): Fixture[] => w.fixtures.filter((f) => f.score && (f.home === club || f.away === club)).sort((a, b) => a.md - b.md);
/** What a match is part of. */
export const compName = (f: Fixture): string => (f.comp === 'cup' ? `${CUP_NAME}, ${CUP_ROUNDS[f.round]!.toLowerCase()}` : `League, round ${f.round + 1}`);
/** League rounds followed by a two week gap. */
const BREAKS = [5, 9, 13, 24];

export function makeCalendar(): Matchday[] {
  const out: Matchday[] = [];
  let day = 0, cup = 0;
  for (let r = 0; r < ROUNDS; r++) {
    out.push({ md: out.length, kind: 'league', round: r, day, label: `Round ${r + 1}` });
    if (CUP_AFTER.includes(r + 1)) { out.push({ md: out.length, kind: 'cup', round: cup, day: day + 4, label: CUP_ROUNDS[cup]! }); cup++; }
    day += BREAKS.includes(r + 1) ? 14 : 7;
  }
  return out;
}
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
  const days = cal.filter((d) => d.kind === 'league');
  let id = id0;
  const out: Fixture[] = [];
  for (let k = 0; k < ROUNDS; k++) {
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
  const pot = shuffle(w.rng, [...w.cupIn]);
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
