/**
 * Does selling pay, and does it take analysis? One summer at every club in turn, with the same squad and money each time.
 * node --import tsx lab/skill-sell.ts <folder> <out.jsonl> <worlds> <managers, such as veteran:hold,cost:list>
 *
 * The club is the player's own, so offers reach it just as they do in the game. He shops first, and then the window runs its weeks:
 *   hold  turns every offer down
 *   take  takes an offer when his side, as he sees it, comes out better with the money spent
 *   list  the same, and puts up to four men on the market: those with the biggest gap between their price and what he thinks they are worth to him
 *   last  as list, but he does his own shopping when the window is about to close
 *   rich  as hold, with nine million more to spend: what the money from selling would be worth in a side
 *   shop  turns every offer down, with everybody outside his best eleven for sale: what the For sale button does
 * No matches are played. What comes out is how good the best eleven really is when the window closes, and the money left.
 */
import { deserialize } from 'node:v8';
import { appendFileSync, readFileSync } from 'node:fs';
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { clubOf, pickEleven, squadOf } from '../src/world/brains.ts';
import { answer, asking, bid, marketWeek, sign, windowOpen } from '../src/world/market.ts';
import { opinion, PRICE, rate, type Player } from '../src/world/player.ts';
import { takeCharge } from '../src/world/world.ts';
import type { World } from '../src/world/types.ts';
import { MANAGERS, shop } from './managers.ts';

interface Ask { dir: string; seed: string; rank: number; who: string }
const cache = new Map<string, Uint8Array>();
const load = (dir: string, seed: string): World => { let x = cache.get(seed); if (!x) cache.set(seed, x = (deserialize(readFileSync(`${dir}/${seed}.world`)) as { start: Uint8Array }).start); return deserialize(x) as World; };
const how = { asking, bid, sign };

export function job(a: Ask): object {
  const w = load(a.dir, a.seed), small = w.me, [kind, way] = a.who.split(':') as [string, string];
  takeCharge(w, w.clubs.filter((c) => c.id !== small).sort((x, y) => y.rep - x.rep || (x.id < y.id ? -1 : 1))[a.rank]!.id);
  const eye = MANAGERS[kind]!.buy!(w), me = clubOf(w, w.me), start = me.cash;
  if (way === 'rich') me.cash += 9000;
  const eleven = (x: World, f: (p: Player) => number): number => { const c = clubOf(x, x.me); return pickEleven(squadOf(x, c), c.tactic.slots).reduce((s, id, i) => s + (f === rate ? rate(x.players[id]!, c.tactic.slots[i]!.pos) : f(x.players[id]!)), 0) / 11; };
  /** His best side as he sees it. */
  const side = (x: World): Player[] => { const c = clubOf(x, x.me), left = new Set(c.squad); return c.tactic.slots.flatMap((slot) => { const p = [...left].map((id) => x.players[id]!).filter((q) => q.pos.includes(slot.pos)).sort((m, n) => eye(n) - eye(m))[0]; if (p) left.delete(p.id); return p ? [p] : []; }); };
  const seen = (x: World): number => { const q = side(x); return (q.reduce((s, p) => s + eye(p), 0) + 0.4 * (11 - q.length)) / 11; };
  const before = eleven(w, rate);
  if (way !== 'last') shop(w, eye, how);
  const shopped = eleven(w, rate), sold: Array<{ fee: number; value: number; eye: number; fame: number; rate: number; age: number; xi: boolean }> = [];
  let offers = 0, spare = 0;
  for (w.md = 0; w.md < 10 && windowOpen(w); w.md++) {
    if (way === 'shop') { const xi = new Set(side(w)); for (const p of squadOf(w, me)) p.listed = !xi.has(p); }
    if (way === 'list' || way === 'last') {
      const xi = new Set(side(w).map((p) => p.id)), worth = (p: Player): number => p.value * Math.exp(PRICE.climb * (eye(p) - opinion(p))) * (xi.has(p.id) ? 1 : 0.5);
      const four = new Set(squadOf(w, me).filter((p) => p.joined !== w.season).sort((m, n) => n.value - worth(n) - (m.value - worth(m))).slice(0, 4).filter((p) => p.value > worth(p)).map((p) => p.id));
      for (const p of squadOf(w, me)) p.listed = four.has(p.id);
    }
    marketWeek(w);
    for (const o of [...w.offers]) {
      offers++;
      const p = w.players[o.player]!;
      if (!side(w).includes(p)) spare++;
      if (way === 'take' || way === 'list' || way === 'last') {
        const yes = structuredClone(w), no = structuredClone(w);
        answer(yes, o.id, true); shop(yes, eye, how); shop(no, eye, how);
        // money left over is worth something too, but not much
        if (!yes.clubs.find((c) => c.id === w.me)!.squad.includes(p.id) && seen(yes) + 2e-7 * clubOf(yes, w.me).cash > seen(no) + 2e-7 * clubOf(no, w.me).cash) {
          const was = { fee: o.fee, value: p.value, eye: eye(p), fame: opinion(p), rate: rate(p), age: p.age, xi: side(w).some((q) => q.id === p.id) };
          answer(w, o.id, true); sold.push(was); if (way !== 'last') shop(w, eye, how); continue;
        }
      }
      answer(w, o.id, false);
    }
  }
  w.md--;
  if (way === 'last') shop(w, eye, how);
  for (const p of squadOf(w, me)) p.listed = false;
  const sq = squadOf(w, me);
  return { seed: a.seed, rank: a.rank, kind, way, before, shopped, end: eleven(w, rate), start, cash: me.cash, offers, spare, sold, squad: sq.length, value: sq.reduce((s, p) => s + p.value, 0), fair: sq.reduce((s, p) => s + p.value * Math.exp(PRICE.climb * (rate(p) - opinion(p))), 0), age: pickEleven(sq, me.tactic.slots).reduce((s, id) => s + w.players[id]!.age, 0) / 11 };
}

if (isMainThread) {
  const [dir, out, seeds, whos, ranks] = process.argv.slice(2) as [string, string, string, string, string?], t0 = performance.now();
  const asks = seeds.split(',').flatMap((seed) => (ranks ? ranks.split(',').map(Number) : Array.from({ length: 31 }, (_, i) => i)).flatMap((rank) => whos.split(',').map((who): Ask => ({ dir, seed, rank, who }))));
  const res = await runAll<Ask, object>(import.meta.url, 'job', asks);
  appendFileSync(out, res.map((r) => `${JSON.stringify(r)}\n`).join(''));
  console.log(`${asks.length} summers in ${((performance.now() - t0) / 60000).toFixed(1)} minutes`);
}
