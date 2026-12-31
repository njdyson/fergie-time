/**
 * What people have seen a player do. Every match in both divisions is played in
 * full; this keeps the parts a scout would write down, and turns them into
 * qualities he can compare.
 *
 * A quality is only here if matches really show it. `settles` is how many
 * matches it takes before half of what you see is the man and not the day,
 * measured by comparing odd and even matches (`npm run lab:scouts`). Things that
 * never settle are left out, or tested in a drill instead: finishing, shot stopping, crossing accuracy.
 */
import type { DrillKind } from './drills.ts';
import type { Line } from './report.ts';
import type { Player } from './player.ts';
import { groupOf, type Group } from './style.ts';

/** Saved as a plain row of numbers per player. Add to the end only: saves remember the order. */
const COLS = ['m', 'topS', 'topN', 'trips', 'm0', 's0', 'm1', 's1', 'drop', 'dist', 'touches', 'lost', 'passes', 'ok', 'prog', 'kp', 'cross', 'beat', 'tackles', 'won', 'cut', 'air', 'airOk', 'xg', 'far', 'carry', 'long', 'fouls', 'saves', 'let', 'claims'] as const;
type Col = (typeof COLS)[number];
export type Row = number[];
type Tally = Record<Col, number>;

const tally = (r: Row): Tally => Object.fromEntries(COLS.map((c, i) => [c, r[i] ?? 0])) as Tally;
export const addRows = (a: Row | undefined, b: Row): Row => COLS.map((_, i) => Math.round(((a?.[i] ?? 0) + (b[i] ?? 0)) * 100) / 100);
/** How many full matches a row amounts to. */
export const matchesIn = (r: Row | undefined): number => (r?.[0] ?? 0) / 90;

export function rowOf(l: Line): Row | null {
  const g = l.legs, s = l.st;
  if (!g || g.m0 + g.m1 < 5) return null;
  const m = g.m0 + g.m1, long = m >= 30;
  const t: Tally = {
    m, topS: long ? g.top : 0, topN: long ? 1 : 0, trips: g.up + g.back, m0: g.m0, s0: g.s0, m1: g.m1, s1: g.s1, drop: Math.max(0, g.e0 - g.e1), dist: s.dist,
    touches: s.touches, lost: s.lost, passes: s.passes, ok: s.passesOk, prog: s.progressive, kp: s.keyPasses, cross: s.crosses, beat: s.takeOnsOk,
    tackles: s.tackles, won: s.tacklesOk, cut: s.interceptions, air: s.aerials, airOk: s.aerialsOk, xg: s.xg, far: l.trace.shootFar, carry: s.carryDist, long: s.longBalls, fouls: s.fouls,
    saves: s.saves, let: s.conceded, claims: s.claims,
  };
  return COLS.map((c) => Math.round(t[c] * 100) / 100);
}
/** Only matches in his own kind of position count: a winger filling in at left back tells you little about either. */
export function noteDown(p: Player, l: Line): void {
  if (groupOf(l.pos) !== groupOf(p.pos[0]!)) return;
  const r = rowOf(l);
  if (r) p.seen = addRows(p.seen, r);
}
/** Last season still counts, but less. */
export const fade = (p: Player): void => { if (p.seen) p.seen = p.seen.map((v) => Math.round(v * 45) / 100); };

// ── Qualities ───────────────────────────────────────────────────────────────

export const TRAITS = ['quick', 'upDown', 'lasts', 'works', 'wins', 'reads', 'air', 'safe', 'forward', 'creates', 'crosses', 'beats', 'carries', 'longBall', 'chances', 'farShot', 'clean', 'claims', 'finishes', 'stops', 'delivers'] as const;
export type Trait = (typeof TRAITS)[number];

interface Part { of: (t: Tally) => number | null; settles: number; by?: Partial<Record<Group, number>> }
interface Look { name: string; groups: Group[]; parts: Part[]; say: (t: Tally) => string; /** judged by a drill, not from matches */ drill?: { kind: DrillKind; settles: number; tell: (v: number) => string } }
const per90 = (c: Col) => (t: Tally): number => (t[c] / t.m) * 90;
const ratio = (a: Col, b: Col, least: number) => (t: Tally): number | null => (t[b] < least ? null : t[a] / t[b]);
const minus = (f: (t: Tally) => number | null) => (t: Tally): number | null => { const v = f(t); return v === null ? null : -v; };
const n1 = (v: number): string => (v >= 9.95 ? String(Math.round(v)) : v.toFixed(1));
const pc = (a: number, b: number): string => `${Math.round((100 * a) / Math.max(1, b))}%`;
const OUT: Group[] = ['CB', 'FB', 'DM', 'CM', 'AM', 'W', 'ST'];

export const LOOKS: Record<Trait, Look> = {
  quick: { name: 'Quick', groups: OUT, parts: [{ of: ratio('topS', 'topN', 1), settles: 0.7 }], say: (t) => `reaches ${((t.topS / Math.max(1, t.topN)) * 3.6).toFixed(1)} km/h` },
  upDown: { name: 'Gets up and down', groups: ['FB', 'DM', 'CM', 'AM', 'W', 'ST'], parts: [{ of: per90('trips'), settles: 2, by: { FB: 1, W: 8, ST: 6 } }], say: (t) => `makes the run from his own half to the final third, or back, ${Math.round(per90('trips')(t))} times a match` },
  lasts: { name: 'Does not tire', groups: OUT, parts: [{ of: minus(per90('drop')), settles: 0.7 }, { of: ratio('s1', 'm1', 20), settles: 2 }], say: (t) => t.m1 < 10 ? 'has not played enough late in games for me to say' : `sprints ${Math.round((t.s1 / t.m1) * 10)} metres every ten minutes after the 65th minute, against ${Math.round((t.s0 / Math.max(1, t.m0)) * 10)} before it` },
  works: { name: 'Works hard', groups: OUT, parts: [{ of: per90('dist'), settles: 2 }], say: (t) => `covers ${(per90('dist')(t) / 1000).toFixed(1)} km a match` },
  wins: { name: 'Wins the ball', groups: ['CB', 'FB', 'DM', 'CM', 'AM', 'W'], parts: [{ of: ratio('won', 'tackles', 8), settles: 12, by: { CB: 27, DM: 7 } }, { of: per90('won'), settles: 12, by: { DM: 2, CB: 7, FB: 19 } }], say: (t) => `wins ${n1(per90('won')(t))} tackles a match, ${pc(t.won, t.tackles)} of those he goes for` },
  reads: { name: 'Reads the game', groups: ['CB', 'FB', 'DM', 'CM'], parts: [{ of: per90('cut'), settles: 12, by: { FB: 25, CM: 19 } }], say: (t) => `cuts out ${n1(per90('cut')(t))} passes a match` },
  air: { name: 'Good in the air', groups: OUT, parts: [{ of: ratio('airOk', 'air', 6), settles: 16, by: { FB: 34, W: 12, ST: 4 } }, { of: per90('airOk'), settles: 6, by: { CB: 3, FB: 45 } }], say: (t) => `wins ${n1(per90('airOk')(t))} headers a match, ${pc(t.airOk, t.air)} of them` },
  safe: { name: 'Keeps the ball', groups: ['GK', ...OUT], parts: [{ of: minus(ratio('lost', 'touches', 40)), settles: 2, by: { CB: 20, GK: 4 } }, { of: ratio('ok', 'passes', 40), settles: 3, by: { CB: 20, GK: 5, ST: 8 } }], say: (t) => `finds a team-mate with ${pc(t.ok, t.passes)} of his passes` },
  forward: { name: 'Moves it forward', groups: ['CB', 'FB', 'DM', 'CM', 'AM', 'W'], parts: [{ of: per90('prog'), settles: 6, by: { DM: 4, CM: 3 } }], say: (t) => `plays ${n1(per90('prog')(t))} passes a match that gain real ground` },
  creates: { name: 'Makes chances', groups: ['FB', 'DM', 'CM', 'AM', 'W', 'ST'], parts: [{ of: per90('kp'), settles: 8 }], say: (t) => `sets up ${n1(per90('kp')(t))} shots a match` },
  crosses: { name: 'Gets crosses in', groups: ['FB', 'CM', 'W'], parts: [{ of: per90('cross'), settles: 2 }], say: (t) => `puts in ${n1(per90('cross')(t))} crosses a match` },
  beats: { name: 'Beats his man', groups: OUT, parts: [{ of: per90('beat'), settles: 2, by: { ST: 9 } }], say: (t) => `goes past ${n1(per90('beat')(t))} men a match` },
  carries: { name: 'Carries the ball', groups: OUT, parts: [{ of: per90('carry'), settles: 2, by: { CB: 6, FB: 4 } }], say: (t) => `runs ${Math.round(per90('carry')(t))} metres a match with the ball` },
  longBall: { name: 'Hits it long', groups: ['GK', 'CB', 'FB', 'DM', 'CM'], parts: [{ of: per90('long'), settles: 1.5 }], say: (t) => `plays ${n1(per90('long')(t))} long balls a match` },
  chances: { name: 'Gets chances', groups: ['CM', 'AM', 'W', 'ST'], parts: [{ of: per90('xg'), settles: 5 }], say: (t) => `gets chances worth ${per90('xg')(t).toFixed(2)} goals a match` },
  farShot: { name: 'Shoots from range', groups: ['CM', 'AM', 'W', 'ST'], parts: [{ of: per90('far'), settles: 5, by: { CM: 10 } }], say: (t) => `has ${n1(per90('far')(t))} shots a match from distance` },
  clean: { name: 'Stays out of trouble', groups: ['CB', 'DM', 'CM', 'AM', 'W'], parts: [{ of: minus(per90('fouls')), settles: 7 }], say: (t) => `gives away ${n1(per90('fouls')(t))} fouls a match` },
  claims: { name: 'Comes for crosses', groups: ['GK'], parts: [{ of: per90('claims'), settles: 2 }], say: (t) => `claims ${n1(per90('claims')(t))} balls a match` },
  finishes: { name: 'Finishes well', groups: ['CM', 'AM', 'W', 'ST'], parts: [], say: () => '', drill: { kind: 'shoot', settles: 18, tell: (v) => `puts away ${Math.round(100 * v)}% of his shots when it is just him and the keeper` } },
  stops: { name: 'Stops shots', groups: ['GK'], parts: [], say: () => '', drill: { kind: 'save', settles: 18, tell: (v) => `keeps out ${Math.round(100 * v)}% of shots on target` } },
  delivers: { name: 'Accurate crosses', groups: ['FB', 'CM', 'W'], parts: [], say: () => '', drill: { kind: 'cross', settles: 3, tell: (v) => `puts ${Math.round(100 * v)}% of his crosses where a team-mate can reach them` } },
};
export const sayOf = (k: Trait, r: Row): string => LOOKS[k].say(tally(r));
/** One part of a quality as a bare number, for the lab. */
export const measure = (k: Trait, part: number, r: Row): number | null => LOOKS[k].parts[part]!.of(tally(r));
export const traitsFor = (g: Group): Trait[] => TRAITS.filter((k) => LOOKS[k].groups.includes(g));

// ── Comparing ───────────────────────────────────────────────────────────────

/** For every quality, its parts: what is normal for the position and how far men differ. */
export type Usual = Partial<Record<Trait, Array<{ m: number; s: number } | null>>>;
export function usual(players: Iterable<Player>, g: Group): Usual {
  const men: Tally[] = [];
  for (const p of players) if (groupOf(p.pos[0]!) === g && matchesIn(p.seen) >= 2) men.push(tally(p.seen!));
  const out: Usual = {};
  for (const k of traitsFor(g)) out[k] = LOOKS[k].parts.map((part) => {
    const xs = men.map(part.of).filter((v): v is number => v !== null);
    if (xs.length < 8) return null;
    const m = xs.reduce((a, b) => a + b, 0) / xs.length;
    return { m, s: Math.max(1e-6, Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length)) };
  });
  return out;
}

export interface Mark { z: number; sure: number }
/**
 * How he compares with others in his position, in spreads from the middle.
 * Pulled towards the middle until enough has been seen. `sure` is 0..1.
 * `trial` is what was learned by trying him in our side, `shift` how our side differs from a usual one.
 */
export function mark(k: Trait, g: Group, u: Usual, seen: Row | undefined, trial?: Row, shift?: Shift): Mark {
  const parts = LOOKS[k].parts, a = seen && matchesIn(seen) > 0.3 ? tally(seen) : null, b = trial && matchesIn(trial) > 0.3 ? tally(trial) : null;
  let z = 0, sure = 0, n = 0;
  parts.forEach((part, i) => {
    const nm = u[k]?.[i];
    if (!nm) return;
    n++;
    const need = part.by?.[g] ?? part.settles;
    const va = a ? part.of(a) : null, vb = b ? part.of(b) : null;
    // his own club's style is in what he does there, so watching him there only ever proves so much
    const wa = va === null ? 0 : Math.min(3, matchesIn(seen) / need), wb = vb === null ? 0 : matchesIn(trial) / need;
    const za = va === null ? 0 : (va - nm.m) / nm.s, zb = vb === null ? 0 : (vb - nm.m) / nm.s - (shift?.[k]?.[i] ?? 0);
    z += (wa * za + wb * zb) / (1 + wa + wb);
    sure += (wa + wb) / (1 + wa + wb);
  });
  return n ? { z: z / n, sure: sure / n } : { z: 0, sure: 0 };
}
export type Shift = Partial<Record<Trait, number[]>>;
export interface Tried { seen: Row | undefined; trial: Row; /** where in our side he was tried */ spot: string }
/**
 * Playing for us changes the numbers for everybody, and more on one flank than
 * the other if we ask different things of them. Measure that on the men we tried
 * in each spot, and take it off. With few men in a spot, lean on the others.
 */
export function shiftsOf(g: Group, u: Usual, men: Tried[]): Record<string, Shift> {
  const out: Record<string, Shift> = {};
  for (const m of men) out[m.spot] ??= {};
  for (const k of traitsFor(g)) for (const spot in out) out[spot]![k] = LOOKS[k].parts.map((part, i) => {
    const nm = u[k]?.[i];
    if (!nm) return 0;
    const need = part.by?.[g] ?? part.settles;
    let all = 0, n = 0, here = 0, h = 0;
    for (const x of men) {
      const vb = part.of(tally(x.trial)), va = x.seen && matchesIn(x.seen) > 0.3 ? part.of(tally(x.seen)) : null;
      if (vb === null) continue;
      const wa = va === null ? 0 : Math.min(3, matchesIn(x.seen) / need), d = (vb - nm.m) / nm.s - (va === null ? 0 : (wa / (1 + wa)) * ((va - nm.m) / nm.s));
      all += d; n++; if (x.spot === spot) { here += d; h++; }
    }
    return n ? (here + all / n) / (h + 1) : 0;
  });
  return out;
}
/** In words. */
export const rank = (z: number): string => (z > 1.3 ? 'among the best in the two divisions' : z > 0.55 ? 'better than most' : z > -0.55 ? 'about average' : z > -1.3 ? 'below most' : 'among the weakest');
