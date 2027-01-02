/** What goes on the timeline of a match: the things somebody would want to find again. */
import type { MatchEvent, Side } from '../engine/types.ts';

export type MarkKind = 'goal' | 'own' | 'penMiss' | 'yellow' | 'red' | 'post' | 'injury';
/** `side` is who a goal counted for, and otherwise whose man it was. */
export interface Mark { t: number; kind: MarkKind; side: Side; id: string; name: string; /** sent off for a second booking */ second?: true }

export const MARKED: Record<MarkKind, string> = { goal: 'Goal', own: 'Own goal', penMiss: 'Penalty missed', yellow: 'Yellow card', red: 'Red card', post: 'Off the woodwork', injury: 'Injury' };
/** how long before it happened to pick the play up, in ticks */
export const RUN_UP = 70;
/** how long it can take a shot to end up somewhere, in ticks */
const FLIGHT = 45;

export function marksOf(events: readonly MatchEvent[], name: (t: number, id: string) => string, a = 0, b = Infinity): Mark[] {
  const out: Mark[] = [];
  /** did this shot, and not a later one, go in? */
  const wentIn = (i: number): boolean => { for (let j = i + 1; j < events.length && events[j]!.t < events[i]!.t + FLIGHT; j++) { const k = events[j]!.kind; if (k === 'goal' || k === 'ownGoal') return true; if (k === 'shot') return false; } return false; };
  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    if (e.t < a) continue;
    if (e.t > b) break;
    const kind: MarkKind | null = e.kind === 'goal' || e.kind === 'yellow' || e.kind === 'red' ? e.kind : e.kind === 'ownGoal' ? 'own'
      : e.kind === 'shot' && e.note === 'pen' && !wentIn(i) ? 'penMiss'
        : e.kind === 'post' && !wentIn(i) ? 'post' : e.kind === 'injury' && e.v > 0.45 ? 'injury' : null;
    if (!kind) continue;
    // a penalty that came back off the post is one thing to look for, not two
    if (kind === 'post' && out.some((m) => m.kind === 'penMiss' && m.id === e.id && e.t - m.t < FLIGHT)) continue;
    out.push({ t: e.t, kind, side: e.side, id: e.id, name: name(e.t, e.id), ...(kind === 'red' && e.v === 1 ? { second: true as const } : {}) });
  }
  return out;
}

/** Keep things in a row from lying on top of each other: each as near as it can be to where it belongs, `gap` apart, between 0 and `width`. */
export function spread(at: readonly number[], gap: number, width: number): number[] {
  const g = Math.min(gap, at.length > 1 ? width / (at.length - 1) : gap), runs: Array<{ x: number; n: number }> = [];
  const fit = (x: number, n: number): number => Math.max(0, Math.min(x, width - (n - 1) * g));
  for (const want of at) {
    let run = { x: fit(want, 1), n: 1 };
    for (let l = runs[runs.length - 1]; l && run.x < l.x + l.n * g; l = runs[runs.length - 1]) { runs.pop(); run = { x: fit((l.x * l.n + (run.x - l.n * g) * run.n) / (l.n + run.n), l.n + run.n), n: l.n + run.n }; }
    runs.push(run);
  }
  return runs.flatMap((r) => Array.from({ length: r.n }, (_, i) => r.x + i * g));
}
