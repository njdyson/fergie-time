import { describe, expect, it } from 'vitest';
import type { EventKind, MatchEvent } from '../../engine/types.ts';
import { choose, momentsOf } from '../moments.ts';

const ev = (t: number, kind: EventKind, side: 0 | 1, id: string, qid = '', x = 50, v = 0, note = ''): MatchEvent => ({ t, kind, side, p: 0, id, q: 0, qid, x, y: 30, x2: 0, y2: 0, v, note });
const texts = (e: MatchEvent[], id = 'a', side: 0 | 1 = 0, gk = false): string[] => momentsOf(e, id, side, gk, true).map((m) => m.text);

describe('moments', () => {
  it('sees both sides of the same duel', () => {
    const e = [ev(500, 'takeOn', 0, 'a', 'b', 90)];
    expect(momentsOf(e, 'a', 0, false, true)[0]).toMatchObject({ good: true, text: 'Goes past his man' });
    expect(momentsOf(e, 'b', 1, false, true)[0]).toMatchObject({ good: false, text: 'Beaten by his man' });
    expect(texts(e, 'c')).toEqual([]);
  });
  it('says what a mistake led to, and shows enough to see it', () => {
    const m = momentsOf([ev(500, 'intercept', 1, 'b', 'a', 20), ev(560, 'shot', 1, 'c'), ev(568, 'goal', 1, 'c')], 'a', 0, false, true)[0]!;
    expect(m).toMatchObject({ good: false, text: 'Gives the ball away, and they score' });
    expect(m.from).toBeLessThan(500); expect(m.to).toBeGreaterThan(568);
  });
  it('knows which end is which after half-time', () => {
    const at = (e: MatchEvent[]): string => texts(e)[0]!;
    expect(at([ev(500, 'tackle', 0, 'a', 'b', 10)])).toBe('Wins it back near his own goal');
    expect(at([ev(400, 'halfTime', 0, ''), ev(500, 'tackle', 0, 'a', 'b', 10)])).toBe('Wins the ball');
  });
  it('blames a keeper only for goals against him', () => {
    expect(texts([ev(500, 'goal', 1, 'z', '', 100, 0.05)], 'k', 0, true)).toEqual(['Beaten by a shot he should save']);
    expect(texts([ev(500, 'goal', 0, 'z', '', 100, 0.05)], 'k', 0, true)).toEqual([]);
  });
  it('keeps the most telling, never the same passage twice', () => {
    const all = momentsOf([ev(500, 'takeOn', 0, 'a', 'b', 90), ev(505, 'keyPass', 0, 'a', 'c', 90, 0.4), ev(510, 'goal', 0, 'c', 'a', 100, 0.4), ev(3000, 'tackle', 0, 'a', 'b', 10), ev(5000, 'offside', 0, 'a')], 'a', 0, false, true);
    const good = choose(all, true, 3);
    expect(good.map((m) => m.t)).toHaveLength(2); expect(good[0]!.text).toMatch(/score|goal/);
    expect(choose(all, false, 3)).toEqual([]);
  });
});
