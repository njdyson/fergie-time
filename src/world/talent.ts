/**
 * Looking for good young players. A scout on talent goes to a few matches each round, at clubs picked by
 * chance, and keeps a note of every young player he sees get a game. The ones he likes go on a list.
 *
 * What he says about how far a lad could go is a hunch, never a figure. It is as good as his eye, and gets
 * better the more often he sees him. What he says about a lad's game comes from matches alone, like any
 * other scout's report. While he is on an assignment he looks for nobody else.
 */
import { makeRng, rand } from '../engine/rng.ts';
import { clubOf, levelOf, squadOf } from './brains.ts';
import { refuses } from './market.ts';
import { news } from './news.ts';
import { lot, opinion, type Player } from './player.ts';
import { inBrief, inLimits, judged, onJob } from './scouting.ts';
import { scoutsOf, staffById, type Staff } from './staff.ts';
import type { World } from './types.ts';

/** Times he has been seen, by whom last, and whether I have been told about him. */
export interface Spotted { n: number; by: string; told?: boolean }
/** Old enough to play and young enough to get a lot better. */
export const PROSPECT = 21;
/** Names on the list, minutes he has to play to be noticed, and how well a scout knows him from seeing him play. */
const MOST = 8, ENOUGH = 20, KNOWS = 0.5;
/** Matches one scout gets to in a round. */
export const trips = (eye: number): number => 2 + Math.round(2 * eye);

/** Those looking for young players at the moment. */
export const onTalent = (w: World): Staff[] => scoutsOf(w).filter((s, n) => s.duty === 'talent' && !onJob(w, n));

/** How far he thinks the lad will go beside our side now. He is further out about one he has only seen once. */
const reckons = (s: Staff, p: Player, n: number, ours: number): number => p.ceiling + (lot(p, `hunch${s.id}`) - 0.5) * (0.05 + 0.2 * (1 - s.eye)) * (0.9 + 0.6 / n) - ours;
const SPECIAL = 0.09, USEFUL = 0.03;

export interface Prospect { p: Player; by: Staff; special: boolean; n: number }
/** The ones he would bring up, best first. Nobody who would not come, or whom we could not pay for. */
export function prospects(w: World): Prospect[] {
  if (!w.me) return [];
  const me = clubOf(w, w.me), mine = new Set(me.squad), ours = levelOf(w, me);
  return Object.entries(w.spotted ?? {}).flatMap(([id, x]) => {
    const p = w.players[id], by = staffById(w, x.by);
    if (!p || !by || p.age > PROSPECT || mine.has(id)) return [];
    const d = reckons(by, p, x.n, ours);
    // a cautious scout wants to see that he can play already
    return d > USEFUL && inLimits(w, p, {}) && !refuses(w, p, me) ? [{ p, by, special: d > SPECIAL, n: x.n, v: d + 0.5 * (1 - by.bold) * (opinion(p) - ours) }] : [];
  }).sort((a, b) => Number(b.special) - Number(a.special) || b.v - a.v || (a.p.id < b.p.id ? -1 : 1)).slice(0, MOST).map(({ v: _, ...x }) => x);
}
/** Why he likes him: the hunch, then what he has seen. */
export function onProspect(w: World, x: Prospect): string[] {
  const seen = inBrief(judged(w, x.p));
  return [x.special ? 'I think he could be something special.' : 'I can see him in our side in a few years.', seen, ...(x.n < 2 && !seen.startsWith('I have not seen enough') ? ['I want to see him again before I am sure.'] : [])];
}

/** A round has been played. Each of them was at some of the matches. Called before the day moves on, with the minutes everybody played. */
export function talentWeek(w: World, mins: Map<string, number>): void {
  const games = w.fixtures.filter((f) => f.md === w.md && f.score && f.home !== w.me && f.away !== w.me), on = onTalent(w);
  // who has gone, grown up or joined us, and what a scout who has left had noted
  const mine = new Set(clubOf(w, w.me).squad), all = (w.spotted = Object.fromEntries(Object.entries(w.spotted ?? {}).filter(([id, x]) => w.players[id] && w.players[id].age <= PROSPECT && !mine.has(id) && staffById(w, x.by))));
  for (const s of on) {
    const r = makeRng(`${w.seed}|talent|${w.season}|${w.md}|${s.id}`);
    for (const f of games.map((g) => ({ g, v: rand(r) })).sort((a, b) => a.v - b.v).slice(0, trips(s.eye)).map((x) => x.g)) for (const c of [f.home, f.away]) for (const p of squadOf(w, clubOf(w, c))) {
      if (p.age > PROSPECT || (mins.get(p.id) ?? 0) < ENOUGH) continue;
      const had = all[p.id];
      all[p.id] = { ...had, n: (had?.n ?? 0) + 1, by: s.id };
      p.known = Math.max(p.known, Math.min(KNOWS, Math.round((p.known + 0.08) * 1000) / 1000));
    }
  }
  // one he cannot keep to himself
  const x = on.length ? prospects(w).find((q) => q.special && q.n > 1 && !all[q.p.id]!.told) : undefined;
  if (!x) return;
  all[x.p.id]!.told = true;
  news(w, 'coach', `One to watch: ${x.p.first} ${x.p.last}`, `${onProspect(w, x).join(' ')} He is on my list under Scouts in the transfer market.`, { player: x.p.id, from: x.by.id });
}
