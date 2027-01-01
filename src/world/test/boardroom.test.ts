import { beforeAll, describe, expect, it } from 'vitest';
import { boardroom, lookBack } from '../boardroom.ts';
import { clubOf } from '../brains.ts';
import { crowdAt, homeOf, takeFrom, ticket, upkeepWeek } from '../money.ts';
import { summarise, createWorld, takeCharge } from '../world.ts';
import type { Club, World } from '../types.ts';

let start: World;
beforeAll(() => {
  start = createWorld('boardroom', 'Tester'); takeCharge(start, start.clubs.find((c) => c.div === 1)!.id);
  // a season on paper: every match drawn in a ground that is three quarters full
  for (const f of start.fixtures) { f.score = [1, 1]; f.gate = Math.round(0.75 * clubOf(start, f.home).seats); }
});
const mine = (w: World): Club => clubOf(w, w.me);
const fill = (w: World, c: Club, k: number): void => { for (const f of w.fixtures) if (f.home === c.id) f.gate = Math.round(k * c.seats); };
/** The summer after it, with my club going up, down or staying put. */
function summer(w: World, move: 'up' | 'down' | '' = ''): void {
  const was = lookBack(w), s = { ...summarise(w), up: [] as string[], down: [] as string[], cup: '' };
  if (move) s[move] = [w.me];
  w.season++; w.inbox = []; boardroom(w, was, s);
}

describe('the board', () => {
  it('leave an ordinary club alone, and say nothing', () => {
    const w = structuredClone(start), c = mine(w), seats = c.seats; c.rep = 0; w.clubs.filter((x) => x.div === 1 && x !== c).forEach((x, i) => { x.rep = 0.01 * i + 0.01; });
    fill(w, c, 0.8); summer(w);
    expect(c.seats).toBe(seats); expect(homeOf(c).price).toBe(1); expect(w.inbox.filter((m) => m.kind === 'board')).toEqual([]);
  });
  it('build on a ground that is always full, pay for it themselves, and write to say so', () => {
    const w = structuredClone(start), c = mine(w), seats = c.seats, cash = c.cash, house = takeFrom(c, seats);
    fill(w, c, 0.97); summer(w);
    expect(c.seats).toBeGreaterThanOrEqual(seats + 1000); expect(c.seats).toBeLessThanOrEqual(1.2 * seats + 500); expect(c.seats % 500).toBe(seats % 500);
    expect(c.cash).toBe(cash); expect(takeFrom(c, c.seats)).toBeGreaterThan(house);
    const post = w.inbox.filter((m) => m.kind === 'board'); expect(post).toHaveLength(1); expect(post[0]!.body).toContain(c.seats.toLocaleString('en-GB'));
    // not again the next summer, however full it is
    const now = c.seats; fill(w, c, 0.99); summer(w); expect(c.seats).toBe(now);
    fill(w, c, 0.99); summer(w); expect(c.seats).toBeGreaterThan(now);
  });
  it('gain from it: more people come than could get in before, and they pay for the upkeep', () => {
    const w = structuredClone(start), c = mine(w), seats = c.seats, f = w.fixtures.find((x) => x.home === c.id && x.comp !== 'cup')!;
    c.form = 'WWWWW'; fill(w, c, 0.97); summer(w);
    expect(crowdAt(w, f, 0.1)).toBeGreaterThan(seats);
    expect(34 * (upkeepWeek(1, c.seats, c.seats - seats) - upkeepWeek(1, seats))).toBeLessThan(0.5 * 15 * takeFrom(c, c.seats - seats));
  });
  it('charge more after promotion and less after relegation', () => {
    const w = structuredClone(start), c = mine(w), before = ticket(c);
    summer(w, 'up'); expect(ticket(c)).toBeCloseTo(1.08 * before, 5); expect(homeOf(c).was).toBe(before); expect(w.inbox.find((m) => m.kind === 'board')!.title).toBe('Ticket prices are going up');
    summer(w, 'down'); expect(ticket(c)).toBeCloseTo(before, 5); expect(w.inbox.find((m) => m.kind === 'board')!.title).toBe('Ticket prices are coming down');
    summer(w, 'down'); expect(homeOf(c).price).toBe(1); expect(w.inbox.filter((m) => m.kind === 'board')).toEqual([]);
  });
  it('keep a few people away by charging more, and never charge the earth or build for ever', () => {
    const w = structuredClone(start), c = mine(w), f = w.fixtures.find((x) => x.home === c.id && x.comp !== 'cup')!, was = crowdAt(w, f);
    c.home = { ...homeOf(c), price: 1.2 }; const dear = crowdAt(w, f); expect(dear).toBeLessThan(was); expect(takeFrom(c, dear)).toBeGreaterThan(was * ticket({ ...c, home: undefined }));
    for (let i = 0; i < 60; i++) { fill(w, c, 1); summer(w, 'up'); }
    expect(homeOf(c).price).toBe(1.4); expect(c.seats).toBe(80000);
  });
  it('go by the same rules at every club', () => {
    const w = structuredClone(start), o = w.clubs.find((c) => c.div === 1 && c.id !== w.me)!, seats = o.seats; fill(w, o, 0.97); summer(w);
    expect(o.seats).toBeGreaterThan(seats); expect(w.inbox.some((m) => m.kind === 'world' && m.club === o.id)).toBe(true);
  });
});
