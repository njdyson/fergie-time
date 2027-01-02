import { chance, gauss, int, pick, pickWeighted, rand, range, type Rng } from '../engine/rng.ts';
import { HABITS, type Mind, type MindKey, type Pos, type SkillKey, type Skills, type Squaddie } from '../engine/types.ts';
import { clamp } from '../engine/pitch.ts';
import type { Inner } from './character.ts';
import type { Goes, Marks } from './marks.ts';
import { makeName, type Nation } from './names.ts';

export interface SeasonLine {
  season: number; club: string; apps: number; mins: number; goals: number; assists: number; xg: number; shots: number;
  passes: number; passesOk: number; tackles: number; takeOns: number; takeOnsOk: number; keyPasses: number;
  yellows: number; reds: number; motm: number; rating: number; cleanSheets: number; saves: number;
}

/** What he does on the ball, measured, not declared. Counts per action, decaying slowly. */
export interface Trace { n: number; short: number; long: number; through: number; switch: number; cross: number; carry: number; takeOn: number; shootBox: number; shootFar: number; runs: number; x: number; y: number; nPos: number }

export interface Player extends Squaddie {
  first: string;
  last: string;
  nation: Nation;
  age: number;
  /** where each skill could end up */
  ceiling: number;
  /** archetype he was born with; hidden from the manager */
  kind: string;
  /** contract seasons left */
  contract: number;
  wage: number;
  value: number;
  /** how good football thinks he is, as a level. Prices, wages and gossip go by this, not by what he really is: see repute.ts */
  fame?: number;
  /** weeks out */
  injury: number;
  injuryNote: string;
  ban: number;
  yellows: number;
  /** 0..1 manager's knowledge of him */
  known: number;
  /** last five ratings */
  form: number[];
  lines: SeasonLine[];
  trace: Trace;
  /** training focus */
  focus: SkillKey | 'rest' | null;
  /** drift since start of season for arrows */
  growth: Partial<Record<SkillKey, number>>;
  /** 0..1 how happy he is with his minutes */
  content: number;
  homegrown: boolean;
  look: number;
  /** his portrait in the library, once dealt */
  face?: number;
  /** where his own portrait is, if he came with one: see real.ts */
  mug?: string;
  joined: number;
  listed: boolean;
  /** a habit the coaches are working on, only for my players */
  coach?: { habit: number; dir: 1 | -1 } | null;
  /** the club outside the two divisions that is selling him, and the matchdays he came on to the market and goes off it: see outsiders.ts */
  away?: string; came?: number; until?: number;
  /** wants away */
  unhappy?: boolean;
  story?: Array<{ s: number; md: number; text: string }>;
  /** touches by zone, 12 by 8, my players only */
  heat?: number[];
  /** what he has tried since he last trained, skill by skill */
  did?: Partial<Record<SkillKey, [number, number]>>;
  /** penalties he has taken in training with me: how many, and how many went in */
  pens?: { n: number; ok: number };
  /** what he was timed at and what he lifted in training with me, newest last: see marks.ts */
  marks?: Marks;
  /** how his goes in the drills came off in training with me, week by week: see marks.ts */
  goes?: Goes;
  /** what he did in practice games, week by week */
  games?: number[][];
  /** energy he has now, while `energy` is what he should have by the next match: see plan.ts */
  now?: number;
  /** the team-mate he is put with in training, only for my players */
  partner?: string | null;
  /** the position he trains for, if he was asked to learn one: see places.ts */
  learning?: Pos | null;
  /** what he remembers and what we have learnt of him, for those who have been mine: see character.ts */
  inner?: Inner;
  /** what people have seen him do in matches; the columns are in seen.ts */
  seen?: number[];
}

type P = Partial<Record<SkillKey, number>>;
type M = Partial<Record<MindKey, number>>;

// Position profiles: offsets from the player's level.
const PROFILE: Record<Pos, P> = {
  GK: { reflexes: 0.12, handling: 0.1, command: 0.06, oneOnOne: 0.08, kicking: 0.03, passing: -0.16, technique: -0.18, dribbling: -0.42, finishing: -0.5, longShots: -0.45, crossing: -0.45, heading: -0.35, tackling: -0.4, marking: -0.35, pace: -0.12, accel: -0.1, stamina: -0.05, jumping: 0.08, vision: -0.12, positioning: 0.05 },
  CB: { tackling: 0.1, marking: 0.12, heading: 0.12, strength: 0.12, jumping: 0.1, positioning: 0.08, passing: -0.04, technique: -0.12, dribbling: -0.24, finishing: -0.34, longShots: -0.26, crossing: -0.3, vision: -0.12, pace: -0.03, accel: -0.06, agility: -0.08 },
  LB: { pace: 0.07, accel: 0.06, stamina: 0.09, crossing: 0.05, tackling: 0.05, marking: 0.02, finishing: -0.28, longShots: -0.2, heading: -0.12, vision: -0.06, strength: -0.02 },
  RB: { pace: 0.07, accel: 0.06, stamina: 0.09, crossing: 0.05, tackling: 0.05, marking: 0.02, finishing: -0.28, longShots: -0.2, heading: -0.12, vision: -0.06, strength: -0.02 },
  DM: { tackling: 0.1, positioning: 0.1, passing: 0.05, stamina: 0.06, strength: 0.04, anticipation: 0.07, finishing: -0.22, crossing: -0.16, dribbling: -0.08, pace: -0.07, heading: -0.03 },
  CM: { passing: 0.09, stamina: 0.08, technique: 0.04, vision: 0.06, finishing: -0.1, heading: -0.12, marking: -0.1, tackling: -0.02, pace: -0.05, crossing: -0.08 },
  AM: { technique: 0.1, vision: 0.11, passing: 0.08, dribbling: 0.06, finishing: 0.02, longShots: 0.05, tackling: -0.28, marking: -0.3, heading: -0.18, strength: -0.1, positioning: -0.08 },
  LM: { pace: 0.08, accel: 0.07, stamina: 0.06, crossing: 0.1, dribbling: 0.06, tackling: -0.14, marking: -0.18, heading: -0.18, strength: -0.08, finishing: -0.08 },
  RM: { pace: 0.08, accel: 0.07, stamina: 0.06, crossing: 0.1, dribbling: 0.06, tackling: -0.14, marking: -0.18, heading: -0.18, strength: -0.08, finishing: -0.08 },
  LW: { pace: 0.12, accel: 0.12, dribbling: 0.12, agility: 0.09, crossing: 0.05, technique: 0.05, finishing: 0.02, tackling: -0.3, marking: -0.32, heading: -0.2, strength: -0.12, positioning: -0.12 },
  RW: { pace: 0.12, accel: 0.12, dribbling: 0.12, agility: 0.09, crossing: 0.05, technique: 0.05, finishing: 0.02, tackling: -0.3, marking: -0.32, heading: -0.2, strength: -0.12, positioning: -0.12 },
  ST: { finishing: 0.14, heading: 0.03, anticipation: 0.05, pace: 0.05, accel: 0.05, strength: 0.03, tackling: -0.34, marking: -0.36, crossing: -0.2, passing: -0.08, positioning: -0.14, longShots: 0.02, stamina: -0.03 },
};

interface Kind { id: string; pos: Pos[]; w: number; s: P; m: M; h?: number }
/** Types of footballer. They seed a man's nature; the career layer never sees them again. */
const KINDS: Kind[] = [
  { id: 'cat', pos: ['GK'], w: 3, s: { reflexes: 0.12, agility: 0.12, command: -0.1 }, m: { composure: 0.05 } },
  { id: 'commander', pos: ['GK'], w: 3, s: { command: 0.18, jumping: 0.08, reflexes: -0.04 }, m: { aggression: 0.12, nerve: 0.1 }, h: 0.03 },
  { id: 'libero', pos: ['GK'], w: 2, s: { kicking: 0.18, passing: 0.16, technique: 0.14, pace: 0.1, handling: -0.06 }, m: { risk: 0.2, composure: 0.15 } },
  { id: 'colossus', pos: ['CB'], w: 4, s: { heading: 0.12, strength: 0.14, jumping: 0.1, pace: -0.14, agility: -0.12, passing: -0.08 }, m: { aggression: 0.18, risk: -0.2 }, h: 0.05 },
  { id: 'reader', pos: ['CB', 'DM'], w: 3, s: { anticipation: 0.18, positioning: 0.14, pace: -0.12, concentration: 0.1 }, m: { composure: 0.18, aggression: -0.16, discipline: 0.15 } },
  { id: 'libertine', pos: ['CB'], w: 2, s: { passing: 0.16, technique: 0.16, dribbling: 0.14, vision: 0.12, concentration: -0.1 }, m: { risk: 0.22, composure: 0.12, creativity: 0.16, dribble: 0.12 } },
  { id: 'recoverer', pos: ['CB', 'LB', 'RB'], w: 3, s: { pace: 0.14, accel: 0.1, tackling: 0.06, positioning: -0.1 }, m: { aggression: 0.1, workRate: 0.12 } },
  { id: 'overlapper', pos: ['LB', 'RB'], w: 4, s: { stamina: 0.12, crossing: 0.12, pace: 0.06, marking: -0.1 }, m: { workRate: 0.2, directness: 0.12, discipline: -0.06 } },
  { id: 'sentinel', pos: ['LB', 'RB'], w: 3, s: { marking: 0.14, tackling: 0.1, crossing: -0.12, pace: -0.03 }, m: { discipline: 0.2, risk: -0.18 } },
  { id: 'schemer', pos: ['LB', 'RB'], w: 1.5, s: { passing: 0.16, technique: 0.14, vision: 0.12, pace: -0.08 }, m: { creativity: 0.18, composure: 0.15 } },
  { id: 'destroyer', pos: ['DM', 'CM'], w: 4, s: { tackling: 0.16, strength: 0.12, stamina: 0.1, passing: -0.12, technique: -0.12, vision: -0.12 }, m: { aggression: 0.28, workRate: 0.18, temper: 0.14, creativity: -0.2 } },
  { id: 'metronome', pos: ['DM', 'CM'], w: 4, s: { passing: 0.16, technique: 0.1, vision: 0.08, pace: -0.12, dribbling: -0.06 }, m: { risk: -0.24, directness: -0.2, composure: 0.2, tempo: 0.18, dribble: -0.22, ego: -0.18 } },
  { id: 'quarterback', pos: ['DM', 'CM'], w: 3, s: { vision: 0.2, passing: 0.14, longShots: 0.08, pace: -0.14, stamina: -0.08, tackling: -0.08 }, m: { risk: 0.18, creativity: 0.25, directness: 0.18, workRate: -0.12 } },
  { id: 'engine', pos: ['CM', 'DM'], w: 4, s: { stamina: 0.2, pace: 0.06, tackling: 0.05, technique: -0.06, vision: -0.06 }, m: { workRate: 0.3, directness: 0.1, discipline: 0.05 } },
  { id: 'burster', pos: ['CM', 'AM'], w: 3, s: { dribbling: 0.16, pace: 0.12, accel: 0.12, strength: 0.06, passing: -0.08 }, m: { dribble: 0.28, directness: 0.22, risk: 0.12, tempo: -0.12 } },
  { id: 'trequartista', pos: ['AM', 'CM'], w: 4, s: { vision: 0.18, technique: 0.16, passing: 0.1, stamina: -0.14, strength: -0.12, pace: -0.08 }, m: { creativity: 0.32, risk: 0.22, workRate: -0.22, discipline: -0.18, dribble: 0.08 } },
  { id: 'shadow', pos: ['AM', 'LW', 'RW'], w: 3, s: { finishing: 0.16, anticipation: 0.12, passing: -0.08 }, m: { ego: 0.18, directness: 0.16, creativity: -0.06 } },
  { id: 'gunslinger', pos: ['AM', 'CM', 'LW', 'RW'], w: 2, s: { longShots: 0.24, technique: 0.06, strength: 0.06, vision: -0.06 }, m: { ego: 0.32, risk: 0.18, discipline: -0.12 } },
  { id: 'trickster', pos: ['LW', 'RW', 'LM', 'RM'], w: 4, s: { dribbling: 0.18, agility: 0.14, technique: 0.08, strength: -0.12, crossing: -0.05 }, m: { dribble: 0.36, risk: 0.2, discipline: -0.18, tempo: -0.2, ego: 0.1, workRate: -0.08 } },
  { id: 'crosser', pos: ['LW', 'RW', 'LM', 'RM'], w: 4, s: { crossing: 0.2, passing: 0.08, stamina: 0.06, dribbling: -0.08, finishing: -0.1 }, m: { ego: -0.2, tempo: 0.18, dribble: -0.12, workRate: 0.1 } },
  { id: 'greyhound', pos: ['LW', 'RW', 'ST', 'LM', 'RM'], w: 4, s: { pace: 0.18, accel: 0.16, technique: -0.1, vision: -0.1, passing: -0.06 }, m: { directness: 0.32, creativity: -0.12, tempo: 0.05 } },
  { id: 'grafter', pos: ['LM', 'RM', 'LB', 'RB', 'ST'], w: 3, s: { stamina: 0.16, tackling: 0.1, strength: 0.06, technique: -0.08 }, m: { workRate: 0.32, discipline: 0.16, ego: -0.16, aggression: 0.08 } },
  { id: 'fox', pos: ['ST'], w: 4, s: { finishing: 0.12, anticipation: 0.18, heading: 0.02, stamina: -0.12, passing: -0.12, technique: -0.02 }, m: { ego: 0.26, directness: 0.12, workRate: -0.18, creativity: -0.14, composure: 0.12 } },
  { id: 'battering ram', pos: ['ST'], w: 4, s: { strength: 0.18, heading: 0.18, jumping: 0.12, pace: -0.14, accel: -0.12, agility: -0.14 }, m: { aggression: 0.24, workRate: 0.08, dribble: -0.14, tempo: -0.08 }, h: 0.06 },
  { id: 'artist', pos: ['ST', 'AM'], w: 2.5, s: { technique: 0.18, vision: 0.18, passing: 0.12, dribbling: 0.08, heading: -0.12, strength: -0.08 }, m: { creativity: 0.3, ego: -0.12, composure: 0.18, directness: -0.18 } },
];

const HEIGHT: Record<Pos, number> = { GK: 1.9, CB: 1.88, LB: 1.79, RB: 1.79, DM: 1.83, CM: 1.8, AM: 1.77, LM: 1.77, RM: 1.77, LW: 1.76, RW: 1.76, ST: 1.83 };
const SECOND: Record<Pos, Pos[]> = {
  GK: [], CB: ['DM', 'RB', 'LB'], LB: ['LM', 'CB'], RB: ['RM', 'CB'], DM: ['CM', 'CB'], CM: ['DM', 'AM'], AM: ['CM', 'ST', 'LW'], LM: ['LW', 'LB'], RM: ['RW', 'RB'], LW: ['RW', 'LM', 'ST'], RW: ['LW', 'RM', 'ST'], ST: ['LW', 'RW', 'AM'],
};
export const SKILL_KEYS: SkillKey[] = ['pace', 'accel', 'agility', 'strength', 'stamina', 'jumping', 'passing', 'technique', 'dribbling', 'finishing', 'longShots', 'crossing', 'heading', 'tackling', 'marking', 'vision', 'anticipation', 'positioning', 'concentration', 'reflexes', 'handling', 'command', 'oneOnOne', 'kicking'];
export const MIND_KEYS: MindKey[] = ['risk', 'directness', 'creativity', 'dribble', 'ego', 'workRate', 'discipline', 'aggression', 'tempo', 'composure', 'nerve', 'temper'];
const KEEPER_ONLY = new Set<SkillKey>(['reflexes', 'handling', 'command', 'oneOnOne', 'kicking']);

export function blankTrace(): Trace { return { n: 0, short: 0, long: 0, through: 0, switch: 0, cross: 0, carry: 0, takeOn: 0, shootBox: 0, shootFar: 0, runs: 0, x: 0, y: 0, nPos: 0 }; }

let serial = 0;
/** Player ids must not depend on how many were made before in another world. */
export function resetSerial(to = 0): void { serial = to; }
export function serialNow(): number { return serial; }

export interface MakeOpts { level: number; pos: Pos; age?: number; homeGrown?: number; season?: number }

export function makePlayer(r: Rng, o: MakeOpts): Player {
  const pos = o.pos;
  const age = o.age ?? clamp(Math.round(25.5 + gauss(r) * 4.3), 17, 36);
  const kind = pickWeighted(r, KINDS.filter((k) => k.pos.includes(pos)), (k) => k.w);
  const nm = makeName(r, o.homeGrown ?? 0);
  // Some are pure examples of their type, most are a blend of it.
  const purity = 0.45 + 0.8 * rand(r);
  const skills = {} as Skills;
  for (const k of SKILL_KEYS) {
    const goalie = KEEPER_ONLY.has(k);
    if (goalie && pos !== 'GK') { skills[k] = clamp(0.08 + rand(r) * 0.14, 0.02, 0.3); continue; }
    let v = o.level - (age < 24 ? (24 - age) * 0.011 : 0) + (PROFILE[pos][k] ?? 0) + (kind.s[k] ?? 0) * purity + gauss(r) * 0.062;
    if (age < 22 && (k === 'strength' || k === 'positioning' || k === 'concentration')) v -= (22 - age) * 0.018;
    if (age > 30 && (k === 'pace' || k === 'accel' || k === 'stamina' || k === 'agility')) v -= (age - 30) * 0.022;
    if (age > 29 && (k === 'anticipation' || k === 'positioning' || k === 'vision')) v += (age - 29) * 0.01;
    skills[k] = v;
  }
  // Everybody has something. Most have something missing too.
  const own = SKILL_KEYS.filter((k) => KEEPER_ONLY.has(k) === (pos === 'GK') || (pos === 'GK' && ['passing', 'agility', 'jumping', 'concentration', 'anticipation'].includes(k)));
  for (let i = 0, nUp = 1 + (chance(r, 0.4) ? 1 : 0); i < nUp; i++) skills[pick(r, own)] += range(r, 0.09, 0.22);
  for (let i = 0, nDn = 1 + (chance(r, 0.45) ? 1 : 0); i < nDn; i++) skills[pick(r, own)] -= range(r, 0.09, 0.22);
  for (const k of SKILL_KEYS) skills[k] = clamp(skills[k], 0.03, 0.98);
  const mind = {} as Mind;
  for (const k of MIND_KEYS) mind[k] = clamp(0.5 + (kind.m[k] ?? 0) * purity + gauss(r) * 0.145, 0.03, 0.97);
  if (age < 23) mind.composure = clamp(mind.composure - (23 - age) * 0.015, 0.03, 0.97);
  const habits = HABITS.map(() => clamp(gauss(r) * 0.16, -0.6, 0.6));
  const second = SECOND[pos].filter(() => chance(r, 0.32)).slice(0, 2);
  const left = pos === 'LB' || pos === 'LM' ? 0.82 : pos === 'LW' ? 0.4 : pos === 'RB' || pos === 'RM' ? 0.06 : pos === 'RW' ? 0.38 : 0.23;
  const p: Player = {
    id: `p${(serial++).toString(36)}`, name: `${nm.first[0]}. ${nm.last}`, first: nm.first, last: nm.last, nation: nm.nation, num: 0,
    pos: [pos, ...second], skills, mind, habits, foot: chance(r, left) ? -1 : 1, weakFoot: clamp(0.35 + gauss(r) * 0.2, 0.05, 0.95),
    height: clamp(HEIGHT[pos] + (kind.h ?? 0) + gauss(r) * 0.055, 1.62, 2.02), energy: 1, morale: 0.1, bonds: {},
    age, ceiling: 0, kind: kind.id, contract: int(r, 1, 4), wage: 0, value: 0, injury: 0, injuryNote: '', ban: 0, yellows: 0, known: 0.2,
    form: [], lines: [], trace: blankTrace(), focus: null, growth: {}, content: 0.6, homegrown: false, look: int(r, 0, 1e9), joined: o.season ?? 1, listed: false,
  };
  const now = rate(p);
  // nobody has watched him yet, so people go by the sort of club he comes from
  p.fame = 0.2 * (now + talk(p)) + 0.8 * (o.level - Math.max(0, 24 - age) * 0.011 + (lot(p, 'word') - 0.5) * 0.06);
  const room = age < 28 ? (28 - age) * 0.0145 * (0.25 + 1.4 * rand(r)) : 0;
  p.ceiling = clamp(now + room, now, 0.93);
  price(p);
  p.wage = wageFor(p);
  return p;
}

const WEIGHTS: Record<Pos, Partial<Record<SkillKey, number>>> = {
  GK: { reflexes: 3, handling: 2.2, oneOnOne: 1.6, command: 1.4, agility: 1.2, anticipation: 1, concentration: 1, kicking: 0.7, jumping: 0.8 },
  CB: { tackling: 2.4, marking: 2.2, positioning: 2, heading: 1.8, strength: 1.4, anticipation: 1.4, jumping: 1, pace: 1.2, passing: 0.9, concentration: 1.1, technique: 0.4 },
  LB: { tackling: 1.7, pace: 1.7, stamina: 1.4, crossing: 1.2, marking: 1.3, positioning: 1.3, passing: 1.1, technique: 0.8, accel: 1, anticipation: 1, agility: 0.7 },
  RB: { tackling: 1.7, pace: 1.7, stamina: 1.4, crossing: 1.2, marking: 1.3, positioning: 1.3, passing: 1.1, technique: 0.8, accel: 1, anticipation: 1, agility: 0.7 },
  DM: { tackling: 2, passing: 1.9, positioning: 1.8, anticipation: 1.5, stamina: 1.2, technique: 1.1, strength: 0.9, vision: 0.9, marking: 0.8, concentration: 0.8 },
  CM: { passing: 2.3, technique: 1.7, vision: 1.6, stamina: 1.4, anticipation: 1, dribbling: 0.8, tackling: 0.9, positioning: 0.8, longShots: 0.6, agility: 0.5 },
  AM: { technique: 2.1, vision: 2, passing: 1.9, dribbling: 1.6, finishing: 1.2, longShots: 1, agility: 1, accel: 0.8, anticipation: 1 },
  LM: { pace: 1.6, crossing: 1.9, dribbling: 1.7, technique: 1.5, stamina: 1.2, passing: 1.3, accel: 1.1, agility: 0.8, tackling: 0.5, finishing: 0.6 },
  RM: { pace: 1.6, crossing: 1.9, dribbling: 1.7, technique: 1.5, stamina: 1.2, passing: 1.3, accel: 1.1, agility: 0.8, tackling: 0.5, finishing: 0.6 },
  LW: { pace: 1.8, dribbling: 2.3, technique: 1.6, accel: 1.5, finishing: 1.4, crossing: 1.1, agility: 1.1, passing: 0.9, vision: 0.8, anticipation: 0.6 },
  RW: { pace: 1.8, dribbling: 2.3, technique: 1.6, accel: 1.5, finishing: 1.4, crossing: 1.1, agility: 1.1, passing: 0.9, vision: 0.8, anticipation: 0.6 },
  ST: { finishing: 3, anticipation: 1.6, pace: 1.4, technique: 1.3, heading: 1.1, strength: 1, accel: 1.1, dribbling: 0.9, jumping: 0.5, longShots: 0.5, passing: 0.4 },
};
/** Overall ability in a position, 0..1. A summary for sorting, never used by the engine. */
export function rate(p: Pick<Squaddie, 'skills' | 'pos'>, as: Pos = p.pos[0]!): number {
  const w = WEIGHTS[as];
  let t = 0, s = 0;
  for (const k in w) { const v = w[k as SkillKey]!; t += v; s += v * p.skills[k as SkillKey]; }
  return s / t;
}
export const keySkills = (pos: Pos): SkillKey[] => (Object.entries(WEIGHTS[pos]) as Array<[SkillKey, number]>).sort((a, b) => b[1] - a[1]).map((e) => e[0]);

/** In thousands, what an ordinary man of 0.45 costs, and how quickly that climbs: about 22% for every rating point. */
export const PRICE = { base: 190, climb: 20 };
/** What his age, his position and his contract do to his price. */
export const terms = (p: Pick<Player, 'age' | 'pos' | 'contract'>): number => (p.age <= 21 ? 1.1 : p.age <= 27 ? 1.15 : p.age <= 29 ? 0.9 : p.age <= 31 ? 0.55 : p.age <= 33 ? 0.28 : 0.12) * (p.pos[0] === 'GK' ? 0.7 : p.pos[0] === 'ST' ? 1.15 : 1) * (0.6 + 0.15 * Math.min(4, p.contract));
/** Money in thousands of pounds. */
export function price(p: Player): void {
  // people pay extra for youth, but nobody can see how far he will go
  const eff = opinion(p) + (p.age < 24 ? 0.03 : 0);
  p.value = Math.round(Math.exp((eff - 0.45) * PRICE.climb) * PRICE.base * terms(p));
}
/** What he would expect to be paid, thousands a week. */
export const wageFor = (p: Player): number => Math.max(1, Math.round(Math.exp((opinion(p) - 0.45) * 12) * 2.95));

const hash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
/** 0 to 1, fixed for the man and the word, and different in every career. */
export const lot = (p: { look: number }, k: string): number => {
  // stirred well, so that no two of a man's lots have anything to do with each other
  let h = hash(`${p.look}${k}`);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** How far people are out about him, for good. */
export const talk = (p: Player): number => (lot(p, 'talk') - 0.5) * 0.08;

/** The narrowest a band gets, however long we know him. Nobody is ever told the number itself. */
const NARROW = { level: 0.05, ceiling: 0.1, skill: 0.08 }, UNSURE = { level: 0.09, ceiling: 0.15, skill: 0.21 };
/**
 * What we think a number is: somewhere from `lo` to `hi`, and `mid` is only the
 * middle of that. The truth is inside, but it is as likely to be near one end as
 * near the middle, and getting to know him never says which. A band narrows on to
 * the final band, not on to the truth, so watching it shrink gives nothing away.
 */
export function guess(p: Player, k: SkillKey | 'level' | 'ceiling'): { lo: number; hi: number; mid: number } {
  const v = k === 'level' ? rate(p) : k === 'ceiling' ? p.ceiling : p.skills[k], kind = k === 'level' || k === 'ceiling' ? k : 'skill';
  const last = NARROW[kind], more = Math.max(0, 1 - p.known / 0.95) * UNSURE[kind];
  const lo = Math.min(0.99 - last - more, Math.max(0.01, v - last * lot(p, k) - more * (0.15 + 0.7 * lot(p, `${k}+`))));
  return { lo, hi: lo + last + more, mid: lo + (last + more) / 2 };
}
/** What football thinks he is. */
export const opinion = (p: Player): number => p.fame ?? rate(p) + talk(p);
/** An ordinary man for his position who would rate at this level. */
export function typical(pos: Pos, level: number): Skills {
  const s = Object.fromEntries(SKILL_KEYS.map((k) => [k, KEEPER_ONLY.has(k) && pos !== 'GK' ? 0.15 : PROFILE[pos][k] ?? 0])) as unknown as Skills, off = level - rate({ skills: s, pos: [pos] });
  for (const k of SKILL_KEYS) if (!KEEPER_ONLY.has(k) || pos === 'GK') s[k] = clamp(s[k] + off, 0.03, 0.98);
  return s;
}
/** Him as our own people see him from working with him every day. Nothing built on this may show a number. */
export const asSeen = (p: Player): Player => ({ ...p, skills: Object.fromEntries(SKILL_KEYS.map((k) => [k, guess(p, k).mid])) as unknown as Skills });

/** What each skill is called on screen and out loud. */
export const SKILL_NAME: Record<SkillKey, string> = {
  pace: 'Top speed', accel: 'Quickness', agility: 'Agility', strength: 'Strength', stamina: 'Stamina', jumping: 'Leap', passing: 'Passing', technique: 'Touch', dribbling: 'Dribbling', finishing: 'Finishing', longShots: 'Long shots', crossing: 'Crossing', heading: 'Heading', tackling: 'Tackling', marking: 'Marking',
  vision: 'Vision', anticipation: 'Reading the game', positioning: 'Positioning', concentration: 'Concentration', reflexes: 'Reflexes', handling: 'Handling', command: 'Command of the box', oneOnOne: 'One on ones', kicking: 'Kicking',
};
