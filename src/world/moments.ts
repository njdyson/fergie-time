/**
 * The passages a scout would want you to see: the best and the worst of one man
 * in one match. It works from what happened, so it needs every event of the
 * match, small ones included. It only chooses; packing the film is done elsewhere.
 */
import type { MatchEvent } from '../engine/types.ts';
import { W } from '../engine/pitch.ts';

export interface Moment {
  good: boolean;
  /** what he did, as it would be said */
  text: string;
  /** when it happened, and the stretch worth watching, in ticks */
  t: number; from: number; to: number;
  /** how much it tells you, for choosing between moments */
  worth: number;
}

const BEFORE = 60, AFTER = 30, SOON = 150, LONGEST = 220;

/** Everything of note one man did, in order. `homeRight` is whether the home side attacks towards x = 105 in the first half. */
export function momentsOf(events: MatchEvent[], id: string, side: 0 | 1, keeper: boolean, homeRight: boolean): Moment[] {
  const out: Moment[] = [];
  let right = (side === 0) === homeRight;
  /** what came of it: a goal or a shot for the given side, soon after */
  const after = (i: number, who: 0 | 1): { goal: boolean; t: number } | null => {
    let shot: { goal: boolean; t: number } | null = null;
    for (let j = i + 1; j < events.length && events[j]!.t - events[i]!.t <= SOON; j++) {
      const e = events[j]!;
      if (e.kind === 'halfTime' || e.kind === 'foul') break;
      if (e.kind === 'goal' && e.side === who) return { goal: true, t: e.t };
      if (e.kind === 'shot' && e.side === who) shot ??= { goal: false, t: e.t };
    }
    return shot;
  };
  const add = (e: MatchEvent, good: boolean, worth: number, text: string, till = e.t): void => {
    const to = Math.min(till + AFTER, e.t - BEFORE + LONGEST);
    out.push({ good, text, t: e.t, from: Math.max(1, e.t - BEFORE), to, worth: Math.round(worth * 100) / 100 });
  };
  /** An act, and what it led to. Good acts are followed by our side's attack, bad ones by theirs. */
  const led = (i: number, good: boolean, worth: number, text: string): void => {
    const e = events[i]!, then = after(i, good ? side : ((1 - side) as 0 | 1));
    add(e, good, worth + (then ? (then.goal ? 1.5 : 0.6) : 0), then ? `${text}, and ${good ? '' : 'they '}${then.goal ? (good ? 'his side score' : 'score') : good ? 'his side get a shot away' : 'get a shot away'}` : text, then?.t);
  };
  events.forEach((e, i) => {
    if (e.kind === 'halfTime') { right = !right; return; }
    const mine = e.id === id, his = e.qid === id;
    if (!mine && !his) {
      if (keeper && e.kind === 'goal' && e.side !== side) add(e, false, 1.4 - 1.2 * e.v, e.v < 0.12 ? 'Beaten by a shot he should save' : 'Beaten for a goal');
      return;
    }
    // 0 at his own goal line, 1 at theirs
    const up = (right ? e.x : W - e.x) / W, deep = up < 0.33 ? 0.4 : 0, high = up > 0.67 ? 0.4 : 0;
    if (mine) switch (e.kind) {
      case 'goal': add(e, true, 3 - e.v, e.note === 'header' ? 'Scores with his head' : 'Scores'); break;
      case 'keyPass': { const g = after(i, side); if (g?.goal) add(e, true, 1.9 + e.v, 'Sets up a goal', g.t); else add(e, true, 0.6 + e.v, 'Makes a chance for a team-mate'); break; }
      case 'tackle': led(i, true, 0.5 + deep, deep ? 'Wins it back near his own goal' : 'Wins the ball'); break;
      case 'intercept': led(i, true, 0.3 + deep, 'Reads the pass and cuts it out'); break;
      case 'block': add(e, true, 0.6 + 2 * e.v, 'Gets in the way of a shot'); break;
      case 'takeOn': led(i, true, 0.6 + high, 'Goes past his man'); break;
      case 'save': add(e, true, 0.4 + 2 * e.v, e.v > 0.25 ? 'Keeps out a very good chance' : 'Makes a save'); break;
      case 'claim': add(e, true, 0.35, 'Comes and claims it'); break;
      case 'post': add(e, true, 0.8, 'Hits the woodwork'); break;
      case 'miss': if (e.v > 0.18) add(e, false, 0.5 + 2 * e.v, 'Misses a good chance'); break;
      case 'ownGoal': add(e, false, 2.5, 'Puts it in his own net'); break;
      case 'foul': add(e, false, e.note === 'box' ? 2.2 : 0.4 + deep, e.note === 'box' ? 'Gives away a penalty' : 'Gives away a free kick'); break;
      case 'yellow': add(e, false, 0.9, 'Gets himself booked'); break;
      case 'red': add(e, false, 3, 'Gets himself sent off'); break;
      case 'offside': add(e, false, 0.3, 'Caught offside'); break;
    } else switch (e.kind) {
      case 'takeOn': led(i, false, 0.6 + deep, 'Beaten by his man'); break;
      case 'tackle': led(i, false, 0.5 + deep, 'Caught in possession'); break;
      case 'intercept': led(i, false, 0.35 + deep, 'Gives the ball away'); break;
      case 'save': if (e.v > 0.3) add(e, false, 0.2 + e.v, 'Fails to take a good chance'); break;
    }
  });
  return out;
}

/** The few worth keeping: the most telling first, no two of the same passage, and not the same thing over and over. */
export function choose(all: Moment[], good: boolean, n: number, least = 0.6): Moment[] {
  const left = all.filter((m) => m.good === good && m.worth >= least), out: Moment[] = [];
  while (left.length && out.length < n) {
    const now = (m: Moment): number => m.worth * 0.7 ** out.filter((x) => x.text === m.text).length;
    let best = left[0]!;
    for (const m of left) if (now(m) > now(best)) best = m;
    out.push(best);
    for (let i = left.length - 1; i >= 0; i--) if (left[i]!.from < best.to && best.from < left[i]!.to) left.splice(i, 1);
  }
  return out;
}
