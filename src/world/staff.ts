/**
 * The people who work for you: an assistant, a coach and three scouts. Each has
 * a name, a face, a way of talking and opinions of his own. `bold` and `eye`
 * change what he tells you, not only how he says it.
 */
import { gauss, int, makeRng, rand } from '../engine/rng.ts';
import { clamp } from '../engine/pitch.ts';
import { staffFace } from './faces.ts';
import { fullName, makeName, settleName, type Nation } from './names.ts';
import type { Club, World } from './types.ts';

export type Job = 'assistant' | 'coach' | 'scout';
export type Manner = 'warm' | 'blunt' | 'dry' | 'keen';
export const MANNERS: Manner[] = ['warm', 'blunt', 'dry', 'keen'];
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
  /** 0 to 1: how good he is at his job */
  eye: number;
}

/** The scouts come last and keep their order: scout 0, 1 and 2. */
const TEAM: Job[] = ['assistant', 'coach', 'scout', 'scout', 'scout'];
const round = (v: number): number => Math.round(v * 100) / 100;

/** Bring in a new staff. It has dice of its own, so the rest of the career plays out the same. */
export const staffId = (season: number, club: string, i: number): string => `s${season}-${club}-${i}`;
export function hireStaff(w: World, c: Club, season = w.season): void {
  const r = makeRng(`${w.seed}-staff-${c.id}-${season}`), taken = new Set([...Object.values(w.players).map(fullName), ...w.clubs.map((x) => x.boss.name), ...w.refs.map((x) => x.name)]);
  const mates = new Set<string>(), firsts = new Set<string>(), turn = int(r, 0, 3);
  w.staff = TEAM.map((job, i): Staff => {
    let n = { ...makeName(r, 2), name: '' };
    for (let k = 0; k < 20 && firsts.has(n.first); k++) n = { ...makeName(r, 2), name: '' };
    settleName(r, n, taken, mates); mates.add(n.last); firsts.add(n.first);
    const look = Math.floor(rand(r) * 1e9);
    return { id: staffId(season, c.id, i), job, ...n, ...staffFace(w, { ...n, look }), since: season, look, manner: MANNERS[(turn + i) % 4]!, bold: round(clamp(0.5 + gauss(r) * 0.24, 0.05, 0.95)), eye: round(clamp((job === 'scout' ? c.scouting : c.coaching) + gauss(r) * 0.12, 0.1, 0.98)) };
  });
}
/** For a career saved before anybody worked there. */
export function fillStaff(w: World): void { const c = w.clubs.find((x) => x.id === w.me); if (c && !(w.staff?.length && w.staffFaces)) hireStaff(w, c); }

const need = (w: World): Staff[] => { if (!w.staff?.length) fillStaff(w); return w.staff!; };
export const assistantOf = (w: World): Staff => need(w)[0]!;
export const coachOf = (w: World): Staff => need(w)[1]!;
export const scoutNo = (w: World, n: number): Staff => need(w).filter((s) => s.job === 'scout')[n]!;
/** Whoever wrote a message, unless he has gone. */
export const staffById = (w: World, id: string | undefined): Staff | null => w.staff?.find((s) => s.id === id) ?? null;

export const JOB_NAME: Record<Job, string> = { assistant: 'Assistant manager', coach: 'First-team coach', scout: 'Scout' };
export const ageOf = (w: World, s: Staff): number => s.age + w.season - s.since;

const TALKS: Record<Manner, string> = { warm: 'Puts an arm round people', blunt: 'Says it straight', dry: 'Never raises his voice', keen: 'Lives for match day' };
/** What you would learn about him in a month of working together. */
export function character(s: Staff): string {
  const nerve = s.job === 'scout'
    ? s.bold > 0.62 ? 'and likes a gamble on talent' : s.bold < 0.38 ? 'and only backs players he is sure of' : 'and weighs talent against risk'
    : s.bold > 0.62 ? 'and would always rather attack' : s.bold < 0.38 ? 'and likes things kept tight' : 'and has no favourite way to play';
  const eye = s.eye > 0.72 ? 'Misses very little.' : s.eye > 0.5 ? 'Knows the game well.' : s.eye > 0.32 ? 'Sound, but he can be wrong.' : 'Still learning the job.';
  return `${TALKS[s.manner]}, ${nerve}. ${eye}`;
}
