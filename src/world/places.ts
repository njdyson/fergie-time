/**
 * Where a man is at home.
 *
 * Nobody is given a position for life. Every match makes him a little more at
 * home where he played it, and whatever that job shares with another comes with
 * it. What he no longer does slips away, slowly, as far as his new job keeps it
 * alive. Do it long enough and people start to call him something else.
 */
import { clamp } from '../engine/pitch.ts';
import { ALL_POS, atHome, carriesOver } from '../engine/roles.ts';
import type { Feel, Pos, Slot } from '../engine/types.ts';
import { story } from './market.ts';
import { news } from './news.ts';
import type { Player } from './player.ts';
import { coachOf } from './staff.ts';
import type { World } from './types.ts';

/** How much of what he still has to learn about a job ninety minutes teach him, and how much of what he is not using they cost him. */
const LEARN = 0.03, FADE = 0.005;
/** At home enough to be known for it, and no longer so. To be known for it first he has to be all but born to it. */
export const SECOND = 0.92, GONE = 0.86, FIRST = 0.97;

const r4 = (v: number): number => Math.round(v * 1e4) / 1e4;
/** The young pick it up quicker. */
const quick = (age: number): number => clamp(1.25 - (age - 18) * 0.035, 0.7, 1.25);

export interface Changed { gained: Pos[]; lost: Pos[]; main: Pos | null }

/** What a match does to where he is at home. Says what he is known as now, if that has changed. */
export function playThere(p: Player, places: Feel): Changed | null {
  const f = {} as Record<Pos, number>;
  for (const x of ALL_POS) f[x] = atHome(p, x);
  for (const [pos, mins] of Object.entries(places) as Array<[Pos, number]>) {
    const n = Math.min(1.35, mins / 90);
    f[pos] += (1 - f[pos]) * (1 - Math.pow(1 - LEARN * quick(p.age), n));
    for (const x of ALL_POS) {
      if (x === pos) continue;
      let kept = 0;
      for (const y of ALL_POS) if (y !== x) kept = Math.max(kept, f[y] * carriesOver(y, x));
      f[x] = f[x] <= kept ? kept : f[x] + (kept - f[x]) * (1 - Math.pow(1 - FADE, n));
    }
  }
  for (const x of ALL_POS) f[x] = r4(f[x]);
  p.feel = f;
  const was = p.pos, top = was[0]!;
  const known = ALL_POS.filter((x) => (was.includes(x) ? f[x] >= GONE : f[x] >= SECOND));
  let main = top;
  for (const x of known) if (f[x] >= FIRST && f[x] > f[top] + 0.02 && (main === top || f[x] > f[main])) main = x;
  const now = [main, ...known.filter((x) => x !== main).sort((a, b) => f[b] - f[a])];
  const out: Changed = { gained: now.filter((x) => !was.includes(x)), lost: was.filter((x) => !now.includes(x)), main: main === top ? null : main };
  p.pos = now;
  return out.gained.length || out.lost.length || out.main ? out : null;
}

// ── On the training ground ──────────────────────────────────────────────────

/** What he trains as: the position he was asked to learn, or else his own. */
export const trainsAs = (p: Player): Pos => p.learning ?? p.pos[0]!;
/** Positions he could be asked to learn: all he is not born to already. */
export const toLearn = (p: Player): Pos[] => (p.pos[0] === 'GK' ? [] : ALL_POS.filter((x) => x !== 'GK' && atHome(p, x) < FIRST));
/** The place in a practice match that is most like a position. Practice sides line up 4-4-2, so a winger learns his job from wide midfield. */
export function placeFor(pos: Pos, slots: readonly Slot[]): Pos | null {
  let best: Pos | null = null, v = 0.65;
  for (const s of slots) { const x = carriesOver(s.pos, pos); if (x > v) { v = x; best = s.pos; } }
  return best;
}
/** A minute of a practice match is worth this much of a real one, and a day of drills in his new job this many minutes. */
export const PRACTICE = 1, DRILLED = 5;
/** The most a week's training can teach, in minutes of a match: playing there comes first. */
const MOST = 40;
export const trainThere = (p: Player, mins: number): Changed | null => {
  if (!p.learning || mins <= 0) return null;
  const c = playThere(p, { [p.learning]: Math.min(MOST, mins) });
  if (atHome(p, p.learning) >= FIRST) p.learning = null;
  return c;
};

/** He has played somewhere long enough for people to notice. */
export function nowKnown(w: World, p: Player, k: Changed): void {
  const now = k.main ?? k.gained[0];
  if (!now) return;
  news(w, 'coach', k.main ? `${p.last} is ${aJob(now)} now` : `${p.last} can play as ${aJob(now)}`, k.main ? 'He has done that job so long that it has become his best position.' : 'He has done that job enough to feel at home in it. It is his second position now.', { player: p.id, from: coachOf(w).id });
  story(w, p, k.main ? `Became ${aJob(now)}` : `Learned to play as ${aJob(now)}`);
}

/** In a word, how he feels about playing there. */
export function comfort(p: Player, pos: Pos): { word: string; tone: 'good' | '' | 'warn'; v: number } {
  const v = atHome(p, pos);
  return { v, ...(v >= SECOND ? { word: 'At home', tone: 'good' as const } : v >= 0.8 ? { word: 'Nearly there', tone: '' as const } : v >= 0.5 ? { word: 'Finding his way', tone: '' as const } : { word: 'Out of position', tone: 'warn' as const }) };
}
const NAMES: Record<Pos, string> = { GK: 'goalkeeper', CB: 'centre back', LB: 'left back', RB: 'right back', DM: 'holding midfielder', CM: 'central midfielder', AM: 'attacking midfielder', LM: 'left midfielder', RM: 'right midfielder', LW: 'left winger', RW: 'right winger', ST: 'striker' };
export const jobName = (pos: Pos): string => NAMES[pos][0]!.toUpperCase() + NAMES[pos].slice(1);
/** With its article: a striker, an attacking midfielder. */
export const aJob = (pos: Pos): string => `${pos === 'AM' ? 'an' : 'a'} ${NAMES[pos]}`;
