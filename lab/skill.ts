/**
 * Does good analysis win? One club, one season, one set of opponents, different managers.
 * node --import tsx lab/skill.ts <folder> <out.jsonl> <worlds> <clubs per world> <managers> [which luck, 0 if not said: 0,1 plays it twice]
 *
 * skill-world.ts first plays two seasons of a world. Here each manager in turn takes a club over
 * at the start of the second, with the whole first season to read. His matches are played in full.
 * Matches he has no part in are the ones already played, so every manager meets the same rivals in
 * the same form. No cup, and nobody sells. A manager who changes nothing the reference side would
 * not have changed gets the reference results.
 */
import { deserialize } from 'node:v8';
import { appendFileSync, readFileSync } from 'node:fs';
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { runMatch } from '../src/world/run.ts';
import { hold } from '../src/world/ground.ts';
import { allTurns, landGround } from '../src/world/growing.ts';
import { takeCharge } from '../src/world/world.ts';
import { closeMatchday, openMatchday } from '../src/world/week.ts';
import { bestRole, clubOf, pickBench, pickEleven, squadOf } from '../src/world/brains.ts';
import { table } from '../src/world/season.ts';
import { asking, bid, sign } from '../src/world/market.ts';
import { rate, type Player } from '../src/world/player.ts';
import { asSeen } from '../src/world/player.ts';
import { worth } from '../src/match/advice.ts';
import type { World } from '../src/world/types.ts';
import type { Report } from '../src/world/report.ts';
import type { Pending } from '../src/world/plan.ts';
import { MANAGERS } from './managers.ts';
import { shop, staffAdvice, staffShop } from './managers.ts';

interface Kept { morning: Uint8Array; reports: Array<{ id: number; report: Report }>; others: Pending['others'] }
interface Ask { dir: string; seed: string; rank: number; who: string; luck: number }
export interface Out { seed: string; club: string; div: number; rank: number; who: string; luck: number; pts: number; xpts: number; gf: number; ga: number; xgd: number; pos: number; spent: number; wages: number; energy: number; signed: Array<{ id: string; pos: string; fee: number; level: number }>; before: number; after: number }

const cache = new Map<string, { start: Uint8Array; days: Uint8Array[] }>();
const load = (dir: string, seed: string): { start: Uint8Array; days: Uint8Array[] } => { let x = cache.get(seed); if (!x) { cache.clear(); x = deserialize(readFileSync(`${dir}/${seed}.world`)) as { start: Uint8Array; days: Uint8Array[] }; cache.set(seed, x); } return x; };

/** The rest of the world as it was that morning, with my club and my men as I have made them. */
function rejoin(w: World, ref: World, cup: boolean): void {
  const me = clubOf(w, w.me), mine = new Set(me.squad), men = Object.fromEntries(me.squad.map((id) => [id, w.players[id]!]));
  w.clubs = ref.clubs.map((c) => (c.id === me.id ? me : { ...c, squad: c.squad.filter((id) => !mine.has(id)), xi: c.xi.map((id) => (mine.has(id) ? '' : id)), bench: c.bench.filter((id) => !mine.has(id)) }));
  w.players = { ...ref.players, ...men };
  w.fixtures = [...w.fixtures.filter((f) => f.comp !== 'cup'), ...ref.fixtures.filter((f) => f.comp === 'cup' && (cup || (f.home !== me.id && f.away !== me.id)))];
  w.cupIn = ref.cupIn.filter((id) => cup || id !== me.id); w.rng = ref.rng; w.offers = []; w.inbox = []; w.state = 'playing'; w.board.confidence = 60;
}

export async function job(a: Ask): Promise<Out> {
  const { start, days } = load(a.dir, a.seed), w = deserialize(start) as World, m = MANAGERS[a.who]!;
  // 'same' is the check on all this: the reference club, left alone, should have its season again to the letter
  const same = a.who === 'same', small = w.me, club = same ? clubOf(w, small) : w.clubs.filter((c) => c.id !== small).sort((x, y) => y.rep - x.rep || (x.id < y.id ? -1 : 1))[a.rank]!;
  if (!same) takeCharge(w, club.id);
  w.settings.autoSubs = true;
  w.cupIn = w.cupIn.filter((id) => same || id !== w.me);
  const me = clubOf(w, w.me), eleven = (): number => pickEleven(squadOf(w, me), me.tactic.slots).reduce((s, id, i) => s + rate(w.players[id]!, me.tactic.slots[i]!.pos), 0) / 11;
  const before = eleven(), cash = me.cash;
  const signed = m.scouts ? staffShop(w) : m.buy ? shop(w, m.buy(w), { asking, bid, sign }) : [];
  const spent = cash - me.cash, after = eleven();
  let xpts = 0, xgd = 0, energy = 0, n = 0;
  for (let md = 0; md < days.length; md++) {
    const day = deserialize(days[md]!) as Kept;
    rejoin(w, deserialize(day.morning) as World, same); w.md = md;
    const c = clubOf(w, w.me);
    if (m.tactic) m.tactic(w, c);
    if (!same) {
    const seen = squadOf(w, c).map(asSeen), est = m.pick ? m.pick(w) : null, bias = est ? (p: Player): number => est(p) : undefined;
    c.xi = pickEleven(seen, c.tactic.slots, bias);
    c.bench = pickBench(seen, c.xi);
    c.tactic.slots.forEach((s, i) => { s.role = bestRole(seen.find((p) => p.id === c.xi[i])!, s.pos); });
    }
    const today = openMatchday(w), own = today.mine && today.setups.find((s) => s.id === today.mine!.id)!, mine = new Set(c.squad), results: Array<{ id: number; report: Report }> = [];
    if (own) {
      const side = today.mine!.home === w.me ? 0 : 1, sheet = side === 0 ? own.setup.home : own.setup.away;
      if (m.assistant) { c.tactic = await staffAdvice(w, own.setup, side, c.tactic, false); sheet.tactic = structuredClone(c.tactic); }
      if (a.luck) own.setup.seed += `~${a.luck}`;
      const report = runMatch(own.setup), x = report.xg;
      xpts += worth(0, x[side], x[1 - side]!, false); xgd += x[side] - x[1 - side]!; energy += sheet.xi.reduce((s, q) => s + q.energy, 0) / 11; n++;
      if (same) { const was = day.reports.find((r) => r.id === own.id)!.report; if (was.score.join() !== report.score.join() || was.xg.join() !== x.join()) throw new Error(`matchday ${md} came out differently`); }
      results.push({ id: own.id, report });
    }
    for (const r of day.reports) if (today.fixtures.some((f) => f.id === r.id) && r.id !== own?.id) results.push({ id: r.id, report: { ...r.report, lines: r.report.lines.filter((l) => !mine.has(l.id)) } });
    // in the order they were played, because injuries are drawn in turn
    const order = new Map(today.setups.map((x, i) => [x.id, i]));
    closeMatchday(w, results.sort((x, y) => order.get(x.id)! - order.get(y.id)!));
    if (w.ground) { w.ground.others = day.others ?? {}; const t = allTurns(w, 'us'); landGround(w, t.map((x) => hold(x)), t, 'us'); }
  }
  const c = clubOf(w, w.me), t = table(w, c.div), i = t.findIndex((r) => r.id === c.id), row = t[i]!;
  if (row.p !== 30) throw new Error(`${row.p} league matches played`);
  return { seed: a.seed, club: c.id, div: c.div, rank: a.rank, who: a.who, luck: a.luck, pts: row.pts, xpts, gf: row.f, ga: row.a, xgd: xgd / n, pos: i + 1, spent, wages: squadOf(w, c).reduce((s, p) => s + p.wage, 0), energy: energy / n, signed, before, after };
}

if (isMainThread) {
  const [dir, out, seeds, ranks, whos, luck] = process.argv.slice(2) as [string, string, string, string, string, string?];
  const asks = seeds.split(',').flatMap((seed) => ranks.split(',').flatMap((r) => whos.split(',').flatMap((who) => (luck ?? '0').split(',').map((k): Ask => ({ dir, seed, rank: Number(r), who, luck: Number(k) })))));
  const t0 = performance.now(), res = await runAll<Ask, Out>(import.meta.url, 'job', asks);
  appendFileSync(out, res.map((r) => `${JSON.stringify(r)}\n`).join(''));
  for (const r of res) console.log(`${r.seed} ${r.club} d${r.div} ${r.who.padEnd(12)} ${String(r.pts).padStart(3)} pts (${r.xpts.toFixed(1)}) ${r.gf}-${r.ga} xgd ${r.xgd.toFixed(2)} pos ${r.pos} spent ${r.spent} level ${(100 * r.before).toFixed(1)}>${(100 * r.after).toFixed(1)} fresh ${r.energy.toFixed(2)}`);
  console.log(`${((performance.now() - t0) / 60000).toFixed(1)} minutes`);
}
