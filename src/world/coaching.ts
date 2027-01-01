/**
 * What the coach makes of our own players. He puts the squad through the same
 * drills (drills.ts), all of them played by the real engine, and compares a man
 * with his team-mates. He never looks at a rating.
 *
 * He holds one session between matches. Each adds to what he has already seen,
 * so he grows surer of the things that take many attempts to judge, such as
 * tackling. A coach with a better eye gets more out of a session. Nothing here
 * changes a player.
 */

import { clubOf, squadOf } from './brains.ts';
import { cameOff, howWell, type DrillAsk, type DrillKind, type Try } from './drills.ts';
import { news } from './news.ts';
import type { Player } from './player.ts';
import { figuresOf, LOOKS, mark, matchesIn, traitsFor, usual, usualFigures, type Trait } from './seen.ts';
import { coachesOf, coachOf, type Staff } from './staff.ts';
import { groupOf, type Group } from './style.ts';
import type { World } from './types.ts';

export const TESTS = ['quick', 'lasts', 'pass', 'cross', 'shoot', 'beat', 'tackle', 'save'] as const;
export type TestKey = (typeof TESTS)[number];
/** Attempts judged, how many came off, and how well they were done on average, luck aside. */
export interface Score { n: number; ok: number; v: number }
export interface Sheet { rounds: number; t: Partial<Record<TestKey, Score>> }
export interface Training {
  /** the coach who saw it all: a new one starts afresh */
  by: string;
  season: number;
  /** the matchday of the first session, and of the latest */
  from: number; last: number;
  rounds: number;
  /** attempts at each drill in each session. Missing from older saves */
  each?: number[];
  men: Record<string, Sheet>;
  /** the player each matchday's report was about, and those still waiting for one */
  asked: Record<string, number>;
  due: string[];
}

/** Sessions before he has seen enough, and matchdays before it is all out of date. */
export const ROUNDS = 5, STALE = 14;
/** Attempts at each drill in one session. */
export const goes = (eye: number): number => 15 + Math.round(45 * eye);
/** The same with everybody helping: the others get through half as many each, because he has to see it himself. */
export const goesNow = (w: World): number => coachesOf(w).reduce((a, s, i) => a + Math.round(goes(s.eye) * (i ? 0.5 : 1)), 0);
/** Attempts a man has had after so many sessions. */
const upTo = (w: World, t: Training, rounds: number): number => { let n = 0; for (let i = 0; i < rounds; i++) n += t.each?.[i] ?? goes(coachOf(w).eye); return n; };
/** How sure he has to be before he will say a thing outright. */
export const SURE = 0.6;
export const SPRINTS = 40;

interface Test {
  name: string;
  /** to follow "I've not seen enough of his" */
  noun: string;
  /** how a coach would put it out loud, from the best we have to the weakest */
  talk: [top: string, good: string, fair: string, poor: string, last: string];
  /** attempts after which half of what you see is the man and not the luck (`npm run lab:coach`) */
  settles: number;
  /** the numbers behind it, for anyone who wants them. He never says these himself. */
  tell: (s: Score) => string;
}
const count = (did: string) => (s: Score): string => `${did} ${s.ok} ${s.ok === 1 ? 'time' : 'times'} in ${s.n}`;
export const TEST: Record<TestKey, Test> = {
  quick: { name: 'Quick', noun: 'speed', talk: ["He's the quickest we've got.", "He's quick.", "He's quick enough, no more.", "He's short of pace.", "He's the slowest we've got."], settles: 0, tell: (s) => `covers thirty metres in ${(3 / s.v).toFixed(2)} seconds` },
  lasts: { name: 'Lasts', noun: 'stamina', talk: ["Nobody here lasts like he does.", "He can run all day.", "His fitness is about what I'd expect.", "He tires sooner than most.", "He's the first to tire."], settles: 0, tell: (s) => (s.ok >= SPRINTS ? `kept his speed up through all ${SPRINTS} sprints` : `kept his speed up for ${s.ok} of ${SPRINTS} sprints before he faded`) },
  pass: { name: 'Passing', noun: 'passing', talk: ["He's the best passer we've got.", "He passes it well.", "His passing is steady.", "His passing lets him down.", "He's the poorest passer we've got."], settles: 1, tell: count('put a pass on target') },
  cross: { name: 'Crossing', noun: 'crossing', talk: ["Nobody here crosses it better.", "He puts in a good cross.", "His crossing is all right.", "His crossing isn't good enough.", "His crossing is the worst we've got."], settles: 1, tell: count('put a cross on the spot') },
  shoot: { name: 'Finishing', noun: 'finishing', talk: ["He's the best finisher we've got.", "He knows where the goal is.", "His finishing is all right.", "He misses too many.", "I wouldn't want a chance falling to him."], settles: 8, tell: count('scored') },
  beat: { name: 'Gets past his man', noun: 'running at people', talk: ["Nobody here can live with him one against one.", "He goes past people.", "He'll beat his man now and then.", "He struggles to get past anyone.", "He hardly ever gets past his man."], settles: 20, tell: count('got past his man') },
  tackle: { name: 'Stops his man', noun: 'defending', talk: ["He's the hardest man here to get past.", "He's hard to get past.", "He holds his own in defence.", "He's too easy to get past.", "He's the easiest man here to get past."], settles: 70, tell: count('stopped his man') },
  save: { name: 'Stops shots', noun: 'shot stopping', talk: ["He's the best shot stopper we've got.", "He's a good shot stopper.", "He makes the saves you'd expect.", "He lets in shots he should save.", "He's behind the others at stopping shots."], settles: 2, tell: count('kept it out') },
};
const OUTFIELD: TestKey[] = ['quick', 'lasts', 'pass', 'cross', 'shoot', 'beat', 'tackle'], KEEPER: TestKey[] = ['save', 'pass'];
export const testsOf = (p: Player): TestKey[] => (p.pos[0] === 'GK' ? KEEPER : OUTFIELD);
/** What matters most where he plays. The rest is only mentioned if he is unusually good at it. */
export const JOB: Record<Group, TestKey[]> = {
  GK: ['save', 'pass'], CB: ['tackle', 'quick', 'pass'], FB: ['tackle', 'quick', 'lasts', 'cross'], DM: ['tackle', 'pass', 'lasts'], CM: ['pass', 'lasts', 'tackle', 'beat'],
  AM: ['pass', 'beat', 'shoot'], W: ['beat', 'quick', 'cross', 'lasts'], ST: ['shoot', 'quick', 'beat'],
};
const KINDS: Record<'GK' | 'out', DrillKind[]> = { GK: ['save', 'pass'], out: ['repeat', 'pass', 'cross', 'shoot', 'beat', 'tackle'] };

const fresh = (w: World): Training => ({ by: coachOf(w).id, season: w.season, from: w.md, last: -1, rounds: 0, men: {}, asked: {}, due: [] });
/** What he has seen so far, unless it is out of date. */
export function training(w: World): Training | null {
  const t = w.training;
  return t && t.by === coachOf(w).id && t.season === w.season && w.md - t.from <= STALE ? t : null;
}

/** Why he can't look at him today, or null if he can. */
export function cannotLook(w: World, p: Player): string | null {
  const t = training(w), s = coachOf(w);
  if (t?.due.includes(p.id)) return `${s.first} is watching him now`;
  if (p.injury > 0) return 'He is injured';
  if (t?.asked[p.id] === w.md) return `${s.first} will look again after the next match`;
  if (t && t.rounds >= ROUNDS && t.men[p.id]?.rounds === ROUNDS && t.asked[p.id] !== undefined) return `${s.first} has seen enough of him for now`;
  return null;
}
/** Ask him to look at a man. He holds a session if there has not been one since the last match. */
export function askCoach(w: World, id: string): boolean {
  const p = w.players[id];
  if (!p || !clubOf(w, w.me).squad.includes(id) || cannotLook(w, p)) return false;
  const t = (w.training = training(w) ?? fresh(w));
  if (t.last !== w.md && t.rounds < ROUNDS) { t.each = Array.from({ length: t.rounds + 1 }, (_, i) => t.each?.[i] ?? (i < t.rounds ? goes(coachOf(w).eye) : goesNow(w))); t.rounds++; t.last = w.md; }
  t.due.push(id);
  return true;
}

export interface Exercise { id: string; ask: DrillAsk; /** sessions he will have done when this is over */ rounds: number }
/** Everything still to be played: each man catches up with the sessions held, so that all are compared on the same attempts. */
export function sessionFor(w: World): Exercise[] {
  const t = training(w), out: Exercise[] = [];
  if (!t) return out;
  for (const p of squadOf(w, clubOf(w, w.me))) {
    const had = t.men[p.id]?.rounds ?? 0;
    if (had >= t.rounds || (p.injury > 0 && !t.due.includes(p.id))) continue;
    for (const kind of KINDS[p.pos[0] === 'GK' ? 'GK' : 'out']) out.push({ id: p.id, rounds: t.rounds, ask: kind === 'repeat' ? { kind, man: p, times: SPRINTS } : { kind, man: p, times: upTo(w, t, t.rounds) - upTo(w, t, had), from: upTo(w, t, had) } });
  }
  return out;
}
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const r3 = (v: number): number => Math.round(v * 1000) / 1000;
/** What a run of sprints says: how quick he is, and how long before he is three per cent off his best. */
export function sprinted(tries: Try[]): { quick: Score; lasts: Score } {
  const q = tries.map((x) => x.quality), first = q[0]!, gone = q.findIndex((x) => x < 0.97 * first);
  return { quick: { n: 1, ok: 0, v: r3(first) }, lasts: { n: SPRINTS, ok: gone < 0 ? SPRINTS : gone, v: Math.round(100 * mean(q) / first) / 100 } };
}
export function add(a: Score | undefined, tries: Try[]): Score {
  const n = tries.filter((x) => x.ok !== null).length, ok = Math.round(cameOff(tries) * n), v = howWell(tries);
  return a ? { n: a.n + n, ok: a.ok + ok, v: r3((a.v * a.n + v * n) / Math.max(1, a.n + n)) } : { n, ok, v };
}
/** The session is over: write it down, and tell the manager about the men he asked for. */
export function landSession(w: World, done: Array<{ id: string; ask: Pick<DrillAsk, 'kind' | 'from'>; rounds: number; tries: Try[] }>): void {
  const t = training(w);
  if (!t) return;
  for (const { id, ask, tries } of done) {
    const m = (t.men[id] ??= { rounds: 0, t: {} });
    if (ask.kind === 'repeat') {
      Object.assign(m.t, sprinted(tries));
    } else { const k = ask.kind as TestKey; m.t[k] = add(ask.from ? m.t[k] : undefined, tries); }
  }
  for (const { id, rounds } of done) t.men[id]!.rounds = rounds;
  const s = coachOf(w);
  for (const id of t.due.splice(0)) {
    const p = w.players[id];
    if (!p || !clubOf(w, w.me).squad.includes(id)) continue;
    // asked for while this was going on, after another match: he waits for the next one
    if (t.men[id]?.rounds !== t.rounds) { t.due.push(id); continue; }
    t.asked[id] = w.md;
    const r = reportOn(w, p);
    if (r) news(w, 'coach', `${s.first} on ${p.last}`, r.say.join(' '), { player: id, from: s.id });
  }
}

export interface CoachMark { k: TestKey; /** spreads above the middle of our squad */ z: number; sure: number; /** 1 is the best of those who did it */ place: number; of: number; /** too many level with him to call him first or last */ level: boolean; score: Score }
export interface CoachReport { marks: CoachMark[]; say: string[]; /** what matters most where he plays */ job: TestKey[]; /** what stands out in his matches, or nothing */ shows: string; rounds: number; season: number; md: number }

function marksFor(w: World, t: Training, p: Player): CoachMark[] {
  const gk = p.pos[0] === 'GK', mates = squadOf(w, clubOf(w, w.me)).filter((q) => (q.pos[0] === 'GK') === gk && t.men[q.id]);
  const mine = t.men[p.id]!;
  return testsOf(p).flatMap((k): CoachMark[] => {
    const s = mine.t[k];
    if (!s || !s.n) return [];
    // only those who have had as many goes at it
    const all = mates.filter((q) => t.men[q.id]!.rounds === mine.rounds).map((q) => t.men[q.id]!.t[k]?.v).filter((v): v is number => v !== undefined);
    const m = mean(all), sd = Math.sqrt(mean(all.map((v) => (v - m) ** 2))) || 1, sure = s.n / (s.n + TEST[k].settles);
    return [{ k, z: Math.round(sure * ((s.v - m) / sd) * 100) / 100, sure: Math.round(sure * 100) / 100, place: 1 + all.filter((v) => v > s.v).length, of: all.length, level: all.filter((v) => v === s.v).length > 2, score: s }];
  });
}

/** Where one of ours has shown more or less than another in training, in spreads, the most in his favour first. Only what is sure. */
export function compared(w: World, p: Player, q: Player): Array<{ k: TestKey; by: number }> {
  const t = training(w);
  if (!t || !t.men[p.id] || !t.men[q.id] || t.men[p.id]!.rounds !== t.men[q.id]!.rounds) return [];
  const his = marksFor(w, t, q);
  return marksFor(w, t, p).flatMap((m) => { const o = his.find((x) => x.k === m.k); return o && m.sure >= SURE && o.sure >= SURE ? [{ k: m.k, by: m.z - o.z }] : []; }).sort((a, b) => b.by - a.by);
}

/** The bare numbers, for a manager who would rather judge for himself. */
export interface Figure {
  k: TestKey; him: Score; place: number; of: number; early: boolean;
  /** the average and the best of those who did it; the best by how well it was done, as in the placing */
  avg: { share: number; v: number }; best: { name: string; score: Score };
}
export function figuresFor(w: World, p: Player): Figure[] {
  const t = training(w), mine = t?.men[p.id];
  if (!t || !mine || t.asked[p.id] === undefined) return [];
  const all = squadOf(w, clubOf(w, w.me)).filter((q) => (q.pos[0] === 'GK') === (p.pos[0] === 'GK') && t.men[q.id]?.rounds === mine.rounds);
  return marksFor(w, t, p).map((m) => {
    const did = all.map((q) => ({ name: q.last, score: t.men[q.id]!.t[m.k]! })).filter((x) => x.score?.n);
    const best = did.reduce((a, b) => (b.score.v > a.score.v ? b : a));
    return { k: m.k, him: m.score, place: m.place, of: m.of, early: m.sure < SURE, avg: { share: mean(did.map((x) => x.score.ok / x.score.n)), v: mean(did.map((x) => x.score.v)) }, best };
  });
}
/** The numbers from his real matches, next to the usual man in his position across both divisions. */
export function matchFigures(w: World, p: Player): Array<{ label: string; him: string; usual: string | null; early: boolean }> {
  if (matchesIn(p.seen) < 1) return [];
  const g = groupOf(p.pos[0]!), men = Object.values(w.players), u = usual(men, g), us = usualFigures(men, g);
  return traitsFor(g).filter((k) => !LOOKS[k].drill).flatMap((k) => {
    const his = figuresOf(k, p.seen), early = mark(k, g, u, p.seen).sure < 0.5;
    return LOOKS[k].figs.flatMap((f, i) => { const v = his[i], o = us[k]?.[i]; return v == null ? [] : [{ label: f.label, him: f.show(v), usual: o == null ? null : f.show(o), early }]; });
  });
}

const ORD = ['', '', 'second ', 'third '];
/** Where he stands among his team-mates, in words. */
export function standing(m: CoachMark, keeper = false): string {
  const who = keeper ? `our ${m.of} keepers` : `the ${m.of} outfield players`;
  if (m.of < 2) return 'with nobody to compare him to';
  if (m.of === 2) return m.place === 1 ? `better than our other ${keeper ? 'keeper' : 'man'}` : `not as good as our other ${keeper ? 'keeper' : 'man'}`;
  if (m.sure < SURE) return 'too early to say';
  if (!m.level && m.place <= 3 && m.place <= m.of / 2) return `${ORD[m.place]}best of ${who}`;
  if (!m.level && m.place === m.of) return `the weakest of ${who}`;
  return m.z > 0.45 ? 'better than most of ours' : m.z < -0.45 ? 'below most of ours' : 'about average for us';
}
/** The same, out loud. */
export function aloud(m: CoachMark): string {
  const top = m.place === 1 && !m.level && m.of > 1, last = m.place === m.of && !m.level && m.of > 1, few = m.of < 5;
  return TEST[m.k].talk[top ? 0 : last ? 4 : few ? 2 : m.z > 0.45 ? 1 : m.z < -0.45 ? 3 : 2];
}
/** What a man who had only watched his matches would say, when it stands out or is missing. */
const SHOWS: Partial<Record<Trait, [yes: string, no: string]>> = {
  quick: ['his pace shows', 'he looks slow'], upDown: ['he never stops getting up and down', 'he stays where he is too much'], lasts: ['he is still going strong at the end', 'he fades late on'], works: ['he covers a lot of ground', 'he could run more'],
  wins: ['he wins the ball back a lot', 'he does not win enough tackles'], reads: ['he reads the game well', 'he is slow to read the danger'], air: ['he wins his headers', 'he loses too many headers'], safe: ['he looks after the ball', 'he gives the ball away too much'],
  forward: ['he moves us up the pitch', 'he plays it too safe'], creates: ['he makes chances for others', 'he does not make enough chances'], crosses: ['he gets plenty of crosses in', 'he does not get enough crosses in'], beats: ['he goes past people', 'he does not take people on enough'],
  carries: ['he carries the ball well', 'he does not run with it much'], longBall: ['he likes to hit it long', 'he keeps it short'], chances: ['he gets into good positions', 'he does not get enough chances'], farShot: ['he will shoot from anywhere', 'he does not shoot from distance'],
  clean: ['he keeps out of trouble', 'he gives away too many fouls'], claims: ['he comes for everything', 'he stays on his line too much'],
};
const OPEN: Record<Staff['manner'], [string, string, string]> = {
  warm: ['There is a lot to like about him.', 'He gives you what he has got.', 'He tries hard, but he has work to do.'],
  blunt: ['I like what I see.', 'Good at some things, not at others.', 'He is behind the others.'],
  dry: ['I have seen worse. Not often this week, mind.', 'He will not keep you awake at night, either way.', 'Let us call it a work in progress.'],
  keen: ['I could watch him train all day!', 'There is something there to build on.', 'Give me time with him. He needs it.'],
};
const lower = (x: string): string => x.startsWith('I ') ? x : x[0]!.toLowerCase() + x.slice(1);
const listed = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`);

/** What the coach would say about him, and what it rests on. Null if he has not been asked. */
export function reportOn(w: World, p: Player): CoachReport | null {
  const t = training(w);
  if (!t || t.asked[p.id] === undefined || !t.men[p.id]) return null;
  const g = groupOf(p.pos[0]!), marks = marksFor(w, t, p), job = JOB[g], gk = g === 'GK', s = coachOf(w);
  const known = marks.filter((m) => m.sure >= SURE && m.of > 1), main = known.filter((m) => job.includes(m.k)).sort((a, b) => (gk ? job.indexOf(a.k) - job.indexOf(b.k) : b.z - a.z));
  const say: string[] = [], avg = main.length ? mean(main.map((m) => m.z)) : 0;
  // two or three keepers are too few to say who is good, only who is better
  if (main.length && !gk) say.push(OPEN[s.manner][avg > 0.7 ? 0 : avg > -0.35 ? 1 : 2]);
  const best = main[0], worst = main[main.length - 1], next = main[1];
  if (gk) for (const m of main) say.push(aloud(m));
  else {
    if (best) say.push(aloud(best));
    if (worst && worst !== best && worst.z < -0.2) say.push(worst.z < -0.45 && best!.z > -0.45 ? `But ${lower(aloud(worst))}` : aloud(worst));
    else if (next && next.z > 0.45) say.push(aloud(next));
    const extra = known.filter((m) => !job.includes(m.k) && m.place <= 3 && !m.level && m.z > 0.8).sort((x, y) => y.z - x.z)[0];
    if (extra) say.push(`One you might not expect: ${lower(aloud(extra))}`);
  }
  const seen = fromMatches(w, p, g);
  if (seen) say.push(seen);
  const dark = marks.filter((m) => m.sure < SURE && job.includes(m.k));
  if (dark.length) say.push(main.length ? `I've not seen enough of his ${listed(dark.map((m) => TEST[m.k].noun))} yet.` : "I've not seen enough of him yet.");
  return { marks, say, job, shows: seen, rounds: t.men[p.id]!.rounds, season: t.season, md: t.asked[p.id]! };
}
/** The thing that stands out most in his real matches, from the same notes the scouts keep. */
function fromMatches(w: World, p: Player, g: Group): string {
  if (matchesIn(p.seen) < 3) return '';
  const u = usual(Object.values(w.players), g);
  const top = traitsFor(g).filter((k) => !LOOKS[k].drill).map((k) => ({ k, ...mark(k, g, u, p.seen) })).filter((m) => m.sure > 0.5 && Math.abs(m.z) > 0.55).sort((a, b) => Math.abs(b.z) - Math.abs(a.z))[0];
  const shows = top && SHOWS[top.k];
  return shows ? `In matches, ${shows[top.z > 0 ? 0 : 1]}.` : '';
}
