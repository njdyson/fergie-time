/**
 * Is the player's club favoured? The same club in the same fixtures, run by its own manager and by a person who does very little.
 * SUMMER=3 WEIGHTS=<weights> node --import tsx lab/skill-favour.ts <worlds folder> <out.jsonl> <seed,seed> own,plain,cost,veteran <from> <to>
 * Worlds come from lab/skill-world.ts. SUMMER is how many weeks rivals deal before he arrives; leave it out if the world has had them.
 */
import { deserialize } from 'node:v8';
import { appendFileSync, readFileSync } from 'node:fs';
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { talk } from '../src/engine/manager.ts';
import type { MatchSetup, Side } from '../src/engine/types.ts';
import { clubOf, levelOf, paper, selectSide, setupFor } from '../src/world/brains.ts';
import { asking, bid, marketWeek, sign, windowOpen } from '../src/world/market.ts';
import { takeCharge } from '../src/world/world.ts';
import type { World } from '../src/world/types.ts';
import { worth } from './advice.ts';
import { MANAGERS, shop } from './managers.ts';

interface Ask { dir: string; seed: string; club: string; n: number; who: string }
const cache = new Map<string, Uint8Array>();
const load = (d: string, s: string): World => { let x = cache.get(s); if (!x) cache.set(s, x = (deserialize(readFileSync(`${d}/${s}.world`)) as { start: Uint8Array }).start); return deserialize(x) as World; };
function play(m: MatchSetup, side: Side, talks: boolean): { score: [number, number]; xg: [number, number] } {
  const S = createMatch(m), xg: [number, number] = [0, 0]; let half = false;
  if (talks) talk(S, side, 'encourage', 1);
  while (S.phase !== 'end' && S.tick < 90000) {
    step(S);
    for (const e of S.events) if (e.kind === 'shot') xg[e.side] += e.v;
    S.events.length = 0; S.thoughts.length = 0;
    if (talks && !half && S.half === 2) { half = true; talk(S, side, 'encourage', 1); }
  }
  return { score: [S.score[0], S.score[1]], xg };
}
export function job(a: Ask): object {
  const w = load(a.dir, a.seed);
  const week = marketWeek, small = w.me;
  w.me = ''; w.md = 0;
  for (let i = 0; i < Number(process.env.SUMMER ?? 0); i++) week(w);
  w.me = small;
  const info = {};
  if (a.who === 'own') w.me = ''; else { takeCharge(w, a.club); if (a.who !== 'plain') shop(w, MANAGERS[a.who]!.buy!(w), { asking, bid, sign }); }
  for (w.md = 0; w.md < 12 && windowOpen(w); w.md++) { week(w); w.offers = []; }
  w.md = 0;
  for (const c of w.clubs) if (a.who === 'own' || c.id !== w.me) selectSide(w, c);
  if (a.who !== 'own') { takeCharge(w, a.club); w.settings.autoSubs = true; }
  const f = w.fixtures.filter((x) => x.comp !== 'cup' && (x.home === a.club || x.away === a.club))[a.n]!, c = clubOf(w, a.club), o = clubOf(w, f.home === a.club ? f.away : f.home);
  selectSide(w, o); if (a.who === 'own') selectSide(w, c);
  const side: Side = f.home === a.club ? 0 : 1, r = play(setupFor(w, f), side, a.who === 'talk');
  return { seed: a.seed, club: a.club, name: c.name, n: a.n, who: a.who, div: c.div, rank: w.clubs.filter((x) => x.div === c.div).sort((x, y) => levelOf(w, y) - levelOf(w, x)).indexOf(c) + 1, edge: levelOf(w, c) - levelOf(w, o), paper: paper(w, c.xi, c.tactic.slots), gf: r.score[side], ga: r.score[1 - side], x: r.xg[side], y: r.xg[1 - side], xpts: worth(0, r.xg[side], r.xg[1 - side]!, false), ...info };
}
if (isMainThread) {
  const [dir, out, seeds, whos, from, to] = process.argv.slice(2) as string[], t0 = performance.now();
  const asks = seeds!.split(',').flatMap((seed) => load(dir!, seed).clubs.filter((c) => c.div === 1).flatMap((c) => Array.from({ length: Number(to) - Number(from) }, (_, i) => i + Number(from)).flatMap((n) => whos!.split(',').map((who): Ask => ({ dir: dir!, seed, club: c.id, n, who })))));
  const res = await runAll<Ask, object>(import.meta.url, 'job', asks);
  appendFileSync(out!, res.map((r) => `${JSON.stringify(r)}\n`).join(''));
  console.log(`${asks.length} matches in ${((performance.now() - t0) / 60000).toFixed(1)} minutes`);
}
