/**
 * What a file about real clubs and players holds. The file itself is private and never goes in this repository:
 * see docs/REAL.md. Nothing in this folder names anybody.
 */
import type { MindKey, Pos, SkillKey } from '../../src/engine/types.ts';
import type { Nation } from '../../src/world/names.ts';
import { groupOf, type Group } from '../../src/world/style.ts';

/** Published ratings out of a hundred, by name. */
export type Stats = Record<string, number>;
/** [league, year it began, club, one figure for each of `cols`, and 1 if every pass was counted that season] */
export type Row = [string, number, string, ...number[]];
export interface PackMan { eid: string; club: string; num: number; first: string; last: string; nation: Nation; pos: Pos[]; age: number; height: number | null; ovr: number; foot: 1 | -1; weak: number; flair: number; styles: string[]; stats: Stats | null; face: string | null; seasons: Row[] }
export interface PackClub { key: string; id: string; name: string; short: string; nick: string; ground: string; seats: number; colours: [string, string]; div: 0 | 1; rep: number; cash: number; boss: string; school: string; form: string }
export interface Pack { cols: string[]; clubs: PackClub[]; men: PackMan[]; pool: Array<{ ovr: number; ea: string; stats: Stats }>; /** clubs outside the two divisions, by number */ teams: Record<string, string>; /** the number of each club of ours */ ours: Record<string, string>; history: History }
/** Last season as it really ended. */
export interface History { leagues: [string, string]; cup: string; champion: string; second: string; cupWinner: string; up: string[]; down: string[]; scorer: [string, string, number]; player: [string, string, number]; /** [club, division, place, points] */ tables: Array<[string, 0 | 1, number, number]>; below: string[]; abroad: Record<string, string[]> }

export const PLACES: Record<string, Pos> = { GK: 'GK', CB: 'CB', LB: 'LB', LWB: 'LB', RB: 'RB', RWB: 'RB', CDM: 'DM', CM: 'CM', CAM: 'AM', LM: 'LM', RM: 'RM', LW: 'LW', RW: 'RW', ST: 'ST', CF: 'ST' };
export const GROUPS = [...new Set(Object.values(PLACES).map(groupOf))];
/** Which published ratings speak for each of our skills. */
export const SKILL: Record<SkillKey, (s: Stats, g: Group) => number> = {
  pace: (s) => s.sprintSpeed!, accel: (s) => s.acceleration!, agility: (s) => 0.6 * s.agility! + 0.4 * s.balance!, strength: (s) => s.strength!, stamina: (s) => s.stamina!, jumping: (s) => s.jumping!,
  passing: (s) => 0.65 * s.shortPassing! + 0.35 * s.longPassing!, technique: (s) => 0.8 * s.ballControl! + 0.2 * s.curve!, dribbling: (s) => s.dribbling!, finishing: (s) => 0.8 * s.finishing! + 0.2 * s.volleys!, longShots: (s) => 0.65 * s.longShots! + 0.35 * s.shotPower!,
  crossing: (s) => s.crossing!, heading: (s) => s.headingAccuracy!, tackling: (s) => (s.standingTackle! + s.slidingTackle!) / 2, marking: (s) => s.defensiveAwareness!, vision: (s) => s.vision!,
  anticipation: (s, g) => 0.5 * s.reactions! + 0.5 * (g === 'GK' ? s.gkPositioning! : g === 'ST' || g === 'W' || g === 'AM' ? s.positioning! : s.interceptions!), positioning: (s, g) => (g === 'GK' ? s.gkPositioning! : 0.6 * s.interceptions! + 0.4 * s.defensiveAwareness!), concentration: (s) => 0.5 * s.reactions! + 0.5 * s.composure!,
  reflexes: (s) => s.gkReflexes!, handling: (s) => s.gkHandling!, command: (s) => 0.6 * s.gkPositioning! + 0.4 * s.jumping!, oneOnOne: (s) => s.gkDiving!, kicking: (s) => s.gkKicking!,
};
/** And for what sort of man he is. Where nothing published says, he is left near the middle. */
export const MIND: Partial<Record<MindKey, (s: Stats) => number>> = { aggression: (s) => s.aggression!, composure: (s) => s.composure!, nerve: (s) => 0.5 * s.composure! + 0.5 * s.penalties!, creativity: (s) => 0.7 * s.vision! + 0.3 * s.curve!, dribble: (s) => s.dribbling!, workRate: (s) => 0.6 * s.stamina! + 0.4 * s.aggression!, directness: (s) => s.sprintSpeed! };
export const STYLES: Record<string, Partial<Record<MindKey, number>>> = { Trickster: { dribble: 0.1, risk: 0.05 }, Rapid: { directness: 0.08, dribble: 0.06 }, Technical: { dribble: 0.08 }, 'Quick Step': { directness: 0.08 }, 'Incisive Pass': { creativity: 0.1, risk: 0.06 }, Inventive: { creativity: 0.08, risk: 0.06 }, 'Tiki Taka': { tempo: 0.1, risk: -0.06 }, 'Long Ball Pass': { directness: 0.05, risk: 0.05 }, Relentless: { workRate: 0.12 }, Bruiser: { aggression: 0.08 }, Enforcer: { aggression: 0.08 }, 'Power Shot': { ego: 0.1 }, 'Finesse Shot': { ego: 0.06 }, 'Low Driven Shot': { ego: 0.06 }, 'Press Proven': { composure: 0.08, tempo: -0.05 } };
/** One published point is worth this much. 86, the best sides' average, is what the best side here is worth. */
export const levelOfPoint = (ovr: number): number => 0.712 + 0.0068 * (ovr - 86);
/** Our season for the year one began: careers begin in season 1, in 2026. */
export const seasonIn = (year: number): number => year - 2025;
