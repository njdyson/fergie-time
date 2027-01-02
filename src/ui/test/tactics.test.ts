import { describe, expect, it, vi } from 'vitest';
import { makeTactic } from '../../engine/roles.ts';

// the store wants a browser, and a board with nobody named on it never asks it anything
vi.mock('../store.ts', () => ({ W: () => null }));
const { moveSlot } = await import('../tactics.tsx');

const tactic = (f: string) => { const t = makeTactic(f); return { t, of: (pos: string) => t.slots.findIndex((s) => s.pos === pos) }; };

describe('moving men on the board', () => {
  it('keeps three at the back', () => { const { t, of } = tactic('3-4-3'); expect(moveSlot(t, of('CB'), 0.5, 0.5, undefined)).toContain('at least three'); });
  it('does not count a man who was sent off', () => {
    const { t, of } = tactic('4-4-2'), cb = of('CB'), st = of('ST');
    expect(moveSlot(t, of('LB'), 0.5, 0.5, undefined, (i) => i !== cb)).toContain('at least three');
    expect(moveSlot(t, of('CM'), 0.3, 0.5, undefined, (i) => i !== cb)).toBeNull(); expect(t.name).toBe('4-3-2');
    const u = tactic('4-4-2'); expect(moveSlot(u.t, u.of('CM'), 0.42, 0.5, undefined, (i) => i !== st)).toBeNull(); expect(u.t.name).toBe('4-1-3-1');
  });
  it('still lets the others move when a red card leaves two at the back', () => { const { t, of } = tactic('3-4-3'), cb = of('CB'); expect(moveSlot(t, of('ST'), 0.5, 0.5, undefined, (i) => i !== cb)).toBeNull(); });
});
