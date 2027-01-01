import { expect, it } from 'vitest';
import { makeRng } from '../../engine/rng.ts';
import { createWorld } from '../world.ts';
import { squadOf } from '../brains.ts';
import { shirt } from '../clubs.ts';
import { giveShirt } from '../shirts.ts';

const w = createWorld('shirts', 'Test'), c = w.clubs[0]!, sq = squadOf(w, c), nums = (): number[] => sq.map((p) => p.num);

it('gives everybody in a squad his own number, picked or not', () => {
  for (const k of w.clubs) { const ns = squadOf(w, k).map((p) => p.num); expect(new Set(ns).size).toBe(ns.length); expect(Math.min(...ns)).toBeGreaterThan(0); }
});
it('moves a man to a free number, and swaps him with whoever has it', () => {
  const [a, b] = sq as [typeof sq[0], typeof sq[0]], was = b.num;
  expect(giveShirt(w, c, a.id, 77)).toBeNull(); expect(a.num).toBe(77);
  expect(giveShirt(w, c, a.id, was)).toBe(b); expect([a.num, b.num]).toEqual([was, 77]);
  expect(new Set(nums()).size).toBe(sq.length);
});
it('refuses numbers that do not fit on a shirt, and men of other clubs', () => {
  const was = nums();
  for (const n of [0, 100, 4.5, NaN]) giveShirt(w, c, sq[0]!.id, n);
  giveShirt(w, c, squadOf(w, w.clubs[1]!)[0]!.id, 50);
  expect(nums()).toEqual(was);
});
it('still finds a number for a new man when all the usual ones are taken', () => {
  expect(shirt(makeRng('x'), 'ST', new Set(Array.from({ length: 50 }, (_, i) => i + 1)))).toBe(51);
});
