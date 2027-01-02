/** Showing a goal again while the match is still on: when to, and which pictures. Only ever what has already been seen. */
import { cut, type Passage } from './film.ts';
import type { Session } from './session.ts';

/** how much of the move before it, and how long the big letters have the pitch to themselves after it, in ticks */
const MOVE = 75, LETTERS = 34;
/** a goal this long ago was hurried past, and nobody is asking to see it */
const GONE = 200;

export interface Shown { from: number; to: number; view: 'auto' | 'replay'; speed: number }
export interface GoalFilm { p: Passage; shots: Shown[] }

/** The tick of a goal that should be shown now, or 0. */
export function due(s: Session, had: ReadonlySet<number>): number {
  const g = s.flash.peek();
  if (!g || had.has(g.n) || s.hurrying || s.t < g.n || s.t - g.n > GONE) return 0;
  return s.t >= g.n + LETTERS || s.stage !== 'play' ? g.n : 0;
}

/** Any few seconds already played, for getting the stadium ready. */
export const early = (s: Session): Passage => cut({ tape: s.tape, words: [], half: s.half(), ticks: s.tape.n }, { a: 1, b: s.reached(), kind: 'flow', side: 0, weight: 0 });

/** The move and the finish as it happened, and then the finish again, slowly, from beside the net. */
export function goalFilm(s: Session, n: number): GoalFilm | null {
  const g = s.tape.events.find((e) => e.t === n && (e.kind === 'goal' || e.kind === 'ownGoal')); if (!g) return null;
  const b = Math.min(s.reached(), s.tape.n, n + LETTERS), a = Math.max(1, n - MOVE);
  const p = cut({ tape: s.tape, words: s.words, half: s.half(), ticks: s.tape.n }, { a, b, kind: 'goal', side: g.side, weight: 5 });
  return { p, shots: [{ from: a, to: b, view: 'auto', speed: 1 }, { from: Math.max(a, n - 16), to: Math.min(b, n + 9), view: 'replay', speed: 0.4 }] };
}
