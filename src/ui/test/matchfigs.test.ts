import { describe, expect, it } from 'vitest';
import { labMatch, labTeam } from '../../../lab/setup.ts';
import { LiveMatch } from '../../match/live.ts';
import { Tape } from '../../match/tape.ts';
import { passesOf } from '../../match/hisday.ts';
import { FIGURES, menOf, placeIn, sideOf, write, type Family, type Of } from '../matchfigs.ts';

describe('the figures after a match', () => {
  const tape = new Tape(), out = new LiveMatch(labMatch('figs', labTeam('fa', 0.7, '4-3-3'), labTeam('fb', 0.55, '4-4-2'))).play((c) => tape.add(c)), r = out.report, men = menOf(r, null);
  const fig = (k: Family, name: string, x: Of): number | null => FIGURES[k].find((f) => f[0] === name)![1](x);

  it('add up to the match for each side', () => {
    for (const s of [0, 1] as const) {
      const t = sideOf(men, s), own = men.filter((m) => m.l.side === s);
      expect(fig('goal', 'Goals', t)).toBe(r.goals.filter((g) => g.side === s && !g.own).length);
      expect(fig('goal', 'Shots', t)).toBe(r.shots.filter((x) => x.side === s).length);
      expect(fig('goal', 'Expected goals', t)).toBeCloseTo(r.xg[s], 1);
      // adding up must not change what it adds up
      expect(sideOf(men, s)).toEqual(t);
      expect(fig('run', 'Fastest', t)).toBe(Math.max(...own.map((m) => fig('run', 'Fastest', m)!)));
    }
  });
  it('say the same about passing with the film and without it', () => {
    const filmed = menOf({ ...r, lines: r.lines.map(({ way: _, ...l }) => l) }, passesOf(tape));
    men.forEach((m, i) => { for (const n of ['Forward passes', '30m or more']) expect(fig('pass', n, m)).toBe(fig('pass', n, filmed[i]!)); if (m.p!.kept) expect(Math.abs(fig('pass', 'Average length', m)! - fig('pass', 'Average length', filmed[i]!)!)).toBeLessThan(0.6); });
  });
  it('rank the best first, whichever way round best is', () => {
    expect(placeIn([1, 2, 3], 3)).toBeGreaterThan(placeIn([1, 2, 3], 1));
    expect(placeIn([1, 2, 3], 3, true)).toBeLessThan(placeIn([1, 2, 3], 1, true));
    expect(write(['', () => 0, (v) => v.toFixed(2)], -0.001)).toBe('0.00'); expect(write(['', () => 0, (v) => v.toFixed(2)], -0.02)).toBe('-0.02');
  });
});
