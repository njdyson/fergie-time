import { expect, it } from 'vitest';
import { clubOf, planFor, selectSide, setupFor } from '../brains.ts';
import { createWorld, takeCharge } from '../world.ts';

it("keeps a plan for the day out of my own tactics, and for that match only", () => {
  const w = createWorld('today', 'Tester'); takeCharge(w, w.clubs[4]!.id);
  for (const c of w.clubs) selectSide(w, c);
  const me = clubOf(w, w.me), [f, next] = w.fixtures.filter((x) => x.home === w.me), press = me.tactic.press, hunt = press > 0.5 ? 0.1 : 0.9;
  const out = (x: typeof f, usual = false) => setupFor(w, x!, usual).home.tactic;
  w.forToday = { season: w.season, fixture: f!.id, name: 'Go and hunt them', tactic: { ...structuredClone(me.tactic), press: hunt }, usual: structuredClone(me.tactic) };
  expect(out(f).press).toBe(hunt); expect(out(f, true).press).toBe(press); expect(out(next).press).toBe(press); expect(me.tactic.press).toBe(press);
  // a new role for somebody leaves it on
  me.tactic.slots[3]!.x += 0.01;
  expect(out(f).press).toBe(hunt); expect(out(f).slots).toEqual(me.tactic.slots);
  // changing how we play calls it off
  me.tactic.tempo = me.tactic.tempo > 0.5 ? 0.3 : 0.7;
  expect(planFor(w, f!)).toBeNull(); expect(out(f).press).toBe(press);
});
