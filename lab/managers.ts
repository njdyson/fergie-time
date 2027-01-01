/**
 * The managers skill.ts compares. Everybody but the two called `true...` uses only what the screens
 * show: rating bands, prices, figures. An Eye turns that into one number per man, in the units of a level.
 */
import type { MatchSetup, Side, SkillKey, Tactic } from '../src/engine/types.ts';
import { atHome } from '../src/engine/roles.ts';
import { clamp } from '../src/engine/pitch.ts';
import { clubOf, squadOf } from '../src/world/brains.ts';
import type { asking, bid, sign } from '../src/world/market.ts';
import * as market from '../src/world/market.ts';
import { readFileSync } from 'node:fs';
import { asSeen, guess, rate, type Player } from '../src/world/player.ts';
import { cell, FIGS, figBy, scoresOf, settled, swing, tallyOf, type Broad, teamBy, teamValue, valueOf, views, wobble, type Season } from '../src/world/numbers.ts';
import { groupOf, type Group } from '../src/world/style.ts';
import type { Club, World } from '../src/world/types.ts';
import { assistantOf } from '../src/world/staff.ts';
import { giveBrief, landTests, landTrials, testsFor, trialsFor } from '../src/world/scouting.ts';
import { NEEDS } from '../src/world/brief.ts';
import { ABROAD, BELOW } from '../src/world/elsewhere.ts';
import { cameOff, runDrill } from '../src/world/drills.ts';
import { runMatch } from '../src/world/run.ts';
import { headOps, imagine, judge, type Plan, type Scene } from '../src/match/advice.ts';
import { glimpse } from '../src/match/live.ts';

export type Eye = (w: World) => (p: Player) => number;
export interface Manager { /** how he judges a man to buy; without it he buys nobody */ buy?: Eye; /** added to "Assistant Picks" when he picks his side */ pick?: Eye; tactic?: (w: World, c: Club) => void; /** signs who his scouts put forward */ scouts?: boolean; /** takes his assistant's plan before every match */ assistant?: boolean }

// ── Judging players ─────────────────────────────────────────────────────────

/** The middle of the level band, which is what the market sorts by. */
const level: Eye = () => (p) => guess(p, 'level').mid;
/** Bands and nothing else, but both of them: the level, and what the skills add up to. */
const bands = (p: Player): number => 0.5 * guess(p, 'level').mid + 0.5 * rate(asSeen(p));

const WANT: Record<Group, Record<string, number>> = {
  GK: { goalsKept: 2, 'stopped/tested': 1, claims: 0.5 },
  CB: { 'tacklesOk/tackles': 1, won: 1, 'aerialsOk/aerials': 1, interceptions: 0.5, 'passesOk/passes': 0.5, 'rating/apps': 1 },
  FB: { won: 1, 'tacklesOk/tackles': 0.5, sprint: 0.5, progressive: 0.5, threat: 1, xa: 0.5, 'rating/apps': 1 },
  DM: { won: 1, interceptions: 1, 'passesOk/passes': 0.5, progressive: 1, 'rating/apps': 1 },
  CM: { progressive: 1, threat: 1, xa: 1, won: 0.5, lost: -0.5, 'rating/apps': 1 },
  AM: { xa: 1.5, xg: 1, threat: 1, takeOnsOk: 0.5, 'rating/apps': 1 },
  W: { takeOnsOk: 1, xa: 1.5, xg: 1, threat: 1, 'rating/apps': 1 },
  ST: { xg: 1.5, 'close/closed': 1.5, threat: 0.5, 'aerialsOk/aerials': 0.5, 'rating/apps': 1 },
};
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
/** How much better or worse a man's figures are than those of men in his position at clubs as strong as his, in spreads, less what may be luck. */
export function standing(w: World): Map<string, number> {
  const out = new Map<string, number>(), seasons = [w.numbers?.last, w.numbers?.now].filter((s): s is Season => !!s && Object.keys(s.men).length > 0), home = new Map(w.clubs.flatMap((c) => c.squad.map((id) => [id, c] as const)));
  const strong = new Map(w.clubs.map((c) => [c.id, mean(squadOf(w, c).map((p) => guess(p, 'level').mid).sort((a, b) => b - a).slice(0, 14))]));
  // last season until this one is ten matches old
  const s = seasons.length > 1 && w.md >= 12 ? seasons[1]! : seasons[0];
  if (!s) return out;
  for (const g of Object.keys(WANT) as Group[]) {
    const men = Object.values(w.players).flatMap((p) => { const t = groupOf(p.pos[0]!) === g ? tallyOf(s, p.id, g) : null, c = home.get(p.id); return t && c && cell(t.n, 'mins') >= 600 ? [{ p, t, x: strong.get(c.id)! }] : []; });
    if (men.length < 12) continue;
    const z = men.map(() => 0);
    for (const [key, weight] of Object.entries(WANT[g])) {
      const f = figBy(key), pool = swing(f, men.map((m) => m.t)), vs = men.map((m) => ({ v: valueOf(f, m.t.n) ?? 0, se: wobble(f, m.t, pool) })), sure = settled(vs) ?? 0.6, m = mean(vs.map((v) => v.v)), sd = Math.sqrt(mean(vs.map((v) => (v.v - m) ** 2))) || 1;
      vs.forEach((v, i) => { z[i]! += (weight * Math.sqrt(Math.max(0, sure)) * (v.v - m)) / sd; });
    }
    const mx = mean(men.map((m) => m.x)), mz = mean(z), b = men.reduce((a, m, i) => a + (m.x - mx) * (z[i]! - mz), 0) / men.reduce((a, m) => a + (m.x - mx) ** 2, 0), left = z.map((v, i) => v - mz - b * (men[i]!.x - mx)), sd = Math.sqrt(mean(left.map((v) => v * v))) || 1;
    men.forEach((m, i) => out.set(m.p.id, clamp(left[i]! / sd, -2.5, 2.5)));
  }
  return out;
}
/** Both bands, moved by what he did last season for a side like his. */
const figures: Eye = (w) => { const st = standing(w); return (p) => bands(p) + 0.015 * (st.get(p.id) ?? -0.3); };
/** Cannot be known in the game: the exact level. */
const trueLevel: Eye = () => (p) => rate(p);
/** Nor can this: what each skill is worth in the engine, from `npm run lab:audit effects`, brought to the units of a level. */
const WORTH: Partial<Record<SkillKey, number>> = { agility: 0.5, pace: 0.4, anticipation: 0.35, technique: 0.35, accel: 0.32, concentration: 0.31, tackling: 0.29, passing: 0.28, stamina: 0.26, heading: 0.22, vision: 0.19, dribbling: 0.18 };
const sumWorth = Object.values(WORTH).reduce((a, b) => a + b, 0);
const engine = (p: Player): number => (p.pos[0] === 'GK' ? rate(p) : Object.entries(WORTH).reduce((a, [k, v]) => a + v * p.skills[k as SkillKey], 0) / sumWorth);
const trueWorth: Eye = () => engine;

/** As a nudge to "Assistant Picks", which already goes by the bands, legs and form. */
const nudge = (e: Eye): Eye => (w) => { const f = e(w); return (p) => f(w.players[p.id]!) - rate(p); };

// ── Setting up ──────────────────────────────────────────────────────────────

type Dials = Partial<Pick<Tactic, 'mentality' | 'line' | 'press' | 'counterPress' | 'width' | 'tempo' | 'direct' | 'compact' | 'marking'>>;
const always = (d: Dials) => (_: World, c: Club): void => { Object.assign(c.tactic, d); };
const PLAIN: Dials = { mentality: 0.5, line: 0.5, press: 0.5, counterPress: 0.5, width: 0.5, tempo: 0.5, direct: 0.5, compact: 0.5, marking: 0.5 };
const BOLD: Dials = { mentality: 0.7, line: 0.7, press: 0.95, marking: 0.7 };
/** From the league's figures: go for it unless they are plainly better, sit in and break when they are, and go over a side that presses hard. */
function read(w: World, c: Club): void {
  const f = w.fixtures.find((x) => x.md === w.md && x.comp !== 'cup' && (x.home === c.id || x.away === c.id));
  Object.assign(c.tactic, PLAIN);
  if (!f) return;
  const now = w.numbers!.now, last = w.numbers!.last, them = f.home === c.id ? f.away : f.home, of = (id: string, key: string): number => { const a = views(now, id), b = last ? views(last, id) : []; return teamValue(teamBy(key), a.length >= 8 ? a : [...b, ...a]) ?? 0; };
  const edge = of(c.id, 'xgd') - of(them, 'xgd') + (f.home === c.id ? 0.2 : -0.2), all = w.clubs.filter((x) => x.div === c.div).map((x) => of(x.id, 'ppda')).sort((a, b) => a - b);
  Object.assign(c.tactic, edge > -1 ? { mentality: 0.65, line: 0.62, press: 0.8, marking: 0.6 } : { mentality: 0.35, line: 0.35, compact: 0.65, direct: 0.65, press: 0.45 });
  if (of(them, 'ppda') <= all[3]!) c.tactic.direct = 0.65;
}

export const MANAGERS: Record<string, Manager> = {
  same: {},
  /** "Assistant Picks" before every match, and nothing else */
  auto: {},
  /** the same, with one slider pushed up and left there */
  press: { tactic: always({ press: 0.95 }) },
  bold: { tactic: always(BOLD) },
  /** buys whoever the market lists at the highest level */
  level: { buy: level },
  levelBold: { buy: level, tactic: always(BOLD) },
  levelPress: { buy: level, tactic: always({ press: 0.95 }) },
  /** the analyst, a part at a time and then whole */
  figBuy: { buy: figures },
  figPick: { pick: nudge(figures) },
  figPlan: { tactic: read },
  analyst: { buy: figures, pick: nudge(figures), tactic: read },
  /** does as his scouts and his assistant tell him */
  scouts: { scouts: true },
  staff: { scouts: true, assistant: true },
  /** the most there is to win by judging players */
  trueLevel: { buy: trueLevel, pick: nudge(trueLevel) },
  trueWorth: { buy: trueWorth, pick: nudge(trueWorth) },
};

// ── Buying ──────────────────────────────────────────────────────────────────

export type Signed = Array<{ id: string; pos: string; fee: number; level: number }>;
const MOST = 5;
/** Everybody shops the same way: the biggest improvement on the man in the side, five signings at most, none for more than two fifths of the money. Only the eye differs. */
export function shop(w: World, eye: (p: Player) => number, how: { asking: typeof asking; bid: typeof bid; sign: typeof sign }): Signed {
  const me = clubOf(w, w.me), purse = 0.9 * me.cash, cap = 0.4 * me.cash, out: Signed = [];
  let left = purse;
  const at = (p: Player, pos: Player['pos'][number]): number => eye(p) * (0.4 + 0.6 * atHome(p, pos));
  while (out.length < MOST) {
    const side: Array<Player | null> = me.tactic.slots.map(() => null), used = new Set<string>();
    // the side as he sees it: strongest men first
    for (const p of [...squadOf(w, me)].sort((a, b) => eye(b) - eye(a))) { let i = -1; me.tactic.slots.forEach((s, k) => { if (!side[k] && atHome(p, s.pos) > 0.85 && (i < 0 || atHome(p, s.pos) > atHome(p, me.tactic.slots[i]!.pos))) i = k; }); if (i >= 0 && !used.has(p.id)) { side[i] = p; used.add(p.id); } }
    let best: { p: Player; fee: number; gain: number } | null = null;
    for (const c of w.clubs) for (const id of c.id === me.id ? [] : c.squad) {
      const p = w.players[id]!;
      if (p.injury > 3) continue;
      const fee = how.asking(w, c, p);
      if (fee > left || fee > cap) continue;
      let gain = 0;
      me.tactic.slots.forEach((s, k) => { gain = Math.max(gain, at(p, s.pos) - (side[k] ? at(side[k]!, s.pos) : 0.4)); });
      // money is short, so a dear man has to be that much better
      const net = gain - 0.02 * (fee / purse);
      if (net > (best?.gain ?? 0.01) && how.bid(w, id, fee).ok) best = { p, fee, gain: net };
    }
    if (!best) break;
    out.push({ id: best.p.id, pos: best.p.pos[0]!, fee: best.fee, level: rate(best.p) });
    how.sign(w, best.p.id, best.fee); left -= best.fee;
  }
  return out;
}

// ── Doing as you are told ───────────────────────────────────────────────────

/** A brief for each of the three thinnest positions, with the qualities the scout suggests himself, and the first name on each list is signed. */
export function staffShop(w: World): Signed {
  const me = clubOf(w, w.me), out: Signed = [], see = (p: Player): number => guess(p, 'level').mid, by = new Map<Group, number>();
  me.tactic.slots.forEach((s, i) => { const g = groupOf(s.pos), v = see(w.players[me.xi[i]!]!) * atHome(w.players[me.xi[i]!]!, s.pos); by.set(g, Math.min(by.get(g) ?? 1, v)); });
  const purse = me.cash;
  for (const [g] of [...by].sort((a, b) => a[1] - b[1]).slice(0, 3)) {
    const b = giveBrief(w, { text: g, group: g, pos: null, want: NEEDS[g], limits: { fee: Math.round(0.3 * purse) } });
    if (!b) continue;
    landTests(w, b.id, testsFor(w, b).map((t) => ({ k: t.k, id: t.id, v: cameOff(runDrill(t)) })));
    if (b.finds.length) landTrials(w, b.id, trialsFor(w, b).map((t) => ({ men: t.men, report: runMatch(t.setup) })));
    for (const f of b.finds) {
      const p = w.players[f.player]!, c = market.clubOfPlayer(w, p.id), fee = c ? market.asking(w, c, p) : 0;
      if (!market.bid(w, p.id, fee).ok) continue;
      out.push({ id: p.id, pos: p.pos[0]!, fee, level: rate(p) });
      if (c) market.sign(w, p.id, fee);
      break;
    }
    w.briefs = (w.briefs ?? []).filter((x) => x !== b);
  }
  return out;
}
const c01 = (v: number): number => Math.min(0.95, Math.max(0.05, Math.round(v * 100) / 100));
const bend = (t: Tactic, d: Dials, focus?: Tactic['focus']): Tactic => { const o = structuredClone(t); for (const [k, v] of Object.entries(d)) { const q = k as 'mentality'; o[q] = c01(o[q] + v!); } if (focus) o.focus = focus; return o; };
/** The plans he weighs up before a match, as in src/ui/advice.tsx, which needs a browser. */
const before = (t: Tactic): Plan[] => [
  { key: 'now', name: 'Stay as we are', dir: 0, tactic: null },
  { key: 'deep', name: 'Sit in and break', dir: -0.8, tactic: bend(t, { mentality: -0.2, line: -0.25, compact: 0.2, direct: 0.15 }) },
  { key: 'press', name: 'Go and hunt them', dir: 0.8, tactic: bend(t, { press: 0.3, line: 0.2, counterPress: 0.3, mentality: 0.08 }) },
  { key: 'keep', name: 'Keep the ball', dir: -0.2, tactic: bend(t, { direct: -0.28, tempo: -0.12, press: 0.05 }) },
  { key: 'middle', name: 'Go through the middle', dir: 0.4, tactic: bend(t, { mentality: 0.15, compact: 0.2, width: -0.2, tempo: -0.15, marking: -0.2 }, 'centre') },
];
export async function staffAdvice(w: World, su: MatchSetup, side: Side, t: Tactic, knockout: boolean): Promise<Tactic> {
  const sheets = [su.home, su.away] as const, scene: Scene = { side, score: [0, 0], knockout, minute: 0, ours: sheets[side].xi.map((q) => q.id), theirs: sheets[1 - side]!.xi.map((q) => q.id), squad: [...sheets[side].xi, ...sheets[side].bench].map((q) => q.id), names: {} };
  const plans = before(t), s = assistantOf(w), seen = await imagine(plans, async (seed, x) => glimpse(su, seed, headOps(side, x)), scene, s);
  return plans[judge(plans, seen, scene, s).pick]!.tactic ?? t;
}

// ── A proper study ──────────────────────────────────────────────────────────

function ridge(X: number[][], y: number[], r: number): number[] {
  const n = X[0]!.length, A = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => X.reduce((a, q) => a + q[i]! * q[j]!, 0) + (i === j ? r : 0)), X.reduce((a, q, k) => a + q[i]! * y[k]!, 0)]);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (j !== i) { const f = A[j]![i]! / A[i]![i]!; for (let k = i; k <= n; k++) A[j]![k]! -= f * A[i]![k]!; }
  return A.map((q, i) => q[n]! / q[i]!);
}
/**
 * What last season's figures and the strength of his club say about a man, learned from everybody's bands
 * and never from the truth, then weighed against his own band by how vague that is.
 */
const studyOf = (told: (p: Player) => number, error: (p: Player) => number, unknown: (p: Player) => number): Eye => (w) => {
  const s = w.numbers!.last!, out = new Map<string, number>(), home = new Map(w.clubs.flatMap((c) => c.squad.map((id) => [id, c.id] as const)));
  const club = new Map(w.clubs.map((c) => [c.id, mean(squadOf(w, c).map(told))]));
  for (const g of Object.keys(WANT) as Group[]) {
    const men = Object.values(w.players).filter((p) => groupOf(p.pos[0]!) === g && home.has(p.id) && cell(tallyOf(s, p.id, g)?.n ?? [], 'mins') >= 900);
    if (men.length < 20) continue;
    const figs = FIGS.filter((f) => (g === 'GK' ? f.fam === 'keep' || f.fam === 'all' : f.fam !== 'keep')), raw = men.map((p) => [...figs.map((f) => valueOf(f, tallyOf(s, p.id, g)!.n) ?? NaN), club.get(home.get(p.id)!)!]);
    const norm = raw[0]!.map((_, j) => { const c = raw.map((q) => q[j]!).filter((x) => !Number.isNaN(x)), m = c.length ? mean(c) : 0; return [m, Math.sqrt(mean(c.map((x) => (x - m) ** 2))) || 1] as const; });
    const X = raw.map((r) => r.map((v, j) => (Number.isNaN(v) ? 0 : (v - norm[j]![0]) / norm[j]![1]))), y = men.map(told), my = mean(y);
    const from = men.map((_, i) => { const b = ridge(X.filter((_, j) => j !== i), y.filter((_, j) => j !== i).map((v) => v - my), 25); return my + X[i]!.reduce((a, v, j) => a + v * b[j]!, 0); });
    const vague = men.map((p) => { return error(p) ** 2; }), miss = Math.max(1.5e-4, mean(from.map((v, i) => (v - y[i]!) ** 2)) - mean(vague));
    men.forEach((p, i) => { const k = vague[i]! / (vague[i]! + miss); out.set(p.id, (1 - k) * y[i]! + k * from[i]!); });
  }
  // a man without figures is an unknown, and marked down for it
  return (p) => out.get(p.id) ?? told(p) - unknown(p);
};
const wide = (p: Player): number => guess(p, 'level').hi - guess(p, 'level').lo;
const study = studyOf((p) => guess(p, 'level').mid, (p) => wide(p) * 0.14, (p) => wide(p) * 0.15);
// ── With no ratings at all ──────────────────────────────────────────────────
/** The dearest man he can get, in the units of a level. */
const dear: Eye = () => (p) => 0.45 + Math.log(Math.max(1, p.value) / 1250) / 13.5;
/** What he must be rated by others to cost that at his age, in his position and with that contract. All of it is on his page. */
const cost = (p: Player): number => 0.45 + Math.log(Math.max(1, p.value) / (1250 * (p.age <= 21 ? 1.1 : p.age <= 27 ? 1.15 : p.age <= 29 ? 0.9 : p.age <= 31 ? 0.55 : p.age <= 33 ? 0.28 : 0.12) * (p.pos[0] === 'GK' ? 0.7 : p.pos[0] === 'ST' ? 1.15 : 1) * (0.6 + 0.15 * Math.min(4, p.contract)))) / 13.5 - (p.age < 24 ? 0.03 : 0);
/** Last season's average match rating, as a table would sort it. */
const marks: Eye = (w) => (p) => { const t = tallyOf(w.numbers!.last!, p.id, ''); return t && cell(t.n, 'apps') >= 10 ? 0.6 + 0.12 * (cell(t.n, 'rating') / cell(t.n, 'apps') - 6.7) : 0.52; };
/** Without ratings: how strong his club is, how he did beside men at clubs like it, and a little of what people think. */
const blindFigures: Eye = (w) => { const st = standing(w), home = new Map(w.clubs.flatMap((c) => c.squad.map((id) => [id, c.id] as const))), club = new Map(w.clubs.map((c) => [c.id, mean(squadOf(w, c).map(cost).sort((a, b) => b - a).slice(0, 14))])); return (p) => 0.35 * cost(p) + 0.65 * ((club.get(home.get(p.id) ?? '') ?? 0.5) + 0.03 * (st.get(p.id) ?? -1)); };
const talkError = 0.289 * 0.08;
const blind = studyOf(cost, () => Math.hypot(talkError, 0.01), () => 0.01);
Object.assign(MANAGERS, { dear: { buy: dear, pick: nudge(dear) }, cost: { buy: () => cost, pick: nudge(() => cost) }, marks: { buy: marks, pick: nudge(marks) }, blindFig: { buy: blindFigures, pick: nudge(blindFigures) }, blind: { buy: blind, pick: nudge(blind) } });
Object.assign(MANAGERS, { study: { buy: study }, studyPress: { buy: study, tactic: always({ press: 0.95 }) } });

/** Somebody who has learned, over other careers, which figures go with good players. His weights come from worlds other than this one. */
const expert: Eye = (w) => {
  const s = w.numbers!.last!, every = JSON.parse(readFileSync(process.env.WEIGHTS!, 'utf8')) as Record<string, Record<string, number[]>>, B = every[w.seed] ?? every.all!, out = new Map<string, number>(), all = w.clubs.flatMap((c) => { const q = squadOf(w, c), k = mean(q.map(cost)); return q.map((p) => ({ p, k })); });
  for (const g of Object.keys(B) as Group[]) {
    const men = all.filter((a) => groupOf(a.p.pos[0]!) === g && cell(tallyOf(s, a.p.id, '')?.n ?? [], 'mins') >= 900), raw = men.map(({ p, k }) => [...FIGS.map((f) => valueOf(f, tallyOf(s, p.id, '')!.n) ?? NaN), cost(p), k]);
    const z = raw[0]!.map((_, j) => { const c = raw.map((r) => r[j]!).filter((v) => !Number.isNaN(v)), m = c.length ? mean(c) : 0; return [m, Math.sqrt(mean(c.map((v) => (v - m) ** 2))) || 1] as const; }), mid = mean(men.map((a) => cost(a.p)));
    men.forEach((a, i) => out.set(a.p.id, mid + raw[i]!.reduce((t, v, j) => t + (Number.isNaN(v) ? 0 : ((v - z[j]![0]) / z[j]![1]) * B[g]![j]!), 0)));
  }
  return (p) => out.get(p.id) ?? cost(p) - 0.02;
};
Object.assign(MANAGERS, { expert: { buy: expert, pick: nudge(expert) } });

// ── Reading his record as well ──────────────────────────────────────────────
const REPS = new Map([...BELOW, ...Object.values(ABROAD).flat()].map((e) => [e!.id, e!.rep]));
/** What the table of past seasons on his page says, last season left out: the nearer years count for more. */
function record(w: World, p: Player): number[] {
  const ls = p.lines.filter((l) => l.season < w.season - 1 && l.mins >= 450), n = ls.map((l) => (l.mins / 90) * 0.75 ** (w.season - 2 - l.season)), all = n.reduce((a, b) => a + b, 0);
  const per = (f: (l: Player['lines'][number]) => number): number => (all < 5 ? NaN : ls.reduce((a, l, i) => a + f(l) * n[i]!, 0) / all), each = (k: 'goals' | 'assists' | 'xg' | 'keyPasses' | 'tackles' | 'takeOnsOk' | 'cleanSheets' | 'saves'): number => per((l) => l[k] / (l.mins / 90));
  return [all, per((l) => l.rating), ...(['goals', 'assists', 'xg', 'keyPasses', 'tackles', 'takeOnsOk', 'cleanSheets', 'saves'] as const).map(each), per((l) => l.passesOk / Math.max(1, l.passes)),
    per((l) => w.clubs.find((c) => c.id === l.club)?.rep ?? REPS.get(l.club) ?? NaN), p.age];
}
/** Everything there is to read about everybody: last season's figures, his price, his club, and with `past` his record. */
export function columns(w: World, past: boolean): Array<{ p: Player; x: number[] }> {
  const s = w.numbers!.last!;
  return w.clubs.flatMap((c) => { const q = squadOf(w, c), k = mean(q.map(cost)); return q.flatMap((p) => { const t = tallyOf(s, p.id, ''), ok = !!t && cell(t.n, 'mins') >= 900; return ok || past ? [{ p, x: [...FIGS.map((f) => (ok ? valueOf(f, t!.n) ?? NaN : NaN)), cost(p), k, ...(past ? record(w, p) : [])] }] : []; }); });
}
/** The expert once more, who also reads the years before. */
const veteran: Eye = (w) => {
  const every = JSON.parse(readFileSync(process.env.WEIGHTS!, 'utf8')) as Record<string, Record<string, number[]>>, B = every[`${w.seed}+`] ?? every['all+']!, out = new Map<string, number>(), all = columns(w, true);
  for (const g of Object.keys(B) as Group[]) {
    const men = all.filter((a) => groupOf(a.p.pos[0]!) === g), z = men[0]!.x.map((_, j) => { const c = men.map((r) => r.x[j]!).filter((v) => !Number.isNaN(v)), m = c.length ? mean(c) : 0; return [m, Math.sqrt(mean(c.map((v) => (v - m) ** 2))) || 1] as const; }), mid = mean(men.map((a) => cost(a.p)));
    for (const a of men) out.set(a.p.id, mid + a.x.reduce((t, v, j) => t + (Number.isNaN(v) ? 0 : ((v - z[j]![0]) / z[j]![1]) * B[g]![j]!), 0));
  }
  return (p) => out.get(p.id) ?? cost(p) - 0.02;
};
Object.assign(MANAGERS, { veteran: { buy: veteran, pick: nudge(veteran) } });

// ── Nick's overall scores: the plain average of his places on the figures of each kind, among men in his position ──
type ScoreKey = Broad;
const JOBS: Record<Group, ScoreKey[]> = { GK: ['gk'], CB: ['def'], FB: ['def', 'phy'], DM: ['def', 'pas'], CM: ['pas', 'def'], AM: ['att', 'pas'], W: ['att', 'phy'], ST: ['att'] };
const byScores = (keys: (g: Group) => ScoreKey[] | null, price = 0): Eye => (w) => { return (p) => { const q = scoresOf(w, p.id)?.at, ks = q && (keys(groupOf(p.pos[0]!)) ?? (Object.keys(q) as ScoreKey[])), v = q && ks ? 0.55 + 0.25 * (mean(ks.map((k) => (q[k] ?? 40) / 100)) - 0.5) : 0.52; return (1 - price) * v + price * cost(p); }; };
/** Adds the scores together, and nothing else. */
const scoreAll = byScores(() => null);
/** Looks only at the score for his job. */
const scoreJob = byScores((g) => JOBS[g]);
/** The same, and what people think of him. */
const scorePrice = byScores((g) => JOBS[g], 0.5), scoreAllPrice = byScores(() => null, 0.5);
Object.assign(MANAGERS, { scoreAll: { buy: scoreAll, pick: nudge(scoreAll) }, scoreJob: { buy: scoreJob, pick: nudge(scoreJob) }, scorePrice: { buy: scorePrice, pick: nudge(scorePrice) }, scoreAllPrice: { buy: scoreAllPrice, pick: nudge(scoreAllPrice) } });
