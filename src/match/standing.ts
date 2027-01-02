import type { Side } from '../engine/types.ts';
import type { Man, Sample } from './live.ts';

/**
 * Who stands in each place of the tactics just now, in the order of the places. Null where nobody does, because a
 * man was sent off. It is not always the order the men are listed in: when the keeper goes, somebody else goes in goal.
 */
export function standing(s: Sample, side: Side): Array<Man | null> {
  const at = new Array<Man | null>(11).fill(null);
  for (const m of s.men.slice(side * 11, side * 11 + 11)) if (!m.off) at[m.slot] = m;
  return at;
}
