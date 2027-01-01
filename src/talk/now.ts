/**
 * Where we are when the manager turns to one of his staff: the office, the dressing room or the touchline.
 *
 * A match is played to the end before anybody watches it, so the tape knows the future. `liveFrom` is the only way
 * the staff get to see a match, and it stops at the moment the manager has reached.
 */
import type { MatchEvent, MatchSetup, Side, Tactic } from '../engine/types.ts';
import type { Sample } from '../match/live.ts';
import type { Words } from '../match/words.ts';
import type { Session, Stage } from '../match/session.ts';
import { minuteLabel } from '../world/report.ts';
import type { Fixture, World } from '../world/types.ts';

export const CHANGES = 5;
export interface Live {
  side: Side; stage: Stage; label: string; score: [number, number];
  sample: Sample | null; events: MatchEvent[]; words: Words[];
  plan: Tactic; setup: MatchSetup;
  /** changes I have asked for that have not been made yet */
  asked: Array<{ out: string; on: string }>;
  /** how many more I can make */
  left: number;
}
export interface Now { w: World; /** the match being played, or the next one */ f: Fixture | null; live: Live | null }

type Seen = Pick<Session, 'side' | 'stage' | 'tape' | 'words' | 'plan' | 'setup' | 'asked' | 'reached' | 'score' | 'half'>;
export function liveFrom(s: Seen): Live {
  const t = s.reached(), events = s.tape.events.filter((e) => e.t <= t), got = s.tape.sampleAt(t), sample = got && got.t <= t ? got : null;
  const subs = events.filter((e) => e.kind === 'sub'), came = new Set(subs.flatMap((e) => [e.id, e.qid])), asked = s.asked.filter((x) => !came.has(x.on));
  const label = s.stage === 'waiting' ? 'kick-off' : s.stage === 'half' ? 'half-time' : s.stage === 'full' ? 'full-time' : `minute ${minuteLabel(Math.max(1, t), s.half()).label}`;
  return { side: s.side, stage: s.stage, label, score: s.score(t), sample, events, words: s.words.filter((x) => x.t <= t), plan: s.plan, setup: s.setup, asked, left: Math.max(0, CHANGES - subs.filter((e) => e.side === s.side).length - asked.length) };
}
/** Everybody who can still come on. */
export function benchNow(l: Live): string[] {
  const sheet = l.side === 0 ? l.setup.home : l.setup.away, gone = new Set([...(l.sample?.men.map((m) => m.id) ?? []), ...l.events.filter((e) => e.kind === 'sub').flatMap((e) => [e.id, e.qid]), ...l.asked.map((x) => x.on)]);
  return sheet.bench.filter((q) => !gone.has(q.id)).map((q) => q.id);
}
