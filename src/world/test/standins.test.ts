import { expect, it } from 'vitest';
import { clubOf, pickBench, pickEleven, squadOf, trade } from '../brains.ts';
import type { Club, World } from '../types.ts';
import { closeMatchday, openMatchday } from '../week.ts';
import { createWorld, takeCharge } from '../world.ts';

/** My side as I picked it, with my match next. */
function mine(): { w: World; c: Club; xi: string[]; bench: string[] } {
  const w = createWorld('stand-ins', 'Tester'); takeCharge(w, w.clubs[4]!.id);
  const c = clubOf(w, w.me), sq = squadOf(w, c);
  c.xi = pickEleven(sq, c.tactic.slots); c.bench = pickBench(sq, c.xi);
  // somebody I would not have been given
  trade(c, c.xi[7]!, c.bench[5]!);
  return { w, c, xi: [...c.xi], bench: [...c.bench] };
}

it('plays the side I picked when everybody can play', () => {
  const { w, c, xi, bench } = mine(), d = openMatchday(w), s = d.setups.find((x) => x.id === d.mine!.id)!.setup, t = s.home.id === w.me ? s.home : s.away;
  expect(t.xi.map((p) => p.id)).toEqual(xi); expect(t.bench.map((p) => p.id)).toEqual(bench);
  closeMatchday(w, []);
  expect([c.xi, c.bench]).toEqual([xi, bench]); expect(w.standIns).toBeNull();
});

it('fills in for a man who cannot play, and gives him his place back', () => {
  const { w, c, xi, bench } = mine(), out = xi[7]!, off = bench[2]!;
  w.players[out]!.ban = 1; w.players[off]!.injury = 2;
  // gone back to the office and in again: the same answer, and still on record
  for (let i = 0; i < 2; i++) {
    openMatchday(w);
    expect(c.xi).not.toContain(out); expect(c.bench).not.toContain(off);
    expect(c.xi.filter((id, k) => id !== xi[k])).toHaveLength(1); expect(new Set([...c.xi, ...c.bench]).size).toBe(20);
    expect(w.standIns!.subs).toEqual([{ slot: 7, out, on: c.xi[7] }]); expect(w.standIns!.bench).toEqual(bench);
  }
  closeMatchday(w, []);
  expect([c.xi, c.bench]).toEqual([xi, bench]);
});

it('keeps what I changed myself after the gaps were filled', () => {
  const { w, c, xi } = mine(), [a, b] = [xi[7]!, xi[9]!];
  w.players[a]!.ban = 1; w.players[b]!.ban = 1;
  openMatchday(w);
  const own = c.bench.find((id) => w.players[id]!.pos[0] !== 'GK')!, stood = c.xi[7]!;
  trade(c, stood, own);
  closeMatchday(w, []);
  expect(c.xi[7]).toBe(own); expect(c.xi[9]).toBe(b); expect(c.xi).not.toContain(a);
  expect(c.bench).toContain(stood); expect(new Set([...c.xi, ...c.bench]).size).toBe(c.xi.length + c.bench.length);
});

it('leaves the stand-in there when the man he replaced has left', () => {
  const { w, c, xi } = mine(), out = xi[7]!;
  w.players[out]!.ban = 1;
  openMatchday(w);
  const on = c.xi[7]!;
  c.squad = c.squad.filter((id) => id !== out);
  closeMatchday(w, []);
  expect(c.xi[7]).toBe(on);
});
