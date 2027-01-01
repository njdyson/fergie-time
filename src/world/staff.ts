/**
 * The people who work for you: an assistant, a coach, a youth coach and two
 * scouts. Each has a name, a face, a way of talking and opinions of his own.
 * `bold` and `eye` change what he tells you and what the players get out of him,
 * not only how he says it. Hiring and letting go is in backroom.ts.
 */
import { gauss, int, makeRng, rand, type Rng } from '../engine/rng.ts';
import { clamp } from '../engine/pitch.ts';
import type { SkillKey } from '../engine/types.ts';
import { staffFace } from './faces.ts';
import { fullName, makeName, settleName, type Nation } from './names.ts';
import type { Club, World } from './types.ts';
import type { Within } from './aides.ts';

export type Job = 'assistant' | 'coach' | 'scout';
export type Manner = 'warm' | 'blunt' | 'dry' | 'keen';
export const MANNERS: Manner[] = ['warm', 'blunt', 'dry', 'keen'];
/** What a coach knows best. */
export type Field = 'defence' | 'attack' | 'fitness' | 'keepers' | 'youth';
/**
 * What he is here to do. Coaches: the first team, or the academy and the young players. Scouts: the sides we play
 * next, or good young players anywhere, until he is given an assignment. He goes back to that when it is over.
 */
export type Duty = 'first' | 'youth' | 'rivals' | 'talent';
/** One season of his work, as anybody can look it up: what it counts depends on the job (see PROOF in backroom.ts). */
export interface Spell { season: number; club: string; n: number; ok: number }
/** The most a club may have of each. */
export const LIMIT: Record<Job, number> = { assistant: 1, coach: 2, scout: 2 };
export interface Staff {
  id: string;
  job: Job;
  first: string; last: string; name: string; nation: Nation;
  /** how old he was in the season he started, which is how old he looks */
  age: number; since: number;
  look: number; face: number;
  manner: Manner;
  /** 0 to 1: caution against ambition. It colours what he says when you talk to him. */
  bold: number;
  /** 0 to 1: how good he is at his job. Never shown: his record is what there is to go on */
  eye: number;
  /** coaches only */
  field?: Field;
  /** for those who work for us */
  duty?: Duty;
  /** thousands a week */
  wage?: number;
  /** 0 to 1: how well he is thought of, which sets what he costs and is not the same as how good he is */
  fame?: number;
  /** his seasons before he came to us, the newest last */
  record?: Spell[];
  /** matchdays until we know what he is really like to work with. Missing once we do */
  fresh?: number;
  /** somebody from the club helping out until the job is filled */
  standIn?: boolean;
  /** for those who do not work for us: the club he is at, or null if he is out of work */
  club?: string | null;
  /** the club that let him go */
  sackedBy?: string;
  /** a club he left because he had had enough */
  leftBy?: string;
  /** what he remembers and what we know of him: see aides.ts */
  inner?: Within;
  /** what his mood adds to his work or takes off it */
  heart?: number;
}

/** Who every club starts with. The scouts come last and keep their order: scout 0 and scout 1. */
const TEAM: Array<[Job, Duty?]> = [['assistant'], ['coach', 'first'], ['coach', 'youth'], ['scout', 'talent'], ['scout', 'rivals']];
const ORDER: Job[] = ['assistant', 'coach', 'scout'];
const round = (v: number): number => Math.round(v * 100) / 100;

/** Bring in a new staff. It has dice of its own, so the rest of the career plays out the same. */
export const staffId = (season: number, club: string, i: number): string => `s${season}-${club}-${i}`;
export function hireStaff(w: World, c: Club, season = w.season): void {
  const r = makeRng(`${w.seed}-staff-${c.id}-${season}`), turn = int(r, 0, 3), all: Staff[] = [];
  TEAM.forEach(([job, duty], i) => all.push(newcomer(w, c, r, job, { id: staffId(season, c.id, i), season, manner: MANNERS[(turn + i) % 4]!, duty }, all)));
  w.staff = all;
}
/** Somebody as good as the club can expect. `mates` are those he must not be mistaken for. */
function newcomer(w: World, c: Club, r: Rng, job: Job, x: { id: string; season: number; manner: Manner; duty?: Duty }, mates: Staff[]): Staff {
  const taken = new Set([...Object.values(w.players).map(fullName), ...w.clubs.map((y) => y.boss.name), ...w.refs.map((y) => y.name), ...(w.hands ?? []).map(fullName), ...mates.map(fullName)]);
  let n = { ...makeName(r, 2), name: '' };
  for (let k = 0; k < 20 && mates.some((s) => s.first === n.first); k++) n = { ...makeName(r, 2), name: '' };
  settleName(r, n, taken, new Set(mates.map((s) => s.last)));
  const look = Math.floor(rand(r) * 1e9);
  return { id: x.id, job, ...n, ...staffFace(w, { ...n, look }), since: x.season, look, manner: x.manner, bold: round(clamp(0.5 + gauss(r) * 0.24, 0.05, 0.95)), eye: round(clamp((job === 'scout' ? c.scouting : c.coaching) + gauss(r) * 0.12, 0.1, 0.98)), ...(x.duty ? { duty: x.duty } : {}), ...(x.duty === 'youth' ? { field: 'youth' as const } : {}) };
}
/** A youth coach for a club that has none, as every club has to begin with. */
export function addYouthCoach(w: World, c: Club): Staff {
  const r = makeRng(`${w.seed}-youth-coach-${c.id}-${w.season}`), s = newcomer(w, c, r, 'coach', { id: `y${w.season}-${c.id}`, season: w.season, manner: MANNERS[int(r, 0, 3)]!, duty: 'youth' }, w.staff ?? []);
  w.staff = inOrder([...(w.staff ?? []), s]);
  return s;
}
/** For a career saved before anybody worked there. */
export function fillStaff(w: World): void { const c = w.clubs.find((x) => x.id === w.me); if (c && !(w.staff?.length && w.staffFaces)) hireStaff(w, c); }

const need = (w: World): Staff[] => { if (!w.staff?.length) fillStaff(w); return w.staff!; };
export const assistantOf = (w: World): Staff => need(w)[0]!;
/** Those who work with the first team. New careers have one, older ones may have more. */
export const coachesOf = (w: World): Staff[] => need(w).filter((s) => s.job === 'coach' && s.duty !== 'youth');
/** The one in charge of training. */
export const coachOf = (w: World): Staff => coachesOf(w)[0]!;
const youthOnly = (w: World): Staff | undefined => need(w).find((s) => s.duty === 'youth');
/** Whoever looks after the academy: the youth coach, or the coach if there is none. */
export const youthCoachOf = (w: World): Staff => youthOnly(w) ?? coachOf(w);
export const scoutsOf = (w: World): Staff[] => need(w).filter((s) => s.job === 'scout');
export const scoutNo = (w: World, n: number): Staff => scoutsOf(w)[n]!;
/** The best of those on the sides we play next, or nobody. */
export const watcher = (w: World): Staff | null => scoutsOf(w).filter((s) => s.duty === 'rivals').sort((a, b) => b.eye - a.eye)[0] ?? null;
/** Keep the jobs together, the youth coach after the coach, and everybody else in the order he came. */
export const inOrder = (xs: Staff[]): Staff[] => ORDER.flatMap((j) => { const of = xs.filter((s) => s.job === j); return [...of.filter((s) => s.duty !== 'youth'), ...of.filter((s) => s.duty === 'youth')]; });
/** Whoever wrote a message, unless he has gone. */
export const staffById = (w: World, id: string | undefined): Staff | null => w.staff?.find((s) => s.id === id) ?? null;

export const JOB_NAME: Record<Job, string> = { assistant: 'Assistant manager', coach: 'First-team coach', scout: 'Scout' };
export const FIELD_NAME: Record<Field, string> = { defence: 'Defending', attack: 'Attacking', fitness: 'Fitness', keepers: 'Goalkeeping', youth: 'Young players' };
const FIELD_JOB: Record<Field, string> = { youth: 'Assistant coach', defence: 'Defence coach', attack: 'Attack coach', fitness: 'Fitness coach', keepers: 'Goalkeeping coach' };
/** What he is called here. The coach in charge has the plain title. */
export const titleOf = (w: World, s: Staff): string => (s.duty === 'youth' ? 'Youth coach' : s.duty === 'rivals' ? 'Opposition scout' : s.duty === 'talent' ? 'Talent scout' : s.job === 'coach' && s.field && w.staff?.includes(s) && coachOf(w) !== s ? FIELD_JOB[s.field] : JOB_NAME[s.job]);
export const ageOf = (w: World, s: Staff): number => s.age + w.season - s.since;

const TALKS: Record<Manner, string> = { warm: 'Puts an arm round people', blunt: 'Says it straight', dry: 'Never raises his voice', keen: 'Lives for match day' };
/** What anybody in the game could tell you about him. */
export function manner(s: Staff): string {
  const nerve = s.job === 'scout'
    ? s.bold > 0.62 ? 'and likes a gamble on talent' : s.bold < 0.38 ? 'and only backs players he is sure of' : 'and weighs talent against risk'
    : s.bold > 0.62 ? 'and would always rather attack' : s.bold < 0.38 ? 'and likes things kept tight' : 'and has no favourite way to play';
  return `${TALKS[s.manner]}, ${nerve}.`;
}
/** What you learn about him in a month of working together. */
export function character(s: Staff): string {
  if (s.standIn) return `${manner(s)} Helping out until you find somebody.`;
  if (s.fresh) return `${manner(s)} He has only just joined.`;
  const eye = s.eye > 0.72 ? 'Misses very little.' : s.eye > 0.5 ? 'Knows the game well.' : s.eye > 0.32 ? 'Sound, but he can be wrong.' : 'Still learning the job.';
  return `${manner(s)} ${eye}`;
}

// ── What the coaches are worth ──────────────────────────────────────────────

const FIELDS: Record<Field, SkillKey[]> = {
  defence: ['tackling', 'marking', 'positioning', 'anticipation', 'heading', 'concentration'], attack: ['finishing', 'longShots', 'dribbling', 'crossing', 'passing', 'technique', 'vision'],
  fitness: ['pace', 'accel', 'agility', 'strength', 'stamina', 'jumping'], keepers: ['reflexes', 'handling', 'command', 'oneOnOne', 'kicking'], youth: [],
};
const FIELD_OF = Object.fromEntries((Object.keys(FIELDS) as Field[]).flatMap((f) => FIELDS[f].map((k) => [k, f]))) as Record<SkillKey, Field>;
/** How good his work is at the moment: a man who feels valued does a little more. */
export const effort = (s: Staff): number => clamp(s.eye + (s.heart ?? 0), 0.05, 1);
/** How much better he is at what he knows, how much worse at the rest, what another pair of eyes on the pitch adds, and how much better a man who knows young players is with them. */
const OWN = 0.2, OTHER = -0.08, HELP = 0.05, LADS = 0.1;
/** The youth coach works with players of ours up to this age as well. */
export const YOUNG = 20;
/** Who is being taught: a lad in the academy, a young player of ours, or anybody else. */
export type Pupil = 'lad' | 'young' | 'senior';
export const pupil = (c: Club, p: { id: string; age: number }): Pupil => (!c.squad.includes(p.id) ? 'lad' : p.age <= YOUNG ? 'young' : 'senior');
const knack = (s: Staff, who: Pupil, k?: SkillKey): number => (s.field === 'youth' ? (who === 'senior' ? OTHER : LADS) : k && s.field ? (s.field === FIELD_OF[k] ? OWN : OTHER) : 0);
/** How good they are at it between them: the lads have the youth coach, the first team the coaches, and a young player gets whoever is better for him. */
function best(w: World, who: Pupil, k?: SkillKey): number {
  const y = youthCoachOf(w), cs = coachesOf(w), of = (s: Staff): number => effort(s) + knack(s, who, k), first = Math.max(...cs.map(of)) + HELP * (cs.length - 1);
  return who === 'lad' ? of(y) : who === 'young' ? Math.max(first, of(y)) : first;
}
/** How well a skill is taught at a club, 0 to about 1. */
export const teaching = (w: World, c: Club, k: SkillKey, who: Pupil = 'senior'): number => (c.id === w.me ? clamp(best(w, who, k), 0.05, 1.25) : c.coaching);
/** The same for the way a man plays, which is nobody's field. */
export const guidance = (w: World, c: Club, who: Pupil = 'senior'): number => (c.id === w.me ? clamp(best(w, who), 0.05, 1.25) : c.coaching);
/** How far an assistant goes by what he sees of a player every day, and not by his name, when he picks a side. */
export const trustOf = (s: Staff): number => clamp(0.1 + 0.8 * effort(s), 0.1, 0.9);
export const staffWages = (w: World): number => (w.staff ?? []).reduce((a, s) => a + (s.wage ?? 0), 0);
