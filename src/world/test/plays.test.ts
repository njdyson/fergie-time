import { expect, it } from 'vitest';
import type { Pos } from '../../engine/types.ts';
import { playsAt } from '../plays.ts';

const man = (...pos: Pos[]): { pos: Pos[] } => ({ pos });
it('finds men by the side they play on, second positions included', () => {
  for (const x of ['LB', 'LM', 'LW'] as const) { expect(playsAt(man(x), '', 'L')).toBe(x); expect(playsAt(man(x), '', 'R')).toBeUndefined(); }
  for (const x of ['GK', 'CB', 'DM', 'CM', 'AM', 'ST'] as const) for (const s of ['L', 'R'] as const) expect(playsAt(man(x), '', s)).toBeUndefined();
  expect(playsAt(man('CB', 'RB', 'LB'), '', 'L')).toBe('LB');
});
it('wants the side and the position to be one and the same', () => {
  expect(playsAt(man('LB', 'RW'), 'FB', 'R')).toBeUndefined();
  expect(playsAt(man('LB', 'RW'), 'W', 'R')).toBe('RW');
  expect(playsAt(man('LB', 'RW'), '', '')).toBe('LB');
});
