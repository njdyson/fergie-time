/** Every figure that is counted in a match, for one man or for a side added up. The player, team and table views all read this list. */
import type { PlayerStats, Side } from '../engine/types.ts';
import { passing, type Pass } from '../match/hisday.ts';
import type { Line, Report } from '../world/report.ts';

interface Ways { kept: number; length: number; forward: number; long: number }
interface Legs { top: number; up: number; back: number; e0: number; e1: number }
/** What a figure is worked out from. */
export interface Of { mins: number; s: PlayerStats; /** missing from reports older than the notes on passing, unless there is film */ p: Ways | null; legs: Legs | null }
export interface Man extends Of { l: Line }
/** what it is called, what it is, how to write it, and whether having less of it is better */
export type Figure = [name: string, get: (x: Of) => number | null, show?: (v: number) => string, less?: boolean];
export type Family = 'pass' | 'goal' | 'ball' | 'win' | 'run' | 'keep';

const r1 = (v: number): string => v.toFixed(1), r2 = (v: number): string => v.toFixed(2), metres = (v: number): string => `${Math.round(v)}m`, plus = (v: number): string => `${v >= 0.005 ? '+' : ''}${v.toFixed(2)}`, pct = (v: number): string => `${Math.round(v * 100)}%`, rate = (a: number, b: number): number | null => (b ? a / b : null);
export const FAMILY: Record<Family, string> = { goal: 'In front of goal', pass: 'Passing', ball: 'On the ball', win: 'Winning it', run: 'Running', keep: 'In goal' };
export const FIGURES: Record<Family, Figure[]> = {
  goal: [['Goals', ({ s }) => s.goals], ['Shots', ({ s }) => s.shots], ['On target', ({ s }) => s.onTarget], ['Goals added in the box', ({ s }) => (s.shots - s.headed - s.ranged ? s.close ?? null : null), plus], ['Goals added from range', ({ s }) => (s.ranged ? s.range : null), plus], ['Goals added by heading', ({ s }) => (s.headed ? s.head : null), plus], ['Expected goals', ({ s }) => s.xg, r2], ['Expected goals a shot', ({ s }) => rate(s.xg, s.shots), r2], ['Assists', ({ s }) => s.assists], ['Chances made', ({ s }) => s.keyPasses], ['Expected assists', ({ s }) => s.xa, r2], ['Threat added', ({ s }) => s.threat, r2], ['Offside', ({ s }) => s.offsides, undefined, true]],
  pass: [['Passes', ({ s }) => s.passes], ['Found his man', ({ s }) => rate(s.passesOk, s.passes), pct], ['Average length', ({ p }) => (p?.kept ? p.length : null), (v) => `${r1(v)}m`], ['Forward passes', ({ p }) => p && p.forward], ['Gained 10m or more', ({ s }) => s.progressive], ['30m or more', ({ p }) => p && p.long], ['Through balls', ({ s }) => s.through], ['Switches of play', ({ s }) => s.switches], ['Crosses', ({ s }) => s.crosses], ['Crosses found', ({ s }) => rate(s.crossesOk, s.crosses), pct], ['First time', ({ s }) => s.firstTime]],
  ball: [['Touches', ({ s }) => s.touches], ['Carried it', ({ s }) => s.carryDist, metres], ['Took his man on', ({ s }) => s.takeOns], ['Got past him', ({ s }) => rate(s.takeOnsOk, s.takeOns), pct], ['Fouled', ({ s }) => s.fouled], ['Lost it', ({ s }) => s.lost, undefined, true], ['Touches per loss', ({ s }) => rate(s.touches, s.lost), r1]],
  win: [['Tackles tried', ({ s }) => s.tackles], ['Tackles won', ({ s }) => rate(s.tacklesOk, s.tackles), pct], ['Passes cut out', ({ s }) => s.interceptions], ['Won it back', ({ s }) => s.won], ['Shots blocked', ({ s }) => s.blocks], ['Clearances', ({ s }) => s.clearances], ['Headers', ({ s }) => s.aerials], ['Headers won', ({ s }) => rate(s.aerialsOk, s.aerials), pct], ['Fouls', ({ s }) => s.fouls, undefined, true]],
  run: [['Covered', ({ s }) => s.dist, (v) => `${(v / 1000).toFixed(1)}km`], ['Metres a minute', ({ s, mins }) => rate(s.dist, mins), (v) => String(Math.round(v))], ['Sprinted', ({ s }) => s.sprint, metres], ['Fastest', ({ legs }) => (legs ? legs.top * 3.6 : null), (v) => `${r1(v)}km/h`], ['Runs up the pitch', ({ legs }) => legs?.up ?? null], ['Runs back', ({ legs }) => legs?.back ?? null], ['Freshness used', ({ legs }) => (legs ? legs.e0 - legs.e1 : null), pct, true]],
  keep: [['Saves', ({ s }) => s.saves], ['Expected goals on target, faced', ({ s }) => s.faced ?? null, r2], ['Goals kept out', ({ s }) => s.kept ?? null, plus], ['Crosses claimed', ({ s }) => s.claims], ['Conceded', ({ s }) => s.conceded, undefined, true]],
};
export const write = ([, , show]: Figure, v: number | null): string => (v === null ? '-' : (show ? show(v) : String(v)).replace(/^-(?=[0.]+$)/, ''));

/** Everybody who played, both sides. */
export function menOf(r: Report, passes: Pass[] | null): Man[] {
  const by = new Map<string, Pass[]>();
  for (const p of passes ?? []) { const xs = by.get(p.id); if (xs) xs.push(p); else by.set(p.id, [p]); }
  return r.lines.filter((l) => l.mins > 0).map((l) => ({ l, mins: l.mins, s: l.st, legs: l.legs ?? null, p: l.way ? { kept: l.way.kept, length: l.way.len / Math.max(1, l.way.kept), forward: l.way.fwd, long: l.way.far } : passes && passing(by.get(l.id) ?? []) }));
}
/** A side as if it were one man: added up, except for the fastest, and freshness used, which is an average. */
export function sideOf(men: Man[], side: Side): Of {
  const ms = men.filter((m) => m.l.side === side), sum = (f: (m: Man) => number): number => ms.reduce((a, m) => a + f(m), 0), s = { ...ms[0]!.s };
  for (const k of Object.keys(s) as Array<keyof PlayerStats>) if (typeof s[k] === 'number') (s as unknown as Record<string, number>)[k] = sum((m) => m.s[k] as number);
  const kept = sum((m) => m.p?.kept ?? 0), ran = ms.flatMap((m) => m.legs ?? []), mean = (k: 'e0' | 'e1'): number => ran.reduce((a, x) => a + x[k], 0) / ran.length;
  return {
    mins: sum((m) => m.mins), s, p: ms.every((m) => m.p) ? { kept, length: sum((m) => m.p!.length * m.p!.kept) / Math.max(1, kept), forward: sum((m) => m.p!.forward), long: sum((m) => m.p!.long) } : null,
    legs: ran.length ? { top: Math.max(...ran.map((x) => x.top)), up: ran.reduce((a, x) => a + x.up, 0), back: ran.reduce((a, x) => a + x.back, 0), e0: mean('e0'), e1: mean('e1') } : null,
  };
}
/** Where a value falls among the rest, 0 to 1, with 1 the best. */
export function placeIn(vs: number[], v: number, less?: boolean): number {
  let k = 0;
  for (const x of vs) k += x < v - 1e-9 ? 1 : x <= v + 1e-9 ? 0.5 : 0;
  const p = vs.length ? k / vs.length : 0.5;
  return less ? 1 - p : p;
}
