/**
 * Can clubs live on what they earn, and what does a squad cost beside it? Matches are decided by dice, so a season takes seconds.
 * node --import tsx lab/money.ts [full] [seasons] [world] [world]...   `full` for forty-four clubs. One line for each quarter of the clubs by size, each season.
 * The player's club is the eleventh in the second division. It renews contracts, and neither buys nor sells.
 */
import { closeMatchday, openMatchday } from '../src/world/week.ts';
import { landGround } from '../src/world/growing.ts';
import { clubOf, selectSide, squadOf } from '../src/world/brains.ts';
import { agree, asking, refuses, wageBill } from '../src/world/market.ts';
import { yearBefore, yearOver, endYear } from '../src/world/prologue.ts';
import { FULL, SMALL } from '../src/world/season.ts';
import { nextSeason, takeCharge } from '../src/world/world.ts';
import type { Club, World } from '../src/world/types.ts';
import { dice } from './dice.ts';

const full = process.argv.includes('full'), [n, ...worlds] = process.argv.slice(2).filter((x) => x !== 'full'), N = Number(n ?? 3);
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length), mid = (xs: number[]): number => [...xs].sort((a, b) => a - b)[xs.length >> 1] ?? 0, m = (k: number): string => (k / 1000).toFixed(1).padStart(6);
const bands = (w: World): Club[][] => ([0, 1] as const).flatMap((d) => { const t = w.clubs.filter((c) => c.div === d).sort((a, b) => b.rep - a.rep); return [t.slice(0, t.length / 2), t.slice(t.length / 2)]; });
for (const seed of worlds.length ? worlds : ['money']) {
  const play = dice(seed), w = yearBefore(seed, 'Lab', full ? FULL : SMALL);
  const day = (): void => { const d = openMatchday(w); closeMatchday(w, d.setups.map((x) => ({ id: x.id, report: play(x.setup) }))); landGround(w, [], [], w.me ? undefined : 'all'); };
  while (!yearOver(w)) day();
  endYear(w);
  takeCharge(w, w.clubs.filter((c) => c.div === 1).sort((a, b) => b.rep - a.rep)[10]!.id);
  console.log(`\n${seed}, all in £m        cash | earned wages  left | eleven's value each, dearest, squad | asking price of a starter in the division who would come`);
  for (let s = 0; s < N; s++) {
    const now = new Map(w.clubs.map((c) => { const v = squadOf(w, c).map((p) => p.value).sort((a, b) => b - a), for_ = w.clubs.filter((o) => o.div === c.div && o !== c).flatMap((o) => squadOf(w, o).filter((p) => !refuses(w, p, c)).sort((a, b) => b.value - a.value).slice(0, 11).map((p) => asking(w, o, p))); return [c.id, { cash: c.cash, xi: mean(v.slice(0, 11)), top: v[0]!, all: mean(v) * v.length, ask: mid(for_), bill: wageBill(w, c) }]; })), was = bands(w);
    while (!yearOver(w)) {
      if (w.md === 20) for (const p of squadOf(w, clubOf(w, w.me))) if (p.contract <= 1) agree(w, p.id);
      selectSide(w, clubOf(w, w.me)); day(); w.state = 'playing'; w.board.confidence = 50;
    }
    // what came in and went out that had nothing to do with buying and selling players
    const books = new Map(w.clubs.map((c) => [c.id, { deals: c.books.sold - c.books.bought, wages: c.books.wages }])), me = w.me;
    nextSeason(w);
    const line = (name: string, cs: Club[]): void => { const g = (f: (c: Club) => number): number => mean(cs.map(f)), N_ = (c: Club): { cash: number; xi: number; top: number; all: number; ask: number; bill: number } => now.get(c.id)!, left = (c: Club): number => c.cash - N_(c).cash - books.get(c.id)!.deals - (c.books.sold - c.books.bought); console.log(`S${w.season - 1} ${name.padEnd(14)} ${m(g((c) => N_(c).cash))} | ${m(g((c) => left(c) + books.get(c.id)!.wages))} ${m(g((c) => books.get(c.id)!.wages))} ${m(g(left))} | ${m(g((c) => N_(c).xi))} ${m(g((c) => N_(c).top))} ${m(g((c) => N_(c).all))} | ${m(g((c) => N_(c).ask))}   £${Math.round(g((c) => N_(c).bill))}k a week`); };
    was.forEach((cs, i) => line(['First, top', 'First, bottom', 'Second, top', 'Second, bottom'][i]!, cs)); line('The player', [clubOf(w, me)]);
  }
}
