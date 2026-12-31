/** Choosing what is worth watching. The tape already knows how every attack ends. */
import type { MatchEvent, Side } from '../engine/types.ts';

export type Watch = 'key' | 'extended' | 'full';
export interface Clip { a: number; b: number; weight: number; kind: 'goal' | 'chance' | 'card' | 'penalty' | 'flow'; side: Side; tag: string }

const STARTS = new Set(['corner', 'freeKick', 'throw', 'goalKick', 'kickoff', 'intercept', 'tackle', 'claim']);

export function pickClips(events: readonly MatchEvent[], ticks: number, watch: Watch): Clip[] {
  const out: Clip[] = [];
  if (watch === 'full') {
    // everything except the waiting around
    let a = 1;
    for (const e of events) {
      if (e.kind === 'halfTime') { out.push({ a, b: e.t, weight: 1, kind: 'flow', side: 0, tag: '' }); a = e.t + 1; }
    }
    out.push({ a, b: ticks, weight: 1, kind: 'flow', side: 0, tag: '' });
    return out;
  }
  const bar = watch === 'key' ? 0.14 : 0.03;
  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    const from = (lo: number, hi: number): number => {
      // start where the attack did: the last time the ball was won or put in play
      let t = e.t - lo;
      for (let j = i - 1; j >= 0 && events[j]!.t > e.t - hi; j--) if (STARTS.has(events[j]!.kind) && events[j]!.t <= e.t - 18) { t = Math.min(t, events[j]!.t - 6); break; }
      return Math.max(1, Math.max(t, e.t - hi));
    };
    if (e.kind === 'shot') {
      let end = e.t + 32, w = e.v, kind: Clip['kind'] = 'chance', tag = '';
      for (let j = i + 1; j < events.length && events[j]!.t < e.t + 45; j++) {
        const f = events[j]!;
        if (f.kind === 'shot') break;
        if (f.kind === 'goal') { w += 5; end = f.t + 62; kind = 'goal'; tag = 'Goal'; break; }
        // off a post, a glove or a shin it can still go in, so keep watching
        if (f.kind === 'post' && !tag) { w += 0.3; end = f.t + 34; tag = 'Off the woodwork'; }
        else if (f.kind === 'save') { w += e.v > 0.12 ? 0.1 : 0; end = f.t + 26; }
        else if (f.kind === 'block') end = f.t + 24;
        else if (f.kind === 'miss') { end = f.t + 24; break; }
      }
      if (e.note === 'pen') { kind = kind === 'goal' ? 'goal' : 'penalty'; w += 1; }
      if (w >= bar) out.push({ a: from(55, e.note === 'pen' ? 60 : watch === 'key' ? 140 : 190), b: end, weight: w, kind, side: e.side, tag });
    } else if (e.kind === 'goal' && !out.some((c) => c.a <= e.t && c.b >= e.t)) out.push({ a: from(55, 140), b: e.t + 62, weight: 5 + e.v, kind: 'goal', side: e.side, tag: 'Goal' });
    else if (e.kind === 'ownGoal') out.push({ a: from(55, 130), b: e.t + 62, weight: 5, kind: 'goal', side: e.side, tag: 'Own goal' });
    else if (e.kind === 'red') out.push({ a: e.t - 50, b: e.t + 26, weight: 2, kind: 'card', side: e.side, tag: 'Red card' });
    else if (e.kind === 'penalty') out.push({ a: from(55, 110), b: e.t + 26, weight: 2, kind: 'penalty', side: e.side, tag: 'Penalty' });
    else if (watch === 'extended' && e.kind === 'injury' && e.v > 0.45) out.push({ a: e.t - 40, b: e.t + 20, weight: 0.1, kind: 'card', side: e.side, tag: '' });
  }
  out.sort((x, y) => x.a - y.a);
  // no more than a dozen chances in the short version, the best of them
  if (watch === 'key') {
    const extra = out.filter((c) => c.kind === 'chance').sort((x, y) => y.weight - x.weight).slice(9);
    for (const c of extra) out.splice(out.indexOf(c), 1);
  }
  const merged: Clip[] = [];
  for (const c of out) {
    const l = merged[merged.length - 1];
    if (l && c.a <= l.b + 25) { l.b = Math.max(l.b, c.b); if (c.weight > l.weight) { l.weight = c.weight; l.kind = c.kind; l.tag = c.tag; l.side = c.side; } } else merged.push({ ...c });
  }
  return merged.map((c) => ({ ...c, a: Math.max(1, c.a), b: Math.min(ticks, c.b) }));
}
