/**
 * The scouts' assignments. A scout either follows one player or works to a brief. When he has neither he looks
 * for good young players (talent.ts), and one who is on the sides we play next (rivals.ts) takes no assignment.
 *
 * For a brief he goes through what has been seen of everyone in that position,
 * picks the likeliest few, and tries to picture them in our side. The picture is
 * real: our team plays practice matches with the man in the slot, and the same
 * matches with our own man, and he reports what each of them did. He never looks
 * at a rating, except the rough level everybody can see on a profile.
 */
import { FORMATIONS, makeTactic } from '../engine/roles.ts';
import type { MatchSetup, Pos, Slot, Squaddie, TeamSheet } from '../engine/types.ts';
import { available, clubOf, pickEleven, sheet, squadOf } from './brains.ts';
import type { Limits, Wish } from './brief.ts';
import { asking, clubOfPlayer, demand, refuses } from './market.ts';
import { news } from './news.ts';
import { opinion, type Player } from './player.ts';
import type { Report } from './report.ts';
import type { DrillKind } from './drills.ts';
import { addRows, figuresOf, LOOKS, mark, matchesIn, rank, rowOf, shiftsOf, traitsFor, usual, usualFigures, type Mark, type Row, type Shift, type Trait, type Usual } from './seen.ts';
import { effort, LIMIT, scoutNo, scoutsOf } from './staff.ts';
import { groupOf } from './style.ts';
import { talentWeek } from './talent.ts';
import type { Club, World } from './types.ts';

/** The most a club can have. How many there are now is `scoutsOf(w).length`. */
export const SCOUTS = LIMIT.scout;
/** Men tried at one go, and how many goes a brief gets before the scout has seen enough. */
export const TRIED = 6, GOES = 3;

export interface Find {
  player: string;
  /** how well he fits, in spreads above a usual man in the position */
  fit: number;
  marks: Array<{ k: Trait; z: number; sure: number }>;
}
export interface Brief extends Wish {
  id: number;
  scout: number;
  season: number; md: number;
  /** what each man did when tried in our side, our own men included */
  trials: Record<string, Row>;
  /** the spot in our side where each was tried */
  spots: Record<string, Pos>;
  /** our own men for that position when he was last tried */
  ours: string[];
  goes: number;
  /** drill results, by quality and then by man */
  tests: Partial<Record<Trait, Record<string, number>>>;
  /** practice matches are wanted */
  due: boolean;
  finds: Find[];
  told: boolean;
}

/** Matches each man gets in one go. A scout with a better eye takes in more in the same time. */
export const looks = (eye: number): number => 2 + Math.round(3 * eye);

export const busyScouts = (w: World): number => w.scouts.length + (w.briefs?.length ?? 0);
/** Is this one on an assignment? */
export const onJob = (w: World, n: number): boolean => w.scouts.some((s, i) => (s.scout ?? i) === n) || !!w.briefs?.some((b) => b.scout === n);
/** The lowest numbered scout who can take an assignment, or -1. */
export const freeScout = (w: World): number => scoutsOf(w).findIndex((s, n) => s.duty !== 'rivals' && !onJob(w, n));
/** Why nobody can be sent, or null if somebody can. */
export function nobodyToSend(w: World): string | null {
  const all = scoutsOf(w);
  if (freeScout(w) >= 0) return null;
  if (!all.length) return 'You have no scouts. Hire one in the staff market.';
  return all.some((s, n) => s.duty !== 'rivals' && onJob(w, n)) ? 'Your scouts are busy. Call one back first.' : 'Your scouts are on the sides we play next. Put one on talent first, under Scouts in the transfer market.';
}

// ── One player ──────────────────────────────────────────────────────────────

export function follow(w: World, player: string): boolean {
  const n = freeScout(w);
  if (n < 0) return false;
  w.scouts.push({ player, weeks: 0, scout: n });
  return true;
}

/** Everyone at another club a scout is looking at: the men being followed, and the names he has put forward. */
export function beingWatched(w: World): string[] {
  const me = new Set(clubOf(w, w.me).squad);
  return [...new Set([...w.scouts.map((s) => s.player), ...(w.briefs ?? []).flatMap((b) => b.finds.map((f) => f.player))])].filter((id) => w.players[id] && !me.has(id));
}

/** How much better we know him after a week with a scout on him. Watching him play tells you far more than watching him sit. */
export const learned = (scouting: number, days: number, mins: number): number => (0.1 + 0.12 * scouting) * (days / 7) * (0.45 + 0.75 * Math.min(1, mins / 90));

export function scoutingWeek(w: World, days: number, mins: Map<string, number>): void {
  if (!w.me) return;
  const me = clubOf(w, w.me), r3 = (v: number): number => Math.round(v * 1000) / 1000;
  const done: string[] = [];
  for (const j of w.scouts) {
    const p = w.players[j.player];
    if (!p) { done.push(j.player); continue; }
    p.known = Math.max(p.known, Math.min(0.92, r3(p.known + learned(effort(scoutNo(w, j.scout ?? 0)), days, mins.get(p.id) ?? 0))));
    j.weeks++;
    if (p.known >= 0.85) { done.push(j.player); file(w, p.id, scoutNo(w, j.scout ?? 0).last); news(w, 'coach', `Scout report ready: ${p.first} ${p.last}`, '', { player: p.id, from: scoutNo(w, j.scout ?? 0).id, at: 'scouts' }); }
  }
  w.scouts = w.scouts.filter((j) => !done.includes(j.player));
  // living with a man teaches you about him
  for (const p of squadOf(w, me)) p.known = Math.min(1, r3(p.known + 0.012 * (days / 7)));
  talentWeek(w, mins);
  for (const b of w.briefs ?? []) {
    // new matches may bring new names, until he has seen enough and settles on the men he tried
    if (b.goes < GOES) { rankFinds(w, b); b.due = true; } else keepTried(w, b);
  }
}

/** Reports kept. An old one makes way. */
const KEPT = 20;
function file(w: World, player: string, by: string): void { w.dossiers = [...(w.dossiers ?? []).filter((d) => d.player !== player && w.players[d.player]), { player, by }].slice(-KEPT); }

export type Judged = Mark & { k: Trait };
/** What a scout makes of anybody, from the matches he has played. Only what shows in matches: nothing that needs a drill. */
export function judged(w: World, p: Player): Judged[] {
  const g = groupOf(p.pos[0]!), u = usual(Object.values(w.players), g);
  return traitsFor(g).filter((k) => !LOOKS[k].drill).map((k) => ({ k, ...mark(k, g, u, p.seen) }));
}
/** The long and the short of it. */
export function inBrief(ms: Judged[]): string {
  const s = ms.filter((m) => m.sure >= 0.4).sort((a, b) => b.z - a.z), good = s.filter((m) => m.z > 0.55).slice(0, 2), bad = s.filter((m) => m.z < -0.55).slice(-2).reverse(), say = (xs: Judged[]): string => xs.map((m) => LOOKS[m.k].noun).join(' and ');
  if (!s.length) return 'I have not seen enough of him yet.';
  if (!good.length && !bad.length) return 'Nothing stands out, good or bad.';
  return [good.length ? `His ${good.length > 1 ? 'strengths are' : 'strength is'} ${say(good)}.` : 'Nothing stands out.', bad.length ? `The ${bad.length > 1 ? 'doubts are' : 'doubt is'} ${say(bad)}.` : ''].filter(Boolean).join(' ');
}
/** The figures behind that. */
export function onRecord(w: World, p: Player): Array<{ label: string; club: string | null; usual: string | null }> {
  const g = groupOf(p.pos[0]!), usually = usualFigures(Object.values(w.players), g), show = (f: (x: number) => string, x: number | null | undefined): string | null => (x === null || x === undefined ? null : f(x));
  return traitsFor(g).flatMap((k) => { const his = figuresOf(k, p.seen); return LOOKS[k].figs.map((f, i) => ({ label: f.label, club: show(f.show, his[i]), usual: show(f.show, usually[k]?.[i]) })); });
}

// ── A brief ─────────────────────────────────────────────────────────────────

/** "A left back or a left winger" is two jobs, each with its own needs. Most briefs are one. */
export const jobsOf = (b: Wish): Wish[] => (b.also?.length ? [b, ...b.also].map((j) => ({ text: b.text, limits: b.limits, group: j.group, pos: j.pos, want: j.want })) : [b]);
const suits = (b: Wish) => (p: Pos): boolean => (b.pos ? b.pos.includes(p) : groupOf(p) === b.group);
/** The same brief as one for each position, with only the men for that position in it, because men are compared with others who do the same job. */
export function partsOf(w: World, b: Brief): Brief[] {
  const jobs = jobsOf(b);
  if (jobs.length === 1) return [b];
  // one of ours may be filling in, so where he plays for us comes before where he belongs
  const at = (id: string): number => { const own = b.ours.includes(id), spots = [own ? b.spots[id] : w.players[id]?.pos[0], own ? w.players[id]?.pos[0] : b.spots[id]]; for (const s of spots) { const i = s ? jobs.findIndex((j) => suits(j)(s)) : -1; if (i >= 0) return i; } return -1; };
  const only = <T>(xs: Record<string, T>, i: number): Record<string, T> => Object.fromEntries(Object.entries(xs).filter(([id]) => at(id) === i));
  return jobs.map((j, i) => ({ ...b, also: undefined, group: j.group, pos: j.pos, want: j.want, ours: b.ours.filter((id) => at(id) === i), finds: b.finds.filter((f) => at(f.player) === i), trials: only(b.trials, i), tests: Object.fromEntries(Object.entries(b.tests).map(([k, t]) => [k, only(t!, i)])) }));
}
const partFor = (w: World, b: Brief, id: string): Brief => { const ps = partsOf(w, b), p = w.players[id]; return ps.length === 1 ? b : ps.find((x) => x.ours.includes(id) || x.finds.some((f) => f.player === id) || id in x.trials) ?? ps.find((x) => p && suits(x)(p.pos[0]!)) ?? ps[0]!; };

const copied = (x: Wish): Wish => ({ text: x.text, group: x.group, pos: x.pos, want: [...x.want], limits: { ...x.limits }, ...(x.also?.length ? { also: x.also.map((j) => ({ ...j, want: [...j.want] })) } : {}) });
/** The manager has thought again. What the scout has seen of anybody still counts. */
export function changeBrief(w: World, id: number, wish: Wish): Brief | null {
  const was = w.briefs?.find((b) => b.id === id);
  if (!was || !wish.group || !wish.want.length) return null;
  // a new number, so that matches still being played for the old one are not counted here, and nobody meets the same luck twice
  const b: Brief = { ...copied(wish), id: w.ids++, scout: was.scout, season: w.season, md: w.md, trials: { ...was.trials }, spots: { ...was.spots }, ours: [], tests: structuredClone(was.tests), goes: 0, due: true, finds: [], told: false };
  w.briefs = w.briefs!.map((x) => (x === was ? b : x));
  rankFinds(w, b);
  return b;
}
export function giveBrief(w: World, wish: Wish): Brief | null {
  const scout = freeScout(w);
  if (scout < 0 || !wish.group || !wish.want.length) return null;
  const b: Brief = { ...copied(wish), id: w.ids++, scout, season: w.season, md: w.md, trials: {}, spots: {}, ours: [], tests: {}, goes: 0, due: true, finds: [], told: false };
  (w.briefs ??= []).push(b);
  rankFinds(w, b);
  return b;
}
export function endBrief(w: World, id: number): void { w.briefs = (w.briefs ?? []).filter((b) => b.id !== id); }

const level = (p: Player): number => opinion(p);
const mid14 = (xs: number[]): number => { const top = xs.sort((a, b) => b - a).slice(0, 14); return top.reduce((a, b) => a + b, 0) / Math.max(1, top.length); };
/** Our best man, or men, for the job. */
export function ourMen(w: World, b: Wish): Player[] { return [...new Set(jobsOf(b).flatMap((j) => ours1(w, j)))]; }
function ours1(w: World, b: Wish): Player[] {
  const c = clubOf(w, w.me), fits = suits(b);
  const men = c.tactic.slots.map((s, i) => (fits(s.pos) ? w.players[c.xi[i]!] : undefined)).filter((p): p is Player => !!p);
  if (men.length) return men;
  return squadOf(w, c).filter((p) => fits(p.pos[0]!)).sort((x, y) => level(y) - level(x)).slice(0, 1);
}

/** What counts as cheap depends on what we have: a quarter of it. */
export const cheapFor = (w: World): number => Math.round(clubOf(w, w.me).cash / 4);
/** The wage half our men are on or under. */
export const modestFor = (w: World): number => { const xs = squadOf(w, clubOf(w, w.me)).map((p) => p.wage).sort((a, b) => a - b); return xs[xs.length >> 1] ?? 1; };

/** What he would cost a year, in fee and wages, and what men as good as him in his position usually cost. `z` is how far below that he is, in spreads. */
export interface Worth { z: number; cost: number; usual: number }
/** The fee is shared over the years he has left, up to four, so an old man is not a bargain because his fee is small. */
export function worths(w: World, g: NonNullable<Wish['group']>): (p: Player) => Worth {
  const me = clubOf(w, w.me), home = new Map<string, Club>(); for (const c of w.clubs) for (const id of c.squad) home.set(id, c);
  const cost = (p: Player): number => { const c = home.get(p.id); return asking(w, c, p) / Math.max(1, Math.min(4, 34 - p.age)) + 52 * demand(w, p, me); };
  const men = Object.values(w.players).filter((p) => groupOf(p.pos[0]!) === g && home.get(p.id) !== me), xs = men.map(level), ys = men.map((p) => Math.log(cost(p))), n = Math.max(1, men.length);
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n, xx = xs.reduce((a, x) => a + (x - mx) ** 2, 0) || 1, k = xs.reduce((a, x, i) => a + (x - mx) * (ys[i]! - my), 0) / xx;
  const at = (p: Player): number => my + k * (level(p) - mx), s = Math.sqrt(men.reduce((a, p, i) => a + (ys[i]! - at(p)) ** 2, 0) / n) || 1;
  return (p) => { const c = cost(p); return { z: (at(p) - Math.log(c)) / s, cost: Math.round(c), usual: Math.round(Math.exp(at(p))) }; };
}

export function inLimits(w: World, p: Player, L: Limits, c: Club | null = clubOfPlayer(w, p.id)): boolean {
  if (L.maxAge !== undefined && p.age > L.maxAge) return false;
  if (L.minAge !== undefined && p.age < L.minAge) return false;
  if (L.tall !== undefined && p.height < L.tall) return false;
  if (L.small !== undefined && p.height > L.small) return false;
  if (L.nations?.length && !L.nations.includes(p.nation)) return false;
  if (L.foot !== undefined && p.foot !== L.foot) return false;
  if (L.free && (c || p.away !== undefined)) return false;
  if (L.both && p.weakFoot <= 0.6) return false;
  if (L.ends && c && p.contract > 1) return false;
  if (L.league && (!c || c.div !== (L.league === 'top' ? 0 : L.league === 'lower' ? 1 : clubOf(w, w.me).div))) return false;
  if (L.sale && c && !(p.listed || p.unhappy || p.contract <= 1)) return false;
  // no point falling for a man we cannot pay for
  if (asking(w, c, p) > (L.fee ?? Math.max(1, clubOf(w, w.me).cash))) return false;
  if (L.cheap && asking(w, c, p) > cheapFor(w)) return false;
  if (L.modest && demand(w, p, clubOf(w, w.me)) > modestFor(w)) return false;
  if (L.wage !== undefined && demand(w, p, clubOf(w, w.me)) > L.wage) return false;
  return true;
}
/** Everyone he could be asked to look at: right position, would come, inside the limits and the budget, and not plainly below us. */
export function field(w: World, b: Wish): Player[] { return [...new Set(jobsOf(b).flatMap((j) => field1(w, j)))]; }
function field1(w: World, b: Wish): Player[] {
  const me = clubOf(w, w.me), ours = ourMen(w, b), bar = Math.min(mid14(squadOf(w, me).map(level)), ...ours.map(level)) - 0.05;
  const home = new Map<string, Club>(); for (const c of w.clubs) for (const id of c.squad) home.set(id, c);
  const best = b.limits.better ? Math.max(...ours.map(level)) : -1;
  return Object.values(w.players).filter((p) => {
    const c = home.get(p.id) ?? null;
    return c !== me && suits(b)(p.pos[0]!) && p.injury < 8 && level(p) >= bar && level(p) > best && inLimits(w, p, b.limits, c) && !refuses(w, p, me);
  });
}

/** One number from several marks. A man who does half the job is not half as useful, so the weakest counts extra. */
const fitOf = (ms: Mark[]): number => { const z = ms.map((m) => m.z); return 0.7 * (z.reduce((a, b) => a + b, 0) / z.length) + 0.3 * Math.min(...z); };

/**
 * All of it together, beside others in the position, for a grade. Averages of several qualities bunch up around the
 * middle, so they are spread out again as if the qualities had nothing to do with each other.
 */
export function overall(f: Find): Mark {
  const n = Math.max(1, f.marks.length), mean = (of: (m: Mark) => number): number => f.marks.reduce((a, m) => a + of(m), 0) / n;
  return { z: mean((m) => m.z) * Math.sqrt(n), sure: mean((m) => m.sure) };
}

const shiftsFor = (w: World, b: Brief, u: Usual): Record<string, Shift> => shiftsOf(b.group!, u, Object.keys(b.trials).filter((id) => w.players[id]).map((id) => ({ seen: w.players[id]!.seen, trial: b.trials[id]!, spot: b.spots[id] ?? '' })));

/** Attempts each man gets in a drill. */
export const attempts = (eye: number): number => Math.round((80 + 240 * eye) / 10) * 10;
export interface Test { k: Trait; id: string; kind: DrillKind; man: Player; times: number }
/** The drills a brief still needs: every man who could be asked, and ours, so that nobody is passed over untested. */
export function testsFor(w: World, b: Brief): Test[] {
  const times = attempts(scoutNo(w, b.scout).eye), out: Test[] = [];
  for (const part of partsOf(w, b)) for (const k of part.want) {
    const d = LOOKS[k].drill, had = b.tests[k] ?? {};
    if (d) for (const man of [...ourMen(w, part), ...field(w, part)]) if (had[man.id] === undefined) out.push({ k, id: man.id, kind: d.kind, man, times });
  }
  return out;
}
export function landTests(w: World, id: number, results: Array<{ k: Trait; id: string; v: number }>): void {
  const b = w.briefs?.find((x) => x.id === id);
  if (!b) return;
  for (const r of results) (b.tests[r.k] ??= {})[r.id] = r.v;
  rankFinds(w, b);
}
/** Drills are compared among the men who did them. */
function markOf(w: World, b: Brief, u: Usual, shifts: Record<string, Shift>, k: Trait, p: Player): Mark {
  const d = LOOKS[k].drill;
  if (!d) return mark(k, b.group!, u, p.seen, b.trials[p.id], shifts[b.spots[p.id]!]);
  const all = Object.values(b.tests[k] ?? {}), v = b.tests[k]?.[p.id];
  if (v === undefined || all.length < 5) return { z: 0, sure: 0 };
  const m = all.reduce((x, y) => x + y, 0) / all.length, s = Math.sqrt(all.reduce((x, y) => x + (y - m) ** 2, 0) / all.length) || 1, n = attempts(scoutNo(w, b.scout).eye), sure = n / (n + d.settles);
  return { z: sure * (v - m) / s, sure };
}

/** Work out the list again from everything seen so far. */
export function rankFinds(w: World, b: Brief, keep = TRIED): void {
  const ps = partsOf(w, b);
  b.finds = share(ps.map((p) => ranked(w, p, ps.length > 1)), keep);
}
/** The best of everybody, but at least two for each position he was asked about, if there are two. */
function share(lists: Ranked[][], keep: number): Find[] {
  const order = (x: Ranked, y: Ranked): number => y.by - x.by || (x.player < y.player ? -1 : 1), sure = lists.length > 1 ? lists.flatMap((l) => l.slice(0, 2)) : [], rest = lists.flat().filter((f) => !sure.includes(f)).sort(order);
  return [...sure, ...rest].slice(0, Math.max(keep, sure.length)).sort(order).map(({ by: _, ...f }) => f);
}
interface Ranked extends Find { by: number }
/** `mixed`: he is up against men for another position, so what counts is how much better he is than ours. */
function ranked(w: World, b: Brief, mixed: boolean): Ranked[] {
  const g = b.group!, u = usual(Object.values(w.players), g);
  const shifts = shiftsFor(w, b, u);
  const bar = Math.max(0.01, ...ourMen(w, b).map(level)), bold = scoutNo(w, b.scout).bold, worth = b.limits.value ? worths(w, g) : null;
  const beat = mixed ? 0.5 * Math.max(-1, ...ourMen(w, b).map((p) => fitOf(b.want.map((k) => markOf(w, b, u, shifts, k, p))))) : 0;
  return field(w, b).filter((p) => matchesIn(p.seen) >= 1 || b.trials[p.id]).map((p): Ranked => {
    const ms = b.want.map((k) => ({ k, ...markOf(w, b, u, shifts, k, p) }));
    const fit = fitOf(ms), sure = ms.reduce((a, m) => a + m.sure, 0) / ms.length, gap = Math.min(0.14, Math.max(0, (26 - p.age) * 0.018));
    // some scouts like a gamble on talent, some want to be sure
    const taste = 1.5 * bold * gap - 0.6 * (1 - bold) * (1 - sure);
    return { player: p.id, fit: Math.round(fit * 100) / 100, marks: ms.map((m) => ({ k: m.k, z: Math.round(m.z * 100) / 100, sure: Math.round(m.sure * 100) / 100 })), by: fit + taste + (worth ? 0.4 * Math.max(-1.5, Math.min(1, worth(p).z)) : 0) + Math.max(-0.5, Math.min(0.5, (level(p) - bar) * 6)) - beat };
  }).sort((x, y) => y.by - x.by || (x.player < y.player ? -1 : 1));
}
function keepTried(w: World, b: Brief): void {
  const ps = partsOf(w, b);
  b.finds = share(ps.map((p) => ranked(w, p, ps.length > 1).filter((f) => b.trials[f.player])), TRIED);
}
/** The same marks for one of ours, to compare with. */
export function marksOf(w: World, whole: Brief, id: string): Find | null {
  const b = partFor(w, whole, id), p = w.players[id], g = b.group!;
  if (!p) return null;
  const u = usual(Object.values(w.players), g), shifts = shiftsFor(w, b, u);
  const ms = b.want.map((k) => ({ k, ...markOf(w, b, u, shifts, k, p) }));
  return { player: id, fit: fitOf(ms), marks: ms };
}

// ── Picturing him in our side ───────────────────────────────────────────────

export interface Trial { men: string[]; setup: MatchSetup }
const fresh = (q: Squaddie): Squaddie => ({ ...q, energy: 1, morale: 0.1, foes: {} });
const fair = (t: TeamSheet): TeamSheet => ({ ...t, xi: t.xi.map(fresh), bench: [], autoManage: false });
const whole = (w: World, c: Club, slots: Slot[]): string[] => (slots === c.tactic.slots && new Set(c.xi).size === 11 && c.xi.every((id) => c.squad.includes(id) && available(w.players[id]!)) ? c.xi : pickEleven(squadOf(w, c), slots));

/**
 * Practice matches for a brief: our side as it is, then with each man in turn.
 * Everyone meets the same opponents with the same luck, plays all ninety minutes
 * and starts fresh, so the difference is the man.
 */
export function trialsFor(w: World, b: Brief): Trial[] {
  const ps = partsOf(w, b), out = ps.map((p) => trials1(w, p));
  if (ps.length > 1) b.ours = [...new Set(ps.flatMap((p) => p.ours))];
  return out.flat();
}
function trials1(w: World, b: Brief): Trial[] {
  const me = clubOf(w, w.me), fits = (s: Slot): boolean => suits(b)(s.pos);
  // a shape with no such position tells us nothing, so borrow one that has it
  let tactic = me.tactic;
  if (!tactic.slots.some(fits)) { const f = Object.keys(FORMATIONS).find((k) => FORMATIONS[k]!.some(fits)); if (!f) return []; tactic = { ...makeTactic(f), line: me.tactic.line, press: me.tactic.press, tempo: me.tactic.tempo, direct: me.tactic.direct, mentality: me.tactic.mentality, width: me.tactic.width, compact: me.tactic.compact }; }
  const xi = whole(w, me, tactic.slots), at = tactic.slots.map((s, i) => (fits(s) ? i : -1)).filter((i) => i >= 0);
  b.ours = at.map((i) => xi[i]!);
  for (const i of at) b.spots[xi[i]!] = tactic.slots[i]!.pos;
  const rivals = w.clubs.filter((c) => c.div === me.div && c !== me).sort((x, y) => x.id < y.id ? -1 : 1);
  const out: Trial[] = [], each = looks(scoutNo(w, b.scout).eye);
  for (let k = 0; k < each; k++) {
    const n = b.goes * 5 + k, opp = rivals[(b.id * 5 + n * 4) % rivals.length]!;
    const away = fair(sheet(w, { ...opp, xi: whole(w, opp, opp.tactic.slots), bench: [] }, opp.tactic, false));
    const play = (men: string[], ids: string[]): void => {
      out.push({ men, setup: { seed: `${w.seed}-look-${b.id}-${n}`, home: fair(sheet(w, { ...me, xi: ids, bench: [] }, tactic, false)), away, referee: w.refs[n % w.refs.length]!, crowd: 0.3 } });
    };
    play(b.ours, xi);
    for (const f of b.finds.slice(0, TRIED)) {
      const p = w.players[f.player]!;
      if (xi.includes(p.id) || away.xi.some((q) => q.id === p.id)) { away.xi = away.xi.map((q) => (q.id === p.id ? { ...q, id: `${q.id}'` } : q)); }
      // his own flank if there is one
      const i = at.find((x) => tactic.slots[x]!.pos === p.pos[0]) ?? at.find((x) => p.pos.includes(tactic.slots[x]!.pos)) ?? at[0]!;
      b.spots[p.id] = tactic.slots[i]!.pos;
      play([p.id], xi.map((id, j) => (j === i ? p.id : id)));
    }
  }
  return out;
}

/** The practice matches are over. */
export function landTrials(w: World, id: number, results: Array<{ men: string[]; report: Report }>): Brief | null {
  const b = w.briefs?.find((x) => x.id === id);
  if (!b) return null;
  for (const { men, report } of results) for (const m of men) {
    const l = report.lines.find((x) => x.id === m), r = l && rowOf(l);
    if (r && w.players[m]) b.trials[m] = addRows(b.trials[m], r);
  }
  b.goes++; b.due = false;
  const was = b.told ? b.finds[0]?.player : undefined;
  // he only puts forward men he has pictured in the side
  keepTried(w, b);
  for (const f of b.finds) { const p = w.players[f.player]!; p.known = Math.max(p.known, Math.min(0.7, Math.round((p.known + 0.12) * 1000) / 1000)); }
  const top = b.finds[0] && w.players[b.finds[0].player], from = scoutNo(w, b.scout).id;
  if (top && !b.told) news(w, 'coach', `${b.finds.length} ${b.finds.length === 1 ? 'name' : 'names'} for you: ${wanted(b)}`, `${top.first} ${top.last} is the pick so far.`, { player: top.id, from, at: 'scouts' });
  else if (top && was !== top.id) news(w, 'coach', `A new first choice: ${top.first} ${top.last}`, `He goes to the top of the list for ${/^[aeiou]/.test(wanted(b)) ? 'an' : 'a'} ${wanted(b)}.`, { player: top.id, from, at: 'scouts' });
  b.told ||= !!top;
  return b;
}

const JOB: Record<NonNullable<Wish['group']>, string> = { GK: 'keeper', CB: 'centre back', FB: 'full back', DM: 'holding midfielder', CM: 'central midfielder', AM: 'attacking midfielder', W: 'wide player', ST: 'striker' };
export const wanted = (b: Wish): string => jobsOf(b).map((j) => named(j)).join(' or ');
const named = (b: Wish): string => (b.pos?.length ? `${b.pos[0]![0] === 'L' ? 'left' : 'right'} ${b.group === 'FB' ? 'back' : 'winger'}` : JOB[b.group!]);
/** Our own man in the same job, for comparison: the one on his flank if we have one. */
export function ourMan(w: World, whole: Brief, p: Player): Player | null {
  const b = partFor(w, whole, p.id), ours = b.ours.map((id) => w.players[id]).filter((q): q is Player => !!q && q.id !== p.id);
  return ours.find((q) => q.pos[0] === p.pos[0]) ?? ours[0] ?? null;
}
/** The best and the worst of him against the brief, as a scout would put it. The numbers are kept for `figures`. */
export function verdict(w: World, whole: Brief, f: Find): string {
  const b = partFor(w, whole, f.player), p = w.players[f.player]!, s = [...f.marks].sort((x, y) => y.z - x.z), best = s[0]!, last = s[s.length - 1]!, him = ourMan(w, b, p);
  const his = him && marksOf(w, b, him.id)!.marks.find((m) => m.k === best.k), gap = his ? best.z - his.z : 0;
  const out = [`For ${LOOKS[best.k].noun}, he is ${rank(best.z, best.k)}${his ? (gap > 0.35 ? `, and better than ${him.last}` : gap < -0.35 ? `, but ${him.last} is better` : `, much like ${him.last}`) : ''}.`];
  if (s.length > 1 && last.z < 0.3) out.push(`The doubt is ${LOOKS[last.k].noun}, where he is ${rank(last.z, last.k)}.`);
  if (b.limits.value) { const x = worths(w, b.group!)(p), v = x.cost / x.usual; out.push(v < 0.7 ? 'He is good value: men as good as him usually cost a lot more.' : v < 0.92 ? 'He would cost a little less than most men as good as him.' : v < 1.15 ? 'He would cost about what men as good as him usually do.' : 'He would not come cheap for what he is.'); }
  if (best.sure < 0.5) out.push('I have not seen enough of him yet to be certain.');
  return out.join(' ');
}

/** One line of the exact numbers. Null where there is nothing to show. */
export interface Line { k: Trait; label: string; club: string | null; side: string | null; ours: string | null; usual: string | null }
export interface Figures { /** from matches: his own, pictured in our side, our man there, and the usual man */ lines: Line[]; /** from drills, everyone alike */ drills: Line[]; attempts: number; /** when he was asked for value */ worth: Worth | null; matches: { club: number; side: number; ours: number } }
/** Everything the scout wrote down, what was asked for first. */
export function figures(w: World, whole: Brief, id: string): Figures {
  const b = partFor(w, whole, id), p = w.players[id]!, him = ourMan(w, b, p), g = b.group!, usually = usualFigures(Object.values(w.players), g), lines: Line[] = [], drills: Line[] = [];
  const side = b.trials[id], ours = him ? b.trials[him.id] : undefined;
  for (const k of [...b.want, ...traitsFor(g).filter((x) => !b.want.includes(x))]) {
    const L = LOOKS[k], t = b.tests[k];
    if (L.drill && t) {
      const all = Object.values(t), v = (x: number | undefined): string | null => (x === undefined ? null : `${(100 * x).toFixed(1)}%`);
      if (all.length) drills.push({ k, label: L.drill.label, club: null, side: v(t[id]), ours: v(him ? t[him.id] : undefined), usual: v(all.reduce((x, y) => x + y, 0) / all.length) });
    }
    const [c, s, o] = [figuresOf(k, p.seen), figuresOf(k, side), figuresOf(k, ours)];
    L.figs.forEach((f, i) => { const v = (x: number | null | undefined): string | null => (x === null || x === undefined ? null : f.show(x)); lines.push({ k, label: f.label, club: v(c[i]), side: v(s[i]), ours: v(o[i]), usual: v(usually[k]?.[i]) }); });
  }
  return { lines, drills, worth: b.limits.value ? worths(w, g)(p) : null, attempts: attempts(scoutNo(w, b.scout).eye), matches: { club: matchesIn(p.seen), side: matchesIn(side), ours: matchesIn(ours) } };
}
