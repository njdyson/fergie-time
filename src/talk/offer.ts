/**
 * A change one of the staff would make. He only ever offers it: nothing happens until the manager presses the button,
 * and it is looked at again at that moment, because a match moves on while two people talk.
 */
import type { CornerPlan, Focus, Pos, RoleId, Tactic } from '../engine/types.ts';
import { atHome, ROLES, ROLES_FOR } from '../engine/roles.ts';
import { standing } from '../match/standing.ts';
import { clubOf, available, planFor } from '../world/brains.ts';
import { CORNERS, FOCUS, LEVERS } from '../world/levers.ts';
import { DIALS, type Dial } from '../world/numbers.ts';
import type { World } from '../world/types.ts';
import { benchNow, type Now } from './now.ts';

export interface Offer {
  name: string;
  /** who makes way, and for whom. Before a match the two change places. */
  players: Array<{ off: string; on: string }>;
  dials: Partial<Record<Dial, number>>;
  focus?: Focus; corners?: CornerPlan; offsideTrap?: boolean; wasteTime?: boolean;
  /** what a man is asked to do, by who will be playing there once the changes are made */
  roles: Array<{ who: string; role: RoleId }>;
}

/** Who stands where, in the order of the positions, and the tactics they play to. Null for a man sent off. */
export function sideNow(n: Now): { ids: Array<string | null>; t: Tactic } {
  const c = clubOf(n.w, n.w.me), l = n.live;
  if (!l) return { ids: [...c.xi], t: { ...((n.f && planFor(n.w, n.f)?.tactic) || c.tactic), slots: c.tactic.slots, name: c.tactic.name } };
  const sheet = l.side === 0 ? l.setup.home : l.setup.away;
  return { ids: l.sample ? standing(l.sample, l.side).map((m) => m?.id ?? null) : sheet.xi.map((q) => q.id), t: l.plan };
}
const nameOf = (w: World, id: string): string => w.players[id]?.last ?? 'he';
const after = (n: Now, o: Offer): Array<string | null> => o.players.reduce<Array<string | null>>((xs, p) => xs.map((id) => (id === p.off ? p.on : id === p.on ? p.off : id)), sideNow(n).ids);
/** Does it touch how we play, and not only who does? */
const style = (o: Offer): boolean => Object.keys(o.dials).length > 0 || o.focus !== undefined || o.corners !== undefined || o.offsideTrap !== undefined || o.wasteTime !== undefined;

/** Why it cannot be done, or null if it can. */
export function wrong(n: Now, o: Offer): string | null {
  const { w, live: l } = n, c = clubOf(w, w.me), { ids } = sideNow(n), called = (id: string): string => nameOf(w, id);
  if (l?.stage === 'full') return 'The match is over.';
  if (l && !l.sample) return 'The match has not got going yet.';
  if (!o.players.length && !o.roles.length && !style(o)) return 'There is nothing in it to change.';
  const all = o.players.flatMap((p) => [p.off, p.on]);
  if (new Set(all).size !== all.length) return 'The same player is in it twice.';
  if (l && o.players.length > l.left) return l.left ? `We can only make ${l.left} more.` : 'We have made all our changes.';
  const bench = l ? benchNow(l) : null;
  for (const p of o.players) {
    if (!ids.includes(p.off)) return `${called(p.off)} is not on the pitch.`;
    if (l?.asked.some((x) => x.out === p.off)) return `${called(p.off)} is already coming off.`;
    if (bench) { if (!bench.includes(p.on)) return `${called(p.on)} cannot come on.`; continue; }
    if (ids.includes(p.on)) return `${called(p.on)} is already in the side.`;
    if (!c.squad.includes(p.on)) return `${called(p.on)} does not play for us.`;
    const q = w.players[p.on]!;
    if (!available(q)) return `${called(p.on)} is ${q.injury > 0 ? 'injured' : 'banned'}.`;
  }
  const then = after(n, o), { t } = sideNow(n);
  for (const r of o.roles) {
    const i = then.indexOf(r.who);
    if (i < 0) return `${called(r.who)} would not be on the pitch.`;
    const pos: Pos = t.slots[i]!.pos;
    if (!ROLES_FOR[pos].includes(r.role)) return `Nobody can be asked to play as ${ROLES[r.role].name.toLowerCase()} at ${pos}. There he can be: ${ROLES_FOR[pos].map((x) => ROLES[x].name).join(', ')}.`;
  }
  if (!n.f && style(o)) return 'There is no match coming up to change it for.';
  return null;
}

/** What it comes to, line by line, in the words used everywhere else. */
export function terms(n: Now, o: Offer): string[] {
  const { ids, t } = sideNow(n), lost = (p: { off: string; on: string }): boolean => { const q = n.w.players[p.on], s = t.slots[ids.indexOf(p.off)]; return !!q && !!s && atHome(q, s.pos) < 0.5; };
  const out = o.players.map((p) => `${nameOf(n.w, p.on)} ${n.live ? 'on' : 'in'} for ${nameOf(n.w, p.off)}${lost(p) ? ', out of position' : ''}`), word = <T,>(xs: Array<[T, string]>, k: T): string => xs.find((x) => x[0] === k)![1];
  for (const r of o.roles) out.push(`${nameOf(n.w, r.who)} to play as ${ROLES[r.role].name.toLowerCase()}`);
  for (const k of DIALS) { const v = o.dials[k], l = LEVERS.find((x) => x.k === k)!, was = Math.round(t[k] * 100); if (v !== undefined) out.push(`${l.name}: ${was === Math.round(v * 100) ? 'stays at' : `from ${was} to`} ${Math.round(v * 100)}`); }
  if (o.focus !== undefined) out.push(`Attack down: ${word(FOCUS, o.focus).toLowerCase()}`);
  if (o.corners !== undefined) out.push(`Corners: ${word(CORNERS, o.corners).toLowerCase()}`);
  if (o.offsideTrap !== undefined) out.push(o.offsideTrap ? 'Play the offside trap' : 'Stop playing the offside trap');
  if (o.wasteTime !== undefined) out.push(o.wasteTime ? 'Waste time' : 'Stop wasting time');
  return out;
}

/** The tactics once it is done. Anything it does not mention stays as it is now, even if that was changed since he spoke. */
export function tacticAfter(n: Now, o: Offer): Tactic | null {
  if (!style(o) && !o.roles.length) return null;
  const then = after(n, o), t = structuredClone(sideNow(n).t);
  Object.assign(t, o.dials);
  if (o.focus !== undefined) t.focus = o.focus;
  if (o.corners !== undefined) t.corners = o.corners;
  if (o.offsideTrap !== undefined) t.offsideTrap = o.offsideTrap;
  if (o.wasteTime !== undefined) t.wasteTime = o.wasteTime;
  for (const r of o.roles) t.slots[then.indexOf(r.who)]!.role = r.role;
  return t;
}
/** Before a match: the men and what they are asked to do change for good, how we play only for the day. */
export const onlyToday = (n: Now, o: Offer): boolean => !n.live && style(o);
