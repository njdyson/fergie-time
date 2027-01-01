import { expect, it } from 'vitest';
import { clubOf, selectSide, trade } from '../brains.ts';
import { createWorld, takeCharge } from '../world.ts';

it('changes the men and leaves the system alone', () => {
  const w = createWorld('trade', 'Tester'); takeCharge(w, w.clubs[4]!.id);
  const c = clubOf(w, w.me); selectSide(w, c);
  const before = structuredClone(c.tactic), [a, b] = [c.xi[9]!, c.bench[3]!], spare = c.squad.find((id) => !c.xi.includes(id) && !c.bench.includes(id))!;
  trade(c, a, b);
  expect(c.xi[9]).toBe(b); expect(c.bench[3]).toBe(a);
  trade(c, spare, a);
  expect(c.bench[3]).toBe(spare); expect([...c.xi, ...c.bench]).not.toContain(a);
  trade(c, c.xi[1]!, c.xi[4]!);
  expect(new Set([...c.xi, ...c.bench]).size).toBe(c.xi.length + c.bench.length);
  expect(c.tactic).toEqual(before);
});
