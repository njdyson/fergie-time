/** Every pass in a match, read from its events. The movement maps and the season's figures both count from here, so they agree. */
import { hyp, H, W } from '../engine/pitch.ts';
import type { MatchEvent } from '../engine/types.ts';

export interface Pass { t: number; id: string; /** where it was hit from, then where it was brought under control, or aimed if none of ours managed that */ x: number; y: number; x2: number; y2: number; ok: boolean; kind: string }

/** Passes by foot or by hand; the engine notes down headers only when they find somebody, so they are left out. `right` says if the side in the event was attacking left to right. */
export function passesFrom(events: readonly MatchEvent[], right: (e: MatchEvent) => boolean): Pass[] {
  const out: Pass[] = [], r = (v: number): number => Math.round(v * 10) / 10;
  /** the last pass of each man, until it is met */
  const open = new Map<string, Pass>();
  for (const e of events) {
    if (e.kind !== 'pass' && e.kind !== 'got') continue;
    const to = right(e), x = (v: number): number => r(to ? v : W - v), y = (v: number): number => r(to ? v : H - v);
    if (e.kind === 'pass') { const p: Pass = { t: e.t, id: e.id, x: x(e.x), y: y(e.y), x2: x(e.x2), y2: y(e.y2), ok: false, kind: e.note }; out.push(p); open.set(e.id, p); }
    else if (e.note !== 'headerPass') { const p = open.get(e.qid); if (p) { p.ok = true; p.x2 = x(e.x); p.y2 = y(e.y); open.delete(e.qid); } }
  }
  return out;
}

export interface Passing { tried: number; kept: number; /** average metres of the ones his side kept */ length: number; forward: number; back: number; long: number }
export const lengthOf = (p: Pass): number => hyp(p.x2 - p.x, p.y2 - p.y);
/** Forward and back mean five metres or more nearer to a goal; the rest are square. Long is thirty metres or more. */
export function passing(ps: Pass[]): Passing {
  const ok = ps.filter((p) => p.ok);
  return { tried: ps.length, kept: ok.length, length: ok.reduce((a, p) => a + lengthOf(p), 0) / Math.max(1, ok.length), forward: ps.filter((p) => p.x2 - p.x >= 5).length, back: ps.filter((p) => p.x - p.x2 >= 5).length, long: ps.filter((p) => lengthOf(p) >= 30).length };
}
