import { expect, it } from 'vitest';
import { clubOf, squadOf } from '../brains.ts';
import { marketWeek } from '../market.ts';
import { createWorld, takeCharge } from '../world.ts';

/** Offers in one summer for everybody outside the side, at four clubs. */
function offers(listed: boolean): number {
  let n = 0;
  for (const i of [3, 10, 17, 24]) {
    const w = createWorld('for sale', 'Tester'); takeCharge(w, w.clubs[i]!.id);
    const c = clubOf(w, w.me), spare = squadOf(w, c).filter((p) => !c.xi.includes(p.id));
    for (w.md = 0; w.md < 6; w.md++) { for (const p of spare) p.listed = listed; marketWeek(w); n += w.offers.filter((o) => spare.some((p) => p.id === o.player)).length; w.offers = []; }
  }
  return n;
}
it('brings in buyers for a man who is put up for sale', () => {
  expect(offers(true)).toBeGreaterThan(offers(false) + 4);
});
