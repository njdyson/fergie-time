/**
 * What people think of a player, which is not what he is.
 *
 * Nobody in the game is shown a rating. Prices, wages and gossip go by the size
 * of his club and the season he has just had, so a good player after a poor year
 * goes cheap, and a lucky one goes for more than he is worth.
 */
import { clamp } from '../engine/pitch.ts';
import type { SkillKey, Skills } from '../engine/types.ts';
import { asSeen, lot, opinion, price, rate, SKILL_KEYS, talk, typical, wageFor, type Player } from './player.ts';
import { levelFor } from './clubs.ts';
import { groupOf } from './style.ts';
import { scoresOf, type Broad } from './numbers.ts';
import type { Club, World } from './types.ts';

/** What people remember of a season: goals and assists, or clean sheets for those who keep them. */
function output(p: Player, season: number): { apps: number; v: number } {
  let apps = 0, goals = 0, clean = 0;
  for (const l of p.lines) if (l.season === season) { apps += l.apps; goals += l.goals + 0.7 * l.assists; clean += l.cleanSheets; }
  const g = groupOf(p.pos[0]!), a = goals / Math.max(1, apps), s = clean / Math.max(1, apps);
  return { apps, v: g === 'GK' ? s : g === 'CB' || g === 'FB' || g === 'DM' ? s + 0.5 * a : g === 'CM' ? a + 0.3 * s : a };
}
/** How his season looked beside men in his position and division, in standard deviations. Hardly playing counts against him. */
function seasonsOf(w: World, season: number, enough: number): Map<string, number> {
  const out = new Map<string, number>(), by = new Map<string, Array<{ id: string; v: number }>>();
  for (const c of w.clubs) for (const id of c.squad) {
    const p = w.players[id]; if (!p) continue;
    const o = output(p, season), k = `${groupOf(p.pos[0]!)}${c.div}`;
    if (o.apps < enough) out.set(id, -0.7); else by.set(k, [...(by.get(k) ?? []), { id, v: o.v }]);
  }
  for (const men of by.values()) {
    const m = men.reduce((a, x) => a + x.v, 0) / men.length, sd = Math.sqrt(men.reduce((a, x) => a + (x.v - m) ** 2, 0) / men.length) || 1;
    for (const x of men) out.set(x.id, clamp((x.v - m) / sd, -2, 2.5));
  }
  return out;
}
/** Before the first season there is no last one, so people have a story about him instead. */
const before = (p: Player, c: Club): number => clamp((lot(p, 'yr1') + lot(p, 'yr2') + lot(p, 'yr3') - 1.5) * 1.6 + 6 * (rate(p) - levelFor(c.rep)), -1.5, 2);
const wordOn = (p: Player, c: Club, z: number): number => 0.018 + 0.2 * (rate(p) + talk(p)) + 0.8 * (levelFor(c.rep) + 0.05 * z) - Math.max(0, 24 - p.age) * 0.011 * (z > -0.7 ? 0.3 : 1);

/** Everybody gets a name for himself on the day a career begins, or when one from before this was kept is opened. */
export function firstWord(w: World, wages = false): void {
  const last = w.past.length ? seasonsOf(w, w.season - 1, 10) : null;
  for (const c of w.clubs) for (const id of c.squad) { const p = w.players[id]; if (!p) continue; p.fame = wordOn(p, c, last ? last.get(id) ?? -0.7 : before(p, c)); price(p); if (wages) p.wage = wageFor(p); }
}
/** The summer: the season just gone is most of what anybody talks about. Call it before the ages go up. */
export function wordOfSeason(w: World, season: number): void {
  const z = seasonsOf(w, season, 10);
  for (const c of w.clubs) for (const id of c.squad) { const p = w.players[id]; if (p) p.fame = 0.3 * opinion(p) + 0.7 * wordOn(p, c, z.get(id) ?? -0.7); }
}
/** Now and then during a season, as this one takes over from the last. */
export function wordOfMonth(w: World): void {
  const k = clamp(w.md / 28, 0, 1), now = seasonsOf(w, w.season, Math.max(2, 0.3 * w.md)), last = w.past.length ? seasonsOf(w, w.season - 1, 10) : null;
  for (const c of w.clubs) for (const id of c.squad) {
    const p = w.players[id]; if (!p) continue;
    const z = k * (now.get(id) ?? -0.7) + (1 - k) * (last ? last.get(id) ?? -0.7 : before(p, c));
    p.fame = opinion(p) + 0.3 * (wordOn(p, c, z) - opinion(p));
    price(p);
  }
}

/** A man from a club outside the two divisions: how last season looked beside men in his position here. */
export function famedAway(w: World, p: Player, rep: number): number {
  const g = groupOf(p.pos[0]!), last = w.season - 1, his = output(p, last), vs = w.clubs.flatMap((c) => c.squad.flatMap((id) => { const q = w.players[id]; if (!q || groupOf(q.pos[0]!) !== g) return []; const o = output(q, last); return o.apps < 10 ? [] : [o.v]; }));
  const m = vs.reduce((a, v) => a + v, 0) / Math.max(1, vs.length), sd = Math.sqrt(vs.reduce((a, v) => a + (v - m) ** 2, 0) / Math.max(1, vs.length)) || 1;
  const z = his.apps < 10 || vs.length < 5 ? -0.7 : clamp((his.v - m) / sd, -2, 2.5);
  return 0.018 + 0.2 * (rate(p) + talk(p)) + 0.8 * (levelFor(rep) + 0.05 * z) - Math.max(0, 24 - p.age) * 0.011 * (z > -0.7 ? 0.3 : 1);
}

const TELLS: Record<Broad, SkillKey[]> = {
  att: ['finishing', 'dribbling', 'technique', 'longShots', 'anticipation'], pas: ['passing', 'vision', 'crossing', 'technique'], def: ['tackling', 'marking', 'positioning', 'heading', 'anticipation'],
  phy: ['pace', 'accel', 'stamina', 'agility'], gk: ['reflexes', 'handling', 'oneOnOne', 'command'],
};
/**
 * Him as our staff would picture him, for anything they work out on our behalf:
 * his name in the game and his figures, and for our own men what they see every
 * day on the training ground as well. They are good at this, not perfect. `trust`
 * is how far they go by what they see and not by his name.
 */
export function asJudged(w: World, p: Player, trust = 0.5): Player {
  const s: Skills = typical(p.pos[0]!, opinion(p)), sc = scoresOf(w, p.id);
  if (sc) for (const [k, v] of Object.entries(sc.at) as Array<[Broad, number]>) for (const key of TELLS[k]) s[key] += 0.22 * (v / 100 - 0.5) * (sc.mins / (sc.mins + 900));
  const mine = w.clubs.find((c) => c.id === w.me)?.squad.includes(p.id) ? asSeen(p).skills : null;
  for (const k of SKILL_KEYS) s[k] = clamp(mine ? (1 - trust) * s[k] + trust * mine[k] : s[k], 0.02, 0.98);
  return { ...p, skills: s };
}
/** What stands out about him for his position, once we have watched him enough to say. Words only. */
export function standsOut(p: Player): { good: SkillKey[]; poor: SkillKey[] } {
  if (p.known < 0.5) return { good: [], poor: [] };
  const q = asSeen(p), usual = typical(p.pos[0]!, rate(q)), keeper = new Set<SkillKey>(['reflexes', 'handling', 'command', 'oneOnOne', 'kicking']);
  const by = SKILL_KEYS.filter((k) => p.pos[0] === 'GK' ? keeper.has(k) || ['agility', 'concentration', 'passing'].includes(k) : !keeper.has(k)).map((k) => ({ k, d: q.skills[k] - usual[k] })).sort((a, b) => b.d - a.d);
  return { good: by.filter((x) => x.d > 0.05).slice(0, 2).map((x) => x.k), poor: p.known < 0.7 ? [] : by.reverse().filter((x) => x.d < -0.05).slice(0, 1).map((x) => x.k) };
}
