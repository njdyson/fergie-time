/**
 * Men from outside the two divisions, and the clubs there. Every week a few are put up for sale
 * by clubs abroad or below us, and a few are out of contract, and those clubs bid for ours in turn.
 * The clubs are only names (elsewhere.ts), so a man is thought up when he comes on to the market,
 * with seasons behind him (past.ts), and is gone again when nobody has signed him.
 */
import { chance, gauss, int, pick, rand, type Rng } from '../engine/rng.ts';
import type { Pos } from '../engine/types.ts';
import { christen } from './academy.ts';
import { clubOf } from './brains.ts';
import { levelFor } from './clubs.ts';
import { ABROAD, BELOW, outside, type Elsewhere } from './elsewhere.ts';
import { dealFaces } from './faces.ts';
import { nameFrom, type Nation } from './names.ts';
import { news } from './news.ts';
import { pastOf } from './past.ts';
import { makePlayer, opinion, price, resetSerial, serialNow, wageFor, type Player } from './player.ts';
import { famedAway } from './repute.ts';
import type { World } from './types.ts';

/** Where he plays, if that is a club outside the two divisions. */
export const awayAt = (w: World, p: Player): Elsewhere | undefined => (p.away === undefined ? undefined : outside(w, p.away));
const LAND = new Map<string, Nation>(Object.entries(ABROAD).flatMap(([n, cs]) => cs!.map((c) => [c.id, n as Nation] as const)));
const ALL = [...BELOW, ...BELOW, ...Object.values(ABROAD).flat()];
/** A club of about this standing: the nearest of a few. */
export function someClub(r: Rng, rep: number, tries = 10): Elsewhere {
  return Array.from({ length: tries }, () => pick(r, ALL)).sort((a, b) => Math.abs(a.rep - rep) - Math.abs(b.rep - rep))[0]!;
}

const POSTS: Pos[] = ['GK', 'CB', 'CB', 'LB', 'RB', 'DM', 'CM', 'CM', 'AM', 'LW', 'RW', 'LM', 'RM', 'ST', 'ST'];
/** Men for sale each matchday while clubs can buy, men to look at while they wait for the next window, and men without a club all year. */
const SELL = 6, WAIT = 2, FREE = 2, /** matchdays a man without a club waits */ PATIENCE = 8;
/** One more man on the market. Half are of a standing that suits my club, and half suit anybody's. */
function arrive(w: World, free: boolean, until: number): void {
  const R = w.rng, me = clubOf(w, w.me), rep = (chance(R, 0.5) ? me : pick(R, w.clubs)).rep + 0.1 * gauss(R) - (free ? 0.08 : 0);
  const c = someClub(R, rep), nation = LAND.get(c.id), p = makePlayer(R, { level: levelFor(c.rep) + 0.022 * gauss(R), pos: pick(R, POSTS), age: free ? int(R, 20, 34) : int(R, 18, 32), homeGrown: 2, season: w.season });
  if (nation) Object.assign(p, nameFrom(R, nation));
  christen(R, w, p);
  p.contract = free ? 0 : int(R, 1, 4); p.joined = w.season - int(R, 1, 4); p.came = w.md; p.until = until; p.known = 0.1;
  if (!free) { p.away = c.id; p.listed = true; }
  p.lines = pastOf(w, p, c);
  p.fame = famedAway(w, p, c.rep);
  price(p); p.wage = wageFor(p);
  w.players[p.id] = p;
}
/** He signs for somebody else, or goes home. Nobody may be left looking for him. */
export function goneAway(w: World, p: Player): void {
  if (w.shortlist.includes(p.id)) news(w, 'market', `${p.first} ${p.last} is off the market`, p.away ? `${awayAt(w, p)!.name} are keeping him.` : 'He has found a club abroad.', { desk: 'club' });
  w.shortlist = w.shortlist.filter((id) => id !== p.id); w.scouts = w.scouts.filter((s) => s.player !== p.id); w.offers = w.offers.filter((o) => o.player !== p.id);
  for (const b of w.briefs ?? []) b.finds = b.finds.filter((f) => f.player !== p.id);
  w.dossiers = w.dossiers?.filter((d) => d.player !== p.id);
  if (w.spotted) delete w.spotted[p.id];
  // he was never anybody's, so after a while somebody else may look like him
  if (p.until !== undefined && p.face !== undefined) { const f = p.face; w.faces = w.faces?.filter((x) => x !== f); (w.lent ??= []).push([f, w.season]); }
  delete w.players[p.id];
}
/** The week's comings and goings. `open` is whether clubs can buy, and `shuts` the matchday when they next cannot. */
export function newFaces(w: World, open: boolean, shuts: number, share = 1, rounds = 1): void {
  for (const p of Object.values(w.players)) if (p.until !== undefined && p.until <= w.md) goneAway(w, p);
  const R = w.rng, some = (n: number): number => { const x = n * share * rounds; return Math.floor(x) + (chance(R, x % 1) ? 1 : 0); };
  resetSerial(w.serial);
  if (shuts > w.md) for (let i = some(open ? SELL : WAIT); i > 0; i--) arrive(w, false, shuts);
  for (let i = some(FREE); i > 0; i--) arrive(w, true, w.md + PATIENCE);
  w.serial = serialNow();
  dealFaces(w);
}
/** A club outside that would want him, and what it would pay as a share of the asking price. */
export function suitor(w: World, p: Player): { club: Elsewhere; share: number } {
  return { club: outside(w, someClub(w.rng, (opinion(p) - 0.525) / 0.125 + 0.1 * gauss(w.rng)).id)!, share: 0.85 + 0.3 * rand(w.rng) };
}
