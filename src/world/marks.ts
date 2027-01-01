/**
 * What the stopwatch and the bar say. Times and weights from training, kept for
 * each of my players, so that speed, endurance and strength can be measured and
 * not guessed at. Nobody is at his best every day, so one reading is a hint and
 * the average of several is worth more.
 */
import type { Work } from './ground.ts';
import type { Player } from './player.ts';

/** race: seconds for 10 and for 30 metres. run: seconds he kept his pace up for, and metres covered. gym: kilos. */
export type Test = 'race' | 'run' | 'gym';
/** Each reading starts with when it was: a hundred times the season, plus the matchday. */
export type Marks = Partial<Record<Test, number[][]>>;
/** Readings kept for each man. */
const KEEP = 12;
/** How many of the latest go into his average. */
export const LATEST = 6;
/** Readings before an average says much. */
export const ENOUGH = 3;

export function keepMarks(p: Player, work: Work, when: number, marks: number[]): void {
  if (work !== 'race' && work !== 'run' && work !== 'gym') return;
  const all = ((p.marks ??= {})[work] ??= []);
  all.push([when, ...marks]);
  if (all.length > KEEP) all.splice(0, all.length - KEEP);
}
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

export interface Reading { p: Player; n: number; /** average of the latest, figure by figure */ usual: number[]; last: number[]; /** the latest three against the three before those readings began, once there are enough */ change: number[] | null }
/** Everybody who has been measured at this. */
export function readings(men: Player[], k: Test): Reading[] {
  return men.flatMap((p) => {
    const all = p.marks?.[k] ?? [];
    if (!all.length) return [];
    const wide = all[0]!.length - 1, of = (xs: number[][]): number[] => Array.from({ length: wide }, (_, i) => mean(xs.map((x) => x[i + 1]!)));
    const now = of(all.slice(-3)), then = of(all.slice(0, 3));
    return [{ p, n: all.length, usual: of(all.slice(-LATEST)), last: all.at(-1)!.slice(1), change: all.length >= 6 ? now.map((v, i) => v - then[i]!) : null }];
  });
}
