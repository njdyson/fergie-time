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
import type { Pos } from '../engine/types.ts';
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
/** When he becomes known for another kind of job, what he did in the old one says little about the new one: begin again, from this match if it was one that did it, or from nothing if it was training. */
export function newJob(p: Player, was: Pos, l?: Line): void {
  if (groupOf(was) === groupOf(p.pos[0]!)) return;
  delete p.seen;
  if (l) noteDown(p, l);
}
/** Last season still counts, but less. */
export const fade = (p: Player): void => { if (p.seen) p.seen = p.seen.map((v) => Math.round(v * 45) / 100); };

// ── Qualities ───────────────────────────────────────────────────────────────

export const TRAITS = ['quick', 'upDown', 'lasts', 'works', 'wins', 'reads', 'air', 'safe', 'forward', 'creates', 'crosses', 'beats', 'carries', 'longBall', 'chances', 'farShot', 'clean', 'claims', 'finishes', 'stops', 'delivers'] as const;
export type Trait = (typeof TRAITS)[number];

interface Part { of: (t: Tally) => number | null; settles: number; by?: Partial<Record<Group, number>> }
/** An exact number, for anyone who would rather judge for himself. */
interface Fig { label: string; of: (t: Tally) => number | null; show: (v: number) => string }
interface Look { name: string; /** as in "for finishing, he is..." */ noun: string; groups: Group[]; parts: Part[]; figs: Fig[]; /** judged by a drill, not from matches */ drill?: { kind: DrillKind; settles: number; label: string } }
const per90 = (c: Col) => (t: Tally): number => (t[c] / t.m) * 90;
const ratio = (a: Col, b: Col, least: number) => (t: Tally): number | null => (t[b] < least ? null : t[a] / t[b]);
const minus = (f: (t: Tally) => number | null) => (t: Tally): number | null => { const v = f(t); return v === null ? null : -v; };
const n1 = (v: number): string => (v >= 9.95 ? String(Math.round(v)) : v.toFixed(1));
const pc = (v: number): string => `${Math.round(100 * v)}%`;
const whole = (v: number): string => String(Math.round(v));
const fig = (label: string, of: Fig['of'], show: Fig['show'] = n1): Fig => ({ label, of, show });
const OUT: Group[] = ['CB', 'FB', 'DM', 'CM', 'AM', 'W', 'ST'];

export const LOOKS: Record<Trait, Look> = {
  quick: { name: 'Quick', noun: 'pace', groups: OUT, parts: [{ of: ratio('topS', 'topN', 1), settles: 0.4, by: { CB: 0.2 } }], figs: [fig('Top speed, km/h', (t) => (t.topN ? (t.topS / t.topN) * 3.6 : null), (v) => v.toFixed(1))] },
  upDown: { name: 'Gets up and down', noun: 'getting up and down', groups: ['FB', 'DM', 'CM', 'AM', 'W', 'ST'], parts: [{ of: per90('trips'), settles: 1, by: { W: 3.5, ST: 4, CM: 2 } }], figs: [fig('Runs up and back a match', per90('trips'), whole)] },
  lasts: { name: 'Does not tire', noun: 'lasting the game', groups: OUT, parts: [{ of: minus(per90('drop')), settles: 0.6, by: { W: 0.5 } }, { of: ratio('s1', 'm1', 20), settles: 2, by: { CB: 1.8, FB: 3, ST: 2.2, DM: 1.5 } }], figs: [fig('Metres sprinted every ten minutes, up to the 65th', (t) => (t.m0 < 10 ? null : (t.s0 / t.m0) * 10), whole), fig('The same, after the 65th', (t) => (t.m1 < 10 ? null : (t.s1 / t.m1) * 10), whole)] },
  works: { name: 'Works hard', noun: 'work rate', groups: OUT, parts: [{ of: per90('dist'), settles: 1, by: { CB: 1.3, W: 1.7, FB: 0.7, DM: 0.4, CM: 0.7 } }], figs: [fig('Kilometres a match', (t) => per90('dist')(t) / 1000, (v) => v.toFixed(1))] },
  wins: { name: 'Wins the ball', noun: 'winning the ball', groups: ['CB', 'FB', 'DM', 'CM', 'AM', 'W'], parts: [{ of: ratio('won', 'tackles', 8), settles: 10, by: { CB: 13.5, DM: 8, FB: 8.5, CM: 8.5, W: 7.5 } }, { of: per90('won'), settles: 7, by: { CB: 5, DM: 2.7, FB: 25, W: 9 } }], figs: [fig('Tackles won a match', per90('won')), fig('Tackles won', ratio('won', 'tackles', 1), pc)] },
  reads: { name: 'Reads the game', noun: 'reading the game', groups: ['CB', 'FB', 'DM', 'CM'], parts: [{ of: per90('cut'), settles: 13, by: { FB: 27, DM: 7, CM: 12, CB: 5.5 } }], figs: [fig('Passes cut out a match', per90('cut'))] },
  air: { name: 'Good in the air', noun: 'his play in the air', groups: OUT, parts: [{ of: ratio('airOk', 'air', 6), settles: 8, by: { CB: 7.5, FB: 15.5, DM: 8.5, ST: 3, CM: 17 } }, { of: per90('airOk'), settles: 6, by: { CB: 3.5, FB: 8, W: 8, ST: 3, DM: 4.5 } }], figs: [fig('Headers won a match', per90('airOk')), fig('Headers won', ratio('airOk', 'air', 1), pc)] },
  safe: { name: 'Keeps the ball', noun: 'keeping the ball', groups: ['GK', ...OUT], parts: [{ of: minus(ratio('lost', 'touches', 40)), settles: 3, by: { CB: 7.5, FB: 6, GK: 3.5 } }, { of: ratio('ok', 'passes', 40), settles: 3, by: { GK: 4, CB: 5, FB: 3.5, ST: 3.5, W: 7.5 } }], figs: [fig('Passes completed', ratio('ok', 'passes', 1), pc), fig('Lost the ball, per hundred touches', (t) => (t.touches ? (100 * t.lost) / t.touches : null))] },
  forward: { name: 'Moves it forward', noun: 'moving the ball forward', groups: ['CB', 'FB', 'DM', 'CM', 'AM', 'W'], parts: [{ of: per90('prog'), settles: 3.5, by: { CB: 4.5, FB: 4.5, DM: 12, CM: 8.5, W: 7.5 } }], figs: [fig('Passes that gain ground a match', per90('prog'))] },
  creates: { name: 'Makes chances', noun: 'making chances', groups: ['FB', 'CM', 'AM', 'W', 'ST'], parts: [{ of: per90('kp'), settles: 4, by: { CM: 8, ST: 3.5, FB: 6.5 } }], figs: [fig('Shots set up a match', per90('kp'))] },
  crosses: { name: 'Gets crosses in', noun: 'getting crosses in', groups: ['FB', 'CM', 'W'], parts: [{ of: per90('cross'), settles: 1, by: { CM: 3, W: 2, FB: 1.6 } }], figs: [fig('Crosses a match', per90('cross'))] },
  beats: { name: 'Beats his man', noun: 'beating his man', groups: OUT, parts: [{ of: per90('beat'), settles: 1, by: { CB: 3, CM: 0.8, FB: 5, DM: 9, ST: 4 } }], figs: [fig('Men beaten a match', per90('beat'))] },
  carries: { name: 'Carries the ball', noun: 'carrying the ball', groups: OUT, parts: [{ of: per90('carry'), settles: 1.2, by: { CB: 2.1, DM: 2, ST: 3, FB: 3, W: 2.4 } }], figs: [fig('Metres with the ball a match', per90('carry'), whole)] },
  longBall: { name: 'Hits it long', noun: 'hitting it long', groups: ['GK', 'CB', 'FB', 'DM', 'CM'], parts: [{ of: per90('long'), settles: 1, by: { GK: 1.7, DM: 0.6, CM: 0.4 } }], figs: [fig('Long balls a match', per90('long'))] },
  chances: { name: 'Gets chances', noun: 'getting chances', groups: ['CM', 'AM', 'W', 'ST'], parts: [{ of: per90('xg'), settles: 3, by: { W: 5, ST: 5 } }], figs: [fig('Goals his chances were worth a match', per90('xg'), (v) => v.toFixed(2))] },
  farShot: { name: 'Shoots from range', noun: 'shooting from range', groups: ['CM', 'AM', 'W', 'ST'], parts: [{ of: per90('far'), settles: 1.3, by: { CM: 2, W: 2.5, ST: 0.6 } }], figs: [fig('Shots from range a match', per90('far'))] },
  clean: { name: 'Stays out of trouble', noun: 'staying out of trouble', groups: ['CB', 'DM', 'CM', 'AM', 'W'], parts: [{ of: minus(per90('fouls')), settles: 6, by: { CM: 22, DM: 14 } }], figs: [fig('Fouls a match', per90('fouls'))] },
  claims: { name: 'Comes for crosses', noun: 'coming for crosses', groups: ['GK'], parts: [{ of: per90('claims'), settles: 4.2 }], figs: [fig('Balls claimed a match', per90('claims'))] },
  finishes: { name: 'Finishes well', noun: 'finishing', groups: ['CM', 'AM', 'W', 'ST'], parts: [], figs: [], drill: { kind: 'shoot', settles: 18, label: 'Shots scored, one on one' } },
  stops: { name: 'Stops shots', noun: 'stopping shots', groups: ['GK'], parts: [], figs: [], drill: { kind: 'save', settles: 25, label: 'Shots on target saved' } },
  delivers: { name: 'Accurate crosses', noun: 'accurate crossing', groups: ['FB', 'CM', 'W'], parts: [], figs: [], drill: { kind: 'cross', settles: 3, label: 'Crosses a team-mate could reach' } },
};
/** The exact numbers behind a quality, null where he has done too little to have one. */
export const figuresOf = (k: Trait, r: Row | undefined): Array<number | null> => { const t = r && matchesIn(r) > 0.3 ? tally(r) : null; return LOOKS[k].figs.map((f) => (t ? f.of(t) : null)); };
/** What is ordinary in the position, for the same numbers. */
export function usualFigures(players: Iterable<Player>, g: Group): Partial<Record<Trait, Array<number | null>>> {
  const men = [...players].filter((p) => groupOf(p.pos[0]!) === g && matchesIn(p.seen) >= 2), out: Partial<Record<Trait, Array<number | null>>> = {};
  for (const k of traitsFor(g)) { const all = men.map((p) => figuresOf(k, p.seen)); out[k] = LOOKS[k].figs.map((_, i) => { const xs = all.map((f) => f[i]!).filter((v) => v !== null); return xs.length < 8 ? null : xs.reduce((a, b) => a + b, 0) / xs.length; }); }
  return out;
}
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
/** The same bands as `rank`, as a letter, with the middle ones split so that men who are all about average can be told apart. */
const GRADES: Array<[number, string]> = [[1.8, 'A+'], [1.3, 'A'], [0.9, 'B+'], [0.55, 'B'], [0.2, 'C+'], [-0.2, 'C'], [-0.55, 'C-'], [-0.9, 'D+'], [-1.3, 'D']];
export const grade = (z: number): string => GRADES.find(([over]) => z > over)?.[1] ?? 'E';
/** In words. Men in a drill are only measured against the others who did it. */
export const rank = (z: number, k: Trait): string => { const of = LOOKS[k].drill ? 'of those I tested' : 'in the two divisions'; return z > 1.3 ? `among the best ${of}` : z > 0.55 ? 'better than most' : z > -0.55 ? 'about average' : z > -1.3 ? 'below most' : `among the weakest ${of}`; };
