/** How each side loses the ball, by third. */
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { labMatch, labTeam } from './setup.ts';
import type { MatchSetup, Side } from '../src/engine/types.ts';
import { fx } from '../src/engine/pitch.ts';
export function job(m: MatchSetup): Record<string, number> {
  const S = createMatch(m); const o: Record<string, number> = {};
  const add = (k: string, v = 1): void => { o[k] = (o[k] ?? 0) + v; };
  const z = (x: number): string => (x < 35 ? 'D' : x < 70 ? 'M' : 'A');
  let start = 0, sz = 'M', side: Side = S.poss, prevDead = true; let lastAct = '';
  while (S.phase !== 'end') {
    const p0 = S.poss;
    step(S);
    for (const e of S.events) { if (e.kind === 'pass') lastAct = `pass ${e.note}`; if (e.kind === 'tackle') lastAct = 'tackled'; if (e.kind === 'shot') lastAct = 'shot'; if (e.kind === 'clear') lastAct = 'clear'; if (e.kind === 'foul') lastAct = 'foul'; if (e.kind === 'aerial') lastAct += ''; }
    if (S.poss !== p0 || (S.phase === 'dead') !== prevDead) {
      if (!prevDead) { const x = fx(S, side, S.ball.x); const T = (S.tick - start) / 10; add(`start ${sz}`); add(`${sz} end ${z(S.phase === 'dead' && S.restart ? x : x)} ${lastAct}${S.phase === 'dead' ? ' (dead)' : ''}`); if (T < 3) add(`${sz} <3s`); add(`${sz} time`, T); }
      side = S.poss; start = S.tick; sz = z(fx(S, side, S.ball.x)); prevDead = S.phase === 'dead'; lastAct = '';
    }
    S.events.length = 0; S.thoughts.length = 0;
  }
  return o;
}
if (isMainThread) {
  const N = 40;
  const R = await runAll<MatchSetup, Record<string, number>>(import.meta.url, 'job', Array.from({ length: N }, (_, i) => labMatch(`c${i}`, labTeam(`ch${i}`, 0.63, i % 2 ? '4-3-3' : '4-4-2'), labTeam(`ca${i}`, 0.63, i % 3 ? '4-2-3-1' : '3-5-2'))));
  const T: Record<string, number> = {};
  for (const r of R) for (const [k, v] of Object.entries(r)) T[k] = (T[k] ?? 0) + v / N;
  for (const [k, v] of Object.entries(T).sort((a, b) => a[0].localeCompare(b[0]))) if (v > 1.5) console.log(k.padEnd(34), v.toFixed(1));
}
