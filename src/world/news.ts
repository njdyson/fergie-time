/**
 * Messages to the manager. One is worth sending only if it is not already said elsewhere: a report has its own page, the
 * next match and the last result have their own panels, so at most a message says that a report is waiting.
 */
import { clubOf } from './brains.ts';
import type { Desk, Msg, MsgKind, World } from './types.ts';

/** How many are kept: ours, and news of other clubs, which would otherwise push ours out. */
const OURS = 60, THEIRS = 30;
export function news(w: World, kind: MsgKind, title: string, body = '', x: Partial<Pick<Msg, 'player' | 'club' | 'offer' | 'from' | 'desk' | 'at'>> = {}): void {
  // a newer report on the same man takes the place of one that nobody has looked at
  if (x.at) w.inbox = w.inbox.filter((m) => m.at !== x.at || m.player !== x.player || m.from !== x.from);
  w.inbox.unshift({ id: w.ids++, season: w.season, md: w.md, kind, title, body, read: false, ...x });
  trim(w);
}
export function trim(w: World, ours = OURS, theirs = THEIRS): void { let a = 0, b = 0; w.inbox = w.inbox.filter((m) => (deskOf(m) === 'league' ? ++b <= theirs : ++a <= ours)); }

const USUAL: Partial<Record<MsgKind, Desk>> = { offer: 'now', injury: 'fit', market: 'league', world: 'league' };
export const deskOf = (m: Msg): Desk => m.desk ?? USUAL[m.kind] ?? 'club';

/** Whether it still wants something. An offer does until it is answered or runs out, the rest until they are dealt with or put right. */
function pressing(w: World, m: Msg): boolean {
  if (deskOf(m) !== 'now') return false;
  if (m.offer) return w.offers.some((o) => o.id === m.offer);
  if (m.read || m.season !== w.season) return false;
  return m.kind === 'board' ? w.board.warned : !m.player || (!!w.players[m.player]?.unhappy && clubOf(w, w.me).squad.includes(m.player));
}

export interface Post {
  /** what wants something from the manager */
  now: Msg[];
  /** since the last match, then everything before it. Team news from the same day is together */
  fresh: Msg[][]; older: Msg[][];
  league: Msg[];
}
/** The inbox, sorted. Newest first throughout. */
export function sorted(w: World): Post {
  const p: Post = { now: [], fresh: [], older: [], league: [] };
  for (const m of w.inbox) {
    const d = deskOf(m);
    if (d === 'league') { p.league.push(m); continue; }
    if (pressing(w, m)) { p.now.push(m); continue; }
    const to = m.season === w.season && m.md >= w.md - 1 ? p.fresh : p.older, mate = d === 'fit' || d === 'left' ? to.find(([x]) => x!.season === m.season && x!.md === m.md && deskOf(x!) === d) : undefined;
    if (mate) mate.push(m); else to.push([m]);
  }
  // an offer runs out, so those come first, and the one with least time before the rest
  const until = (m: Msg): number => w.offers.find((o) => o.id === m.offer)?.until ?? Infinity;
  p.now.sort((a, b) => (until(a) === until(b) ? 0 : until(a) - until(b)));
  return p;
}
/** Seen on its own page, so there is nothing left to say about it. True if anything went. */
export function reportRead(w: World, at: NonNullable<Msg['at']>, player?: string): boolean {
  const n = w.inbox.length;
  w.inbox = w.inbox.filter((m) => m.at !== at || (player !== undefined && m.player !== player));
  return w.inbox.length < n;
}
