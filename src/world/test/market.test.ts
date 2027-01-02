import { expect, it } from 'vitest';
import { clubOf, levelOf, selectSide, squadOf } from '../brains.ts';
import { marketWeek, summerWindow, windowOpen } from '../market.ts';
import { rate } from '../player.ts';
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

it('sees rivals shop for the positions that need it, and nobody left short of men or money', () => {
  const w = createWorld('window', 'Tester'), side = (): number[] => w.clubs.map((c) => { selectSide(w, c); return c.xi.reduce((s, id, i) => s + rate(w.players[id]!, c.tactic.slots[i]!.pos), 0) / 11; }), before = side(), home = new Map(w.clubs.flatMap((c) => c.squad.map((id) => [id, c.id] as const)));
  for (; windowOpen(w); w.md++) marketWeek(w);
  const after = side(), moved = w.clubs.flatMap((c) => c.squad.filter((id) => home.get(id) !== c.id)).length;
  expect(moved).toBeGreaterThan(w.clubs.length);
  expect(moved).toBeLessThan(5 * w.clubs.length);
  expect(after.reduce((a, b) => a + b, 0)).toBeGreaterThan(before.reduce((a, b) => a + b, 0));
  for (const c of w.clubs) { expect(c.squad.length).toBeGreaterThanOrEqual(19); expect(c.squad.length).toBeLessThanOrEqual(28); expect(c.cash).toBeGreaterThanOrEqual(0); }
});
it('leaves my players alone in the summer', () => {
  const w = createWorld('away', 'Tester'); takeCharge(w, w.clubs[10]!.id);
  const c = clubOf(w, w.me), squad = [...c.squad], cash = c.cash, level = levelOf(w, c), others = w.clubs.filter((x) => x !== c).map((x) => x.squad.join());
  summerWindow(w);
  expect([c.squad, c.cash, levelOf(w, c), w.offers]).toEqual([squad, cash, level, []]);
  expect(w.clubs.filter((x) => x !== c).map((x) => x.squad.join())).not.toEqual(others);
});
