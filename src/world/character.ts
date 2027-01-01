/**
 * What a player is like, what he remembers, and how that leaves him feeling.
 *
 * His traits are fixed and hidden. Two of them, temper and pride, are the same ones he plays with, so a man who rages
 * about being left out is the man who loses his head in a match. Nothing here says how he feels: that is only the sum
 * of what he remembers, and each thing that happens means more to one man than to another. See docs/MINDS.md.
 */
import { clamp } from '../engine/pitch.ts';
import { lot, type Player } from './player.ts';

export const TRAITS = ['temper', 'ego', 'patience', 'loyalty', 'ambition', 'warmth', 'lead', 'open'] as const;
export type Trait = (typeof TRAITS)[number];
/** The word for a man with little of it, and with a lot. */
const WORD: Record<Trait, [string, string]> = {
  temper: ['calm', 'fiery'], ego: ['selfless', 'proud'], patience: ['impatient', 'patient'], loyalty: ['restless', 'loyal'],
  ambition: ['easily contented', 'ambitious'], warmth: ['a loner', 'kind'], lead: ['quiet', 'a leader'], open: ['set in his ways', 'curious'],
};
/** -1..1, and 0 is an ordinary man. */
export const lean = (p: Player, t: Trait): number => (t === 'temper' || t === 'ego' ? clamp((p.mind[t] - 0.5) * 3.2, -1, 1) : lot(p, t) * 2 - 1);
/** What anybody would say of him once they knew him, strongest first: two to four words. */
export function traitsOf(p: Player): Array<{ t: Trait; word: string; v: number }> {
  const all = TRAITS.map((t) => ({ t, v: lean(p, t), word: WORD[t][lean(p, t) > 0 ? 1 : 0] })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
  return all.filter((x, i) => i < 2 || (i < 4 && Math.abs(x.v) > 0.4));
}

/** What a thing is about: the manager, his part in the side, or the club. */
export type About = 'boss' | 'role' | 'club';
export type Happening = 'left' | 'frozen' | 'place' | 'early' | 'back' | 'fit' | 'debut' | 'first' | 'hat' | 'star' | 'red' | 'losing' | 'winning' | 'trophy' | 'up' | 'down' | 'deal' | 'waiting' | 'listed' | 'blocked' | 'rival' | 'friend';
/** `v` is how he took it, -1..1. `x` is a name or a match, and `n` how many times running. */
export interface Memory { k: Happening; s: number; md: number; v: number; x?: string; n?: number }
/** `was` is his part in the last matches, newest last; `shown` is how much of each trait we have seen. */
export interface Inner { mem: Memory[]; was: string; shown: Partial<Record<Trait, number>> }

interface Meaning { about: About; base: number; by: Partial<Record<Trait, number>>; /** matchdays until half of it has faded */ half: number }
export const MEANS: Record<Happening, Meaning> = {
  left: { about: 'boss', base: -0.35, by: { ego: -0.2, patience: 0.22, temper: -0.12 }, half: 5 },
  frozen: { about: 'role', base: -0.4, by: { ambition: -0.2, patience: 0.25 }, half: 8 },
  place: { about: 'role', base: -0.12, by: { open: 0.35, ego: -0.22, patience: 0.1 }, half: 6 },
  early: { about: 'boss', base: -0.15, by: { temper: -0.15, ego: -0.15 }, half: 3 },
  back: { about: 'boss', base: 0.35, by: { warmth: 0.1, ambition: 0.1 }, half: 6 },
  fit: { about: 'club', base: 0.35, by: { loyalty: 0.12 }, half: 6 },
  debut: { about: 'boss', base: 0.55, by: { ambition: 0.12 }, half: 24 },
  first: { about: 'role', base: 0.4, by: { ego: 0.1 }, half: 10 },
  hat: { about: 'role', base: 0.45, by: { ego: 0.12 }, half: 8 },
  star: { about: 'role', base: 0.25, by: { ego: 0.1 }, half: 4 },
  red: { about: 'club', base: -0.2, by: { warmth: -0.12, temper: 0.1 }, half: 4 },
  losing: { about: 'club', base: -0.25, by: { ambition: -0.15, patience: 0.15, loyalty: 0.08 }, half: 5 },
  winning: { about: 'club', base: 0.28, by: { ambition: 0.08 }, half: 5 },
  trophy: { about: 'club', base: 0.8, by: { ambition: 0.12 }, half: 40 },
  up: { about: 'club', base: 0.6, by: { ambition: 0.15 }, half: 30 },
  down: { about: 'club', base: -0.45, by: { ambition: -0.25, loyalty: 0.25 }, half: 20 },
  deal: { about: 'boss', base: 0.45, by: { loyalty: 0.15 }, half: 16 },
  waiting: { about: 'boss', base: -0.35, by: { patience: 0.2, ego: -0.12 }, half: 12 },
  listed: { about: 'boss', base: -0.45, by: { loyalty: -0.25, ego: -0.1, ambition: 0.2 }, half: 12 },
  blocked: { about: 'boss', base: -0.25, by: { ambition: -0.3, loyalty: 0.3 }, half: 14 },
  rival: { about: 'role', base: -0.2, by: { patience: 0.15, ego: -0.15, open: 0.12 }, half: 8 },
  friend: { about: 'club', base: -0.35, by: { warmth: -0.25, loyalty: -0.08 }, half: 12 },
};
/** How he takes it. `much` is how big a thing it was, 1 the usual. Good news never turns bad for anybody, and a blow that hardly lands is nothing. */
export function takes(p: Player, k: Happening, much = 1): number {
  const m = MEANS[k];
  let v = m.base;
  for (const t in m.by) v += m.by[t as Trait]! * lean(p, t as Trait);
  // only some things can go either way
  if (k !== 'place' && k !== 'blocked' && k !== 'rival') v = m.base > 0 ? Math.max(0.05, v) : Math.min(-0.02, v);
  return Math.round(clamp(v * much, -1, 1) * 100) / 100;
}

/** Matchdays in a season, near enough, to tell how long ago something was. */
const YEAR = 36;
const ago = (m: Memory, now: { season: number; md: number }): number => Math.max(0, (now.season - m.s) * YEAR + now.md - m.md);
/** What is left of it by now. A kind man forgives sooner. */
export const weight = (p: Player, m: Memory, now: { season: number; md: number }): number => m.v * 0.5 ** (ago(m, now) / (MEANS[m.k].half * (m.v < 0 ? 1 - 0.35 * lean(p, 'warmth') : 1)));
/** How he feels about the manager, his part and the club, each -1..1. */
export function feelings(p: Player, now: { season: number; md: number }): Record<About, number> {
  const f = { boss: 0, role: 0, club: 0 };
  for (const m of p.inner?.mem ?? []) f[MEANS[m.k].about] += weight(p, m, now);
  for (const a in f) f[a as About] = Math.tanh(f[a as About]);
  return f;
}
export const allInAll = (f: Record<About, number>): number => 0.45 * f.boss + 0.35 * f.role + 0.2 * f.club;
/** What he would bring up, strongest first. */
export const onHisMind = (p: Player, now: { season: number; md: number }): Memory[] => (p.inner?.mem ?? []).map((m) => ({ m, w: Math.abs(weight(p, m, now)) })).filter((x) => x.w >= 0.08).sort((a, b) => b.w - a.w).map((x) => x.m);

/** What a man still angry adds to his tackling for one match. It takes something fresh, and a temper. */
export const ANGRIEST = 0.1;
export function anger(p: Player, now: { season: number; md: number }): number {
  let a = 0;
  for (const m of p.inner?.mem ?? []) if (m.v < 0 && MEANS[m.k].about !== 'club' && ago(m, now) <= 2) a -= m.v;
  return ANGRIEST * Math.min(1, a) * clamp(0.5 + 0.5 * lean(p, 'temper'), 0, 1);
}

/** Which of his traits we have got to know. */
export const learned = (p: Player): Array<{ t: Trait; word: string; v: number }> => traitsOf(p).filter((x) => (p.inner?.shown[x.t] ?? 0) >= 1);
