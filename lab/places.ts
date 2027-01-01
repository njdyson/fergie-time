/** npm run lab:places -- [pairs] [case]: what it costs to play men out of position, and what they do differently there. Same team sheets and seeds both times. */
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { atHome } from '../src/engine/roles.ts';
import type { MatchSetup, Pos, Squaddie, TeamSheet } from '../src/engine/types.ts';
import type { Report } from '../src/world/report.ts';
import { runMatch } from '../src/world/run.ts';

export const job = (m: MatchSetup): Report => runMatch(m);
const CASES: Record<string, Array<[Pos, Pos]>> = {
  'wingers swapped': [['LW', 'RW']], 'full backs swapped': [['LB', 'RB']], 'striker in midfield': [['ST', 'CM']], 'striker in defence': [['ST', 'CB']], 'midfielder at full back': [['CM', 'RB']],
};
/** the same eleven, with these men changing places, and `feel` how at home they are there (null: as the game starts them) */
function moved(t: TeamSheet, swaps: Array<[Pos, Pos]>, feel: number | null): TeamSheet {
  const c = structuredClone(t);
  for (const [a, b] of swaps) {
    const i = c.tactic.slots.findIndex((s) => s.pos === a), j = c.tactic.slots.findIndex((s) => s.pos === b);
    [c.xi[i], c.xi[j]] = [c.xi[j]!, c.xi[i]!];
    if (feel !== null) for (const k of [i, j]) { const p = c.xi[k] as Squaddie, pos = c.tactic.slots[k]!.pos; p.feel = { [pos]: feel }; if (feel === 1) p.pos = [pos]; }
  }
  return c;
}
if (isMainThread) {
  const n = Number(process.argv[2] ?? 150);
  for (const [name, swaps] of Object.entries(CASES)) {
    const only = process.argv[3]; if (only && !name.includes(only)) continue;
    const jobs: MatchSetup[] = [], tags: string[] = [];
    for (let i = 0; i < n; i++) {
      const a = labTeam(`pa${i}`, 0.62, '4-3-3', {}, false), b = labTeam(`pb${i}`, 0.62, '4-3-3', {}, false);
      for (const [tag, feel] of [['new to it', null], ['settled', 1]] as const) { const t = moved(a, swaps, feel); jobs.push(i % 2 ? labMatch(`p${i}`, b, t) : labMatch(`p${i}`, t, b)); tags.push(tag); }
      if (!only) { jobs.push(i % 2 ? labMatch(`p${i}`, b, a) : labMatch(`p${i}`, a, b)); tags.push('own places'); }
    }
    const reps = await runAll<MatchSetup, Report>(import.meta.url, 'job', jobs);
    console.log(`\n${name}, at home ${swaps.map(([a, b]) => `${a} at ${b} ${atHome({ pos: [a] }, b)}`).join(', ')}`);
    const kinds = only ? 2 : 3, by = new Map<string, number[]>();
    for (const tag of only ? ['settled', 'new to it'] : ['own places', 'settled', 'new to it']) {
      const xs = reps.map((r, i) => ({ r, side: Math.floor(i / kinds) % 2 as 0 | 1, tag: tags[i]! })).filter((x) => x.tag === tag);
      const gd = xs.map((x) => x.r.xg[x.side] - x.r.xg[1 - x.side]!); by.set(tag, gd);
      const mean = (f: (x: (typeof xs)[number]) => number): number => xs.reduce((s, x) => s + f(x), 0) / xs.length;
      const ps = swaps.flat(), men = (x: (typeof xs)[number]) => x.r.lines.filter((l) => l.side === x.side && ps.includes(l.pos));
      const per = (k: 'crosses' | 'takeOns' | 'lost' | 'passes' | 'passesOk' | 'tacklesOk' | 'threat'): number => mean((x) => men(x).reduce((s, l) => s + l.st[k], 0));
      console.log(`${tag.padEnd(12)} xG for ${mean((x) => x.r.xg[x.side]).toFixed(2)} against ${mean((x) => x.r.xg[1 - x.side]!).toFixed(2)}, goals ${mean((x) => x.r.score[x.side] - x.r.score[1 - x.side]!).toFixed(2)}; the men who moved: crosses ${per('crosses').toFixed(1)} take-ons ${per('takeOns').toFixed(1)} lost ${per('lost').toFixed(1)} passing ${(100 * per('passesOk') / per('passes')).toFixed(1)}% tackles ${per('tacklesOk').toFixed(1)} threat ${per('threat').toFixed(2)}, rating ${mean((x) => men(x).reduce((s, l) => s + l.rating, 0) / men(x).length).toFixed(2)}`);
    }
    const d = by.get('new to it')!.map((v, i) => v - by.get('settled')![i]!), m = d.reduce((a, b) => a + b, 0) / d.length, sd = Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / d.length / d.length);
    console.log(`not being settled costs ${(-m).toFixed(2)} xG a match, give or take ${(2 * sd).toFixed(2)}`);
  }
}
