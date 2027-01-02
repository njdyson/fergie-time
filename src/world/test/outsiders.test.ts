import { expect, it } from 'vitest';
import { clubOf, squadOf } from '../brains.ts';
import { clubName } from '../elsewhere.ts';
import { answer, asking, bid, clubOfPlayer, marketWeek, playsFor, sign, windowOpen } from '../market.ts';
import { goneAway } from '../outsiders.ts';
import type { World } from '../types.ts';
import { createWorld, takeCharge } from '../world.ts';

const start = (seed: string): World => { const w = createWorld(seed, 'Tester'); takeCharge(w, w.clubs[20]!.id); return w; };
const fresh = (w: World) => Object.values(w.players).filter((p) => p.until !== undefined);

it('has men from outside on the market from the first day, with seasons behind them and a name and face of their own', () => {
  const w = start('fresh'), men = fresh(w);
  expect(men.length).toBeGreaterThan(20);
  expect(men.some((p) => p.away === undefined)).toBe(true);
  for (const p of men) { expect(clubOfPlayer(w, p.id)).toBeNull(); expect(p.face).toBeDefined(); expect(p.lines.every((l) => l.season < w.season)).toBe(true); }
  for (const p of men.filter((x) => x.away)) { expect(asking(w, null, p)).toBeGreaterThan(0); if (p.age > 20) expect(p.lines.at(-1)).toMatchObject({ season: w.season - 1, club: p.away }); expect(playsFor(w, p)).toBe(clubName(w, p.away!)); }
  expect(new Set(Object.values(w.players).map((p) => p.id)).size).toBe(Object.keys(w.players).length);
});
it('brings more every week, and the unsold are gone when the window shuts', () => {
  const w = start('weeks'), first = new Set(fresh(w).map((p) => p.id)), ids = Object.keys(w.players).length;
  marketWeek(w); w.md++;
  expect(fresh(w).some((p) => !first.has(p.id))).toBe(true);
  expect(Object.keys(w.players).length).toBeGreaterThan(ids - 1);
  const away = fresh(w).filter((p) => p.away).map((p) => p.id);
  w.shortlist = [away[0]!];
  while (windowOpen(w)) { marketWeek(w); w.md++; }
  marketWeek(w);
  for (const id of away) expect(!w.players[id] || !!clubOfPlayer(w, id)).toBe(true);
  expect(w.shortlist).toEqual([]);
  // some are already there to be looked at before the next one
  for (let i = 0; i < 3; i++) { w.md++; marketWeek(w); }
  expect(fresh(w).some((p) => p.away)).toBe(true);
});
it('lets me buy one for a fee in the window, and sign a man without a club at any time', () => {
  const w = start('buys'), me = clubOf(w, w.me); me.cash = 90000;
  const p = fresh(w).find((x) => x.away && bid(w, x.id, 90000).ok)!, ask = asking(w, null, p);
  expect(bid(w, p.id, Math.round(ask * 0.3)).ok).toBe(false);
  expect(sign(w, p.id, ask).ok).toBe(true);
  expect(me.squad).toContain(p.id); expect(me.cash).toBe(90000 - ask); expect([p.away, p.until, p.listed]).toEqual([undefined, undefined, false]);
  while (windowOpen(w)) { marketWeek(w); w.md++; }
  marketWeek(w); w.md++; marketWeek(w);
  const sold = fresh(w).find((x) => x.away)!;
  expect(bid(w, sold.id, 90000).say).toBe('The window is closed.');
  const free = fresh(w).filter((x) => !x.away); expect(free.length).toBeGreaterThan(0);
  expect(free.some((x) => bid(w, x.id, 0).ok)).toBe(true);
});
it('has clubs outside bid for men I put up for sale, and takes them off my hands', () => {
  const w = start('sells'), me = clubOf(w, w.me), men = squadOf(w, me).filter((p) => !me.xi.includes(p.id)).slice(0, 6);
  for (const p of men) { p.listed = true; p.joined = 0; }
  for (let i = 0; i < 4; i++) marketWeek(w);
  const o = w.offers.find((x) => !w.clubs.some((c) => c.id === x.from))!, cash = me.cash;
  expect(o).toBeDefined(); expect(clubName(w, o.from)).not.toBe('Another club');
  answer(w, o.id, true);
  expect(me.cash).toBe(cash + o.fee); expect(me.squad).not.toContain(o.player); expect(w.players[o.player]).toBeUndefined();
});
it('leaves nobody looking for a man who has gone', () => {
  const w = start('gone'), p = fresh(w)[0]!;
  w.scouts = [{ player: p.id, weeks: 0, scout: 0 }]; w.shortlist = [p.id];
  goneAway(w, p);
  expect([w.scouts, w.shortlist]).toEqual([[], []]);
});
