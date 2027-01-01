/**
 * Does judging players well pay more over several seasons? Two kinds of manager run sixteen of the clubs in one world, eight each,
 * and everybody else is a rival as in the game. Every match is played. Run it again with the clubs swapped over, so that each club has had both.
 * node --import tsx lab/skill-career.ts <folder> <out.jsonl> <seed> <seasons> <first,second> <0 or 1 to swap>
 * Starts from the second season of a world made by skill-world.ts. About five minutes a season on four cores.
 */
import { deserialize } from 'node:v8';
import { appendFileSync, readFileSync } from 'node:fs';
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import type { MatchSetup } from '../src/engine/types.ts';
import type { Report } from '../src/world/report.ts';
import { runMatch } from '../src/world/run.ts';
import { hold, type Held, type Turn } from '../src/world/ground.ts';
import { allTurns, landGround } from '../src/world/growing.ts';
import { bestRole, clubOf, pickBench, pickEleven, setupFor, squadOf } from '../src/world/brains.ts';
import { agree, asking, bid, sign } from '../src/world/market.ts';
import { rate, type Player } from '../src/world/player.ts';
import { asJudged } from '../src/world/repute.ts';
import { table } from '../src/world/season.ts';
import { nextSeason } from '../src/world/world.ts';
import { closeMatchday, openMatchday } from '../src/world/week.ts';
import { worth } from '../src/match/advice.ts';
import type { Club, World } from '../src/world/types.ts';
import { MANAGERS, shop } from './managers.ts';

export const train = (ts: Turn[]): Held[] => ts.map((t) => hold(t));
export const job = (m: MatchSetup): Report => runMatch(m);

/** A club's business, done as if it were the player's own. */
function as<T>(w: World, c: Club, f: () => T): T { const was = w.me; w.me = c.id; try { return f(); } finally { w.me = was; } }

if (isMainThread) {
  const [dir, out, seed, seasons, kinds, swap] = process.argv.slice(2) as [string, string, string, string, string, string], names = kinds.split(',') as [string, string];
  const w = deserialize((deserialize(readFileSync(`${dir}/${seed}.world`)) as { start: Uint8Array }).start) as World;
  w.settings.autoSubs = true;
  const who = new Map<string, string>();
  w.clubs.filter((c) => c.id !== w.me).sort((a, b) => b.rep - a.rep || (a.id < b.id ? -1 : 1)).filter((_, i) => i % 2 === 0).forEach((c, i) => who.set(c.id, names[(i + Number(swap)) % 2]!));
  const apart = new Set(who.keys());
  const eleven = (c: Club): number => pickEleven(squadOf(w, c), c.tactic.slots).reduce((s, id, i) => s + rate(w.players[id]!, c.tactic.slots[i]!.pos), 0) / 11;
  for (let n = 1; n <= Number(seasons); n++) {
    const t0 = performance.now(), before = new Map([...who.keys()].map((id) => [id, eleven(clubOf(w, id))])), spent = new Map<string, number>(), xpts = new Map<string, number>();
    for (const [id, kind] of who) {
      const c = clubOf(w, id), eye = MANAGERS[kind]!.buy!(w);
      // room for five: the men he rates least go for nothing
      for (const p of squadOf(w, c).filter((q) => q.age > 21).sort((a, b) => eye(a) - eye(b)).slice(0, Math.max(0, c.squad.length - 24))) { c.squad = c.squad.filter((x) => x !== p.id); p.contract = 0; }
      const cash = c.cash;
      as(w, c, () => shop(w, eye, { asking, bid, sign }));
      spent.set(id, cash - c.cash);
    }
    const after = new Map([...who.keys()].map((id) => [id, eleven(clubOf(w, id))]));
    while (w.md < w.calendar.length) {
      w.state = 'playing'; w.board.confidence = 60;
      if (w.md === 20) for (const p of squadOf(w, clubOf(w, w.me))) if (p.contract <= 1) { p.unhappy = false; p.content = Math.max(p.content, 0.3); agree(w, p.id); }
      const day = openMatchday(w), eyes = new Map(names.map((k) => [k, MANAGERS[k]!.pick!(w)]));
      const setups = day.setups.map((s) => {
        const f = w.fixtures.find((x) => x.id === s.id)!, ours = [f.home, f.away].filter((id) => who.has(id));
        for (const id of ours) {
          const c = clubOf(w, id), seen = as(w, c, () => squadOf(w, c).map((p) => asJudged(w, p))), eye = eyes.get(who.get(id)!)!;
          c.xi = pickEleven(seen, c.tactic.slots, (p: Player) => eye(p)); c.bench = pickBench(seen, c.xi);
          c.tactic.slots.forEach((x, i) => { x.role = bestRole(seen.find((p) => p.id === c.xi[i])!, x.pos); });
        }
        return ours.length ? { id: s.id, setup: setupFor(w, f) } : s;
      });
      const reps = await runAll<MatchSetup, Report>(import.meta.url, 'job', setups.map((x) => x.setup));
      setups.forEach((s, i) => { const f = w.fixtures.find((x) => x.id === s.id)!, x = reps[i]!.xg; if (f.comp !== 'cup') for (const [id, k] of [[f.home, 0], [f.away, 1]] as const) if (who.has(id)) xpts.set(id, (xpts.get(id) ?? 0) + worth(0, x[k], x[1 - k]!, false)); });
      // these clubs did their business in the summer, and turn down every offer after that
      closeMatchday(w, setups.map((x, i) => ({ id: x.id, report: reps[i]! })), apart);
      for (const side of ['them', 'us'] as const) {
        const lots = new Map<string, Turn[]>();
        for (const t of allTurns(w, side)) lots.set(t.club, [...(lots.get(t.club) ?? []), t]);
        const held = await runAll<Turn[], Held[]>(import.meta.url, 'train', [...lots.values()]);
        landGround(w, held.flat(), [...lots.values()].flat(), side);
      }
    }
    for (const [id, kind] of who) {
      const c = clubOf(w, id), pos = table(w, c.div).findIndex((r) => r.id === id) + 1;
      appendFileSync(out, `${JSON.stringify({ seed, swap: Number(swap), n, club: id, kind, div: c.div, place: c.div * 16 + pos, pts: table(w, c.div)[pos - 1]!.pts, xpts: xpts.get(id), before: before.get(id), after: after.get(id), end: eleven(c), spent: spent.get(id), cash: c.cash, rep: c.rep, squad: c.squad.length })}\n`);
    }
    console.log(`${seed} swap ${swap}: season ${n} took ${((performance.now() - t0) / 60000).toFixed(1)} minutes`);
    nextSeason(w);
  }
}
