import { describe, expect, it } from 'vitest';
import { furthest, lineOf } from '../copies.ts';

describe('one career on two devices', () => {
  it('follows the other device when nothing has been done here since', () => { expect(furthest({ savedAt: 10, base: 10 }, 20)).toBe('there'); });
  it('stays here when the server has not caught up, or has nothing', () => {
    expect(furthest({ savedAt: 30, base: 10, tried: [20, 30] }, 10)).toBe('here');
    expect(furthest({ savedAt: 30, base: 10, tried: [20, 30] }, 30)).toBe('here');
    expect(furthest({ savedAt: 30, base: null }, undefined)).toBe('here');
  });
  it('knows its own save when the answer to it was lost', () => { expect(furthest({ savedAt: 30, base: 10, tried: [20, 30] }, 20)).toBe('here'); });
  it('asks when both have gone on', () => { expect(furthest({ savedAt: 30, base: 10, tried: [30] }, 25)).toBe('both'); });
  it('does not guess about careers kept before this was noted', () => {
    const old = lineOf({ savedAt: 30 });
    expect(furthest(old, 30)).toBe('here'); expect(furthest(old, 20)).toBe('here'); expect(furthest(old, 40)).toBe('both');
    // carried on here since: what the server had then may go, what came after may not
    const on = lineOf({ ...old, savedAt: 50, tried: [50] });
    expect(furthest(on, 20)).toBe('here'); expect(furthest(on, 40)).toBe('both');
  });
});
