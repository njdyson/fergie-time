/**
 * Who to trust with a penalty. Finishing is only half of it: the other half is
 * nerve, which nobody can see and no figure gives away. All there is to go on is
 * how many go in, so this keeps to what has been counted in training.
 */
import { clubOf, squadOf } from './brains.ts';
import type { Player } from './player.ts';
import type { World } from './types.ts';

export interface Spot { p: Player; n: number; ok: number }
/** Kicks before the coach will give an opinion. */
export const FAIR = 50;
/** What a man scores when nothing is known about him, and how many kicks that is worth. */
const MOST = 0.68, PRIOR = 40;
/** His score with the luck taken out, as far as it can be. */
export const trust = (s: { n: number; ok: number }): number => (s.ok + MOST * PRIOR) / (s.n + PRIOR);

/** My outfield players, the ones who have done best first. */
export const spotKicks = (w: World): Spot[] => squadOf(w, clubOf(w, w.me)).filter((p) => p.pos[0] !== 'GK').map((p) => ({ p, n: p.pens?.n ?? 0, ok: p.pens?.ok ?? 0 })).sort((a, b) => trust(b) - trust(a) || b.n - a.n || a.p.last.localeCompare(b.p.last));

/** Where his true rate should be, eight times in ten (Wilson's interval). */
export function likely({ n, ok }: { n: number; ok: number }): [number, number] {
  const z = 1.28, p = ok / n, d = 1 + (z * z) / n, m = (p + (z * z) / (2 * n)) / d, h = (z / d) * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, m - h), Math.min(1, m + h)];
}

/** What the coach makes of it. */
export function onPens(w: World): string[] {
  const rows = spotKicks(w), seen = rows.filter((r) => r.n >= FAIR), some = rows.some((r) => r.n > 0), mine = (w.takers ?? []).map((id) => rows.find((r) => r.p.id === id)).filter((r): r is Spot => !!r);
  if (!some) return ['I could not tell you who our best taker is yet.', 'Give me a few sessions on penalties and we will find out. They will not get much better at them, but we will know who to ask.'];
  if (seen.length < 3) return ['I have not seen enough of them yet.', `${rows[0]!.p.last} has done well so far, but that could be luck. I would like a few more sessions.`];
  const [a, b] = seen as [Spot, Spot], close = trust(a) - trust(b) < 0.03, out = [close ? `There is not much between ${a.p.last} and ${b.p.last}. I would be happy with either.` : `${a.p.last} is the one I would trust.`];
  const first = mine[0];
  if (first && first.n >= FAIR && trust(a) - trust(first) > 0.06) out.push(`I would think again about ${first.p.last}. He has not looked as sure from the spot.`);
  else if (first && first.n < FAIR) out.push(`I have not seen enough of ${first.p.last} to say if he is the right choice.`);
  return out;
}
