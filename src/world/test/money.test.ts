import { beforeAll, describe, expect, it } from 'vitest';
import { clubOf, selectSide, squadOf } from '../brains.ts';
import { crowdAt, earned, leaguePrize, outlook, result, seasonPay, spent } from '../money.ts';
import { asking, oldPrices, sign, tidy } from '../market.ts';
import { landGround } from '../growing.ts';
import { closeMatchday, openMatchday } from '../week.ts';
import { createWorld, nextSeason, takeCharge } from '../world.ts';
import { dice } from '../../../lab/dice.ts';
import type { World } from '../types.ts';

const play = dice('money');
function week(w: World): void {
  selectSide(w, clubOf(w, w.me));
  const d = openMatchday(w); closeMatchday(w, d.setups.map((x) => ({ id: x.id, report: play(x.setup) }))); landGround(w, []);
  w.state = 'playing'; w.board.confidence = 60;
}
let start: World;
beforeAll(() => { start = createWorld('money', 'Tester'); takeCharge(start, start.clubs[24]!.id); });

describe('the books', () => {
  it('account for every pound in the bank, at every club, through a season and the summer', () => {
    const w = structuredClone(start), from = new Map(w.clubs.map((c) => [c.id, c.cash]));
    while (w.md < w.calendar.length) week(w);
    const total = (): void => { for (const c of w.clubs) expect(c.cash, c.name).toBe(from.get(c.id)! + result(c.books) + c.books.sold - c.books.bought); };
    total();
    const me = clubOf(w, w.me), o = outlook(w);
    expect(o.books.league).toBe(leaguePrize(me.div, o.at)); expect(o.cash).toBeCloseTo(me.cash + o.books.league, 5);
    const cash = me.cash; nextSeason(w);
    expect(me.cash).toBe(cash + o.books.league); expect(me.lastBooks!.league).toBe(o.books.league); expect(earned(me.books)).toBe(0); expect(spent(me.books)).toBe(0);
    expect(w.balance).toEqual([{ md: 0, cash: me.cash }]);
  });
  it('say early on about what the season will come to', () => {
    const w = structuredClone(start), me = clubOf(w, w.me); for (let i = 0; i < 8; i++) week(w);
    const o = outlook(w), wages = o.books.wages; while (w.md < w.calendar.length) week(w);
    expect(Math.abs(result(me.books) - (result(o.books) - o.books.league))).toBeLessThan(0.15 * earned(o.books)); expect(me.books.wages / wages).toBeGreaterThan(0.85);
  });
  it('let an ordinary club about pay its way', () => {
    // the year before a career is played first, as it is in the game
    const w = structuredClone(start); for (let s = 0; s < 2; s++) { while (w.md < w.calendar.length) week(w); nextSeason(w); }
    for (const div of [0, 1] as const) { const cs = w.clubs.filter((c) => c.history[c.history.length - 1]!.div === div), share = cs.reduce((s, c) => s + result(c.lastBooks!), 0) / cs.reduce((s, c) => s + earned(c.lastBooks!), 0); expect(share).toBeGreaterThan(-0.06); expect(share).toBeLessThan(0.12); }
  }, 30_000);
  it('make going up pay, and going down hurt, whatever the size of the ground', () => {
    for (const seats of [7500, 12500, 20000, 35000, 50000]) for (const rep of [0.2, 0.5, 0.8]) {
      expect(seasonPay(0, rep + 0.04, seats) + leaguePrize(0, 13) - seasonPay(1, rep, seats) - leaguePrize(1, 1)).toBeGreaterThan(1000);
      expect(seasonPay(1, rep - 0.04, seats) + leaguePrize(1, 3) - seasonPay(0, rep, seats) - leaguePrize(0, 14)).toBeLessThan(-1000);
    }
  });
});
describe('crowds', () => {
  it('follow results and the table', () => {
    const w = structuredClone(start); for (let i = 0; i < 12; i++) week(w);
    const me = clubOf(w, w.me), f = w.fixtures.find((x) => x.home === me.id && !x.score && x.comp !== 'cup')!;
    me.form = 'LLLLL'; const low = crowdAt(w, f); me.form = 'WWWWW'; const high = crowdAt(w, f);
    expect(high).toBeGreaterThan(low + 0.1 * me.seats); expect(high).toBeLessThanOrEqual(me.seats);
  });
});
describe('a career from before prices came down', () => {
  it('gets back what was overpaid, and is only put right once', () => {
    const w = structuredClone(start), me = clubOf(w, w.me), from = w.clubs.find((c) => c.div === 1 && c.id !== me.id)!, p = squadOf(w, from)[8]!;
    delete w.prices; for (const q of Object.values(w.players)) q.value *= 3;
    me.cash = 20000; sign(w, p.id, 9000); p.value = w.players[p.id]!.value * 3;
    me.books = { gate: 0, tv: 0, prize: 0, wages: 0, bought: 9000, sold: 0, other: 0 } as never;
    const cash = me.cash; oldPrices(w);
    expect(me.cash).toBeCloseTo(cash + 6000, -2); expect(me.books.bought).toBeCloseTo(3000, -2); expect(me.books.sponsors).toBe(0);
    const once = JSON.stringify(w); oldPrices(w); expect(JSON.stringify(w)).toBe(once);
  });
  it('never charges for nothing', () => {
    expect(tidy(0)).toBe(10); expect(tidy(1234)).toBe(1250);
    for (const c of start.clubs) for (const p of squadOf(start, c)) expect(asking(start, c, p)).toBeGreaterThan(0);
  });
});
