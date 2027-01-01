import { describe, expect, it } from 'vitest';
import { FIGS } from '../../world/numbers.ts';
import { EXPLAIN, trust } from '../explain.ts';

describe('explaining the figures', () => {
  it('has a line for every figure, and none for figures that are gone', () => { expect(Object.keys(EXPLAIN).sort()).toEqual(FIGS.map((f) => f.key).sort()); });
  it('warns about a figure that is mostly luck, and says nothing when it cannot tell', () => { expect(trust(0)).toContain('next to nothing'); expect(trust(0.9)).toContain('90%'); expect(trust(null)).toBe(''); });
});
