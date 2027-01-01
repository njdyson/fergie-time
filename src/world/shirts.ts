/** Squad numbers. They are only for telling men apart: nothing a player does or feels depends on his. */
import { squadOf } from './brains.ts';
import type { Player } from './player.ts';
import type { Club, World } from './types.ts';

export const TOP_SHIRT = 99;
/** Give him a number, as often as you like. If a team-mate has it, the two of them swap, and he is returned. */
export function giveShirt(w: World, c: Club, id: string, n: number): Player | null {
  const sq = squadOf(w, c), p = sq.find((q) => q.id === id);
  if (!p || p.num === n || !Number.isInteger(n) || n < 1 || n > TOP_SHIRT) return null;
  const had = sq.find((q) => q.num === n) ?? null;
  if (had) had.num = p.num;
  p.num = n;
  return had;
}
