/**
 * What a player takes home from a match.
 *
 * In the engine he leans towards whatever went better than he expected. But if
 * the whole league finds that the simple pass works, nobody has learned anything
 * about himself, and over the years everybody would become the same footballer.
 * So what everyone in his position learned today is taken off, and each keeps
 * only the part that was his own.
 */
import { clamp } from '../engine/pitch.ts';
import { HABITS } from '../engine/types.ts';
import type { Player } from './player.ts';
import type { Report } from './report.ts';
import { groupOf, type Group } from './style.ts';

export type Common = Map<Group, number[]>;

/** The lesson of the day for each kind of player, per ninety minutes. */
export function commonLesson(players: Record<string, Player>, reports: readonly Report[]): Common {
  const sum: Common = new Map(), time = new Map<Group, number>();
  for (const rep of reports) for (const l of rep.lines) {
    const p = players[l.id];
    if (!p || l.mins <= 0) continue;
    const g = groupOf(l.pos), s = sum.get(g) ?? HABITS.map(() => 0);
    for (let i = 0; i < s.length; i++) s[i]! += l.hab[i]! - p.habits[i]!;
    sum.set(g, s); time.set(g, (time.get(g) ?? 0) + l.mins / 90);
  }
  // with only a few men to go by, assume less was common
  for (const [g, s] of sum) sum.set(g, s.map((v) => v / (time.get(g)! + 2)));
  return sum;
}

export function takeHome(p: Player, l: Report['lines'][number], common: Common, share = 1): number[] {
  const c = common.get(groupOf(l.pos));
  return p.habits.map((h, i) => Math.round(clamp(h + share * (l.hab[i]! - h - (c ? c[i]! * (l.mins / 90) : 0)), -1, 1) * 1000) / 1000);
}
