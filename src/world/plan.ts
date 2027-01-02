/**
 * The week between two matches: who does what on which day, and what it takes out
 * of them. Every club has a coach who plans it. Mine works round whatever I have
 * decided myself. A good coach sees what the squad lacks and how tired it is. A
 * poor one misreads both.
 *
 * What a session costs is not decided here. The engine counts the energy each
 * man's legs used in the drills (ground.ts) and TIRES only holds the averages, so
 * that the coach and I have something to go on beforehand.
 */
import { clamp } from '../engine/pitch.ts';
import { gauss, makeRng, rand } from '../engine/rng.ts';
import type { Pos, SkillKey } from '../engine/types.ts';
import { clubOf, squadOf } from './brains.ts';
import { GYM, type Work } from './ground.ts';
import type { Player } from './player.ts';
import { trainsAs } from './places.ts';
import { coachOf } from './staff.ts';
import type { Club, Drill, World } from './types.ts';
import { TIRED } from './fresh.ts';

export type Load = 'light' | 'normal' | 'hard';
export type Unit = 'gk' | 'def' | 'mid' | 'att';
export const UNITS: Unit[] = ['gk', 'def', 'mid', 'att'];
/** What a session is made of: goes at each drill. */
export type Recipe = Partial<Record<Work, number>>;
export interface Day {
  drill: Drill; load: Load;
  /** the drills in it, if they are not the usual ones */
  drills?: Recipe;
  /** a part of the squad doing something else, and the drills in that */
  split?: Partial<Record<Unit, Drill>>; parts?: Partial<Record<Unit, Recipe>>;
  /** which of my own sessions that is, for everyone or for a part of the squad */
  as?: Partial<Record<Unit | 'all', string>>;
}
/** A session of my own, and the coach's one it started from. */
export interface Mine { id: string; name: string; from: Drill; drills: Recipe }
/** What I have asked the coach for. He keeps to it until I say otherwise. */
export interface Steer { aim: Drill | null; push: 'easy' | 'normal' | 'hard'; /** who misses a session: his choice, nobody, or anyone below this */ sit: number | null }
export const STEER: Steer = { aim: null, push: 'normal', sit: null };

/** Training that has been set and not yet held. */
export interface Pending {
  season: number; md: number; days: number;
  /** the days I have decided myself. The coach fills in the rest. */
  mine?: Array<Day | null>;
  /** the other clubs are done, and what everybody learned there */
  others?: Record<string, { n: number; h: number[] }>;
}

/** Goes at each drill for each man in one session, and minutes of the practice match and the small game. Set pieces are goes for the whole squad. */
export const SESSION: Record<Drill, Recipe> = {
  balanced: { duel: 1, finish: 1, range: 1, pass: 2, cross: 1, race: 1, small: 1, game: 2 },
  possession: { pass: 10, game: 4 },
  smallSided: { pass: 2, small: 6 },
  finishing: { finish: 5, range: 3, pass: 2, cross: 3 },
  defending: { duel: 6, pass: 2, cross: 1, race: 1 },
  crossing: { finish: 1, pass: 2, cross: 8 },
  setPieces: { pass: 2, setPiece: 11, throw: 3, pen: 2 },
  penalties: { pass: 2, pen: 20 },
  fitness: { duel: 1, pass: 2, race: 6 },
  running: { run: 1, pass: 4 },
  gym: { gym: 5, jump: 4, pass: 2, small: 3 },
  matchPrep: { pass: 2, game: 8 },
  rest: {},
};
const MUCH: Record<Load, number> = { light: 0.5, normal: 1, hard: 1.6 };
export const goesIn = (r: Recipe, load: Load, k: Work): number => (r[k] ? Math.max(1, Math.round(r[k] * MUCH[load])) : 0);
/**
 * Minutes one go takes up, at a normal pace, and the most there is time for. Working
 * hard fits more into the same time. The coach's own sessions nearly fill it, so that
 * changing one is a choice and not just a matter of adding more.
 */
export const MINS: Record<Work, number> = { duel: 10, finish: 8, range: 6, pen: 3, pass: 4, cross: 8, race: 9, run: 50, gym: 6, jump: 3, throw: 3, small: 13, game: 10, setPiece: 6 };
export const LONGEST = 90;
/** What each drill is called and who it is for. In the order they are done: legs first, a match last. Where the goes are the real thing, `of` is what they are called. */
export const DRILL: Record<Work, { name: string; what: string; of?: [one: string, many: string] }> = {
  race: { name: 'Sprints', what: 'Pace and acceleration. Timed over 10 and 30 metres.' },
  run: { name: '5 km run', what: 'Stamina. Timed.' },
  gym: { name: 'Squats', what: 'Strength. Measured.', of: ['set each', 'sets each'] },
  jump: { name: 'Box jumps', what: 'Jumping. Measured.', of: ['jump each', 'jumps each'] },
  throw: { name: 'Long throws', what: 'Strength. Measured.', of: ['throw each', 'throws each'] },
  pass: { name: 'Passing in pairs', what: 'Passing and technique' },
  duel: { name: 'One on one', what: 'Dribbling for some, tackling and marking for others' },
  cross: { name: 'Crossing and heading', what: 'Crossing for wide players, heading for strikers and centre backs' },
  finish: { name: 'Finishing', what: 'Finishing, and work for the keepers' },
  range: { name: 'Long shots', what: 'Long shots, and work for the keepers. The hardest is measured.' },
  pen: { name: 'Penalties', what: 'Shows who can take one. Teaches very little.', of: ['kick each', 'kicks each'] },
  setPiece: { name: 'Corners and free kicks', what: 'Crossing, heading and marking in a crowd', of: ['in all', 'in all'] },
  small: { name: 'Small-sided game', what: 'Short passing and reading the game, with little time on the ball' },
  game: { name: 'Practice match', what: 'A little of everything, in their own positions' },
};
export const ORDER = Object.keys(DRILL) as Work[];
/** Minutes set aside for one drill. */
export const timeFor = (r: Recipe, k: Work): number => (r[k] ?? 0) * MINS[k];
/** How many goes that is, for the drills where anybody would count them. */
export function counted(r: Recipe, load: Load, k: Work): string { const of = DRILL[k].of, n = goesIn(r, load, k); return of ? `${n} ${of[n === 1 ? 0 : 1]}` : ''; }
/** The drills in a session, in order, in words. */
export const inWords = (r: Recipe, load: Load = 'normal'): string => ORDER.filter((k) => r[k]).map((k) => [DRILL[k].name.toLowerCase(), timeFor(r, k), 'minutes', counted(r, load, k) && `(${counted(r, load, k)})`].filter(Boolean).join(' ')).join(', ');
export const minutes = (r: Recipe): number => (Object.keys(r) as Work[]).reduce((s, k) => s + MINS[k] * (r[k] ?? 0), 0);
/** Only whole goes at drills there are, and no more than there is time for. */
export function tidy(r: Recipe): Recipe {
  const out: Recipe = {}; let left = LONGEST;
  for (const k of ORDER) { const n = Math.min(Math.round(r[k] ?? 0), Math.floor(left / MINS[k])); if (n > 0) { out[k] = n; left -= n * MINS[k]; } }
  return out;
}
/** One go in a drill stands for a few on the real training ground. */
export const HEAVY = 1.5;
/** The run and the gym are the real thing already. */
export const weighs = (k: Work): number => (k === 'run' || GYM.includes(k) ? 1 : HEAVY);
/** Energy one go takes from the first man in it and the second, before his stamina is counted. */
const TIRES: Record<Work, [number, number]> = { duel: [0.00044, 0.0006], finish: [0.00011, 0.00006], range: [0.00024, 0.0001], pen: [0.00008, 0.00005], cross: [0.0026, 0.0013], pass: [0.0004, 0.0003], race: [0.007, 0.007], run: [0.142, 0.142], gym: [0.004, 0.004], jump: [0.002, 0.002], throw: [0.002, 0.002], small: [0.0085, 0.0085], game: [0.0068, 0.0068], setPiece: [0.0008, 0.0008] };
const thirst = (p: Player): number => 1.4 - 0.72 * p.skills.stamina;
/** Extra goes for a man with something of his own to work on, once a week. */
export const EXTRA = 12;

const DEF: Pos[] = ['CB', 'LB', 'RB'], ATT: Pos[] = ['ST', 'LW', 'RW'], WIDE: Pos[] = ['LB', 'RB', 'LM', 'RM', 'LW', 'RW'];
export const unitOf = (p: Player): Unit => { const q = p.pos[0]!; return q === 'GK' ? 'gk' : DEF.includes(q) ? 'def' : ATT.includes(q) ? 'att' : 'mid'; };
export const drillFor = (d: Day, p: Player): Drill => d.split?.[unitOf(p)] ?? d.drill;
/** The drills for everyone, or for a part of the squad. */
export const recipeIn = (d: Day, u?: Unit): Recipe => { const k = u && d.split?.[u]; return k ? d.parts?.[u] ?? SESSION[k] : d.drills ?? SESSION[d.drill]; };
/** What a session should take out of him. */
export function toll(p: Player, d: Day): number {
  const k = drillFor(d, p), u = unitOf(p), job = trainsAs(p), at = DEF.includes(job) ? 1 : 0, r = recipeIn(d, u), go = (x: Work): number => goesIn(r, d.load, x);
  if (k === 'rest') return 0;
  const cross = WIDE.includes(job) ? TIRES.cross[0] : job !== 'CB' && job !== 'ST' ? 0 : TIRES.cross[1];
  return thirst(p) * (go('run') * TIRES.run[0] + go('gym') * TIRES.gym[0] + go('jump') * TIRES.jump[0] + go('throw') * TIRES.throw[0]) + HEAVY * thirst(p) * (u === 'gk' ? go('pass') * TIRES.pass[0] + (go('game') * TIRES.game[0] + go('small') * TIRES.small[0]) * 0.4 : go('duel') * TIRES.duel[at]! + go('finish') * TIRES.finish[0] + go('pen') * TIRES.pen[0] + go('cross') * cross + go('pass') * TIRES.pass[0] + go('race') * TIRES.race[0] + go('game') * TIRES.game[0] + go('small') * TIRES.small[0] + go('setPiece') * TIRES.setPiece[0]);
}
/** What a night's sleep and a day without football gives back. */
export const mend = (p: Player): number => 1.35 * (0.03 + 0.038 * p.skills.stamina) * (p.age > 30 ? 0.86 : 1);

export interface Walk { /** energy each morning */ morning: number[]; /** does he train that day */ in: boolean[]; /** on the day of the match */ end: number; /** all that training took */ spent: number }
/** His legs from one match to the next. Without what he really spent, it goes by the averages. */
export function walk(p: Player, week: Day[], sit: number, real?: number[]): Walk {
  const out: Walk = { morning: [], in: [], end: 0, spent: 0 }, night = mend(p);
  let e = p.now ?? p.energy;
  for (const [i, d] of week.entries()) {
    e = Math.min(1, e + night);
    const on = p.injury <= 0 && p.focus !== 'rest' && drillFor(d, p) !== 'rest' && e >= sit, c = real ? real[i] ?? 0 : on ? toll(p, d) : 0;
    out.morning.push(e); out.in.push(on); out.spent += c;
    e = Math.max(0.05, e - c);
  }
  out.end = Math.min(1, e + night);
  return out;
}

// ── The coach ───────────────────────────────────────────────────────────────

const WORKS_ON: Partial<Record<Drill, SkillKey[]>> = { possession: ['passing', 'technique', 'vision'], smallSided: ['passing', 'anticipation', 'positioning'], finishing: ['finishing', 'longShots'], defending: ['tackling', 'marking', 'dribbling'], fitness: ['pace', 'accel'], running: ['stamina'], gym: ['strength'], crossing: ['crossing', 'heading', 'jumping'], setPieces: ['heading', 'marking', 'crossing'] };
export const THEMES = Object.keys(WORKS_ON) as Drill[];
/** When legs are short, only those above this train. */
const SPARE = 0.88;
const off = (): Day => ({ drill: 'rest', load: 'light' });

/** What a squad is short of next to its own division, in rough points out of 100. */
export function lacks(w: World, c: Club): Record<string, number> {
  const of = (x: Club, ks: SkillKey[]): number => { let s = 0, n = 0; for (const p of squadOf(w, x)) if (p.pos[0] !== 'GK') { for (const k of ks) s += p.skills[k]; n += ks.length; } return s / Math.max(1, n); };
  const them = w.clubs.filter((x) => x.div === c.div);
  return Object.fromEntries(THEMES.map((t) => { const ks = WORKS_ON[t]!; return [t, 100 * (them.reduce((s, x) => s + of(x, ks), 0) / them.length - of(c, ks))]; }));
}

/** Everything he had in mind, for him to explain and for the page to show. */
export interface Thinking { week: Day[]; sit: number; /** the squad's legs as he sees them, on the day of the match */ legs: number; first: Drill | null; needs: Drill[] }
export function coachThinks(w: World, c: Club, g: Pending): Thinking {
  const own = c.id === w.me, free = g.days - 1, s = own ? coachOf(w) : null, eye = s?.eye ?? c.coaching, bold = s?.bold ?? 0.5, steer = own ? w.steer ?? STEER : STEER, fixed = (own && (g.mine ?? w.standing?.[free])) || [];
  const R = makeRng(`${w.seed}|week|${g.season}|${g.md}|${c.id}`), miss = 0.25 * (1 - eye) * gauss(R), short = lacks(w, c);
  const needs = THEMES.map((t) => ({ t, v: short[t]! + 1.6 * gauss(R) * (1.3 - eye) + 1.5 * rand(R) })).sort((a, b) => b.v - a.v).map((x) => x.t);
  let sit = steer.sit ?? clamp(0.62 + miss, 0.35, 0.8);
  const goal = { easy: 0.97, normal: 0.9, hard: 0.78 }[steer.push] - 0.08 * (bold - 0.5);
  // the day after a match is for the legs, and the day before one is short
  let n = 0;
  const theme = (): Drill => { const k = n++; if (steer.aim) return k % 3 === 2 ? needs.find((x) => x !== steer.aim)! : steer.aim; return needs[k % needs.length]!; };
  const week = Array.from({ length: free }, (_, i): Day => fixed[i] ? structuredClone(fixed[i]!) : free > 7 && (i % 7 === 0 || i % 7 >= 5) && i < free - 1 ? off() : i === 0 && free > 1 ? off() : i === free - 1 ? { drill: free > 1 ? 'matchPrep' : 'rest', load: 'light' } : { drill: theme(), load: 'normal' });
  // sessions I have changed for good are run my way
  if (own) for (const d of week) mineToo(d, w);
  const eleven = c.xi.map((id) => w.players[id]).filter((p): p is Player => !!p && p.injury <= 0);
  const legs = (): number => clamp(eleven.reduce((a, p) => a + walk(p, week, sit).end, 0) / Math.max(1, eleven.length) + miss * 0.5, 0, 1);
  const cost = (d: Day): number => eleven.reduce((a, p) => a + toll(p, d), 0), his = week.map((_, i) => i).filter((i) => !fixed[i]);
  const stuck = new Set<number>();
  for (let k = 0; k < 3 * free && legs() < goal; k++) {
    const i = his.filter((j) => week[j]!.drill !== 'rest' && !stuck.has(j)).sort((a, b) => cost(week[b]!) - cost(week[a]!))[0];
    if (i === undefined) break;
    if (week[i]!.load === 'normal') week[i]!.load = 'light';
    // sooner than call it off for everybody, he leaves out the ones who are tired
    else if (steer.sit === null && sit < SPARE) sit = SPARE;
    else { const was = week[i]!, had = legs(); week[i] = off(); if (legs() < had + 0.004) { week[i] = was; stuck.add(i); } }
  }
  let more = steer.push === 'hard' ? 9 : steer.push === 'normal' && bold > 0.6 ? 1 : 0;
  for (const i of his) if (more > 0 && week[i]!.load === 'normal' && i < free - 1) { week[i]!.load = 'hard'; if (legs() < goal) { week[i]!.load = 'normal'; break; } more--; }
  return { week, sit, legs: legs(), first: his.map((i) => week[i]!.drill).find((d) => d !== 'rest' && d !== 'matchPrep') ?? null, needs };
}

const MAX_MINE = 24;
/** What a session holds when I have not changed it on the day: one of my own, the coach's the way I like it, or the coach's. */
export const usualFor = (w: World, k: Drill, id?: string): Recipe => w.sessions?.find((s) => s.id === id)?.drills ?? w.recipes?.[k] ?? SESSION[k];
const sameAs = (a: Recipe, b: Recipe): boolean => ORDER.every((k) => (a[k] ?? 0) === (b[k] ?? 0));
function mineToo(d: Day, w: World): void {
  if (!d.drills && (d.as?.all || w.recipes?.[d.drill])) d.drills = { ...usualFor(w, d.drill, d.as?.all) };
  for (const u of UNITS) { const k = d.split?.[u]; if (k && !d.parts?.[u] && (d.as?.[u] || w.recipes?.[k])) (d.parts ??= {})[u] = { ...usualFor(w, k, d.as?.[u]) }; }
}
/** A day without the drills that are only what the session holds anyway, so that changing the session later changes the day. */
function lean(w: World, day: Day): Day {
  const d = structuredClone(day);
  if (d.drills && sameAs(d.drills, usualFor(w, d.drill, d.as?.all))) delete d.drills;
  for (const u of UNITS) { const k = d.split?.[u], r = d.parts?.[u]; if (r && (!k || sameAs(r, usualFor(w, k, d.as?.[u])))) delete d.parts![u]; }
  if (d.parts && !Object.keys(d.parts).length) delete d.parts;
  return d;
}

const list = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
/** What he calls them. */
export const SAID: Record<Drill, string> = { balanced: 'a bit of everything', possession: 'passing', finishing: 'finishing', defending: 'one against one', fitness: 'sprints', running: 'the 5 km run', gym: 'gym work', smallSided: 'small-sided games', crossing: 'crosses and headers', setPieces: 'set pieces', penalties: 'penalties', matchPrep: 'a practice match', rest: 'rest' };
/** What the coach has to say about his plan. */
export function coachSays(w: World, t: Thinking): string[] {
  const g = w.ground!, sq = squadOf(w, clubOf(w, w.me)).filter((p) => p.injury <= 0), eleven = clubOf(w, w.me).xi.map((id) => w.players[id]!).filter((p) => p && p.injury <= 0), weary = eleven.filter((p) => (p.now ?? p.energy) < 0.55), free = g.days - 1, own = (g.mine ?? w.standing?.[free] ?? []).filter(Boolean).length, out: string[] = [];
  const work = t.week.filter((d) => d.drill !== 'rest'), theme = t.first ? SAID[t.first] : '';
  if (own >= free) out.push('This is your week, boss. I will run it as you want it.');
  else if (free <= 3) out.push(work.length ? 'It is a quick turnaround, so the ones who are tired rest and the others train.' : 'It is a quick turnaround. I would give them all the time off.');
  else if (weary.length > 5) out.push('There are a lot of tired legs in there. I would start slowly.');
  else out.push('Their legs are fine, so we can get some work done.');
  if (own < free && theme && free > 3) out.push(w.steer?.aim === t.first ? `You asked for ${theme}, so that comes first.` : `I would start with ${theme}${t.first !== 'balanced' ? ', because I think that is where we are short' : ''}.`);
  const low = eleven.filter((p) => p.energy < TIRED);
  if (low.length) out.push(`${list(low.slice(0, 3).map((p) => p.last))}${low.length > 3 ? ' and a few others' : ''} will still be tired for the match${low.length > 3 ? '. I would think about changing the side' : ''}.`);
  else if (sq.length) out.push('They should be ready for the match.');
  return out;
}

// ── Mine ────────────────────────────────────────────────────────────────────

export const myWeek = (w: World): Thinking | null => (w.ground && w.me ? coachThinks(w, clubOf(w, w.me), w.ground) : null);
/** Decide a day myself, or give it back to him with null. */
export function setDay(w: World, i: number, d: Day | null): void {
  const g = w.ground;
  if (!g) return;
  const was = g.mine ?? w.standing?.[g.days - 1] ?? [];
  g.mine = Array.from({ length: g.days - 1 }, (_, k) => (k === i ? d && lean(w, d) : was[k] ?? null));
}
/** Run a session my way from now on, or the coach's way again with null. */
export function keepRecipe(w: World, k: Drill, r: Recipe | null): void {
  const all = { ...(w.recipes ?? {}) };
  if (r) all[k] = tidy(r); else delete all[k];
  w.recipes = all;
}
/** Save a session of my own, based on one of the coach's. Gives back its id, or null when there are too many. */
export function addSession(w: World, name: string, from: Drill, r: Recipe): string | null {
  const all = (w.sessions ??= []);
  if (all.length >= MAX_MINE) return null;
  const id = `s${1 + Math.max(0, ...all.map((s) => Number(s.id.slice(1))))}`;
  all.push({ id, name: nameIt(w, name), from, drills: tidy(r) });
  return id;
}
/** The name, or the name with a number after it if there is one like it already. */
function nameIt(w: World, name: string): string {
  const has = new Set((w.sessions ?? []).map((s) => s.name)), base = name.trim().slice(0, 40) || 'My session';
  for (let n = 1; ; n++) { const x = n < 2 ? base : `${base} ${n}`; if (!has.has(x)) return x; }
}
/** Drop one of mine. Days it was planned for keep its drills. */
export function dropSession(w: World, id: string): void {
  const s = w.sessions?.find((x) => x.id === id);
  if (!s) return;
  for (const d of [...(w.ground?.mine ?? []), ...Object.values(w.standing ?? {}).flat()]) {
    if (!d?.as) continue;
    if (d.as.all === id) { d.drills ??= { ...s.drills }; delete d.as.all; }
    for (const u of UNITS) if (d.as[u] === id) { (d.parts ??= {})[u] ??= { ...s.drills }; delete d.as[u]; }
  }
  w.sessions = w.sessions!.filter((x) => x.id !== id);
}
/** Hand the week back to the coach, this one and any I had kept for weeks this long. */
export function handBack(w: World): void { const g = w.ground; if (!g) return; delete g.mine; if (w.standing) delete w.standing[g.days - 1]; }
/** Do the same in every week with this many days. */
export function keepWeek(w: World): void { const g = w.ground, t = myWeek(w); if (g && t) { (w.standing ??= {})[g.days - 1] = t.week.map((d) => lean(w, d)); g.mine = t.week.map((d) => lean(w, d)); } }

/**
 * Until my squad has trained, a player's energy is what he should have on the day
 * of the match, so that everyone who picks a side goes by that. What he has now is
 * kept in `now`.
 */
export function refit(w: World): void {
  const t = myWeek(w);
  if (!t) return;
  for (const p of squadOf(w, clubOf(w, w.me))) { p.now ??= p.energy; p.energy = Math.round(1000 * walk(p, t.week, t.sit).end) / 1000; }
}
