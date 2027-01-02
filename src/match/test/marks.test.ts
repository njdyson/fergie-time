import { expect, it } from 'vitest';
import type { MatchEvent } from '../../engine/types.ts';
import { marksOf, spread } from '../marks.ts';

const ev = (t: number, kind: MatchEvent['kind'], o: Partial<MatchEvent> = {}): MatchEvent => ({ t, kind, side: 0, id: 'a', v: 0, note: '', ...o }) as MatchEvent;
const kinds = (es: MatchEvent[]): string[] => marksOf(es, () => 'x').map((m) => m.kind);

it('marks a penalty only when it was missed', () => {
  expect(kinds([ev(10, 'penalty'), ev(100, 'shot', { note: 'pen' }), ev(106, 'goal')])).toEqual(['goal']);
  expect(kinds([ev(100, 'shot', { note: 'pen' }), ev(106, 'save')])).toEqual(['penMiss']);
  expect(kinds([ev(100, 'shot', { note: 'pen' }), ev(106, 'post')])).toEqual(['penMiss']);
  // saved, and put away at the second attempt
  expect(kinds([ev(100, 'shot', { note: 'pen' }), ev(106, 'save'), ev(115, 'shot'), ev(118, 'goal')])).toEqual(['penMiss', 'goal']);
});
it('leaves out what nobody would look for', () => {
  expect(kinds([ev(5, 'shot'), ev(9, 'post'), ev(12, 'goal'), ev(50, 'shot'), ev(54, 'post'), ev(90, 'foul'), ev(95, 'injury', { v: 0.3 }), ev(99, 'injury', { v: 0.8 })])).toEqual(['goal', 'post', 'injury']);
  expect(marksOf([ev(5, 'red', { v: 1 }), ev(9, 'red')], () => 'x').map((m) => m.second)).toEqual([true, undefined]);
});
it('keeps pictures apart, in order and on the bar', () => {
  expect(spread([10, 100, 200], 20, 300)).toEqual([10, 100, 200]);
  expect(spread([100, 104], 20, 300)).toEqual([92, 112]);
  for (const at of [[0, 1, 2, 3], [298, 299, 300], [50, 60, 75, 76, 200, 210], Array.from({ length: 40 }, (_, i) => i * 7)]) {
    const xs = spread(at, 20, 300), gap = Math.min(20, 300 / (at.length - 1));
    xs.forEach((x, i) => { expect(x).toBeGreaterThanOrEqual(-1e-6); expect(x).toBeLessThanOrEqual(300 + 1e-6); if (i) expect(x - xs[i - 1]!).toBeGreaterThanOrEqual(gap - 1e-6); });
  }
});
