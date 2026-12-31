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
import { makeRng, rand, type Rng } from '../engine/rng.ts';
import { HABIT_INDEX, HABITS, type Habit, type Pos, type SkillKey, type Squaddie } from '../engine/types.ts';
import { squadOf, useIn } from './brains.ts';
import { addReps, hold, lad, type Held, type Reps, type Turn, type Work } from './ground.ts';
import { rate, SKILL_KEYS, type Player } from './player.ts';
import { groupOf } from './style.ts';
import type { Club, Drill, World } from './types.ts';

/** Training that has been set and not yet held. */
export interface Pending { season: number; md: number; days: number; drill: Drill }
/** What one of ours picked up from watching another. */
export interface Copied { id: string; from: string; work: Work; /** true for the second man in the drill: the defender, the keeper, the one meeting the cross */ other?: boolean }
/** The last session of my own squad, kept so it can be watched. */
export interface Session { season: number; md: number; drill: Drill; /** everyone as he was that day */ men: Record<string, Squaddie>; turns: Array<Omit<Turn, 'men'> & { men: string[] }>; tally: Array<Array<{ id: string; n: number; ok: number }>>; copied: Copied[] }

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
export const turnAgain = (s: Session, i: number): Turn => ({ ...s.turns[i]!, men: s.turns[i]!.men.map((id) => s.men[id]!) });
export const drillOf = (w: World, c: Club, mine: Drill, days: number): Drill => (c.id === w.me ? mine : days < 5 ? 'rest' : 'balanced');

// ── What to do this week ────────────────────────────────────────────────────

/** Goes at each drill for each man, and minutes of the practice match. */
export const WEEK: Record<Drill, Record<Work, number>> = {
  balanced: { duel: 6, finish: 6, pass: 10, cross: 5, race: 4, game: 8 },
  possession: { duel: 4, finish: 2, pass: 26, cross: 0, race: 2, game: 14 },
  finishing: { duel: 3, finish: 18, pass: 6, cross: 9, race: 2, game: 5 },
  defending: { duel: 17, finish: 3, pass: 6, cross: 4, race: 3, game: 8 },
  fitness: { duel: 4, finish: 2, pass: 4, cross: 2, race: 16, game: 6 },
  setPieces: { duel: 2, finish: 8, pass: 6, cross: 18, race: 2, game: 3 },
  matchPrep: { duel: 2, finish: 2, pass: 6, cross: 2, race: 2, game: 20 },
  rest: { duel: 0, finish: 0, pass: 6, cross: 0, race: 0, game: 0 },
};
/** Where extra work on a skill is done. The rest only come up in play, so he is asked to think about them there. */
export const WHERE: Partial<Record<SkillKey, Work>> = {
  passing: 'pass', technique: 'pass', kicking: 'pass', dribbling: 'duel', agility: 'duel', tackling: 'duel', marking: 'duel', positioning: 'duel',
  finishing: 'finish', longShots: 'finish', reflexes: 'finish', handling: 'finish', oneOnOne: 'finish', crossing: 'cross', heading: 'cross', jumping: 'cross', pace: 'race', accel: 'race', stamina: 'race',
};
const EXTRA = 12;
const ATTACK: Pos[] = ['ST', 'LW', 'RW', 'AM', 'LM', 'RM'], DEFEND: Pos[] = ['CB', 'LB', 'RB', 'DM'], WIDE: Pos[] = ['LB', 'RB', 'LM', 'RM', 'LW', 'RW'];
const mix = <T>(r: Rng, xs: T[]): T[] => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(r) * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; };
const asSent = (p: Player): Squaddie => ({ id: p.id, name: p.last, num: p.num, pos: p.pos, skills: { ...p.skills }, mind: { ...p.mind }, habits: [...p.habits], foot: p.foot, weakFoot: p.weakFoot, height: p.height, energy: 1, morale: 0, bonds: { ...p.bonds } });

/** Everything one squad does this week. It depends only on the squad and the date. */
export function turnsFor(w: World, c: Club, g: Pending): Turn[] {
  const plan = WEEK[drillOf(w, c, g.drill, g.days)], R = makeRng(`${w.seed}|ground|${g.season}|${g.md}|${c.id}`), out: Turn[] = [];
  const fit = mix(R, squadOf(w, c).filter((p) => p.injury <= 0 && p.focus !== 'rest'));
  const add = (work: Work, men: Array<Player | Squaddie>, times: number): void => { if (times > 0) out.push({ club: c.id, work, times, men: men.map((p) => ('last' in p ? asSent(p) : p)), seed: `${c.id}${g.season}.${g.md}.${out.length}` }); };
  const gk = fit.filter((p) => p.pos[0] === 'GK'), field = fit.filter((p) => p.pos[0] !== 'GK');
  if (field.length < 6) return out;
  const att = field.filter((p) => ATTACK.includes(p.pos[0]!)), def = field.filter((p) => DEFEND.includes(p.pos[0]!));
  for (const p of field) if (!att.includes(p) && !def.includes(p)) (att.length <= def.length ? att : def).push(p);
  const goalie = (i: number): Player | Squaddie => (gk.length ? gk[i % gk.length]! : lad(0, 'GK'));
  /** the man he has been put with if he is there, otherwise whoever is next */
  const facing = (p: Player, them: Player[], i: number): Player => them.find((q) => q.id === p.partner || q.partner === p.id) ?? them[i % them.length]!;
  if (att.length && def.length) {
    const big = att.length >= def.length ? att : def, small = big === att ? def : att;
    big.forEach((p, i) => { const q = facing(p, small, i); add('duel', big === att ? [p, q] : [q, p], plan.duel); });
  }
  const shy = field.filter((p) => p.pos[0] !== 'CB');
  shy.forEach((p, i) => add('finish', [p, goalie(i)], plan.finish));
  const tall = field.filter((p) => p.pos[0] === 'ST' || p.pos[0] === 'CB'), wide = field.filter((p) => WIDE.includes(p.pos[0]!));
  if (tall.length) wide.forEach((p, i) => { const q = facing(p, tall, i); if (q !== p) add('cross', [p, q], plan.cross); });
  const left = [...fit];
  while (left.length > 1) { const p = left.shift()!, k = left.findIndex((q) => q.id === p.partner || q.partner === p.id); add('pass', [p, left.splice(Math.max(0, k), 1)[0]!], plan.pass); }
  for (let i = 0; i + 1 < field.length; i += 4) add('race', field.slice(i, i + 4), plan.race);
  if (plan.game > 0) {
    const slots = makeTactic('4-4-2').slots, pool = new Set(fit), team = (first: boolean): Array<Player | Squaddie> => slots.map((s, i) => {
      let best: Player | null = null, v = 0.2;
      for (const p of pool) { const x = useIn(p, s.pos) + (first && c.xi.includes(p.id) ? 0.3 : 0); if (p.pos.some((q) => (q === 'GK') === (s.pos === 'GK')) && x > v) { v = x; best = p; } }
      if (best) pool.delete(best);
      return best ?? lad(i + (first ? 0 : 11), s.pos);
    });
    add('game', [...team(true), ...team(false)], plan.game);
  }
  // staying behind
  field.concat(gk).forEach((p, i) => {
    const k = p.focus && p.focus !== 'rest' ? WHERE[p.focus] : undefined;
    if (!k) return;
    const mate = fit.find((q) => q.id === p.partner) ?? fit.find((q) => q !== p)!;
    if (k === 'race') add('race', [p, mate], EXTRA);
    else if (k === 'pass') add('pass', [p, mate], 2 * EXTRA);
    else if (k === 'finish') add('finish', p.pos[0] === 'GK' ? [att[i % Math.max(1, att.length)] ?? lad(1, 'ST'), p] : [p, goalie(i)], EXTRA);
    else if (k === 'cross') { const other = tall.find((q) => q.id === p.partner && q !== p) ?? tall.filter((q) => q !== p)[0] ?? lad(1, 'ST'); add('cross', p.focus === 'crossing' ? [p, other] : [wide.find((q) => q !== p) ?? lad(1, 'RM'), p], EXTRA); }
    else { const attacks = p.focus === 'dribbling' || (p.focus === 'agility' && att.includes(p)), them = (attacks ? def : att).filter((q) => q !== p); add('duel', attacks ? [p, them.length ? facing(p, them, i) : lad(1, 'CB')] : [them.length ? facing(p, them, i) : lad(1, 'LW'), p], EXTRA); }
  });
  return out;
}
export const allTurns = (w: World): Turn[] => (w.ground ? w.clubs.flatMap((c) => turnsFor(w, c, w.ground!)) : []);

// ── What sinks in ───────────────────────────────────────────────────────────

/** Attempts in an ordinary week for someone whose job it is, and how readily the skill comes (`npm run lab:growth`). */
export const USUAL: Record<SkillKey, [reps: number, ease: number]> = {
  pace: [5.3, 1], accel: [9.4, 0.8], agility: [16, 0.75], strength: [4.3, 0.9], stamina: [9.3, 0.8], jumping: [4.3, 0.8], passing: [24, 1.35], technique: [37, 1.3], dribbling: [5.4, 1.25], finishing: [4.4, 1], longShots: [1.2, 0.6], crossing: [6.2, 1.4],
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

function grow(R: Rng, c: Club, p: Player, days: number, reps: Reps): void {
  const wk = days / 7, g = drive(c, p), played = c01((reps.concentration?.[0] ?? 0) / 6);
  for (const k of SKILL_KEYS) {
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
    p.habits[i] = r3(clamp(h + p.coach.dir * 0.034 * wk * clamp(listens, 0.1, 1.1) * (0.7 + 0.6 * c.coaching) * (1 - Math.abs(h) * (Math.sign(h) === p.coach.dir ? 0.9 : 0)), -0.95, 0.95));
  }
}

/** The habits you can pick up by watching someone do it. */
const SHOWN: Partial<Record<Work, Habit[]>> = { duel: ['takeOn', 'carry'], finish: ['shootBox', 'shootFar'], pass: ['short'], cross: ['cross'] };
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

/** The week's training is over, everywhere. Pass nothing and they learn from the match alone. */
export function landGround(w: World, held: Held[], turns: Turn[] = []): void {
  const g = w.ground;
  if (!g) return;
  w.ground = null;
  const R = makeRng(`${w.seed}|grow|${g.season}|${g.md}`);
  // as after a match, what everyone in his position learned is nothing to do with him
  const sum = new Map<string, { n: number; h: number[] }>(), key = (work: Work, p: Player): string => work + groupOf(p.pos[0]!);
  for (const t of held) for (const l of t.lessons) { const p = w.players[l.id]; if (!p) continue; const s = sum.get(key(t.work, p)) ?? { n: 0, h: HABITS.map(() => 0) }; s.n += l.n; l.hab.forEach((d, i) => { s.h[i]! += d; }); sum.set(key(t.work, p), s); }
  const by = new Map<string, Held[]>();
  for (const t of held) by.set(t.club, [...(by.get(t.club) ?? []), t]);
  for (const c of w.clubs) {
    const mine = by.get(c.id) ?? [], sq = squadOf(w, c), here = new Set(c.squad), did = new Map<string, Reps>(sq.map((p) => [p.id, addReps({}, p.did ?? {})]));
    const jobs = new Map<string, Array<{ p: Player; n: number; ok: number; reps: Reps }>>();
    for (const t of mine) t.lessons.forEach((l) => {
      const p = w.players[l.id];
      if (!p || !here.has(p.id)) return;
      addReps(did.get(p.id)!, l.reps);
      const s = sum.get(key(t.work, p))!;
      p.habits = p.habits.map((h, j) => r3(clamp(h + l.hab[j]! - (s.n ? (s.h[j]! / s.n) * l.n : 0), -1, 1)));
      for (const [id, b] of Object.entries(l.bonds)) if (here.has(id)) p.bonds[id] = r3(Math.min(0.95, (p.bonds[id] ?? 0.2) + b));
      if (t.work === 'game' || t.work === 'race') return;
      const k = jobIn(t.work, l.at), them = jobs.get(k) ?? [], x = them.find((y) => y.p === p);
      if (x) { x.n += l.n; x.ok += l.ok; addReps(x.reps, l.reps); } else them.push({ p, n: l.n, ok: l.ok, reps: addReps({}, l.reps) });
      jobs.set(k, them);
    });
    const copied = sq.flatMap((p) => watchMates(p, jobs, did.get(p.id)!));
    for (const p of sq) { grow(R, c, p, g.days, did.get(p.id)!); delete p.did; }
    const ours = turns.filter((t) => t.club === c.id);
    if (c.id === w.me) w.session = mine.length ? { season: g.season, md: g.md, drill: g.drill, men: Object.fromEntries(ours.flatMap((t) => t.men.map((q) => [q.id, q]))), turns: ours.map((t) => ({ ...t, men: t.men.map((q) => q.id) })), tally: mine.map((t) => t.lessons.map(({ id, n, ok }) => ({ id, n, ok }))), copied } : null;
  }
}
/** Hold it all here and now. The game does it in the background as soon as the last match is over. */
export function trainNow(w: World): void { if (w.ground) { const t = allTurns(w); landGround(w, t.map((x) => hold(x)), t); } }

