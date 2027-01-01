/**
 * What the board do about the ground, in the summer. None of it is up to the manager: it follows from how the season went,
 * and he gets a message about it. Every club's board go by the same rules, so a rival who does well grows too.
 *
 * People come back to a ground that was busier than most in its division, and drift away from one that was not (`fans`).
 * When it is nearly always full the board add seats. When the side do well, and after promotion, they put prices up, which
 * keeps a few people away, so a board that has charged too much finds the seats emptying and stops.
 */
import { clamp } from '../engine/pitch.ts';
import { clubOf } from './brains.ts';
import { homeOf, takeFrom, ticket } from './money.ts';
import { news } from './news.ts';
import { table } from './season.ts';
import { LEAGUE_NAMES, type Club, type SeasonSummary, type World } from './types.ts';
import { chairman } from './welcome.ts';

/** How full the ground has to be over a season of league matches before they build, and before they dare to charge more. */
export const FULL = 0.92;
const BUSY = 0.87, QUIET = 0.68;
/** As big as any ground gets, and the most and least that is charged beside what a club of that name would. */
const BIGGEST = 80000, DEAREST = 1.4;
const UP = 1.08, GOOD = 1.05;

/** What the board have in front of them: last season at the gate, and how we did beside what our name promised. */
export interface Year { fill: number; /** the same for the whole division */ usual: number; pos: number; beat: number; ticket: number; house: number }
/** How full a ground was in the league this season. */
export function filled(w: World, c: Club): number {
  const g = w.fixtures.filter((f) => f.home === c.id && f.comp !== 'cup' && f.score);
  return g.length ? g.reduce((s, f) => s + f.gate, 0) / g.length / c.seats : 0;
}
/** Call it before the summer changes anything. */
export function lookBack(w: World): Map<string, Year> {
  const out = new Map<string, Year>();
  for (const div of [0, 1] as const) {
    const t = table(w, div).map((r) => clubOf(w, r.id)), names = [...t].sort((a, b) => b.rep - a.rep), fills = t.map((c) => filled(w, c)), usual = fills.reduce((a, b) => a + b, 0) / t.length;
    t.forEach((c, i) => out.set(c.id, { fill: fills[i]!, usual, pos: i + 1, beat: names.indexOf(c) - i, ticket: ticket(c), house: takeFrom(c, c.seats) }));
  }
  return out;
}

const pounds = (k: number): string => `£${(k * 1000).toFixed(2)}`, big = (k: number): string => (k >= 1000 ? `£${(k / 1000).toFixed(2)}m` : `£${Math.round(k)}k`), n0 = (v: number): string => v.toLocaleString('en-GB');

/** The summer meeting, once everybody is in the division he will play in. */
export function boardroom(w: World, years: Map<string, Year>, s: SeasonSummary): void {
  // the year before a career leaves the grounds as they are
  if (!w.me) return;
  for (const c of w.clubs) {
    const y = years.get(c.id); if (!y) continue;
    const h = { ...homeOf(c) }, up = s.up.includes(c.id), down = s.down.includes(c.id), mine = c.id === w.me, seats = c.seats, price = h.price;
    h.fans = Math.round(clamp((h.fans + 0.15 * (seats - h.fans)) * (1 + 0.6 * (y.fill - y.usual) + (up ? 0.08 : down ? -0.08 : 0)), 0.85 * seats, 1.3 * seats));
    // a stand, now and then
    if (y.fill >= FULL && h.fans >= 1.04 * seats && !down && w.season - (h.built ?? -9) >= 2 && seats < BIGGEST) {
      const more = Math.min(BIGGEST - seats, Math.max(1000, Math.round((seats * clamp(0.08 + 0.5 * (h.fans / seats - 1), 0.08, 0.2)) / 500) * 500));
      c.seats += more; h.added += more; h.built = w.season; h.last = more;
      // and with it come people who could never get a ticket
      h.fans = Math.max(h.fans, c.seats);
    }
    const grew = c.seats > seats, well = y.pos <= 3 || y.beat >= 4 || s.cup === c.id;
    if (up) h.price *= UP;
    else if (down) h.price /= UP;
    else if (y.fill < QUIET && h.price > 1) h.price /= GOOD;
    else if (well && !grew && y.fill >= BUSY && w.season - (h.moved ?? -9) >= 2) h.price *= GOOD;
    h.price = Math.round(clamp(h.price, 1, DEAREST) * 1000) / 1000;
    if (h.price !== price) { h.moved = w.season; h.was = y.ticket; }
    c.home = h;
    if (!mine) { if (grew && c.div === clubOf(w, w.me).div) news(w, 'world', `${c.name} make their ground bigger`, `${c.ground} now holds ${n0(c.seats)}.`, { club: c.id }); continue; }
    // one message, whatever they decided
    const house = `A full house is now worth ${big(takeFrom(c, c.seats))}, ${takeFrom(c, c.seats) > y.house ? 'up' : 'down'} from ${big(y.house)}.`, by = `${chairman(w, c)}, our chairman, writes:`;
    const built = `We sold ${Math.round(100 * y.fill)}% of our seats last season, so we have added ${n0(c.seats - seats)} more. ${c.ground} now holds ${n0(c.seats)}. The board are paying for it, so your transfer money is not touched.`;
    const cost = `the average ticket goes from ${pounds(y.ticket)} to ${pounds(ticket(c))}`;
    const away = grew ? '' : ' A few people may stay away, but we should still take more.';
    const why = up ? `Now that we are in the ${LEAGUE_NAMES[0]}, ${cost}.${away}` : h.price > price ? `After the season you gave us, ${cost}.${away}` : down ? `Now that we are in the ${LEAGUE_NAMES[1]}, ${cost}.` : `There were too many empty seats last season, so ${cost}.`;
    if (grew) news(w, 'board', 'We are making the ground bigger', `${by} ${built} ${h.price !== price ? `${why} ` : ''}${house}`);
    else if (h.price !== price) news(w, 'board', h.price > price ? 'Ticket prices are going up' : 'Ticket prices are coming down', `${by} ${why} ${house}`);
  }
}
