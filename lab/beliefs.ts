/**
 * Does the man on the ball judge his options well? For everything he chose: how often he thought it would come off and
 * how often it did, and what he thought it was worth against what came of it. Worth is in expected goals: for, until his
 * side lost the ball, less what the other side then made of it.
 *   node --import tsx lab/beliefs.ts 120
 */
import { isMainThread } from 'node:worker_threads';
import { createMatch, step } from '../src/engine/match.ts';
import { spotValue } from '../src/engine/onball.ts';
import { lossAt } from '../src/engine/pitch.ts';
import type { MatchState } from '../src/engine/types.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';

interface Deed { kind: string; ok: number; u: number; here: number; loss: number; side: number; at: number; kept: number; got: number; gave: number }
export function go(i: number): Deed[] {
  const S: MatchState = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))), all: Deed[] = [];
  let holder = -1, xg = 0, n = 0, open: [Deed, number][] = [], lost: Deed[] = [], last: Deed | null = null, gone = false, told = 0;
  const turn = (to: number): void => { for (const d of lost) d.gave = xg; for (const [d, at] of open) d.got = xg - at; lost = open.map((o) => o[0]); open = []; xg = 0; holder = to; };
  while (S.phase !== 'end') {
    step(S);
    for (; n < S.events.length; n++) { const e = S.events[n]!; if (e.kind === 'shot' && e.side === holder) xg += e.v; if (e.kind === 'goal') turn(-1); }
    const b = S.ball;
    // a ball struck is judged by who has it next, a ball kept by whether he still has it a second on
    if (b.own < 0) gone = true;
    if (S.phase !== 'play') { if (last && last.kept < 0) last.kept = S.restart ? (S.restart.side === last.side ? 1 : 0) : 0; last = null; }
    else if (b.own >= 0) { const s = S.P[b.own]!.side; if (last && last.kept < 0 && (gone || S.tick > last.at + (last.kind === 'hold' || last.kind === 'carry' ? 10 : 40))) { last.kept = s === last.side ? 1 : 0; last = null; } if (s !== holder) turn(s); }
    for (; told < S.thoughts.length; told++) {
      const t = S.thoughts[told]!, c = t.options[0]!, p = S.P[t.p]!;
      if (p.pos === 'GK' || p.side !== holder || S.phase !== 'play') continue;
      const d: Deed = { kind: c.kind, ok: c.ok, u: c.u, here: spotValue(S, p.side, p.x, p.y), loss: lossAt(S, p.side, c.x, c.y), side: p.side, at: S.tick, kept: -1, got: 0, gave: 0 };
      if (last && last.kept < 0 && (last.kind === 'hold' || last.kind === 'carry')) last.kept = 1;
      all.push(d); open.push([d, xg]); last = d; gone = false;
    }
  }
  return all;
}
if (isMainThread) {
  const A = (await runAll<number, Deed[]>(import.meta.url, 'go', Array.from({ length: Number(process.argv[2] ?? 120) }, (_, i) => i))).flat(), kinds = [...new Set(A.map((d) => d.kind))].sort((a, b) => A.filter((d) => d.kind === b).length - A.filter((d) => d.kind === a).length);
  const mean = (q: Deed[], f: (d: Deed) => number): string => (q.reduce((s, d) => s + f(d), 0) / Math.max(1, q.length)).toFixed(4);
  console.log('what'.padEnd(11), 'times a match | thought it would come off, did | thought worth, worth (for less against) | spot worth, for if kept, against if lost (thought)');
  for (const k of kinds) { const q = A.filter((d) => d.kind === k), known = q.filter((d) => d.kept >= 0), lost = known.filter((d) => !d.kept); console.log(k.padEnd(11), (q.length / Number(process.argv[2] ?? 120)).toFixed(1).padStart(7), '|', mean(known, (d) => d.ok).slice(0, 5), mean(known, (d) => d.kept).slice(0, 5), '|', mean(q, (d) => d.u), mean(q, (d) => d.got - d.gave), '|', mean(q, (d) => d.here), mean(known.filter((d) => d.kept), (d) => d.got), mean(lost, (d) => d.gave), `(${mean(lost, (d) => d.loss)})`); }
}
