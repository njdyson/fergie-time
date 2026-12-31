/**
 * What a man in the stand with a stopwatch would write down: how fast, how
 * often up and back, and whether it was still true in the last half hour.
 * It only looks. The engine does not know it is being watched.
 */
import type { MatchState } from '../engine/types.ts';
import { fx, hyp } from '../engine/pitch.ts';

export interface Legs {
  /** fastest he was seen to move, metres a second */
  top: number;
  /** journeys from his own half to the final third, and from there back again */
  up: number; back: number;
  /** minutes, metres sprinted and journeys (both ways) before the 65th minute, then after it */
  m0: number; s0: number; j0: number;
  m1: number; s1: number; j1: number;
  /** freshness when he came on, and now */
  e0: number; e1: number;
}
interface Note extends Legs { at: -1 | 0 | 1; sprint: number }
export type Notes = Record<string, Note>;

/** Metres from his own goal line: this deep is back, this high is up. */
const DEEP = 45, HIGH = 70;
export const LATE = 65;

/** Call after every tick. It looks up once a second. Notes are plain data, so they can be copied and rewound with the match. */
export function watch(S: MatchState, N: Notes): void {
  if (S.tick % 10 !== 0) return;
  const late = S.half === 2 && S.clock > (LATE - 45) * 60;
  for (const p of S.P) {
    if (p.off) continue;
    const n = (N[p.id] ??= { top: 0, up: 0, back: 0, m0: 0, s0: 0, j0: 0, m1: 0, s1: 0, j1: 0, e0: p.energy, e1: p.energy, at: 0, sprint: 0 });
    n.top = Math.max(n.top, hyp(p.vx, p.vy));
    n.e1 = p.energy;
    const x = fx(S, p.side, p.x), was = n.at;
    if (x < DEEP) n.at = -1; else if (x > HIGH) n.at = 1;
    // `at` keeps the last end he reached, so crossing the middle counts only when he arrives
    const j = was !== 0 && n.at !== was ? 1 : 0;
    if (j) { if (n.at === 1) n.up++; else n.back++; }
    const ran = p.st.sprint - n.sprint;
    n.sprint = p.st.sprint;
    if (late) { n.m1 += 1 / 60; n.s1 += ran; n.j1 += j; } else { n.m0 += 1 / 60; n.s0 += ran; n.j0 += j; }
  }
}
const r1 = (v: number): number => Math.round(v * 10) / 10, r2 = (v: number): number => Math.round(v * 100) / 100;
export const legsOf = (n: Note): Legs => ({ top: r2(n.top), up: n.up, back: n.back, m0: r1(n.m0), s0: Math.round(n.s0), j0: n.j0, m1: r1(n.m1), s1: Math.round(n.s1), j1: n.j1, e0: r2(n.e0), e1: r2(n.e1) });
