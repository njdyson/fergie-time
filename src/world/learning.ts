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
import { HABITS, type Habit } from '../engine/types.ts';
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

// ── What anybody watching would notice afterwards ───────────────────────────

export interface Taught {
  /** the clearest change of mind in each man, clearest first: did he come to like it more, or less */
  habits: Array<{ id: string; habit: Habit; more: boolean }>;
  /** opponents who got into somebody's head today, or he into theirs */
  duels: Array<{ id: string; foe: string; hard: boolean }>;
}
export type Mind = Pick<Player, 'id' | 'habits' | 'foes'>;
export const mindOf = (p: Player): Mind => ({ id: p.id, habits: [...p.habits], foes: { ...(p.foes ?? {}) } });

/** Set a squad beside what it was before the match: one lesson a man, and not the same lesson four times. */
export function taughtBy(was: Mind[], now: Player[], played: ReadonlySet<string>): Taught {
  const old = new Map(was.map((p) => [p.id, p])), men = now.filter((p) => played.has(p.id) && old.has(p.id));
  // everybody plays simple passes and holds on to it, so a change there says less
  const tell = (x: { habit: Habit; d: number }): number => Math.abs(x.d) * (x.habit === 'short' || x.habit === 'hold' ? 0.45 : 1);
  const all = men.flatMap((p) => HABITS.map((habit, i) => ({ id: p.id, habit, d: p.habits[i]! - old.get(p.id)!.habits[i]! }))).filter((x) => Math.abs(x.d) > 0.018).sort((a, b) => tell(b) - tell(a));
  const seen = new Set<string>(), habits = all.filter((x) => !seen.has(x.id) && !seen.has(x.habit) && !!seen.add(x.id) && !!seen.add(x.habit)).slice(0, 4).map((x) => ({ id: x.id, habit: x.habit, more: x.d > 0 }));
  const duels = men.flatMap((p) => Object.entries(p.foes ?? {}).filter(([q, v]) => Math.abs(v) > 0.34 && Math.abs(v) > Math.abs(old.get(p.id)!.foes?.[q] ?? 0) + 0.05).map(([foe, v]) => ({ id: p.id, foe, v }))).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 3).map((x) => ({ id: x.id, foe: x.foe, hard: x.v > 0 }));
  return { habits, duels };
}
