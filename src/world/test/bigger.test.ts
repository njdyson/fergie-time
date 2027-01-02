import { beforeAll, describe, expect, it } from 'vitest';
import { dice } from '../../../lab/dice.ts';
import { clubOf, selectSide, squadOf } from '../brains.ts';
import { landGround } from '../growing.ts';
import { earned, result } from '../money.ts';
import { cupRound, early, FINAL, FULL, makeCalendar, roundOn, sizeOf, SMALL, table, winnerOf } from '../season.ts';
import { closeMatchday, openMatchday } from '../week.ts';
import { goal } from '../welcome.ts';
import { createWorld, nextSeason, takeCharge } from '../world.ts';
import type { World } from '../types.ts';

// Forty-four clubs: twenty and twenty-four. Matches are decided by dice.
let start: World, over: World;
beforeAll(() => {
  const play = dice('bigger'); start = createWorld('bigger', 'Tester', FULL); takeCharge(start, start.clubs.find((c) => c.div === 1)!.id);
  over = structuredClone(start);
  while (over.md < over.calendar.length) {
    selectSide(over, clubOf(over, over.me));
    const d = openMatchday(over); closeMatchday(over, d.setups.map((x) => ({ id: x.id, report: play(x.setup) }))); landGround(over, []); over.state = 'playing'; over.board.confidence = 50;
  }
}, 60_000);

describe('a career with forty-four clubs', () => {
  it('begins with twenty and twenty-four, all different', () => {
    expect(sizeOf(start.clubs)).toEqual([20, 24]);
    for (const k of ['id', 'name', 'short', 'nick', 'ground'] as const) expect(new Set(start.clubs.map((c) => c[k])).size, k).toBe(44);
  });
  it('plays everybody home and away, and nobody twice in a day', () => {
    for (const [d, n] of [[0, 20], [1, 24]] as const) {
      const t = table(over, d), fs = over.fixtures.filter((f) => f.comp === `l${d}`); expect(t).toHaveLength(n); expect(t.every((r) => r.p === 2 * (n - 1))).toBe(true);
      expect(new Set(fs.map((f) => `${f.home}-${f.away}`)).size).toBe(n * (n - 1));
      for (const f of fs) expect(roundOn(over.calendar[f.md]!, d)).toBe(f.round);
    }
    for (const day of over.calendar) { const ids = over.fixtures.filter((f) => f.md === day.md).flatMap((f) => [f.home, f.away]); expect(ids.length).toBeGreaterThan(0); expect(new Set(ids).size).toBe(ids.length); }
  });
  it('sends only the Second Division into the preliminary round, and finds one winner', () => {
    const ties = (r: number): World['fixtures'] => over.fixtures.filter((f) => f.comp === 'cup' && f.round === r), first = ties(-1);
    expect([-1, 0, 1, 2, 3, FINAL].map((r) => ties(r).length)).toEqual([12, 16, 8, 4, 2, 1]);
    expect(first.flatMap((f) => [f.home, f.away]).every((id) => clubOf(over, id).div === 1)).toBe(true); expect(cupRound(-1)).toBe('Preliminary round');
    const next = new Set(ties(0).flatMap((f) => [f.home, f.away])); expect(first.every((f) => next.has(winnerOf(f)!))).toBe(true); expect(over.clubs.filter((c) => c.div === 0).every((c) => next.has(c.id))).toBe(true);
  });
  it('goes into another season the same size', () => {
    const w = structuredClone(over); nextSeason(w);
    expect(sizeOf(w.clubs)).toEqual([20, 24]); expect(w.calendar).toEqual(start.calendar); expect(w.summary!.up).toHaveLength(3); expect(w.clubs.every((c) => c.id === w.me || squadOf(w, c).length >= 18)).toBe(true);
    expect(w.clubs.every((c) => c.rep >= 0.05 && c.rep <= 1)).toBe(true);
  });
  it('lets an ordinary club about pay its way', () => {
    for (const d of [0, 1] as const) { const cs = over.clubs.filter((c) => c.div === d), share = cs.reduce((s, c) => s + result(c.books), 0) / cs.reduce((s, c) => s + earned(c.books), 0); expect(share).toBeGreaterThan(-0.06); expect(share).toBeLessThan(0.12); }
  });
  it('asks for places that fit the division', () => {
    for (const d of [0, 1] as const) {
      const cs = start.clubs.filter((c) => c.div === d).sort((a, b) => b.rep - a.rep), at = cs.map((c) => goal(start, c).target);
      expect(at).toEqual([...at].sort((a, b) => a - b)); expect(at[0]).toBe(1); expect(at[at.length - 1]).toBe(d ? 22 : 17);
    }
  });
});

describe('the calendar', () => {
  it('has a day for everything, in order, and the same summer whatever the size', () => {
    for (const s of [SMALL, FULL]) { const c = makeCalendar(s); expect(c.every((d, i) => d.md === i && (!i || d.day > c[i - 1]!.day))).toBe(true); expect(c[c.length - 1]!.day).toBeLessThan(300); expect(c.filter((d) => d.kind === 'cup').at(-1)!.round).toBe(FINAL); }
  });
  it('is what it always was with thirty-two clubs', () => {
    const c = makeCalendar(SMALL); expect(c).toHaveLength(35); expect(c[4]).toEqual({ md: 4, kind: 'cup', round: 0, day: 25, label: 'First round' }); expect(c[34]).toEqual({ md: 34, kind: 'league', round: 29, day: 231, label: 'Round 30' });
    expect(early(createWorld('small', 'T').clubs)).toEqual([]);
  });
  it('does not know other sizes', () => { expect(() => makeCalendar([18, 20])).toThrow(); });
});
