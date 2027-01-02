/**
 * The academy. There is no youth team to run and nothing happens in the
 * background: I name a position, and the youth coach shows me the lads we have there.
 * They are thought up the first time I ask and then kept, so asking again brings
 * back the same ones, less any I have signed and a little further on. Each new
 * season brings one or two more, and a lad nobody has signed by nineteen leaves.
 *
 * Each of them has a trial in the same drills the coach uses on my own players
 * (drills.ts), beside the man I have there now. Nothing in a trial is kept, so
 * nobody learns from one. How far a lad could go is never shown: there is only
 * the coach's hunch, which is as good as his eye.
 */
import { clamp } from '../engine/pitch.ts';
import { gauss, int, makeRng, rand, type Rng } from '../engine/rng.ts';
import type { Pos } from '../engine/types.ts';
import { clubOf, levelOf, squadOf, useIn } from './brains.ts';
import { levelFor, shirt } from './clubs.ts';
import { add, JOB, SPRINTS, sprinted, SURE, TEST, type Score, type TestKey } from './coaching.ts';
import type { DrillAsk, DrillKind, Try } from './drills.ts';
import { dealFaces } from './faces.ts';
import { grow, ordinaryWeek } from './growing.ts';
import { ladsOf } from './lads.ts';
import { story } from './market.ts';
import { fullName, settleName } from './names.ts';
import { lot, makePlayer, price, rate, resetSerial, serialNow, wageFor, type Player } from './player.ts';
import { asJudged } from './repute.ts';
import { perMatchday } from './season.ts';
import { youthCoachOf } from './staff.ts';
import { groupOf, nature } from './style.ts';
import type { Club, World } from './types.ts';

export type Trial = Partial<Record<TestKey, Score>>;
export interface Lad { p: Player; /** trials he has had */ looks: number; trial: Trial }
/** Everybody we have in one position. */
export interface Pot {
  /** when the coach last looked at them */
  season: number; md: number;
  lads: Lad[];
  /** the man of mine they were tried beside */
  ours: { id: string; trial: Trial } | null;
  /** their trial is still to be held */
  due: boolean;
}
export interface Academy { club: string; pots: Partial<Record<Pos, Pot>> }

/** Goes at each drill in one trial, and the trials after which there is no more to learn that way. */
export const GOES = 25, LOOKS = 5;
/** He leaves the summer he would turn this old. */
export const TOO_OLD = 19;
/** As many as a squad may hold, the same as for anybody I buy. */
const FULL = 30;
/** What a week in the youth side teaches, next to 0.45 for a week with the first team. */
const YOUTH_WEEK = 0.3;
/** How rare a great talent is among my lads. Rarer than elsewhere, because I can look through dozens where other clubs bring up two a year: see lab/academy.ts. */
const MINE = 6;

// ── Making one ──────────────────────────────────────────────────────────────

/** Give a newcomer a name nobody in the game has. */
export function christen(r: Rng, w: World, p: Player, c?: Club): void {
  settleName(r, p, new Set([...Object.values(w.players).map(fullName), ...ladsOf(w).map(fullName), ...w.clubs.map((x) => x.boss.name), ...(w.staff ?? []).map(fullName), ...(w.hands ?? []).map(fullName)]), new Set(c ? squadOf(w, c).map((q) => q.last) : []));
}
/** A lad of sixteen to eighteen from a club's own youth side. Most are ordinary, and once in a while there is one of those. */
export function makeLad(r: Rng, w: World, c: Club, pos: Pos): Player {
  const p = makePlayer(r, { level: levelFor(c.rep) - 0.115 + gauss(r) * 0.03 + 0.03 * c.youth, pos, age: int(r, 16, 18), homeGrown: 2, season: w.season });
  christen(r, w, p, c);
  const gift = Math.pow(rand(r), c.id === w.me ? MINE : 3.2) * (0.13 + 0.1 * c.youth);
  p.ceiling = clamp(rate(p) + 0.07 + 0.09 * rand(r) + gift, 0.4, 0.92);
  p.homegrown = true; p.contract = 3; p.known = c.id === w.me ? 0.3 : 0.05;
  return p;
}
/** His first contract, for three seasons. */
export const firstWage = (p: Player): number => Math.max(1, Math.round(wageFor(p) * 0.4));
export function joinUp(r: Rng, w: World, c: Club, p: Player): void {
  p.joined = w.season; p.num = shirt(r, p.pos[0]!, new Set(squadOf(w, c).map((q) => q.num)));
  price(p); p.wage = firstWage(p);
  w.players[p.id] = p; c.squad.push(p.id);
}

// ── Asking ──────────────────────────────────────────────────────────────────

/** Who we have there as far as I have been shown, or nothing if I have not asked this season. */
export const potAt = (w: World, pos: Pos): Pot | null => { const p = w.academy?.club === w.me ? w.academy.pots[pos] : undefined; return p?.season === w.season ? p : null; };

/** Time passes for them too, though nobody is watching. */
function bringOn(w: World, c: Club, l: Lad, season: number, from: number, to: number): void {
  const p = l.p, part = perMatchday(w.calendar), week = ordinaryWeek(p.pos[0]!, YOUTH_WEEK * part);
  for (let md = from; md < to; md++) grow(makeRng(`${w.seed}|lad|${p.id}|${season}|${md}`), w, c, p, 7 * part, week);
}
/** Ask the youth coach who there is. Each time after another match he has a fresh look at them. False if he has nothing to add. */
export function askAcademy(w: World, pos: Pos): boolean {
  const c = clubOf(w, w.me), a = w.academy?.club === w.me ? w.academy : (w.academy = { club: w.me, pots: {} }), old = a.pots[pos];
  if (old && old.season === w.season && old.md === w.md) return false;
  const pot = (a.pots[pos] = old ?? { season: w.season, md: w.md, lads: [], ours: null, due: false });
  resetSerial(w.serial);
  // dice of their own, so that looking changes nothing else in the career, and looking twice changes nothing here
  const arrive = (season: number, n: (r: Rng) => number): void => {
    const r = makeRng(`${w.seed}|academy|${c.id}|${season}|${pos}`);
    for (let i = n(r); i > 0; i--) pot.lads.push({ p: makeLad(r, w, c, pos), looks: 0, trial: {} });
  };
  if (!old) arrive(w.season, () => 3);
  else {
    for (; pot.season < w.season; pot.season++, pot.md = 0) {
      for (const l of pot.lads) { bringOn(w, c, l, pot.season, pot.md, w.calendar.length); l.p.age++; l.p.growth = {}; }
      pot.lads = pot.lads.filter((l) => l.p.age < TOO_OLD);
      arrive(pot.season + 1, (r) => int(r, 1, 2));
    }
    for (const l of pot.lads) bringOn(w, c, l, w.season, pot.md, w.md);
  }
  w.serial = serialNow();
  dealFaces(w);
  for (const l of pot.lads) l.looks = Math.min(LOOKS, l.looks + 1);
  const man = ourMan(w, pos);
  Object.assign(pot, { md: w.md, due: pot.lads.length > 0, ours: man && { id: man.id, trial: {} } });
  return true;
}
/** Whoever has the job now, for them to be measured against: the man in the side, or else whoever our staff would put there. */
function ourMan(w: World, pos: Pos): Player | null {
  const c = clubOf(w, w.me), i = c.tactic.slots.findIndex((s, k) => s.pos === pos && w.players[c.xi[k]!]);
  if (i >= 0) return w.players[c.xi[i]!]!;
  return squadOf(w, c).filter((p) => p.pos.includes(pos)).map((p) => ({ p, v: useIn(asJudged(w, p), pos) })).sort((a, b) => b.v - a.v)[0]?.p ?? null;
}

// ── The trial ───────────────────────────────────────────────────────────────

/** What is looked at for a position, and the drills it takes. */
export const testsAt = (pos: Pos): TestKey[] => JOB[groupOf(pos)];
const drillsAt = (pos: Pos): DrillKind[] => [...new Set(testsAt(pos).map((k): DrillKind => (k === 'quick' || k === 'lasts' ? 'repeat' : k)))];
export interface Exercise { id: string; ask: DrillAsk }
/** Everything to be played for one position. All of them, and my own man, face the same goes, so they can be set side by side. */
export function trialFor(w: World, pos: Pos): Exercise[] {
  const pot = potAt(w, pos);
  if (!pot?.due) return [];
  const most = Math.max(1, ...pot.lads.map((l) => l.looks)), man = pot.ours && w.players[pot.ours.id];
  return [...pot.lads.map((l) => ({ p: l.p, looks: l.looks })), ...(man ? [{ p: man, looks: most }] : [])].flatMap(({ p, looks }) => drillsAt(pos).map((kind): Exercise => ({ id: p.id, ask: { kind, man: p, times: kind === 'repeat' ? SPRINTS : GOES * looks } })));
}
export function landTrial(w: World, pos: Pos, done: Array<Exercise & { tries: Try[] }>): void {
  const pot = potAt(w, pos);
  if (!pot?.due) return;
  for (const { id, ask, tries } of done) {
    const t = pot.ours?.id === id ? pot.ours.trial : pot.lads.find((l) => l.p.id === id)?.trial;
    if (t) Object.assign(t, ask.kind === 'repeat' ? sprinted(tries) : { [ask.kind]: add(undefined, tries) });
  }
  pot.due = false;
}
/** Whether a figure rests on enough goes to go by. */
export const early = (k: TestKey, s: Score): boolean => s.n / (s.n + TEST[k].settles) < SURE;

// ── What the coach says ─────────────────────────────────────────────────────

/** Better than my own man, and best or worst of the lads. */
const SAY: Record<TestKey, [than: string, best: string, worst: string]> = {
  quick: ['quicker than', 'the quickest', 'the slowest'], lasts: ['fitter than', 'the fittest', 'the first to tire'], pass: ['a better passer than', 'the best passer', 'the weakest passer'], cross: ['a better crosser than', 'the best crosser', 'the weakest crosser'],
  shoot: ['a better finisher than', 'the best finisher', 'the weakest finisher'], beat: ['better at beating a man than', 'the best at beating a man', 'the weakest at beating a man'], tackle: ['harder to get past than', 'the hardest to get past', 'the easiest to get past'], save: ['a better shot stopper than', 'the best shot stopper', 'the weakest shot stopper'],
};
/** Too close to call: less than this between two of them, in how well it was done. */
const CLOSE = (k: TestKey): number => (k === 'quick' ? 0.004 : 0.02);
const NUMBER = ['', '', 'the two', 'the three', 'the four', 'the five'];
/** What he made of the trial. Only from figures that are on the page, and only those he is sure of. */
function fromTrial(w: World, pot: Pot, l: Lad, pos: Pos): string {
  const ks = testsAt(pos).filter((k) => l.trial[k] && !early(k, l.trial[k])), man = pot.ours && w.players[pot.ours.id];
  const over = (k: TestKey, a: Trial, b: Trial): boolean => !!a[k] && !!b[k] && !early(k, b[k]) && a[k].v - b[k].v >= CLOSE(k) - 1e-9;
  const beats = man && ks.find((k) => over(k, l.trial, pot.ours!.trial));
  const others = pot.lads.filter((x) => x !== l), of = `of ${NUMBER[pot.lads.length] ?? 'them'}`, alone = !others.length;
  const top = alone ? undefined : ks.find((k) => others.every((x) => over(k, l.trial, x.trial))), last = alone ? undefined : ks.find((k) => others.every((x) => over(k, x.trial, l.trial)));
  if (beats) return `He is already ${SAY[beats][0]} ${man.last}.`;
  if (top) return `He is ${SAY[top][1]} ${of}.`;
  if (last) return `He is ${SAY[last][2]} ${of}.`;
  return ks.length ? 'Nothing stood out in his trial.' : 'I need to see more of him.';
}
/** How far he thinks the lad will go, beside the side we have now. A coach with a good eye is seldom far out. */
function hunch(w: World, p: Player): string {
  const s = youthCoachOf(w), d = p.ceiling + (lot(p, `hunch${s.id}`) - 0.5) * (0.05 + 0.2 * (1 - s.eye)) - levelOf(w, clubOf(w, w.me));
  if (d > 0.09) return 'I think he could be something special.';
  if (d > 0.03) return 'I can see him in our side in a few years.';
  if (d > -0.03) return 'He has a chance of making it here if he works at it.';
  return 'I doubt he will be good enough for us.';
}
export function coachOnLad(w: World, pos: Pos, l: Lad): string[] { const pot = potAt(w, pos); return pot ? [hunch(w, l.p), fromTrial(w, pot, l, pos)] : []; }
/** The side of him that shows first. What he thinks of himself only comes out later. */
export const firstSight = (p: Player): string | null => nature(p).find((n) => n.key !== 'temper' && n.key !== 'ego')?.text ?? null;

// ── Signing him ─────────────────────────────────────────────────────────────

export function signLad(w: World, pos: Pos, id: string): { ok: boolean; say: string } {
  const pot = potAt(w, pos), l = pot?.lads.find((x) => x.p.id === id), c = clubOf(w, w.me);
  if (!pot || !l) return { ok: false, say: 'He is no longer here.' };
  if (c.squad.length >= FULL) return { ok: false, say: `Your squad is full at ${FULL}. Move someone on first.` };
  pot.lads = pot.lads.filter((x) => x !== l);
  joinUp(makeRng(`${w.seed}|shirt|${id}`), w, c, l.p);
  story(w, l.p, 'Came through the academy');
  return { ok: true, say: `${l.p.first} ${l.p.last} joins the squad and will wear ${l.p.num}.` };
}
