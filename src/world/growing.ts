/**
 * Getting better. What each squad does at the training ground this week, and
 * what everyone takes from it and from the match before.
 *
 * A man improves at what he tries. An attempt teaches most when it could have
 * gone either way, so a dribbler learns more against a defender who sometimes
 * stops him than against one who never does. He also learns by watching a
 * team-mate he knows well do the same job better. How quickly any of it sinks in
 * depends on his age, how much is left in him, how hard he works and his coaches.
 */
import { c01, clamp } from '../engine/pitch.ts';
import { makeTactic } from '../engine/roles.ts';
import { int, makeRng, rand, type Rng } from '../engine/rng.ts';
import { HABIT_INDEX, HABITS, type Habit, type Pos, type SkillKey, type Slot, type Squaddie } from '../engine/types.ts';
import { squadOf, useIn } from './brains.ts';
import { addReps, GYM, hold, lad, SMALL, SMALL_SLOTS, type Held, type Reps, type Turn, type Work } from './ground.ts';
import { keepGames, keepGoes, keepMarks } from './marks.ts';
import { weekWas } from './aides.ts';
import { news } from './news.ts';
import { coachThinks, EXTRA, goesIn, recipeIn, unitOf, walk, weighs, type Day, type Pending, type Recipe } from './plan.ts';
import { DRILLED, nowKnown, placeFor, PRACTICE, trainsAs, trainThere } from './places.ts';
import { keySkills, rate, SKILL_KEYS, type Player } from './player.ts';
import { newJob } from './seen.ts';
import { guidance, pupil, teaching } from './staff.ts';
import { groupOf } from './style.ts';
import type { Club, World } from './types.ts';

/** What one of ours picked up from watching another. */
export interface Copied { id: string; from: string; work: Work; /** true for the second man in the drill: the defender, the keeper, the one meeting the cross */ other?: boolean }
/** The last session of my own squad, kept so it can be watched. */
export interface Session { season: number; md: number; /** missing from older saves */ week?: Day[]; /** everyone as he was that day */ men: Record<string, Squaddie>; turns: Array<Omit<Turn, 'men'> & { men: string[] }>; tally: Array<Array<{ id: string; n: number; ok: number; marks?: number[]; /** as in PLAYED */ play?: number[] }>>; copied: Copied[] }

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
export const turnAgain = (s: Session, i: number): Turn => ({ ...s.turns[i]!, men: s.turns[i]!.men.map((id) => s.men[id]!) });

// ── What to do this week ────────────────────────────────────────────────────

/** Where extra work on a skill is done. The rest only come up in play, so he is asked to think about them there. */
export const WHERE: Partial<Record<SkillKey, Work>> = {
  passing: 'pass', technique: 'pass', kicking: 'pass', dribbling: 'duel', agility: 'duel', tackling: 'duel', marking: 'duel', positioning: 'duel',
  finishing: 'finish', longShots: 'range', strength: 'gym', reflexes: 'finish', handling: 'finish', oneOnOne: 'finish', crossing: 'cross', heading: 'cross', jumping: 'jump', pace: 'race', accel: 'race', stamina: 'race',
};
const ATTACK: Pos[] = ['ST', 'LW', 'RW', 'AM', 'LM', 'RM'], DEFEND: Pos[] = ['CB', 'LB', 'RB', 'DM'], WIDE: Pos[] = ['LB', 'RB', 'LM', 'RM', 'LW', 'RW'];
const mix = <T>(r: Rng, xs: T[]): T[] => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(r) * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; };
const asSent = (p: Player): Squaddie => ({ id: p.id, name: p.last, num: p.num, pos: p.pos, ...(p.feel ? { feel: p.feel } : {}), skills: { ...p.skills }, mind: { ...p.mind }, habits: [...p.habits], foot: p.foot, weakFoot: p.weakFoot, height: p.height, energy: 1, morale: 0, bonds: { ...p.bonds } });

/** Everything one squad does this week. It depends only on the squad, the plan and the date. */
export function turnsFor(w: World, c: Club, g: Pending, plan = coachThinks(w, c, g)): Turn[] {
  const R = makeRng(`${w.seed}|ground|${g.season}|${g.md}|${c.id}`), out: Turn[] = [], sq = squadOf(w, c), walks = new Map(sq.map((p) => [p, walk(p, plan.week, plan.sit)]));
  const stays = new Set(sq.filter((p) => p.focus && p.focus !== 'rest' && WHERE[p.focus]));
  plan.week.forEach((d, day) => {
    const here = mix(R, sq.filter((p) => walks.get(p)!.in[day])), by = new Map<string, { r: Recipe; men: Player[] }>();
    if (here.length < 2) return;
    // those doing the same thing do it together, whichever part of the squad they are
    for (const p of here) { const r = recipeIn(d, unitOf(p)), k = JSON.stringify(Object.entries(r).sort()), x = by.get(k); if (x) x.men.push(p); else by.set(k, { r, men: [p] }); }
    const add = (work: Work, men: Array<Player | Squaddie>, times: number): void => { if (times > 0) out.push({ club: c.id, work, times, men: men.map((p) => ('last' in p ? asSent(p) : p)), seed: `${c.id}${g.season}.${g.md}.${out.length}`, day }); };
    for (const { r, men } of by.values()) session(c, men, here, (x) => goesIn(r, d.load, x), add);
    // staying behind, once a week
    for (const p of here) if (stays.delete(p)) extra(p, here, add);
  });
  return out;
}
type Add = (work: Work, men: Array<Player | Squaddie>, times: number) => void;
const goalie = (gk: Player[], i: number): Player | Squaddie => (gk.length ? gk[i % gk.length]! : lad(0, 'GK'));
const sides = (field: Player[]): [Player[], Player[]] => {
  const att = field.filter((p) => ATTACK.includes(trainsAs(p))), def = field.filter((p) => DEFEND.includes(trainsAs(p)));
  for (const p of field) if (!att.includes(p) && !def.includes(p)) (att.length <= def.length ? att : def).push(p);
  return [att, def];
};
/** the man he has been put with if he is there, otherwise whoever is next */
const facing = (p: Player, them: Player[], i: number): Player => them.find((q) => q.id === p.partner || q.partner === p.id) ?? them[i % them.length]!;
const isTall = (p: Player): boolean => trainsAs(p) === 'ST' || trainsAs(p) === 'CB', isWide = (p: Player): boolean => WIDE.includes(trainsAs(p));

/** One session for the whole squad, or for the part of it that is doing this. */
function session(c: Club, men: Player[], here: Player[], goes: (k: Work) => number, add: Add): void {
  const field = men.filter((p) => p.pos[0] !== 'GK'), gk = men.filter((p) => p.pos[0] === 'GK'), keepers = gk.length ? gk : here.filter((p) => p.pos[0] === 'GK'), [att, def] = sides(field);
  if (att.length && def.length) {
    const big = att.length >= def.length ? att : def, small = big === att ? def : att;
    big.forEach((p, i) => { const q = facing(p, small, i); add('duel', big === att ? [p, q] : [q, p], goes('duel')); });
  } else for (let i = 0; i + 1 < field.length; i += 2) add('duel', [field[i]!, field[i + 1]!], goes('duel'));
  const shoots = field.filter((p) => p.pos[0] !== 'CB');
  for (const k of ['finish', 'range', 'pen'] as const) (k === 'pen' ? field : shoots).forEach((p, i) => add(k, [p, goalie(keepers, i)], goes(k)));
  if (!field.length) gk.forEach((p, i) => add('finish', [lad(i, 'ST'), p], 3 * (goes('finish') + goes('range'))));
  const tall = field.filter(isTall), wide = field.filter(isWide), meets = tall.length ? tall : field;
  wide.forEach((p, i) => { const q = facing(p, meets, i); if (q !== p) add('cross', [p, q], goes('cross')); });
  if (!wide.length) tall.forEach((p, i) => add('cross', [lad(i, 'RM'), p], goes('cross')));
  // too few for a match: they keep the ball instead
  const match = men.length >= 9 ? goes('game') : 0, left = [...men];
  while (left.length > 1) { const p = left.shift()!, k = left.findIndex((q) => q.id === p.partner || q.partner === p.id); add('pass', [p, left.splice(Math.max(0, k), 1)[0]!], goes('pass') + (match ? 0 : goes('game')) + (men.length < 6 ? goes('small') : 0)); }
  for (let i = 0; i + 1 < field.length; i += 4) add('race', field.slice(i, i + 4), goes('race'));
  // a long run and the gym are for everybody, a dozen or so at a time
  for (const k of ['run', ...GYM] as Work[]) { const lots = Math.ceil(men.length / 14); for (let i = 0; i < lots; i++) add(k, men.filter((_, j) => j % lots === i), goes(k)); }
  // small games, as many as it takes for everyone to be in one
  if (men.length >= 6 && goes('small')) {
    const games = Math.ceil(men.length / (2 * SMALL.side)), left = new Set(men), pick = teams(left, SMALL_SLOTS, () => 0, -1), lots = Array.from({ length: 2 * games }, () => [] as Array<Player | Squaddie>);
    // position by position across all the teams, so that nobody gets the leftovers
    SMALL_SLOTS.forEach((s, i) => lots.forEach((t, k) => t.push(pick(s, k * 11 + i))));
    for (let k = 0; k < games; k++) add('small', [...lots[2 * k]!, ...lots[2 * k + 1]!], goes('small'));
  }
  const full = makeTactic('4-4-2').slots;
  for (const [k, n] of [['game', match], ['setPiece', men.length >= 9 ? goes('setPiece') : 0]] as const) {
    if (!n) continue;
    const first = teams(new Set(men), full, (p) => (c.xi.includes(p.id) ? 0.3 : 0)), a = full.map((s, i) => first(s, i)), b = teams(new Set(men.filter((p) => !a.includes(p))), full, () => 0);
    add(k, [...a, ...full.map((s, i) => b(s, i + 11))], n);
  }
}
/** Picks the best man left for each place, or a youth player. A man learning a position gets the place nearest to it, and no other if it can be helped. */
function teams(pool: Set<Player>, slots: readonly Slot[], extra: (p: Player) => number, least = 0.2): (s: Slot, i: number) => Player | Squaddie {
  return (s, i) => {
    let best: Player | null = null, v = least;
    for (const p of pool) { const to = p.learning ? placeFor(p.learning, slots) : null, x = useIn(p, s.pos) + extra(p) + (to ? (to === s.pos ? 1 : -0.3) : 0); if (p.pos.some((q) => (q === 'GK') === (s.pos === 'GK')) && x > v) { v = x; best = p; } }
    if (best) pool.delete(best);
    return best ?? lad(i, s.pos);
  };
}
function extra(p: Player, here: Player[], add: Add): void {
  const k = WHERE[p.focus as SkillKey]!, gk = here.filter((q) => q.pos[0] === 'GK'), [att, def] = sides(here.filter((q) => q.pos[0] !== 'GK')), i = here.indexOf(p), mate = here.find((q) => q.id === p.partner) ?? here.find((q) => q !== p)!;
  if (k === 'race') add('race', [p, mate], EXTRA);
  else if (GYM.includes(k)) add(k, [p], EXTRA / 2);
  else if (k === 'pass') add('pass', [p, mate], 2 * EXTRA);
  else if (k === 'finish' || k === 'range') add(k, p.pos[0] === 'GK' ? [att[i % Math.max(1, att.length)] ?? lad(1, 'ST'), p] : [p, goalie(gk, i)], EXTRA);
  else if (k === 'cross') { const tall = here.filter((q) => isTall(q) && q !== p), other = tall.find((q) => q.id === p.partner) ?? tall[0] ?? lad(1, 'ST'); add('cross', p.focus === 'crossing' ? [p, other] : [here.find((q) => isWide(q) && q !== p) ?? lad(1, 'RM'), p], EXTRA); }
  else { const attacks = p.focus === 'dribbling' || (p.focus === 'agility' && att.includes(p)), them = (attacks ? def : att).filter((q) => q !== p); add('duel', attacks ? [p, them.length ? facing(p, them, i) : lad(1, 'CB')] : [them.length ? facing(p, them, i) : lad(1, 'LW'), p], EXTRA); }
}
/** Who is still to train: the other clubs start at once, my own squad when I say so. */
export type Who = 'them' | 'us' | 'all';
const clubsOf = (w: World, who: Who): Club[] => w.clubs.filter((c) => (c.id === w.me ? who !== 'them' : who !== 'us' && !w.ground?.others));
export const allTurns = (w: World, who: Who = 'all'): Turn[] => (w.ground ? clubsOf(w, who).flatMap((c) => turnsFor(w, c, w.ground!)) : []);

// ── What sinks in ───────────────────────────────────────────────────────────

/** Attempts in an ordinary week for someone whose job it is, and how readily the skill comes (`npm run lab:growth`). */
export const USUAL: Record<SkillKey, [reps: number, ease: number]> = {
  pace: [5.3, 1], accel: [9.4, 0.8], agility: [16, 0.75], strength: [4.3, 0.76], stamina: [9.3, 0.8], jumping: [5.5, 0.7], passing: [24, 1.35], technique: [37, 1.3], dribbling: [5.4, 1.25], finishing: [4.4, 1], longShots: [1.2, 0.6], crossing: [6.2, 1.4],
  heading: [5.6, 1.1], tackling: [5.7, 1.35], marking: [12, 1.2], vision: [2.2, 1.6], anticipation: [7.6, 1.6], positioning: [12, 1.3], concentration: [4, 0.8], reflexes: [22, 1.7], handling: [23, 1.6], command: [6.8, 1.9], oneOnOne: [22, 1.5], kicking: [13, 1.1],
};
/** How much an attempt teaches: most when it is as likely to fail as to come off. */
export const stretch = (n: number, ok: number): number => { const q = (ok + 1) / (n + 2); return Math.max(0.25, 4 * q * (1 - q)); };
/** What a week of attempts is worth. The tenth go teaches more than the hundredth. */
export const dose = (k: SkillKey, r: [number, number] | undefined): number => (r ? 1 - Math.exp((-r[0] * stretch(r[0], r[1])) / USUAL[k][0]) : 0);

/** How much a body and brain still have to give at this age. */
const springs = (age: number): number => (age <= 18 ? 1.25 : age <= 20 ? 1.1 : age <= 22 ? 0.85 : age <= 24 ? 0.58 : age <= 26 ? 0.34 : age <= 28 ? 0.16 : 0.05);
const LEGS: SkillKey[] = ['pace', 'accel', 'agility', 'stamina', 'jumping'];
const WISE: SkillKey[] = ['anticipation', 'positioning', 'concentration', 'vision', 'command'];
export const drive = (c: Club, p: Player): number => springs(p.age) * Math.sqrt(c01((p.ceiling - rate(p)) / 0.09)) * (0.7 + 0.6 * c.coaching) * (0.8 + 0.4 * p.mind.workRate) * (p.injury > 0 ? 0.15 : 1);

/** What a week of training gives a man to learn from, on average: most of the goes he gets at the skills of his position, and six in ten coming off. For those whose training nobody saw. */
export const ordinaryWeek = (pos: Pos, share = 0.45): Reps => Object.fromEntries(keySkills(pos).map((k) => [k, [share * USUAL[k][0], 0.6 * share * USUAL[k][0]]]));

export function grow(R: Rng, w: World, c: Club, p: Player, days: number, reps: Reps): void {
  const wk = days / 7, all = drive(c, p), ours = c.id === w.me, played = c01((reps.concentration?.[0] ?? 0) / 6), who = pupil(c, p);
  for (const k of SKILL_KEYS) {
    // our own coaches each know one side of the game better than the rest
    const g = ours ? all * (0.7 + 0.6 * teaching(w, c, k, who)) / (0.7 + 0.6 * c.coaching) : all;
    let d = 0.0019 * USUAL[k][1] * g * dose(k, reps[k]) * (p.focus === k ? 1.25 : 1) * (0.4 + 1.2 * rand(R));
    // bodies fill out, and wear out
    if (p.age <= 21 && (k === 'strength' || LEGS.includes(k))) d += 0.0002 * g * wk;
    if (p.age > 29 && LEGS.includes(k)) d -= 0.00036 * (p.age - 29) * wk * (0.6 + 0.8 * rand(R)) * (1.25 - 0.5 * p.skills.stamina);
    if (p.age > 32 && !WISE.includes(k) && !LEGS.includes(k)) d -= 0.00022 * (p.age - 32) * wk;
    // reading the game keeps coming, to those who play
    if (p.age > 23 && p.age < 35 && WISE.includes(k)) d += 0.0002 * played * (k === 'command' && p.pos[0] !== 'GK' ? 0.2 : 1);
    if (d === 0) continue;
    const v = clamp(p.skills[k] + d, 0.02, 0.985);
    p.growth[k] = r3((p.growth[k] ?? 0) + v - p.skills[k]);
    p.skills[k] = Math.round(v * 1e4) / 1e4;
  }
  if (p.age < 25) p.mind.composure = r3(c01(p.mind.composure + 0.0006 * played));
  if (p.age > 27) p.mind.temper = r3(c01(p.mind.temper - 0.0004 * wk));
  // a habit nobody feeds fades
  p.habits = p.habits.map((h) => r3(h * (1 - 0.004 * wk)));
  if (p.coach) {
    const i = p.coach.habit, h = p.habits[i]!;
    // some listen, some nod
    const listens = 0.35 + 0.55 * p.mind.discipline + 0.3 * p.content - 0.3 * p.mind.ego;
    p.habits[i] = r3(clamp(h + p.coach.dir * 0.034 * wk * clamp(listens, 0.1, 1.1) * (0.7 + 0.6 * guidance(w, c, who)) * (1 - Math.abs(h) * (Math.sign(h) === p.coach.dir ? 0.9 : 0)), -0.95, 0.95));
  }
}

/** The habits you can pick up by watching someone do it. */
const SHOWN: Partial<Record<Work, Habit[]>> = { duel: ['takeOn', 'carry'], finish: ['shootBox'], range: ['shootFar'], pass: ['short'], cross: ['cross'] };
/** Everyone in a drill is doing one of two jobs. In passing they are the same. */
const jobIn = (work: Work, i: number): string => (work === 'pass' ? work : `${work}${i}`);

function watchMates(p: Player, mates: Map<string, Array<{ p: Player; n: number; ok: number; reps: Reps }>>, reps: Reps): Copied[] {
  const got: Copied[] = [];
  for (const [job, them] of mates) {
    const me = them.find((x) => x.p === p);
    if (!me || !me.n) continue;
    let best: (typeof them)[number] | null = null, tie = 0.3;
    for (const x of them) { const b = x.p.id === p.partner ? 1 : p.bonds[x.p.id] ?? 0; if (x.p !== p && x.n > 3 && b > tie) { tie = b; best = x; } }
    if (!best) continue;
    const better = clamp(2 * (best.ok / best.n - me.ok / me.n), 0, 1) * tie, work = job.replace(/\d/, '') as Work;
    if (better < 0.1) continue;
    for (const k in best.reps) { const n = 0.5 * better * best.reps[k as SkillKey]![0]; addReps(reps, { [k]: [n, n / 2] }); }
    if (!job.endsWith('1')) for (const h of SHOWN[work] ?? []) { const i = HABIT_INDEX[h]; p.habits[i] = r3(p.habits[i]! + 0.03 * better * (best.p.habits[i]! - p.habits[i]!)); }
    got.push({ id: p.id, from: best.p.id, work, ...(job.endsWith('1') ? { other: true } : {}) });
  }
  return got;
}

/** Nerve in a week of penalties: a season of them is worth about three points in a hundred. */
const STEADIES = 0.0008;

/** Work for the body, which is the same in any position. */
const BODY: Work[] = ['race', 'run', ...GYM, 'pen'];

/** A tired man who trains hard is the one who gets hurt. */
const HURT = 0.027;
/** The week's training is over, for everyone or for some. Pass nothing and they learn from the match alone. */
export function landGround(w: World, held: Held[], turns: Turn[] = [], who: Who = 'all'): void {
  const g = w.ground;
  if (!g) return;
  const clubs = clubsOf(w, who), plans = new Map(clubs.map((c) => [c, coachThinks(w, c, g)]));
  const R = makeRng(`${w.seed}|grow|${g.season}|${g.md}|${who}`);
  // as after a match, what everyone doing his job learned is nothing to do with him. A man learning a position is set beside those who play there
  const sum = new Map(Object.entries(g.others ?? {})), key = (work: Work, p: Player): string => work + groupOf(trainsAs(p));
  for (const t of held) for (const l of t.lessons) { const p = w.players[l.id]; if (!p) continue; const s = sum.get(key(t.work, p)) ?? { n: 0, h: HABITS.map(() => 0) }; s.n += l.n; l.hab.forEach((d, i) => { s.h[i]! += d; }); sum.set(key(t.work, p), s); }
  if (who === 'them') g.others = Object.fromEntries([...sum].map(([k, s]) => [k, { n: s.n, h: s.h.map(r3) }])); else w.ground = null;
  if (who !== 'them' && w.me) weekWas(w, !!g.mine?.some(Boolean));
  const by = new Map<string, Held[]>();
  for (const t of held) by.set(t.club, [...(by.get(t.club) ?? []), t]);
  for (const c of clubs) {
    const mine = by.get(c.id) ?? [], sq = squadOf(w, c), here = new Set(c.squad), did = new Map<string, Reps>(sq.map((p) => [p.id, addReps({}, p.did ?? {})]));
    const jobs = new Map<string, Array<{ p: Player; n: number; ok: number; reps: Reps }>>();
    const jobbed = new Map<Player, { mins: number; days: Set<number> }>();
    for (const t of mine) t.lessons.forEach((l) => {
      const p = w.players[l.id];
      if (!p || !here.has(p.id)) return;
      addReps(did.get(p.id)!, l.reps);
      if (c.id === w.me && l.marks) keepMarks(p, t.work, 100 * g.season + g.md, l.marks);
      if (p.learning) {
        const x = jobbed.get(p) ?? { mins: 0, days: new Set<number>() }; jobbed.set(p, x);
        if (!l.where) { if (!BODY.includes(t.work)) x.days.add(t.day ?? 0); } else if (l.where.pos === placeFor(p.learning, t.work === 'small' ? SMALL_SLOTS : makeTactic('4-4-2').slots)) x.mins += PRACTICE * l.where.mins;
      }
      if (c.id === w.me && l.play) keepGames(p, 100 * g.season + g.md, l.play);
      if (c.id === w.me) keepGoes(p, t.work, l.at, 100 * g.season + g.md, l.n, l.ok);
      if (t.work === 'pen' && l.at === 0) {
        p.mind.nerve = Math.round(1e5 * c01(p.mind.nerve + STEADIES * (1 - p.mind.nerve) * (1 - Math.exp(-l.n / 15)))) / 1e5;
        if (c.id === w.me) p.pens = { n: (p.pens?.n ?? 0) + l.n, ok: (p.pens?.ok ?? 0) + l.ok };
      }
      const s = sum.get(key(t.work, p))!;
      p.habits = p.habits.map((h, j) => r3(clamp(h + l.hab[j]! - (s.n ? (s.h[j]! / s.n) * l.n : 0), -1, 1)));
      for (const [id, b] of Object.entries(l.bonds)) if (here.has(id)) p.bonds[id] = r3(Math.min(0.95, (p.bonds[id] ?? 0.2) + b));
      if (t.work === 'game' || t.work === 'small' || t.work === 'setPiece' || t.work === 'race' || t.work === 'run' || GYM.includes(t.work)) return;
      const k = jobIn(t.work, l.at), them = jobs.get(k) ?? [], x = them.find((y) => y.p === p);
      if (x) { x.n += l.n; x.ok += l.ok; addReps(x.reps, l.reps); } else them.push({ p, n: l.n, ok: l.ok, reps: addReps({}, l.reps) });
      jobs.set(k, them);
    });
    for (const [p, x] of jobbed) { const was = p.pos[0]!, known = trainThere(p, x.mins + DRILLED * x.days.size); if (known?.main) newJob(p, was); if (known && c.id === w.me) nowKnown(w, p, known); }
    const copied = sq.flatMap((p) => watchMates(p, jobs, did.get(p.id)!));
    const plan = plans.get(c)!, spent = new Map<string, number[]>();
    for (const t of mine) for (const l of t.lessons) { const s = spent.get(l.id) ?? plan.week.map(() => 0); s[t.day ?? 0]! += weighs(t.work) * (l.spent ?? 0); spent.set(l.id, s); }
    for (const p of sq) {
      grow(R, w, c, p, g.days, did.get(p.id)!); delete p.did;
      const x = walk(p, plan.week, plan.sit, mine.length ? spent.get(p.id) ?? [] : undefined);
      p.energy = r3(x.end); delete p.now;
      if (p.injury <= 0 && rand(R) < HURT * x.spent * (2.2 - 1.5 * Math.min(1, x.morning.reduce((a, b) => a + b, 0) / Math.max(1, x.morning.length)))) {
        p.injury = int(R, 1, 3); p.injuryNote = 'a training ground strain';
        if (c.id === w.me) news(w, 'injury', `${p.last} hurt in training`, `Out for ${p.injury} ${p.injury === 1 ? 'week' : 'weeks'}.`, { player: p.id });
      }
    }
    const ours = turns.filter((t) => t.club === c.id);
    if (c.id === w.me) w.session = mine.length ? { season: g.season, md: g.md, week: plan.week, men: Object.fromEntries(ours.flatMap((t) => t.men.map((q) => [q.id, q]))), turns: ours.map((t) => ({ ...t, men: t.men.map((q) => q.id) })), tally: mine.map((t) => t.lessons.map(({ id, n, ok, marks, play }) => ({ id, n, ok, ...(marks ? { marks } : {}), ...(play ? { play } : {}) }))), copied } : null;
  }
}
/** Hold it all here and now. The game does the other clubs in the background as soon as the last match is over, and mine when I am ready. */
export function trainNow(w: World): void {
  if (!w.ground) return;
  const who: Who = w.ground.others ? 'us' : 'all', t = allTurns(w, who);
  landGround(w, t.map((x) => hold(x)), t, who);
}
/** An older save has the last session and no record of how the drills went. Start the record from there. */
export function firstGoes(w: World): void {
  const s = w.session;
  if (!s || Object.values(w.players).some((p) => p.goes)) return;
  s.turns.forEach((t, i) => { for (const x of s.tally[i] ?? []) { const p = w.players[x.id]; if (p) keepGoes(p, t.work, t.men.indexOf(x.id), 100 * s.season + s.md, x.n, x.ok); } });
}
