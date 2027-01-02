/**
 * The scout's report on the side we play next: how they play, who to watch and where they can be hurt.
 *
 * He goes by the matches he has watched, and a better scout has watched more of them. What a side does settles in
 * a few matches, and what it gives away mostly never does (`node --import tsx lab/rivals.ts`), so each thing he
 * could say has its own `settles`: the matches needed before half of what shows is the side and not the day. Until he has
 * seen enough he leaves it out. He never looks at a rating or at the orders their manager gives.
 */
import { available, clubOf } from './brains.ts';
import { cell, views, zoneOf, type Col, type View } from './numbers.ts';
import type { Player } from './player.ts';
import { judged, type Judged } from './scouting.ts';
import { figuresOf, LOOKS, usualFigures, type Trait } from './seen.ts';
import { watcher, type Staff } from './staff.ts';
import { groupOf } from './style.ts';
import type { Fixture, World } from './types.ts';

export type Part = 'plays' | 'watch' | 'hurt';
/** Something said about them, and the figure it rests on. */
export interface Finding {
  key: string; part: Part;
  say: string;
  /** how far from ordinary, in spreads, pulled in by how much he has seen */
  z: number;
  figs: Array<{ name: string; them: string; usual: string; /** the same for us, when that is what counts */ ours?: string }>;
  /** the man it is about, and whoever of ours he is likely to meet */
  who?: string; meets?: string;
}
export interface RivalReport { scout: Staff; club: string; /** matches he has watched, and how many of them were last season */ seen: number; old: number; found: Finding[]; /** everything he counted, said or not */ all: Tell[] }
export interface Tell { key: string; name: string; them: string; usual: string; z: number }

// ── How they play ───────────────────────────────────────────────────────────

type Pair = (v: View) => [number, number];
interface Sign { key: string; name: string; of: Pair; show: (v: number) => string; settles: number; hi?: [Part, string]; lo?: [Part, string] }
const d1 = (v: number): string => v.toFixed(1), pct = (v: number): string => `${Math.round(100 * v)}%`, whole = (v: number): string => String(Math.round(v));
const time = (v: View): number => cell(v.own, 'mins') / 90;
const own = (c: Col): Pair => (v) => [cell(v.own, c), time(v)], opp = (c: Col): Pair => (v) => [cell(v.opp, c), time(v)];
const share = (a: Col, b: Col, who: 'own' | 'opp' = 'own'): Pair => (v) => [cell(v[who], a), cell(v[who], b)];
/** Of what they receive in the last third, the share down one lane. Maps are only kept for this season. */
const lane = (ys: number[]): Pair => (v) => { let a = 0, n = 0; if (v.g.zone[v.side]) zoneOf(v.g.zone[v.side]!).forEach((x, i) => { if (i >= 64) { n += x; if (ys.includes(i % 8)) a += x; } }); return [a, n]; };
const headed: Pair = (v) => [v.g.shots.reduce((a, s) => a + (s[0] === v.side && s[7] === 'header' ? s[5] / 100 : 0), 0), v.g.shots.length ? time(v) : 0];
export const SIGNS: Sign[] = [
  { key: 'length', name: 'Average pass', of: share('len', 'kept'), show: (v) => `${v.toFixed(1)}m`, settles: 1, hi: ['plays', 'They go long, and early.'], lo: ['plays', 'They pass it short and keep it on the floor.'] },
  { key: 'poss', name: 'Possession', of: (v) => [v.g.poss[v.side], 100], show: pct, settles: 3.5, hi: ['plays', 'They like to have the ball.'], lo: ['plays', 'They are happy to let you have the ball.'] },
  { key: 'crosses', name: 'Crosses', of: own('crosses'), show: d1, settles: 15, hi: ['plays', 'They get a lot of crosses in.'] },
  { key: 'through', name: 'Through balls', of: own('through'), show: d1, settles: 1, hi: ['plays', 'They are always looking for the ball in behind you.'] },
  { key: 'beat', name: 'Men beaten', of: own('takeOnsOk'), show: d1, settles: 1.5, hi: ['plays', 'They run at people.'] },
  { key: 'middle', name: 'Attacks through the middle', of: lane([3, 4]), show: pct, settles: 10, hi: ['plays', 'They come through the middle.'], lo: ['plays', 'They go round the outside.'] },
  { key: 'left', name: 'Attacks down their left', of: lane([0, 1, 2]), show: pct, settles: 20, hi: ['plays', 'They favour their left, so your right side will be busy.'] },
  { key: 'right', name: 'Attacks down their right', of: lane([5, 6, 7]), show: pct, settles: 20, hi: ['plays', 'They favour their right, so your left side will be busy.'] },
  { key: 'headers', name: 'Expected goals from headers', of: headed, show: (v) => v.toFixed(2), settles: 35, hi: ['plays', 'A lot of their danger comes from headers.'] },
  { key: 'won', name: 'Won it back', of: own('won'), show: whole, settles: 6.5, hi: ['plays', 'They win the ball back quickly, so you will not get long on it.'] },
  { key: 'offside', name: 'Opponents caught offside', of: opp('offsides'), show: d1, settles: 14, hi: ['hurt', 'Their back line plays high. There is room behind it if you time the run.'] },
  { key: 'beaten', name: 'Opponents who got past their man', of: share('takeOnsOk', 'takeOns', 'opp'), show: pct, settles: 19, hi: ['hurt', 'You can get past them one against one.'] },
  { key: 'tackles', name: 'Tackles won', of: share('tacklesOk', 'tackles'), show: pct, settles: 6, lo: ['hurt', 'They lose tackles they should win.'] },
  { key: 'lost', name: 'Lost it, every hundred touches', of: (v) => [100 * cell(v.own, 'lost'), cell(v.own, 'touches')], show: d1, settles: 3.5, hi: ['hurt', 'They give the ball away.'] },
  { key: 'air', name: 'Headers won', of: (v) => [cell(v.own, 'aerialsOk'), cell(v.own, 'aerialsOk') + cell(v.opp, 'aerialsOk')], show: pct, settles: 11, hi: ['plays', 'They win most things in the air.'], lo: ['hurt', 'They can be beaten in the air.'] },
];

/** Matches he manages to watch before we play them. */
export const watches = (eye: number): number => 4 + Math.round(8 * eye);
/** The latest `n` matches of a side, going back into last season until there are enough of this one. */
function latest(w: World, id: string, n: number): { vs: View[]; old: number } {
  const by = (s: 'now' | 'last'): View[] => { const x = w.numbers?.[s]; return x ? views(x, id).sort((a, b) => a.g.md - b.g.md) : []; }, now = by('now').slice(-n), old = now.length < n ? by('last').slice(now.length - n) : [];
  return { vs: [...old, ...now], old: old.length };
}
export function value(of: Pair, vs: View[]): { v: number; n: number } | null { let a = 0, b = 0, n = 0; for (const x of vs) { const [p, q] = of(x); if (q > 0) { a += p; b += q; n++; } } return b > 0 ? { v: a / b, n } : null; }

function tells(w: World, id: string, vs: View[]): Array<Tell & { s: Sign; raw: number }> {
  const div = clubOf(w, id).div, all = w.clubs.filter((c) => c.div === div).map((c) => latest(w, c.id, 30).vs);
  return SIGNS.flatMap((s) => {
    const him = value(s.of, vs), xs = all.map((x) => value(s.of, x)).filter((x) => x !== null);
    if (!him || xs.length < 8) return [];
    const m = xs.reduce((a, x) => a + x.v, 0) / xs.length, sd = Math.sqrt(xs.reduce((a, x) => a + (x.v - m) ** 2, 0) / xs.length) || 1e-9;
    return [{ s, key: s.key, name: s.name, them: s.show(him.v), usual: s.show(m), raw: him.v, z: ((him.v - m) / sd) * (him.n / (him.n + s.settles)) }];
  });
}

/**
 * Who is the better side, by the chances each makes and gives away. What he adds about sitting back is the only word
 * on tactics that held up (docs/SCOUTS.md). Across divisions the figures cannot be compared, so he says nothing.
 */
const GAP = 0.4, GAP_SETTLES = 6;
const chances: Pair = (v) => [cell(v.own, 'xg') - cell(v.opp, 'xg'), time(v)];
function gap(w: World, id: string, vs: View[]): Finding[] {
  const c = clubOf(w, w.me), o = clubOf(w, id), us = value(chances, latest(w, c.id, 12).vs), them = value(chances, vs);
  if (c.div !== o.div || !us || !them) return [];
  const all = w.clubs.filter((x) => x.div === o.div).flatMap((x) => value(chances, latest(w, x.id, 12).vs)?.v ?? []), sd = Math.sqrt(all.reduce((a, v) => a + v * v, 0) / all.length) || 1e-9, n = Math.min(us.n, them.n), z = ((them.v - us.v) / sd) * (n / (n + GAP_SETTLES)), show = (v: number): string => `${v > 0 ? '+' : ''}${v.toFixed(2)}`;
  return Math.abs(z) < GAP ? [] : [{ key: 'gap', part: 'plays', say: z > 0 ? 'They are a better side than you.' : 'They are not as good as you. Do not sit back and let them off.', z, figs: [{ name: 'Expected goals, for less against', them: show(them.v), usual: show(0), ours: show(us.v) }] }];
}

// ── Who they have ───────────────────────────────────────────────────────────

/** The last figure is the least it takes, by the first number a scout writes down for it: a midfielder with more crosses than most midfielders may still hardly cross it. */
const GOOD: Partial<Record<Trait, [string, number?]>> = {
  quick: ['is quick. Do not give him grass to run into.'], beats: ['will take his man on, and he usually gets past.', 1.5], creates: ['makes the chances for everybody else.', 1.5], crosses: ['gets crosses in all afternoon.', 3],
  chances: ['gets on the end of things.', 0.25], air: ['is strong in the air.'], farShot: ['will shoot from anywhere.', 2], forward: ['starts most of what they do.', 4], carries: ['runs a long way with the ball.'],
};
const POOR: Partial<Record<Trait, [string]>> = {
  quick: ['is short of pace.'], wins: ['does not win many tackles.'], air: ['can be beaten in the air.'], safe: ['gives the ball away.'], lasts: ['tires late on.'], reads: ['does not read the danger.'],
};
/** Who of ours he will see most of, nearest first. */
const MEETS: Record<string, string[]> = { GK: [], CB: ['ST'], LB: ['RW', 'RM', 'RB'], RB: ['LW', 'LM', 'LB'], LM: ['RB', 'RM', 'RW'], LW: ['RB', 'RM', 'CB'], RM: ['LB', 'LM', 'LW'], RW: ['LB', 'LM', 'CB'], ST: ['CB'], AM: ['DM', 'CM', 'CB'], CM: ['CM', 'DM', 'AM'], DM: ['AM', 'CM'] };
function meeting(w: World, pos: string, y: number): string | undefined {
  const c = clubOf(w, w.me), at = c.tactic.slots.map((s, i) => ({ s, id: c.xi[i]! }));
  for (const p of MEETS[pos] ?? []) { const xs = at.filter((a) => { const q = w.players[a.id]; return a.s.pos === p && q && available(q); }).sort((a, b) => Math.abs(1 - a.s.y - y) - Math.abs(1 - b.s.y - y)); if (xs[0]) return xs[0].id; }
  return undefined;
}
const BACK = ['CB', 'LB', 'RB', 'DM'];
/** How sure he has to be, and how far from ordinary it has to be, before he brings it up. */
const SURE = 0.45, MATTERS = 0.7, MOST: Record<Part, number> = { plays: 3, watch: 3, hurt: 4 };

function figsOf(w: World, p: Player, k: Trait): Finding['figs'] {
  const his = figuresOf(k, p.seen), most = usualFigures(Object.values(w.players), groupOf(p.pos[0]!))[k];
  return LOOKS[k].figs.map((f, i) => { const a = his[i], b = most?.[i]; return { name: f.label, them: a === null || a === undefined ? '-' : f.show(a), usual: b === null || b === undefined ? '-' : f.show(b) }; });
}
/** The plainest thing about each of their men, and nothing twice: three who all make chances is not news. */
function men(w: World, id: string): Finding[] {
  const o = clubOf(w, id), all: Array<{ p: Player; m: Judged; part: Part; say: string; meets?: string }> = [];
  o.tactic.slots.forEach((s, i) => {
    const p = w.players[o.xi[i]!];
    if (!p || !available(p) || s.pos === 'GK') return;
    const back = BACK.includes(s.pos), of: typeof GOOD = back ? POOR : GOOD, meets = meeting(w, s.pos, s.y);
    for (const m of judged(w, p)) { const x = of[m.k]; if (x && m.sure >= SURE && (back ? -m.z : m.z) > MATTERS && (figuresOf(m.k, p.seen)[0] ?? 0) >= (x[1] ?? 0)) all.push({ p, m, part: back ? 'hurt' : 'watch', say: x[0], ...(meets ? { meets } : {}) }); }
  });
  const out: Finding[] = [], had = new Set<string>();
  for (const x of all.sort((a, b) => Math.abs(b.m.z) - Math.abs(a.m.z))) {
    if (had.has(x.p.id) || had.has(x.part + x.m.k)) continue;
    had.add(x.p.id).add(x.part + x.m.k);
    out.push({ key: `${x.p.id}.${x.m.k}`, part: x.part, say: x.say, z: x.m.z, figs: figsOf(w, x.p, x.m.k), who: x.p.id, ...(x.meets ? { meets: x.meets } : {}) });
  }
  return out;
}

// ── All of it ───────────────────────────────────────────────────────────────

export function rivalReport(w: World, f: Fixture): RivalReport | null {
  const scout = watcher(w), id = f.home === w.me ? f.away : f.home;
  if (!scout) return null;
  const { vs, old } = latest(w, id, watches(scout.eye));
  if (!vs.length) return { scout, club: id, seen: 0, old: 0, found: [], all: [] };
  const ts = tells(w, id, vs), found: Finding[] = ts.flatMap(({ s, ...t }) => { const x = t.z > MATTERS ? s.hi : t.z < -MATTERS ? s.lo : undefined; return x ? [{ key: t.key, part: x[0], say: x[1], z: t.z, figs: [{ name: t.name, them: t.them, usual: t.usual }] }] : []; });
  const some = [...found, ...men(w, id)].sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  return { scout, club: id, seen: vs.length, old, found: [...gap(w, id, vs), ...(['plays', 'watch', 'hurt'] as const).flatMap((k) => some.filter((x) => x.part === k).slice(0, MOST[k]))], all: ts.map(({ key, name, them, usual, z }) => ({ key, name, them, usual, z })) };
}

/** What he says, as sentences: how they play, who to watch, where they can be hurt. */
export const PARTS: Array<[Part, string]> = [['plays', 'How they play'], ['watch', 'Who to watch'], ['hurt', 'Where you can hurt them']];
/** The figures under it. */
export const beside = (g: Finding['figs'][number]): string => (g.ours === undefined ? `usually ${g.usual}` : `yours ${g.ours}`);
export const inWords = (w: World, x: Finding): string => (x.who ? `${w.players[x.who]!.last} ${x.say}` : x.say);
