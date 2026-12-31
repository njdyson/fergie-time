/**
 * One man's match, read off the film: where he was, how far he ran and when,
 * and every pass he hit. Nothing is worked out until somebody asks, so only the
 * passes have to be kept beside the positions.
 *
 * Everything is turned round so that his side attacks from left to right.
 */
import { hyp, H, W } from '../engine/pitch.ts';
import type { Side } from '../engine/types.ts';
import type { Scene } from './film.ts';
import { META, POS } from './live.ts';
import type { Tape } from './tape.ts';

export interface Pass { t: number; id: string; /** where it was hit from, then where it was brought under control, or aimed if none of ours managed that */ x: number; y: number; x2: number; y2: number; ok: boolean; kind: string }

/** Squares of the pitch for where he was, column by column. */
export const COLS = 35, ROWS = 23;
/** A quarter of an hour. Added time belongs to the last one of its half. */
export interface Spell { label: string; /** minutes he was on for */ mins: number; dist: number; sprint: number }
export interface Track {
  /** seconds spent in each square while the ball was in play, first half and second */
  where: [number[], number[]];
  /** where he was on average in each half, if he played in it */
  mean: [{ x: number; y: number } | null, { x: number; y: number } | null];
  spells: Spell[];
}
export const SPELLS = ['0-15', '15-30', '30-45', '45-60', '60-75', '75-90'];
const QUARTER = 9000;
/** what the engine calls sprinting, metres a second */
const FAST = 7;

/** Every pass in the match by foot or by hand; the engine notes down headers only when they find somebody, so they are left out. Needs the events, so it is done while the tape is fresh. */
export function passesOf(tape: Tape): Pass[] {
  const out: Pass[] = [], r = (v: number): number => Math.round(v * 10) / 10;
  /** the last pass of each man, until it is met */
  const open = new Map<string, Pass>();
  for (const e of tape.events) {
    const right = (e.side === 0) === tape.homeRight(Math.min(e.t, tape.n)), x = (v: number): number => r(right ? v : W - v), y = (v: number): number => r(right ? v : H - v);
    if (e.kind === 'pass') { const p: Pass = { t: e.t, id: e.id, x: x(e.x), y: y(e.y), x2: x(e.x2), y2: y(e.y2), ok: false, kind: e.note }; out.push(p); open.set(e.id, p); }
    else if (e.kind === 'got' && e.note !== 'headerPass') { const p = open.get(e.qid); if (p) { p.ok = true; p.x2 = x(e.x); p.y2 = y(e.y); open.delete(e.qid); } }
  }
  return out;
}

/** Follow one man through the match. Null if he was never on. */
export function trackOf(whole: Scene & { tape: Tape }, half: number, id: string): Track | null {
  const { tape } = whole, blank = (): number[] => new Array<number>(COLS * ROWS).fill(0);
  const where: Track['where'] = [blank(), blank()], sum = [[0, 0, 0], [0, 0, 0]], spells = SPELLS.map((label): Spell => ({ label, mins: 0, dist: 0, sprint: 0 }));
  let seen = false;
  whole.men.forEach((m, k) => {
    const i = m.who.findIndex((w) => w[2] === id);
    if (i < 0) return;
    const side: Side = i < 11 ? 0 : 1, to = Math.min(whole.men[k + 1]?.t ?? Infinity, whole.b + 1);
    for (let t = m.t; t < to; t++) {
      if (tape.meta[t * META + i] === 255) continue;
      seen = true;
      const late = t > half ? 1 : 0, o = t * POS + 3 + i * 2, x = tape.pos[o]! / 100, y = tape.pos[o + 1]! / 100;
      const s = spells[late * 3 + Math.min(2, Math.floor((late ? t - half - 1 : t - 1) / QUARTER))]!;
      s.mins += 1 / 600;
      if (t > m.t && t !== half + 1) {
        const d = hyp(x - tape.pos[o - POS]! / 100, y - tape.pos[o - POS + 1]! / 100);
        // further than anybody can run in a tenth of a second: he was put somewhere, as substitutes are
        if (d < 1.2) { s.dist += d; if (d * 10 > FAST) s.sprint += d; }
      }
      if (!tape.playing(t)) continue;
      const right = (side === 0) === tape.homeRight(t), ax = right ? x : W - x, ay = right ? y : H - y;
      const c = Math.max(0, Math.min(COLS - 1, Math.floor((ax / W) * COLS))), r = Math.max(0, Math.min(ROWS - 1, Math.floor((ay / H) * ROWS)));
      where[late]![c * ROWS + r]! += 0.1;
      const q = sum[late]!; q[0]! += ax; q[1]! += ay; q[2]!++;
    }
  });
  const mean = (q: number[]): { x: number; y: number } | null => (q[2]! > 0 ? { x: q[0]! / q[2]!, y: q[1]! / q[2]! } : null);
  return seen ? { where, mean: [mean(sum[0]!), mean(sum[1]!)], spells } : null;
}

export interface Passing { tried: number; kept: number; /** average metres of the ones his side kept */ length: number; forward: number; back: number; long: number }
export const lengthOf = (p: Pass): number => hyp(p.x2 - p.x, p.y2 - p.y);
/** Forward and back mean five metres or more nearer to a goal; the rest are square. Long is thirty metres or more. */
export function passing(ps: Pass[]): Passing {
  const ok = ps.filter((p) => p.ok);
  return { tried: ps.length, kept: ok.length, length: ok.reduce((a, p) => a + lengthOf(p), 0) / Math.max(1, ok.length), forward: ps.filter((p) => p.x2 - p.x >= 5).length, back: ps.filter((p) => p.x - p.x2 >= 5).length, long: ps.filter((p) => lengthOf(p) >= 30).length };
}
