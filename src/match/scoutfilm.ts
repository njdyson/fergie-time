/** What a scout brings back: the best and worst passages of the men he went to see, cut from the match they played in. */
import type { MatchSetup, Side } from '../engine/types.ts';
import { choose, momentsOf } from '../world/moments.ts';
import type { Report } from '../world/report.ts';
import { cut, packReel, type Passage, type Played } from './film.ts';
import { LiveMatch } from './live.ts';
import type { Kit } from './pitchview.ts';
import { Tape } from './tape.ts';

/** Good ones, and as many bad, from one match. */
const EACH = 2;

/** His passages, the good before the bad. None if he did not play, or did nothing worth showing. */
export function passagesOf(p: Played, setup: MatchSetup, id: string): Passage[] {
  const side = ([0, 1] as Side[]).find((s) => { const t = s ? setup.away : setup.home; return [...t.xi, ...t.bench].some((q) => q.id === id); });
  if (side === undefined) return [];
  const t = side ? setup.away : setup.home, i = t.xi.findIndex((q) => q.id === id), keeper = i >= 0 ? t.tactic.slots[i]!.pos === 'GK' : t.bench.find((q) => q.id === id)!.pos[0] === 'GK';
  const all = momentsOf(p.tape.events, id, side, keeper, p.tape.homeRight(1));
  return [true, false].flatMap((good) => choose(all, good, EACH).sort((x, y) => x.t - y.t)).map((m) => cut(p, { a: m.from, b: Math.min(m.to, p.ticks), kind: 'flow', side, weight: m.worth, focus: id, caption: m.text, good: m.good }));
}

export interface Footage { who: string; /** a packed reel */ data: Uint8Array<ArrayBuffer> }
/** Play a match nobody is watching except a scout. The result is the one it would have had anyway. */
export function filmMatch(setup: MatchSetup, men: string[], kits: [Kit, Kit], seed: number): { report: Report; footage: Footage[] } {
  const tape = new Tape(), o = new LiveMatch(setup).play((c) => tape.add(c)), p: Played = { tape, words: [], half: o.half, ticks: o.ticks };
  return { report: o.report, footage: men.flatMap((who) => { const passages = passagesOf(p, setup, who); return passages.length ? [{ who, data: packReel({ half: o.half, kits, seed, passages }) }] : []; }) };
}
