/** Buying and selling. Rival clubs shop for what they lack, not for what is good. */
import { feelings } from './character.ts';
import { makesRoom, newDeal, remember, saysGoodbye } from './minds.ts';
import { chance, pick, rand } from '../engine/rng.ts';
import type { Pos } from '../engine/types.ts';
import { clamp } from '../engine/pitch.ts';
import { opinion, price, rate, wageFor, type Player } from './player.ts';
import { clubOf, squadOf, useIn } from './brains.ts';
import { levelFor, shirt } from './clubs.ts';
import { groupOf, type Group } from './style.ts';
import { signedOn } from './aides.ts';
import { news } from './news.ts';
import { roundOn } from './season.ts';
import { staffWages } from './staff.ts';
import { blankBooks, settle } from './money.ts';
import type { Club, Offer, World } from './types.ts';

/** Two windows: before round 6, and around the turn of the year. */
export function windowOpen(w: World): boolean {
  const d = w.calendar[Math.min(w.md, w.calendar.length - 1)]!;
  if (w.md >= w.calendar.length) return true;
  const round = d.kind === 'league' ? d.round : w.calendar[w.md - 1]?.round ?? 0;
  return round < 6 || (round >= 15 && round < 19);
}
export function windowNote(w: World): string {
  const d = w.calendar[Math.min(w.md, w.calendar.length - 1)]!;
  const round = d.kind === 'league' ? d.round : w.calendar[w.md - 1]?.round ?? 0;
  // by the rounds of our own division, which may have played some in midweek
  const at = (weekend: number): number => roundOn(w.calendar.find((x) => x.kind === 'league' && x.round === weekend)!, clubOf(w, w.me).div)! + 1;
  if (windowOpen(w)) return `Window open until round ${at(round < 6 ? 5 : 18)}`;
  return round < 15 ? `Window reopens at round ${at(15)}` : 'Window closed until the summer';
}

/** The scale of prices in force. Raise it when `price` changes, and say in `oldPrices` what becomes of careers under way. */
export const PRICES = 2;
/**
 * A career from when players cost two or three times as much, and sponsors paid in one go in the summer.
 * Everybody is priced again. Whoever bought at the old prices this season gets the
 * difference back, sponsors and the running of the club are settled up to today,
 * and the other clubs have as much to spend as they would in a new career.
 */
export function oldPrices(w: World): void {
  if (w.prices === PRICES) return;
  const was = new Map(Object.values(w.players).map((p) => [p.id, p.value])), now = w.calendar[w.md] ?? w.calendar[w.calendar.length - 1]!;
  for (const p of Object.values(w.players)) price(p);
  const share = (ps: Player[]): number => { const old = ps.reduce((s, p) => s + was.get(p.id)!, 0); return old ? Math.min(1, ps.reduce((s, p) => s + p.value, 0) / old) : 0.35; };
  for (const c of w.clubs) {
    const b = c.books = { ...blankBooks(), ...c.books }, came = squadOf(w, c).filter((p) => p.joined === w.season && !p.homegrown);
    const back = Math.max(0, Math.round(b.bought * (1 - share(came)) - b.sold * 0.65));
    b.bought -= back; c.cash += back;
    if (c.id !== w.me) c.cash = Math.round((c.cash * (5000 + 32000 * c.rep * c.rep)) / (6500 + 56000 * c.rep * c.rep));
    settle(c, now.day);
  }
  w.offers = w.offers.map((o) => ({ ...o, fee: tidy(o.fee * share([w.players[o.player]!])) }));
  w.prices = PRICES;
}

export const clubOfPlayer = (w: World, id: string): Club | null => w.clubs.find((c) => c.squad.includes(id)) ?? null;
/** Everybody's wages. What other clubs pay their staff is not counted. */
export const wageBill = (w: World, c: Club): number => squadOf(w, c).reduce((s, p) => s + p.wage, 0) + (c.id === w.me ? staffWages(w) : 0);

/** What a club would want for him, in thousands. */
export function asking(w: World, c: Club, p: Player): number {
  const rank = squadOf(w, c).filter((q) => q.value > p.value).length;
  const need = rank < 6 ? 1.4 : rank < 12 ? 1.2 : 0.95;
  const depth = squadOf(w, c).filter((q) => groupOf(q.pos[0]!) === groupOf(p.pos[0]!)).length;
  const k = need * (depth <= 2 ? 1.25 : 1) * (p.listed ? 0.78 : 1) * (p.unhappy ? 0.85 : 1) * (p.contract <= 1 ? 0.75 : 1);
  return tidy(p.value * k);
}
/** The round sums people deal in, never nothing. */
export const tidy = (v: number): number => { const to = v < 1000 ? 10 : v < 5000 ? 50 : 100; return Math.max(10, Math.round(v / to) * to); };
/** What he would want to be paid at another club. */
export function demand(w: World, p: Player, to: Club): number {
  const from = clubOfPlayer(w, p.id);
  const step = from ? to.rep - from.rep : 0;
  return Math.max(1, Math.round(p.wage * clamp(1.12 - 0.5 * step + 0.12 * (p.mind.ego - 0.5), 0.95, 1.7)));
}
/** Would he come? Returns the reason he would not. */
export function refuses(w: World, p: Player, to: Club): string | null {
  const from = clubOfPlayer(w, p.id);
  // without a club he can afford to wait, until the weeks start to go by
  if (!from) return opinion(p) - levelFor(to.rep) > 0.07 + 0.004 * w.md ? 'is waiting for a bigger club than yours' : null;
  const drop = from.rep - to.rep;
  if (drop > 0.22 + 0.25 * (0.5 - p.mind.ego) + (p.unhappy ? 0.2 : 0) + (p.age > 30 ? 0.15 : 0)) return 'does not want to drop down to your level';
  if (to.rep - from.rep < 0.15 && opinion(p) - levelFor(to.rep) > 0.14 + 0.1 * (0.5 - p.mind.ego) && p.age < 32) return 'is waiting for a bigger club than yours';
  if (p.joined === w.season && w.md < (4 * w.calendar.length) / 7 && from.id !== w.me) return `has only just joined ${from.name}`;
  return null;
}

export function transfer(w: World, p: Player, to: Club, fee: number, wage: number): void {
  const from = clubOfPlayer(w, p.id);
  if (from) {
    from.squad = from.squad.filter((id) => id !== p.id);
    from.xi = from.xi.map((id) => (id === p.id ? '' : id)); from.bench = from.bench.filter((id) => id !== p.id);
    from.cash += fee; from.books.sold += fee;
    if (from.id === w.me) saysGoodbye(w, p);
    for (const q of squadOf(w, from)) delete q.bonds[p.id];
  }
  to.squad.push(p.id); to.cash -= fee; to.books.bought += fee;
  p.wage = wage; p.contract = p.age > 31 ? 2 : 3 + (p.age < 25 ? 1 : 0); p.joined = w.season; p.listed = false; p.unhappy = false; p.content = 0.7; p.bonds = {}; p.coach = null; p.learning = null;
  p.num = shirt(w.rng, p.pos[0]!, new Set(squadOf(w, to).filter((q) => q !== p).map((q) => q.num)));
  p.morale = clamp(p.morale + 0.15, -1, 1);
  price(p);
  w.offers = w.offers.filter((o) => o.player !== p.id);
  w.shortlist = w.shortlist.filter((id) => id !== p.id);
  if (to.id === w.me) { p.known = Math.max(p.known, 0.5); story(w, p, from ? `Signed from ${from.name}` : 'Signed on a free'); makesRoom(w, p); signedOn(w, p); }
}
export function story(w: World, p: Player, text: string): void {
  (p.story ??= []).push({ s: w.season, md: w.md, text });
  if (p.story.length > 24) p.story.splice(0, p.story.length - 24);
}

/** Matches still to be played before an offer runs out, beyond the next one. */
export const timeLeft = (w: World, o: Offer): number => Math.max(0, o.until + 1 - w.md);

/** How good rivals take a player to be: half what they see in him and half what they hear. Their own men they know. */
const reckoned = (c: Club, p: Player, pos: Pos): number => rate(p, pos) + (c.squad.includes(p.id) ? 0 : 0.5 * (opinion(p) - rate(p)));
/** The positions in his side and the man he would leave out of each for somebody better, the weakest first. */
function wants(w: World, c: Club): Array<{ pos: Pos; bar: number }> {
  const sq = squadOf(w, c), n = new Map<Pos, number>();
  for (const s of c.tactic.slots) n.set(s.pos, (n.get(s.pos) ?? 0) + 1);
  return [...n].map(([pos, k]) => ({ pos, bar: sq.map((p) => useIn({ ...p, energy: 1, form: [], morale: 0 }, pos)).sort((x, y) => y - x)[k - 1] ?? 0.3 })).sort((x, y) => x.bar - y.bar);
}
/** Deals a club will try for in a week, how many of his positions a manager has somebody looking for, and how much better a new man has to be. */
const DEALS = 2, LOOKS = 4, BETTER = 0.008;
/** The most a squad may hold before its club stops buying. */
const FULL = 28;

/** One week of rival clubs doing business. Clubs in `apart` neither buy nor sell: the lab runs those itself. */
export function marketWeek(w: World, apart?: ReadonlySet<string>): void {
  // one made on the last day still runs out
  if (!windowOpen(w)) { w.offers = w.offers.filter((o) => o.until >= w.md); return; }
  const R = w.rng, mine = w.clubs.find((c) => c.id === w.me);
  // a longer season has more matchdays in the same few weeks, not more business
  const keen = 0.45 * Math.min(1, 35 / w.calendar.length);
  // everybody in turn, and nobody always first
  const order = w.clubs.map((c) => ({ c, k: rand(R) })).sort((a, b) => a.k - b.k).map((x) => x.c);
  for (const c of order) {
    if (c.id === w.me || apart?.has(c.id)) continue;
    // clear the decks
    const sq = squadOf(w, c);
    if (sq.length > 25) for (const p of sq.filter((q) => q.age > 22).sort((a, b) => rate(a) - rate(b)).slice(0, 2)) p.listed = true;
    for (let d = 0; d < DEALS && c.squad.length < FULL && chance(R, keen); d++) if (!deal(w, c, apart, mine)) break;
  }
  w.offers = w.offers.filter((o) => o.until >= w.md);
}

/** Weeks of business the other clubs get through in the summer, before the manager is back at his desk. */
const SUMMER = 3;
/** They deal among themselves. Nobody comes for my players while I am away. */
export function summerWindow(w: World): void { const me = new Set(w.me ? [w.me] : []); for (let i = 0; i < SUMMER; i++) marketWeek(w, me); }

/** Whether a club could still fill its side without him, with a keeper in reserve. */
function canSpare(w: World, c: Club, p: Player): boolean {
  const g = groupOf(p.pos[0]!), has = squadOf(w, c).filter((q) => groupOf(q.pos[0]!) === g).length, uses = c.tactic.slots.filter((s) => groupOf(s.pos) === g).length;
  return has > uses + (g === 'GK' ? 1 : 0);
}

/** He looks for the signing that would do most for his side, and goes for it. False if there is nobody, or if the man is mine and I have to answer first. */
function deal(w: World, c: Club, apart: ReadonlySet<string> | undefined, mine: Club | undefined): boolean {
  const R = w.rng, budget = Math.min(c.cash * 0.7, c.cash - 600);
  if (budget < 60) return false;
  const open = (o: Club): boolean => o.id !== c.id && o.squad.length >= 20 && !apart?.has(o.id), look: Array<[Club, Player]> = [];
  // his scouts get to see some of the market, and everybody hears about a man who is for sale
  for (let i = 0; i < 250; i++) { const o = pick(R, w.clubs); if (open(o)) look.push([o, w.players[pick(R, o.squad)]!]); }
  for (const o of w.clubs) if (open(o)) for (const p of squadOf(w, o)) if (p.listed) look.push([o, p]);
  const needs = wants(w, c).slice(0, LOOKS);
  let best: { p: Player; o: Club; pos: Pos } | null = null, bv = 0;
  for (const [o, p] of look) {
    const at = needs.filter((x) => groupOf(x.pos) === groupOf(p.pos[0]!)).map((x) => ({ pos: x.pos, gain: reckoned(c, p, x.pos) - x.bar })).sort((x, y) => y.gain - x.gain)[0];
    if (!at || at.gain < BETTER || p.injury > 3 || refuses(w, p, c) || (o !== mine && !canSpare(w, o, p))) continue;
    const ask = asking(w, o, p);
    if (ask > budget) continue;
    const v = at.gain * 10 + (p.ceiling - rate(p, at.pos)) * 4 * (0.3 + c.boss.trustsYouth) * 0.5 - (p.age > 29 ? (p.age - 29) * 0.05 : 0) - (ask / budget) * 0.15 + (c.boss.school === 'route' && p.height > 1.87 ? 0.06 : 0);
    if (v > bv) { bv = v; best = { p, o, pos: at.pos }; }
  }
  if (!best) return false;
  const { p, o: seller, pos } = best, fee = tidy(asking(w, seller, p) * (0.92 + 0.16 * rand(R)));
  if (seller.id === w.me) {
    if (w.offers.some((o) => o.player === p.id) || w.offers.length >= 4) return false;
    const o: Offer = { id: w.ids++, player: p.id, from: c.id, to: w.me, fee, md: w.md, until: w.md + 2 };
    w.offers.push(o);
    news(w, 'offer', `${c.name} bid ${money(fee)} for ${p.first} ${p.last}`, `They need cover at ${pos}.`, { player: p.id, club: c.id, offer: o.id });
    return false;
  }
  if (fee > c.cash) return false;
  transfer(w, p, c, fee, demand(w, p, c));
  const noted = w.shortlist.includes(p.id);
  if (fee > 6000 || noted || (c.div === mine?.div && fee > 2000)) news(w, 'market', `${p.first} ${p.last} joins ${c.name}`, `${money(fee)} from ${seller.name}.${noted ? ' He was on your shortlist.' : ''}`, { player: p.id, club: c.id, desk: noted ? 'club' : 'league' });
  return true;
}

/** My move for somebody else's player. */
export function bid(w: World, id: string, fee: number): { ok: boolean; say: string; counter?: number } {
  const p = w.players[id]!, me = clubOf(w, w.me), c = clubOfPlayer(w, id);
  if (!windowOpen(w)) return { ok: false, say: 'The window is closed.' };
  if (me.squad.length >= 30) return { ok: false, say: 'Your squad is full at 30. Move someone on first.' };
  const no = refuses(w, p, me);
  if (no) return { ok: false, say: `${p.last} ${no}.` };
  if (!c) return sign(w, id, 0);
  if (fee > me.cash) return { ok: false, say: `You have ${money(me.cash)} to spend.` };
  if (c.squad.length <= 18) return { ok: false, say: `${c.name} are too short of players to sell.` };
  const ask = asking(w, c, p);
  if (fee >= ask * 0.97) return { ok: true, say: `${c.name} accept.` };
  if (fee >= ask * 0.75) return { ok: false, say: `${c.name} want a little more.`, counter: ask };
  return { ok: false, say: `${c.name} are not interested at that price.` };
}
export function sign(w: World, id: string, fee: number, wage?: number): { ok: boolean; say: string } {
  const p = w.players[id]!, me = clubOf(w, w.me);
  const d = demand(w, p, me);
  if (wage !== undefined && wage < d * 0.96) return { ok: false, say: `${p.last} wants ${money(d)} a week.` };
  transfer(w, p, me, fee, wage ?? d);
  return { ok: true, say: `${p.first} ${p.last} signs.` };
}
export function answer(w: World, offerId: number, yes: boolean): string {
  const o = w.offers.find((x) => x.id === offerId);
  if (!o) return 'That offer has gone.';
  const p = w.players[o.player]!, buyer = clubOf(w, o.from);
  w.offers = w.offers.filter((x) => x !== o);
  if (!yes) {
    if (p.unhappy || buyer.rep > clubOf(w, w.me).rep + 0.15) {
      const m = remember(w, p, 'blocked', { x: buyer.name, much: p.unhappy ? 1.5 : 1 });
      p.content = clamp(p.content + (p.unhappy || m.v < -0.1 ? -0.1 : 0), 0, 1);
      return m.v < -0.1 ? `${p.last} is disappointed. He fancied the move.` : m.v > 0.1 ? `You turn ${buyer.name} away. ${p.last} is glad you want to keep him.` : `You turn ${buyer.name} away. ${p.last} says he understands.`;
    }
    return `You turn ${buyer.name} away.`;
  }
  if (clubOf(w, w.me).squad.length <= 18) return 'You would be left with too few players.';
  if (buyer.cash < o.fee) return `${buyer.name} can no longer afford it.`;
  transfer(w, p, buyer, o.fee, demand(w, p, buyer));
  return `${p.last} leaves for ${buyer.name}. ${money(o.fee)} banked.`;
}
export function renew(w: World, id: string): { wage: number; years: number } {
  const p = w.players[id]!;
  return { wage: Math.max(p.wage, Math.round(Math.max(p.wage * 1.05, wageFor(p)) * (1.05 + 0.25 * p.mind.ego - 0.15 * p.content + (p.unhappy ? 0.35 : 0) - 0.1 * feelings(p, w).boss))), years: p.age > 31 ? 1 : p.age > 28 ? 2 : 4 };
}
/** Past talking to. */
export const willNotTalk = (p: Player): boolean => !!p.unhappy && p.content < 0.15;
export function agree(w: World, id: string): string {
  const p = w.players[id]!, d = renew(w, id);
  if (willNotTalk(p)) return `${p.last} will not discuss it. He wants to leave.`;
  p.wage = d.wage; p.contract = d.years; p.content = clamp(p.content + 0.09, 0, 1); newDeal(w, p);
  price(p);
  return `${p.last} signs for ${d.years} more ${d.years === 1 ? 'season' : 'seasons'}.`;
}
export function release(w: World, id: string): string {
  const me = clubOf(w, w.me), p = w.players[id]!;
  if (me.squad.length <= 18) return 'You would be left with too few players.';
  saysGoodbye(w, p);
  const pay = Math.round(p.wage * 8);
  me.cash -= pay; me.books.other -= pay;
  me.squad = me.squad.filter((x) => x !== id); me.xi = me.xi.map((x) => (x === id ? '' : x)); me.bench = me.bench.filter((x) => x !== id);
  delete w.players[id];
  return `${p.last} is released. It cost ${money(pay)}.`;
}
export function money(k: number): string {
  const s = k < 0 ? '-' : '', v = Math.abs(k);
  if (v < 0.5) return '£0';
  if (v >= 1000) return `${s}£${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}m`;
  return `${s}£${Math.round(v)}k`;
}
export const GROUPS: Group[] = ['GK', 'CB', 'FB', 'DM', 'CM', 'AM', 'W', 'ST'];
