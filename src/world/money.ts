/**
 * What a club lives on, in thousands of pounds.
 *
 * Television and sponsors pay by the week, and so do wages and the running of the
 * place. Gates depend on results, and prizes come from the cup and, in the summer,
 * from where you finished. An ordinary club about breaks even before it buys or
 * sells anybody: `npm run lab:money` checks that, and docs/MONEY.md says why.
 */
import { clubOf, squadOf } from './brains.ts';
import { FINAL, place } from './season.ts';
import { staffWages } from './staff.ts';
import type { Books, Club, Fixture, Home, World } from './types.ts';

export const blankBooks = (): Books => ({ gate: 0, cupGate: 0, tv: 0, sponsors: 0, prize: 0, league: 0, wages: 0, staff: 0, upkeep: 0, bought: 0, sold: 0, other: 0 });
/** A season of two divisions of sixteen, which the yearly sums below are for. A longer season pays and costs the same by the week. */
const WEEKS = 34;

// ── By the week ─────────────────────────────────────────────────────────────

export const tvWeek = (div: 0 | 1, rep: number): number => (div === 0 ? 450 : 265) + 230 * rep;
export const sponsorWeek = (div: 0 | 1, rep: number): number => ((div === 0 ? 2200 : 1800) + 6500 * rep * rep) / WEEKS;
/** The ground, the academy, the travelling and everybody who is not in the squad. A big ground costs far more than a small one, and more is expected of a first division club. New seats (`added`) are cheap to look after. */
export const upkeepWeek = (div: 0 | 1, seats: number, added = 0): number => ((div === 0 ? 6000 : 0) + 7.5 * ((seats - added) / 1000) ** 2 + 0.06 * added) / WEEKS;
/** A season of all three. */
export const seasonPay = (div: 0 | 1, rep: number, seats: number, added = 0, weeks = WEEKS): number => weeks * (tvWeek(div, rep) + sponsorWeek(div, rep) - upkeepWeek(div, seats, added));
export const playerWages = (w: World, c: Club): number => squadOf(w, c).reduce((s, p) => s + p.wage, 0);

/** Sponsors and the running of the club, for so many days. */
export function settle(c: Club, days: number): void {
  const k = days / 7, sponsors = Math.round(k * sponsorWeek(c.div, c.rep)), upkeep = Math.round(k * upkeepWeek(c.div, c.seats, homeOf(c).added));
  c.books.sponsors += sponsors; c.books.upkeep += upkeep; c.cash += sponsors - upkeep;
}
/** The bills and the money that comes in whatever happens. */
export function payWeek(w: World, c: Club, days: number): void {
  const k = days / 7, b = c.books, tv = Math.round(k * tvWeek(c.div, c.rep)), wages = Math.round(k * playerWages(w, c)), staff = c.id === w.me ? Math.round(k * staffWages(w)) : 0;
  b.tv += tv; b.wages += wages; b.staff += staff;
  c.cash += tv - wages - staff;
  settle(c, days);
}

// ── Crowds ──────────────────────────────────────────────────────────────────

/** The ground as the board have left it: see boardroom.ts. */
export const homeOf = (c: Club): Home => c.home ?? { fans: c.seats, price: 1, added: 0 };
/** How much of the ground should fill, before the weather has its say. */
export interface Pull { /** an ordinary day against the smallest visitors */ usual: number; /** the last five results */ form: number; /** where we are in the table, which counts for more as the season goes on */ table: number; visitors: number; cup: number }
export function pullOf(w: World, f: Fixture): Pull {
  const h = clubOf(w, f.home), a = clubOf(w, f.away), n = w.clubs.filter((c) => c.div === h.div).length;
  return {
    usual: 0.62 - 0.3 * (homeOf(h).price - 1), form: (0.16 * [...h.form].slice(-5).reduce((s, x) => s + (x === 'W' ? 1 : x === 'D' ? 0.3 : -0.4), 0)) / 5,
    table: w.md ? ((0.08 * ((n + 1) / 2 - place(w, h.id))) / ((n - 1) / 2)) * Math.min(1, w.md / 12) : 0, visitors: 0.26 * a.rep, cup: f.comp === 'cup' ? -0.12 + 0.09 * f.round : 0,
  };
}
const AT_THE_FINAL = 60000;
export function crowdAt(w: World, f: Fixture, weather = 0): number {
  if (f.comp === 'cup' && f.round === FINAL) return AT_THE_FINAL;
  const p = pullOf(w, f), h = clubOf(w, f.home);
  return Math.round(Math.min(h.seats, homeOf(h).fans * Math.max(0.25, p.usual + p.form + p.table + p.visitors + p.cup + weather)));
}
/** An average ticket, in thousands of pounds. Bigger clubs charge more. */
export const ticket = (c: Club): number => (0.017 + 0.012 * c.rep) * homeOf(c).price;
/** What a crowd pays. */
export const takeFrom = (home: Club, crowd: number): number => Math.round(crowd * ticket(home));
/** The home side keeps the gate in the league. In the cup it is shared. */
export function payGate(w: World, f: Fixture): void {
  const home = clubOf(w, f.home), take = takeFrom(home, f.gate);
  if (f.comp !== 'cup') { home.cash += take; home.books.gate += take; return; }
  for (const c of [home, clubOf(w, f.away)]) { const half = Math.round(take / 2); c.cash += half; c.books.cupGate += half; }
}

// ── Prizes ──────────────────────────────────────────────────────────────────

/** For getting through each round of the cup, the last for winning it. */
const CUP_PRIZE = [180, 350, 700, 1500, 4000];
export const cupPrize = (round: number): number => CUP_PRIZE[round] ?? 90;
/** Everything still to be won by somebody who has this round to play. */
export const cupLeft = (round: number): number => { let t = 0; for (let r = round; r <= FINAL; r++) t += cupPrize(r); return t; };
/** For finishing in this place. */
export const leaguePrize = (div: 0 | 1, at: number, clubs = 16): number => Math.round((div === 0 ? 6200 : 1900) * (1.25 - ((at - 1) / (clubs - 1)) * 0.85));

// ── Reading the books ───────────────────────────────────────────────────────

/** Everything earned and spent on running the club. Buying and selling players is kept apart. */
export const earned = (b: Books): number => b.gate + b.cupGate + b.tv + b.sponsors + b.prize + b.league;
export const spent = (b: Books): number => b.wages + b.staff + b.upkeep - b.other;
export const result = (b: Books): number => earned(b) - spent(b);

/** The books as they should look when this season is over, if nobody else is bought or sold, no more cup rounds are won and we finish `at`. */
export interface Outlook { books: Books; cash: number; at: number; /** it is too early to go by the table, so this is what the board asked for */ asked: boolean }
export function outlook(w: World): Outlook {
  const c = clubOf(w, w.me), b: Books = { ...c.books }, day = w.calendar[w.md], last = w.calendar[w.calendar.length - 1]!;
  const weeks = day ? (last.day + 7 - day.day) / 7 : 0, asked = w.md < 6, at = asked ? w.board.target : place(w, c.id);
  for (const f of w.fixtures) if (!f.score && f.comp !== 'cup' && f.home === c.id) b.gate += takeFrom(c, crowdAt(w, f));
  b.tv += weeks * tvWeek(c.div, c.rep); b.sponsors += weeks * sponsorWeek(c.div, c.rep); b.upkeep += weeks * upkeepWeek(c.div, c.seats, homeOf(c).added);
  b.wages += weeks * playerWages(w, c); b.staff += weeks * staffWages(w); b.league = leaguePrize(c.div, at, w.clubs.filter((x) => x.div === c.div).length);
  return { books: b, cash: c.cash + result(b) - result(c.books), at, asked };
}
/** My club's balance as the season goes by, for the chart. */
export function noteBalance(w: World, fresh = false): void {
  const c = w.clubs.find((x) => x.id === w.me);
  if (!c) return;
  w.balance = [...(fresh ? [] : (w.balance ?? []).filter((x) => x.md !== w.md)), { md: w.md, cash: c.cash }];
}
