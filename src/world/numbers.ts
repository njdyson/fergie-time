/**
 * The season in figures: what the analysis room is made of. Every match in both
 * divisions is played in full, and this keeps what was counted.
 *
 * Nothing here comes from a player's true qualities, only from what he did.
 * Kept small on purpose, because it is part of the save: season totals for every
 * player, match by match figures for both sides and for my own men, every shot,
 * and where each side got the ball.
 */
import { clamp } from '../engine/pitch.ts';
import type { Focus, Side } from '../engine/types.ts';
import type { Line, Report } from './report.ts';
import { groupOf, type Group } from './style.ts';
import type { Fixture, World } from './types.ts';

/** Saved as plain rows of numbers. Add to the end only: saves remember the order. */
export const COLS = ['mins', 'apps', 'starts', 'goals', 'shots', 'onTarget', 'xg', 'assists', 'keyPasses', 'xa', 'threat', 'offsides', 'touches', 'passes', 'passesOk', 'progressive', 'through', 'switches', 'crosses', 'crossesOk', 'firstTime', 'carryDist', 'takeOns', 'takeOnsOk', 'fouled', 'lost', 'tackles', 'tacklesOk', 'interceptions', 'won', 'blocks', 'clearances', 'aerials', 'aerialsOk', 'fouls', 'dist', 'sprint', 'saves', 'claims', 'conceded', 'up', 'back', 'top', 'topN', 'drop', 'fwd', 'far', 'len', 'kept', 'farShots', 'rating', 'close', 'head', 'tested', 'faced', 'goalsKept', 'valued', 'stopped', 'closed', 'headed', 'range', 'ranged'] as const;
export type Col = (typeof COLS)[number];
export type Row = number[];
const AT = Object.fromEntries(COLS.map((c, i) => [c, i])) as Record<Col, number>;
export const cell = (r: Row, c: Col): number => r[AT[c]] ?? 0;
const r2 = (v: number): number => Math.round(v * 100) / 100, r3 = (v: number): number => Math.round(v * 1000) / 1000;

/** One man in one kind of position: totals, and each figure squared over its minutes, which is what tells a steady man from a streaky one. */
export interface Tally { n: Row; q: Row }
/** [side, player, minute, x, y, chance in a hundred, what came of it, how] with the shooter attacking left to right */
export type Shot = [Side, string, number, number, number, number, 'goal' | 'save' | 'miss' | 'block' | 'post', string];
export const DIALS = ['mentality', 'line', 'press', 'counterPress', 'compact', 'marking', 'tempo', 'direct', 'width'] as const;
export type Dial = (typeof DIALS)[number];
/** How my side was set up at kick-off. */
export interface Plan { by: string; dials: number[]; focus: Focus; xi: string[]; /** times the instructions changed once it had started */ told: number }
export interface Game {
  f: number; md: number; cup: boolean; h: string; a: string; s: [number, number]; poss: [number, number];
  row: [Row, Row]; shape: [string, string];
  /** where each side got the ball, 12 by 8 attacking left to right, one letter a square */
  zone: [string, string];
  shots: Shot[];
  plan?: Plan;
}
export interface Season { season: number; /** the first matchday that was kept */ from: number; men: Record<string, Partial<Record<Group, Tally>>>; games: Game[]; /** my own men, match by match: fixture, kind of position, figures */ mine: Record<string, Array<[number, Group, Row]>> }
export interface Numbers { now: Season; last: Season | null; /** the friendlies before a career began, when there is nothing else to go on */ pre?: Season }

// ── Keeping ─────────────────────────────────────────────────────────────────

export function rowFor(l: Line): Row {
  const s = l.st, g = l.legs, w = l.way, long = g && g.m0 + g.m1 >= 30;
  const v: Record<Col, number> = {
    mins: Math.round(l.mins), apps: 1, starts: l.started ? 1 : 0, goals: s.goals, shots: s.shots, onTarget: s.onTarget, xg: r3(s.xg), assists: s.assists, keyPasses: s.keyPasses, xa: r3(s.xa), threat: r3(s.threat), offsides: s.offsides,
    touches: s.touches, passes: s.passes, passesOk: s.passesOk, progressive: s.progressive, through: s.through, switches: s.switches, crosses: s.crosses, crossesOk: s.crossesOk, firstTime: s.firstTime, carryDist: Math.round(s.carryDist), takeOns: s.takeOns, takeOnsOk: s.takeOnsOk,
    fouled: s.fouled, lost: s.lost, tackles: s.tackles, tacklesOk: s.tacklesOk, interceptions: s.interceptions, won: s.won, blocks: s.blocks, clearances: s.clearances, aerials: s.aerials, aerialsOk: s.aerialsOk, fouls: s.fouls, dist: Math.round(s.dist), sprint: Math.round(s.sprint),
    saves: s.saves, claims: s.claims, conceded: s.conceded, up: g?.up ?? 0, back: g?.back ?? 0, top: long ? r2(g.top) : 0, topN: long ? 1 : 0, drop: g ? r2(Math.max(0, g.e0 - g.e1)) : 0,
    fwd: w?.fwd ?? 0, far: w?.far ?? 0, len: w?.len ?? 0, kept: w?.kept ?? 0, farShots: l.trace.shootFar, rating: l.rating,
    close: r3(s.close), range: r3(s.range), head: r3(s.head), tested: s.tested, faced: r3(s.faced), goalsKept: r3(s.kept), valued: Math.round(l.mins), stopped: s.saves, closed: s.shots - s.headed - s.ranged, headed: s.headed, ranged: s.ranged,
  };
  return COLS.map((c) => v[c]);
}
const add = (a: Row | undefined, b: Row): Row => COLS.map((_, i) => r3((a?.[i] ?? 0) + (b[i] ?? 0)));
export const sumRows = (rows: Row[]): Row => rows.reduce<Row>((a, b) => add(a, b), COLS.map(() => 0));

const ZERO = 35, MOST = 56; // '#' to '[': no quote or backslash, so it is stored as it stands
const packZone = (v: number[]): string => String.fromCharCode(...v.map((x) => ZERO + Math.min(MOST, x)));
export const zoneOf = (s: string): number[] => Array.from(s, (c) => c.charCodeAt(0) - ZERO);

const blank = (w: World): Season => ({ season: w.season, from: w.md, men: {}, games: [], mine: {} });
export const seasonOf = (w: World): Season => (w.numbers ??= { now: blank(w), last: null }).now;

/** Before the score goes in and before anybody changes his tactics. */
export function keepNumbers(w: World, f: Fixture, rep: Report): void {
  const S = seasonOf(w), side = f.home === w.me ? 0 : f.away === w.me ? 1 : -1;
  const row: [Row, Row] = [sumRows([]), sumRows([])], zone: [number[], number[]] = [new Array<number>(96).fill(0), new Array<number>(96).fill(0)];
  for (const l of rep.lines) {
    if (l.mins <= 0) continue;
    const [r, g] = tallyUp(S, l);
    row[l.side] = add(row[l.side], r);
    l.heat.forEach((v, i) => { zone[l.side][i]! += v; });
    if (l.side === side) (S.mine[l.id] ??= []).push([f.id, g, r]);
  }
  // a side has one clock, not eleven
  for (const r of row) { r[AT.mins] = Math.round(rep.ticks / 600); r[AT.apps] = 1; }
  const shape = (id: string): string => w.clubs.find((c) => c.id === id)!.tactic.name;
  const g: Game = {
    f: f.id, md: f.md, cup: f.comp === 'cup', h: f.home, a: f.away, s: [rep.score[0], rep.score[1]], poss: rep.poss, row, shape: [shape(f.home), shape(f.away)], zone: [packZone(zone[0]), packZone(zone[1])],
    shots: rep.shots.map((s) => [s.side, s.id, s.min, Math.round(s.x), Math.round(s.y), Math.round(s.xg * 100), s.out, s.how]),
  };
  if (side >= 0) {
    const t = w.clubs.find((c) => c.id === w.me)!.tactic;
    g.plan = { by: w.me, dials: DIALS.map((k) => Math.round(t[k] * 100)), focus: t.focus, xi: rep.lines.filter((l) => l.side === side && l.started).map((l) => l.id), told: rep.told?.[side as Side] ?? 0 };
  }
  S.games.push(g);
}
/** The friendlies, for a first look at everybody. They count towards nothing. */
export function keepFriendlies(w: World, reps: Report[]): void {
  seasonOf(w);
  const S = (w.numbers!.pre = blank(w));
  for (const rep of reps) for (const l of rep.lines) if (l.mins > 0) tallyUp(S, l);
}
function tallyUp(S: Season, l: Line): [Row, Group] {
  const r = rowFor(l), g = groupOf(l.pos), t = ((S.men[l.id] ??= {})[g] ??= { n: [], q: [] }), m = Math.max(5, r[0]!);
  t.n = add(t.n, r); t.q = COLS.map((_, i) => r2((t.q[i] ?? 0) + (r[i]! * r[i]!) / m));
  return [r, g];
}
/** A new season: the one just gone is kept without its shots and maps, and the one before that is let go. */
export function turnPage(w: World): void {
  const was = w.numbers?.now;
  w.numbers = { last: was ? { ...was, games: was.games.map((g) => ({ ...g, shots: [], zone: ['', ''] })) } : null, now: blank(w) };
}

// ── Figures ─────────────────────────────────────────────────────────────────

export type Family = 'goal' | 'pass' | 'ball' | 'win' | 'run' | 'keep' | 'all';
export const FAMILY: Record<Family, string> = { all: 'Overall', goal: 'In front of goal', pass: 'Passing', ball: 'On the ball', win: 'Winning it', run: 'Running', keep: 'In goal' };
/** `of` is what it is counted against: nothing means every 90 minutes. */
export interface Fig { key: string; name: string; fam: Family; num: Col; of?: Col; show: (v: number) => string; /** having less of it is better */ less?: boolean; /** a share of tries, so chance alone moves it */ share?: boolean; k?: number; /** the minutes it has been kept for, where that is not all of them: a career begun before it was counted */ over?: Col; /** how far one try moves it, as a standard deviation: measured in the lab */ each?: number; /** more or less than usual, so it can fall below nothing */ either?: boolean }
const d1 = (v: number): string => v.toFixed(1), d2 = (v: number): string => v.toFixed(2), int = (v: number): string => String(Math.round(v)), pct = (v: number): string => `${Math.round(v * 100)}%`, m = (v: number): string => `${Math.round(v)}m`, signed = (v: number): string => `${v >= 0.005 ? '+' : ''}${v.toFixed(2)}`.replace(/^-(?=[0.]+$)/, '');
const per = (name: string, fam: Family, num: Col, show = d1, more: Partial<Fig> = {}): Fig => ({ key: num, name, fam, num, show, ...more });
const share = (name: string, fam: Family, num: Col, of: Col): Fig => ({ key: `${num}/${of}`, name, fam, num, of, show: pct, share: true });
const mean = (name: string, fam: Family, num: Col, of: Col, show: (v: number) => string, more: Partial<Fig> = {}): Fig => ({ key: `${num}/${of}`, name, fam, num, of, show, ...more });

/** Named and counted as on the page after a match. */
export const FIGS: Fig[] = [
  mean('Average rating', 'all', 'rating', 'apps', d2),
  per('Goals', 'goal', 'goals', d2), per('Expected goals', 'goal', 'xg', d2), per('Shots', 'goal', 'shots'), per('On target', 'goal', 'onTarget'), share('Share on target', 'goal', 'onTarget', 'shots'), mean('Goals added, 10 shots in the box', 'goal', 'close', 'closed', signed, { k: 10, each: 0.245, either: true }), mean('Goals added, 10 from range', 'goal', 'range', 'ranged', signed, { k: 10, each: 0.22, either: true }), mean('Goals added, 10 headers', 'goal', 'head', 'headed', signed, { k: 10, each: 0.245, either: true }), mean('Expected goals a shot', 'goal', 'xg', 'shots', d2), per('Shots from range', 'goal', 'farShots'), per('Assists', 'goal', 'assists', d2), per('Expected assists', 'goal', 'xa', d2), per('Chances made', 'goal', 'keyPasses'), per('Threat added', 'goal', 'threat', (v) => v.toFixed(3)), per('Offside', 'goal', 'offsides', d1, { less: true }),
  per('Passes', 'pass', 'passes'), share('Found his man', 'pass', 'passesOk', 'passes'), mean('Average length', 'pass', 'len', 'kept', (v) => `${v.toFixed(1)}m`), per('Forward passes', 'pass', 'fwd'), per('Gained 10m or more', 'pass', 'progressive'), per('30m or more', 'pass', 'far'), per('Through balls', 'pass', 'through'), per('Switches of play', 'pass', 'switches'), per('Crosses', 'pass', 'crosses'), share('Crosses found', 'pass', 'crossesOk', 'crosses'), per('First time', 'pass', 'firstTime'),
  per('Touches', 'ball', 'touches', int), per('Carried it', 'ball', 'carryDist', m), per('Took his man on', 'ball', 'takeOns'), share('Got past him', 'ball', 'takeOnsOk', 'takeOns'), per('Fouled', 'ball', 'fouled'), per('Lost it', 'ball', 'lost', d1, { less: true }), mean('Touches per loss', 'ball', 'touches', 'lost', d1),
  per('Tackles tried', 'win', 'tackles'), share('Tackles won', 'win', 'tacklesOk', 'tackles'), per('Passes cut out', 'win', 'interceptions'), per('Won it back', 'win', 'won'), per('Shots blocked', 'win', 'blocks'), per('Clearances', 'win', 'clearances'), per('Headers', 'win', 'aerials'), share('Headers won', 'win', 'aerialsOk', 'aerials'), per('Fouls', 'win', 'fouls', d1, { less: true }),
  per('Covered', 'run', 'dist', (v) => `${(v / 1000).toFixed(1)}km`), per('Sprinted', 'run', 'sprint', m), mean('Fastest, on average', 'run', 'top', 'topN', (v) => `${v.toFixed(1)}km/h`, { k: 3.6 }), per('Runs up the pitch', 'run', 'up'), per('Runs back', 'run', 'back'), per('Freshness used', 'run', 'drop', pct, { less: true }),
  per('Saves', 'keep', 'saves'), share('Shots on target saved', 'keep', 'stopped', 'tested'), per('Expected goals on target, faced', 'keep', 'faced', d2, { over: 'valued' }), per('Goals kept out', 'keep', 'goalsKept', signed, { over: 'valued', either: true }), per('Crosses claimed', 'keep', 'claims'), per('Conceded', 'keep', 'conceded', d1, { less: true }),
];
export const figBy = (key: string): Fig => FIGS.find((f) => f.key === key) ?? FIGS[0]!;

/** The figure itself, or null where he never did the thing it is counted against. */
export function valueOf(f: Fig, r: Row): number | null {
  const by = f.of ? cell(r, f.of) : cell(r, f.over ?? 'mins') / 90;
  return by > 0 ? ((f.k ?? 1) * cell(r, f.num)) / by : null;
}
/** How much a figure moves from match to match for one man, pooled over everybody given, per minute played. */
export function swing(f: Fig, all: Tally[]): number {
  let s = 0, n = 0;
  for (const t of all) { const k = cell(t.n, 'apps'), M = cell(t.n, f.over ?? 'mins'), x = cell(t.n, f.num); if (k < 2 || !M) continue; s += Math.max(0, cell(t.q, f.num) - (x * x) / M); n += k - 1; }
  return n ? s / n : 0;
}
/**
 * How far out the figure could be through luck alone, one standard error. His
 * own ups and downs, steadied by everybody else's while he has few matches.
 * Null for averages that are not counted by the minute or by the try.
 */
export function wobble(f: Fig, t: Tally, pooled: number): number | null {
  if (f.share) { const n = cell(t.n, f.of!), p = (cell(t.n, f.num) + 1) / (n + 2); return n > 0 ? Math.sqrt((p * (1 - p)) / n) : null; }
  if (f.each) { const n = cell(t.n, f.of!); return n > 0 ? ((f.k ?? 1) * f.each) / Math.sqrt(n) : null; }
  if (f.of) return null;
  const k = cell(t.n, 'apps'), M = cell(t.n, f.over ?? 'mins'), x = cell(t.n, f.num), own = Math.max(0, cell(t.q, f.num) - (x * x) / M);
  return M ? 90 * Math.sqrt((own + 6 * pooled) / (k - 1 + 6) / M) : null;
}
/** Four times out of five the truth of a figure is within this many standard errors. */
export const FOUR_IN_FIVE = 1.28;
/** Of all the difference between these men, the share that is them and not the luck of the matches so far, 0 to 1. */
export function settled(vals: Array<{ v: number; se: number | null }>): number | null {
  const xs = vals.filter((x) => x.se !== null);
  if (xs.length < 8) return null;
  const mid = xs.reduce((a, x) => a + x.v, 0) / xs.length, all = xs.reduce((a, x) => a + (x.v - mid) ** 2, 0) / (xs.length - 1), luck = xs.reduce((a, x) => a + x.se! ** 2, 0) / xs.length;
  return all > 0 ? clamp(1 - luck / all, 0, 1) : null;
}
/** His season in one kind of position, or in all of them together. */
export function tallyOf(s: Season, id: string, g: Group | ''): Tally | null {
  const by = s.men[id];
  if (!by) return null;
  if (g) return by[g] ?? null;
  const ts = Object.values(by);
  return ts.length === 1 ? ts[0]! : { n: sumRows(ts.map((t) => t.n)), q: sumRows(ts.map((t) => t.q)) };
}
/** What he has mostly played as. */
export const playedAs = (s: Season, id: string): Group | null => (Object.entries(s.men[id] ?? {}) as Array<[Group, Tally]>).sort((a, b) => cell(b[1].n, 'mins') - cell(a[1].n, 'mins'))[0]?.[0] ?? null;

// ── Overall scores ──────────────────────────────────────────────────────────

export type Broad = 'att' | 'pas' | 'def' | 'phy' | 'gk';
export const BROAD: Record<Broad, { name: string; short: string }> = { gk: { name: 'Goalkeeping', short: 'Gk' }, att: { name: 'Attacking', short: 'Att' }, pas: { name: 'Passing', short: 'Pas' }, def: { name: 'Defending', short: 'Def' }, phy: { name: 'Physical', short: 'Phy' } };
/** Only figures that say how well he does a thing. How often he does it says more about his team. */
export const GOES_IN: Record<Broad, string[]> = {
  att: ['goals', 'xg', 'onTarget', 'close/closed', 'threat', 'takeOns', 'takeOnsOk/takeOns'], pas: ['fwd', 'progressive', 'far', 'through', 'switches', 'passesOk/passes'],
  def: ['tacklesOk/tackles', 'interceptions', 'won', 'aerialsOk/aerials'], phy: ['dist', 'sprint', 'top/topN'], gk: ['stopped/tested', 'goalsKept', 'claims'],
};
/** Minutes before a man's figures are worth averaging. The friendlies are all there is at the start, so less will do. */
const ENOUGH = 450, FRIENDLY = 150, FEW = 12;
/** His scores out of 100, where 50 is ordinary for the position, and where they come from. */
export interface Scores { at: Partial<Record<Broad, number>>; g: Group; mins: number; season: Season; pre: boolean }
const worked = new WeakMap<Season, { key: string; out: Map<string, Scores> }>();
/** Everybody's scores in one season, each man beside the others who played where he did. The plain average of his places, and never anything to do with a rating. */
function scoresIn(s: Season, pre: boolean): Map<string, Scores> {
  const key = `${s.games.length}.${Object.keys(s.men).length}`, had = worked.get(s);
  if (had?.key === key) return had.out;
  const out = new Map<string, Scores>(), by = new Map<Group, Array<{ id: string; t: Tally; mins: number }>>(), most = new Map<string, number>();
  for (const [id, gs] of Object.entries(s.men)) for (const [g, t] of Object.entries(gs) as Array<[Group, Tally]>) { const mins = cell(t.n, 'mins'); if (mins >= (pre ? FRIENDLY : ENOUGH)) { const a = by.get(g) ?? []; a.push({ id, t, mins }); by.set(g, a); } }
  for (const [g, men] of by) {
    if (men.length < FEW) continue;
    const sums = men.map((): Partial<Record<Broad, number[]>> => ({}));
    for (const k of g === 'GK' ? (['gk', 'pas'] as const) : (['att', 'pas', 'def', 'phy'] as const)) for (const fk of GOES_IN[k]) {
      const f = figBy(fk), vs = men.map((m) => valueOf(f, m.t.n)), all = vs.filter((v) => v !== null).sort((a, b) => a - b);
      if (all.length < 5) continue;
      vs.forEach((v, i) => { if (v !== null) (sums[i]![k] ??= []).push(placeOf(all, v, f.less)); });
    }
    men.forEach((m, i) => {
      // a man who has played in two kinds of position is judged on the one he has played most
      if ((most.get(m.id) ?? 0) >= m.mins) return;
      most.set(m.id, m.mins);
      out.set(m.id, { at: Object.fromEntries(Object.entries(sums[i]!).map(([k, v]) => [k, Math.round((100 * v.reduce((a, b) => a + b, 0)) / v.length)])), g, mins: m.mins, season: s, pre });
    });
  }
  worked.set(s, { key, out });
  return out;
}
/** Where a value falls among the others, 0 to 1, with 1 the best. */
export function placeOf(all: number[], v: number, less = false): number { let k = 0; for (const x of all) k += x < v - 1e-9 ? 1 : x <= v + 1e-9 ? 0.5 : 0; const p = all.length ? k / all.length : 0.5; return less ? 1 - p : p; }
/** This season once he has played enough of it, last season until then, and the friendlies when there is nothing else. */
export function scoresOf(w: World, id: string): Scores | null {
  const n = w.numbers;
  return !n ? null : scoresIn(n.now, false).get(id) ?? (n.last && scoresIn(n.last, false).get(id)) ?? (n.pre && scoresIn(n.pre, true).get(id)) ?? null;
}

// ── Sides ───────────────────────────────────────────────────────────────────

/** One match from one side of it. */
export interface View { g: Game; side: Side; own: Row; opp: Row; opponent: string }
export const views = (s: Season, club: string): View[] => s.games.filter((g) => g.h === club || g.a === club).map((g) => view(g, g.h === club ? 0 : 1));
export const view = (g: Game, side: Side): View => ({ g, side, own: g.row[side], opp: g.row[1 - side]!, opponent: side ? g.h : g.a });
/** A figure for a side: a pair to divide, so matches can be added up properly. */
export interface TeamFig { key: string; name: string; get: (v: View) => [number, number]; show: (v: number) => string; less?: boolean }
const time = (v: View): number => cell(v.own, 'mins') / 90;
const mine = (key: string, name: string, c: Col, show = d1, less = false): TeamFig => ({ key, name, get: (v) => [cell(v.own, c), time(v)], show, less });
const theirs = (key: string, name: string, c: Col, show = d1): TeamFig => ({ key, name, get: (v) => [cell(v.opp, c), time(v)], show, less: true });
const won = ({ g, side }: View): number => { const d = g.s[side] - g.s[1 - side]!; return d > 0 ? 3 : d === 0 ? 1 : 0; };
export const TEAM: TeamFig[] = [
  { key: 'pts', name: 'Points', get: (v) => [won(v), 1], show: d2 }, { key: 'gf', name: 'Goals', get: (v) => [v.g.s[v.side], 1], show: d2 }, { key: 'ga', name: 'Goals against', get: (v) => [v.g.s[1 - v.side]!, 1], show: d2, less: true },
  { key: 'xgd', name: 'Expected goals, for less against', get: (v) => [cell(v.own, 'xg') - cell(v.opp, 'xg'), time(v)], show: (v) => `${v > 0 ? '+' : ''}${v.toFixed(2)}` },
  mine('xg', 'Expected goals', 'xg', d2), theirs('xga', 'Expected goals against', 'xg', d2), mine('shots', 'Shots', 'shots'), theirs('shotsA', 'Shots against', 'shots'),
  { key: 'xgShot', name: 'Expected goals a shot', get: (v) => [cell(v.own, 'xg'), cell(v.own, 'shots')], show: d2 }, { key: 'xgShotA', name: 'Expected goals a shot, against', get: (v) => [cell(v.opp, 'xg'), cell(v.opp, 'shots')], show: d2, less: true },
  { key: 'poss', name: 'Possession', get: (v) => [v.g.poss[v.side], 100], show: pct }, mine('passes', 'Passes', 'passes', int), { key: 'found', name: 'Passes found', get: (v) => [cell(v.own, 'passesOk'), cell(v.own, 'passes')], show: pct },
  { key: 'length', name: 'Average pass', get: (v) => [cell(v.own, 'len'), cell(v.own, 'kept')], show: (v) => `${v.toFixed(1)}m` }, mine('prog', 'Passes that gained 10m or more', 'progressive', int), mine('far', 'Passes of 30m or more', 'far', int), mine('through', 'Through balls', 'through'), mine('crosses', 'Crosses', 'crosses'), mine('beat', 'Men beaten', 'takeOnsOk'), mine('lost', 'Lost it', 'lost', int, true),
  { key: 'ppda', name: 'Their passes for each time we win it or foul', get: (v) => [cell(v.opp, 'passes'), cell(v.own, 'tacklesOk') + cell(v.own, 'interceptions') + cell(v.own, 'fouls')], show: d1 },
  mine('won', 'Won it back', 'won', int), mine('fouls', 'Fouls', 'fouls', d1, true), { key: 'air', name: 'Headers won', get: (v) => [cell(v.own, 'aerialsOk'), cell(v.own, 'aerialsOk') + cell(v.opp, 'aerialsOk')], show: pct },
  mine('dist', 'Covered, all together', 'dist', (v) => `${(v / 1000).toFixed(0)}km`), mine('sprint', 'Sprinted, all together', 'sprint', (v) => `${(v / 1000).toFixed(1)}km`),
];
export const teamBy = (key: string): TeamFig => TEAM.find((f) => f.key === key) ?? TEAM[0]!;
/** Added up over matches first and divided after. */
export function teamValue(f: TeamFig, vs: View[]): number | null {
  let a = 0, b = 0;
  for (const v of vs) { const [x, y] = f.get(v); a += x; b += y; }
  return b > 0 ? a / b : null;
}
