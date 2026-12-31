/**
 * Was it the change, or was it luck? Takes two sets of my own league matches and
 * says how far apart they are once the opponents and the venue are allowed for,
 * and how often a gap like that turns up when nothing has changed at all.
 */
import { makeRng, rand } from '../engine/rng.ts';
import { DIALS, teamValue, view, views, type Dial, type Game, type Season, type TeamFig, type View } from './numbers.ts';

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const spread = (xs: number[]): number => { const m = mean(xs); return xs.length > 1 ? xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1) : 0; };
const one = (f: TeamFig, v: View): number | null => teamValue(f, [v]);

/** Each match against what these opponents usually allow, and what playing at home is usually worth. Null where the figure has no value that day. */
export function allowedFor(f: TeamFig, s: Season, div: ReadonlySet<string>, mine: View[]): Array<number | null> {
  const league = s.games.filter((g) => !g.cup && div.has(g.h) && div.has(g.a)), me = mine[0] ? (mine[0].side ? mine[0].g.a : mine[0].g.h) : '';
  const num = (v: View): number[] => { const x = one(f, v); return x === null ? [] : [x]; };
  const home = league.flatMap((g) => num(view(g, 0))), away = league.flatMap((g) => num(view(g, 1))), edge = mean(home) - mean(away), usual = mean([...home, ...away]);
  /** what sides do against them, leaving out what I did, and trusted more as the matches add up */
  const gives = new Map<string, number>();
  for (const id of new Set(mine.map((v) => v.opponent))) {
    const xs = league.filter((g) => (g.h === id || g.a === id) && g.h !== me && g.a !== me).flatMap((g) => { const k = g.h === id ? 1 : 0; return num(view(g, k)).map((x) => x - (k ? -edge : edge) / 2); });
    gives.set(id, xs.length ? ((mean(xs) - usual) * xs.length) / (xs.length + 5) : 0);
  }
  return mine.map((v) => { const x = one(f, v); return x === null ? null : x - gives.get(v.opponent)! - (v.side ? -edge : edge) / 2; });
}

export interface Verdict {
  a: number; b: number;
  /** b less a, and the range the real difference is in four times out of five */
  gap: number; lo: number; hi: number;
  /** how often shuffling the same matches gives a gap at least this big, 0 to 1. Null when there are too few to say. */
  luck: number | null;
  /** matches needed in each set before a gap this size would usually stand out */
  need: number;
}
export const FEWEST = 4;
export function verdict(a: number[], b: number[], seed: string, tries = 2000): Verdict {
  const gap = mean(b) - mean(a), se = Math.sqrt(spread(a) / Math.max(1, a.length) + spread(b) / Math.max(1, b.length));
  const pooled = (spread(a) * Math.max(0, a.length - 1) + spread(b) * Math.max(0, b.length - 1)) / Math.max(1, a.length + b.length - 2);
  // few matches make for a wider range than the usual rule of thumb
  const t = 1.28 * (1 + 1.1 / Math.max(1, Math.min(a.length, b.length) - 1));
  const out: Verdict = { a: mean(a), b: mean(b), gap, lo: gap - t * se, hi: gap + t * se, luck: null, need: gap ? Math.ceil((15.7 * pooled) / (gap * gap)) : Infinity };
  if (a.length < FEWEST || b.length < FEWEST) return out;
  const all = [...a, ...b], R = makeRng(seed), total = all.reduce((x, y) => x + y, 0);
  let as = 0;
  for (let k = 0; k < tries; k++) {
    let s = 0;
    for (let i = 0; i < a.length; i++) { const j = i + Math.floor(rand(R) * (all.length - i)); [all[i], all[j]] = [all[j]!, all[i]!]; s += all[i]!; }
    if (Math.abs((total - s) / b.length - s / a.length) >= Math.abs(gap) - 1e-9) as++;
  }
  out.luck = (as + 1) / (tries + 1);
  return out;
}

// ── What I changed ──────────────────────────────────────────────────────────

/** My league matches in order, for the club I am at now. */
export const myViews = (s: Season, me: string): View[] => views(s, me).filter((v) => !v.g.cup && v.g.plan?.by === me).sort((a, b) => a.g.md - b.g.md);
export interface Change { /** the first match played the new way, counted in my matches */ at: number; shape: [string, string] | null; dials: Array<{ k: Dial; was: number; is: number }>; focus: [string, string] | null }
/** Every match before which I set the side up differently. Small nudges to one dial are not a change. */
export function changes(vs: View[]): Change[] {
  const out: Change[] = [], shape = (g: Game, v: View): string => g.shape[v.side];
  for (let i = 1; i < vs.length; i++) {
    const v = vs[i]!, u = vs[i - 1]!, p = v.g.plan!, q = u.g.plan!, x = shape(u.g, u), y = shape(v.g, v);
    const dials = DIALS.map((k, j) => ({ k, was: q.dials[j]!, is: p.dials[j]! })).filter((d) => Math.abs(d.is - d.was) >= 10);
    const c: Change = { at: i, shape: x !== y ? [x, y] : null, dials, focus: p.focus !== q.focus ? [q.focus, p.focus] : null };
    if (c.shape || c.focus || c.dials.length) out.push(c);
  }
  return out;
}
